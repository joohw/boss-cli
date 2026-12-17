using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Windows.Forms;

internal static class BossCLI
{
    static Process Updater(string root, string mode)
    {
        string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BossCLI", "extensions", "v1");
        var start = new ProcessStartInfo(Path.Combine(root, "cli", "node.exe"),
            "\"" + Path.Combine(root, "update.mjs") + "\" " + mode + " \"" + data + "\"");
        start.UseShellExecute = false;
        start.CreateNoWindow = true;
        if (mode == "resolve")
        {
            start.RedirectStandardOutput = start.RedirectStandardError = true;
            start.StandardOutputEncoding = start.StandardErrorEncoding = System.Text.Encoding.UTF8;
        }
        return Process.Start(start);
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
            string root = AppDomain.CurrentDomain.BaseDirectory;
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

            string value = Environment.GetEnvironmentVariable("BOSS_CLI_REMOTE_DEBUGGING_PORT") ?? "53470";
            int port;
            if (!int.TryParse(value, out port) || port < 1 || port > 65535)
                throw new Exception("无效的调试端口 " + value);
            using (var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp))
            {
                socket.ExclusiveAddressUse = true;
                try { socket.Bind(new IPEndPoint(IPAddress.Loopback, port)); }
                catch (SocketException ex) { throw new Exception("无法使用 127.0.0.1:" + port + "，请检查是否已启动浏览器。" + ex.Message); }
            }

            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BossBrowser", "Profile");
            string chrome = Path.Combine(root, "chrome-win64", "chrome.exe");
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
                if (process.WaitForExit(1500))
                    throw new Exception("浏览器提前退出，代码 " + process.ExitCode + "。请检查配置目录是否被占用 " + profile);
            }
            Updater(root, "check").Dispose();
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Boss CLI", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
