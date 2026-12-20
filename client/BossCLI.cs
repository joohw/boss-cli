using System;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal static class BossCLI
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string title);
    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr window, out int processId);
    [DllImport("user32.dll")]
    static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")]
    static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")]
    static extern bool SetForegroundWindow(IntPtr window);

    // Chromium names its Windows ProcessSingleton message window after the user data directory.
    static bool ReuseWindow(string chrome, string profile, int port, bool joinedLaunch)
    {
        var hwndMessage = new IntPtr(-3);
        var singleton = FindWindowEx(hwndMessage, IntPtr.Zero, "Chrome_MessageWindow", profile);
        if (singleton == IntPtr.Zero) return false;

        int pid;
        if (GetWindowThreadProcessId(singleton, out pid) == 0)
            throw new Exception("无法识别占用配置目录的进程 " + profile);
        using (var process = Process.GetProcessById(pid))
        using (var info = new ManagementObject("Win32_Process.Handle='" + pid + "'"))
        {
            if (!String.Equals(process.MainModule.FileName, chrome, StringComparison.OrdinalIgnoreCase))
                throw new Exception("配置目录被其他程序占用 " + profile + " (PID " + pid + ")");
            string command = " " + info["CommandLine"] + " ";
            if (!command.Contains(" --boss-cli-client "))
                throw new Exception("占用配置目录的进程缺少 --boss-cli-client 标记 (PID " + pid + ")");
            if (!command.Contains(" --remote-debugging-port=" + port + " "))
                throw new Exception("已运行的 Boss CLI 调试端口与 " + port + " 不一致，请检查 BOSS_CLI_REMOTE_DEBUGGING_PORT。");

            IntPtr window = process.MainWindowHandle;
            if (window == IntPtr.Zero)
                throw new Exception("未找到 Boss CLI 主窗口 (PID " + pid + ")");
            // Concurrent clicks share one launch. SW_RESTORE also activates a minimized window.
            bool minimized = IsIconic(window);
            if (joinedLaunch && !minimized) return true;
            const int SW_RESTORE = 9;
            bool activated = minimized ? ShowWindowAsync(window, SW_RESTORE) : SetForegroundWindow(window);
            if (!activated)
                throw new Exception("Windows 未允许激活 Boss CLI 窗口 (PID " + pid + ")");
            return true;
        }
    }

    static Process Updater(string root, string mode)
    {
        string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BossCLI", "extensions", "v1");
        var start = new ProcessStartInfo(Path.Combine(root, "bin", "boss.exe"),
            "--extension-" + mode + " \"" + data + "\"");
        start.UseShellExecute = false;
        start.CreateNoWindow = true;
        if (mode == "resolve")
        {
            start.RedirectStandardOutput = start.RedirectStandardError = true;
            start.StandardOutputEncoding = start.StandardErrorEncoding = System.Text.Encoding.UTF8;
        }
        return Process.Start(start);
    }

    static void Launch(string root, string profile, int port)
    {
        using (var launch = new Mutex(false, @"Local\BossCLI.Launch"))
        {
            bool joinedLaunch = !launch.WaitOne(0);
            if (joinedLaunch && !launch.WaitOne(30000)) throw new Exception("等待 Boss CLI 启动超时。");
            try
            {
                string chrome = Path.Combine(root, "chrome-win64", "chrome.exe");
                if (!ReuseWindow(chrome, profile, port, joinedLaunch))
                    StartBrowser(root, chrome, profile, port);
            }
            finally { launch.ReleaseMutex(); }
        }
    }

    static void StartBrowser(string root, string chrome, string profile, int port)
    {
        using (var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp))
        {
            socket.ExclusiveAddressUse = true;
            try { socket.Bind(new IPEndPoint(IPAddress.Loopback, port)); }
            catch (SocketException ex) { throw new Exception("无法使用 127.0.0.1:" + port + "。" + ex.Message); }
        }

        string extension;
        using (var resolve = Updater(root, "resolve"))
        {
            var errors = resolve.StandardError.ReadToEndAsync();
            extension = resolve.StandardOutput.ReadToEnd();
            resolve.WaitForExit();
            if (resolve.ExitCode != 0 || extension.Length == 0)
                throw new Exception("扩展校验失败 " + errors.Result);
        }
        if (extension.Contains(","))
            throw new Exception("Chrome 扩展路径不能包含英文逗号。");

        string home = "https://boss-cli.com/skill";
        string entry = Path.Combine(root, "bin", "boss.exe");
        if (!File.Exists(entry)) throw new FileNotFoundException("缺少命令行工具 " + entry);
        var start = new ProcessStartInfo(chrome,
            "--lang=zh-CN --no-first-run --no-default-browser-check --disable-infobars --disable-features=NtpFooter --silent-debugger-extension-api --disable-background-mode --boss-cli-client " +
            "--remote-debugging-address=127.0.0.1 --remote-debugging-port=" + port +
            " --user-data-dir=\"" + profile + "\" --load-extension=\"" + extension +
            "\" " + home);
        start.UseShellExecute = false;
        using (var process = Process.Start(start))
        {
            var elapsed = Stopwatch.StartNew();
            while (process.MainWindowHandle == IntPtr.Zero)
            {
                if (process.WaitForExit(50))
                    throw new Exception("浏览器提前退出，代码 " + process.ExitCode + "。请检查配置目录是否被占用 " + profile);
                if (elapsed.ElapsedMilliseconds >= 15000)
                    throw new Exception("等待 Boss CLI 主窗口超时 (PID " + process.Id + ")");
                process.Refresh();
            }
        }
        Updater(root, "check").Dispose();
    }

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
            if (args.Length == 1 && (args[0] == "--install-path" || args[0] == "--remove-path"))
            {
                UserPath.Update(args[0] == "--install-path");
                return 0;
            }
            string value = Environment.GetEnvironmentVariable("BOSS_CLI_REMOTE_DEBUGGING_PORT") ?? "53470";
            int port;
            if (!int.TryParse(value, out port) || port < 1 || port > 65535)
                throw new Exception("无效的调试端口 " + value);
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BossBrowser", "Profile");
            Launch(AppDomain.CurrentDomain.BaseDirectory, profile, port);
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Boss CLI", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
