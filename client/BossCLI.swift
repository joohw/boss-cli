import AppKit

func installCommand() throws {
    let files = FileManager.default
    let link = "/usr/local/bin/boss"
    let target = "/Applications/Boss CLI.app/Contents/Resources/boss"
    guard Bundle.main.bundleURL.path == "/Applications/Boss CLI.app" else {
        throw LaunchError("请将 Boss CLI.app 拖到「应用程序」文件夹，再从那里启动。")
    }
    guard files.isExecutableFile(atPath: target) else {
        throw LaunchError("缺少可执行命令 \(target)，请重新安装客户端。")
    }
    var info = stat()
    if lstat(link, &info) == 0 {
        if (info.st_mode & S_IFMT) == S_IFLNK,
           try files.destinationOfSymbolicLink(atPath: link) == target { return }
        throw LaunchError("\(link) 已被占用。请检查原有命令并解决冲突后重新启动。")
    }
    guard errno == ENOENT else {
        throw LaunchError("无法检查 \(link)（errno \(errno)）。")
    }
    // Both paths are constants. Never run bundle contents with elevated privileges.
    let source = """
    do shell script "/bin/mkdir -p /usr/local/bin && /bin/ln -sh '\(target)' '\(link)'" with administrator privileges with prompt "安装 boss 命令到 /usr/local/bin，以便终端和 AI 助手调用。"
    """
    guard let script = NSAppleScript(source: source) else {
        throw LaunchError("无法初始化 boss 命令安装程序。")
    }
    var error: NSDictionary?
    script.executeAndReturnError(&error)
    if let error {
        throw LaunchError("安装 \(link) 失败，请授权后重试。\n\(error)")
    }
    guard try files.destinationOfSymbolicLink(atPath: link) == target else {
        throw LaunchError("安装后检查失败，\(link) 未指向 \(target)。")
    }
}

func launch() throws {
    let resources = Bundle.main.bundleURL.appendingPathComponent("Contents/Resources")
    let cli = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/boss")
    let chrome = resources.appendingPathComponent("Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing")
    let files = FileManager.default
    let data = files.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/BossCLI")
    let profile = files.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/BossBrowser/Profile")
    let raw = ProcessInfo.processInfo.environment["BOSS_CLI_REMOTE_DEBUGGING_PORT"] ?? "53470"
    guard let port = UInt16(raw), port > 0, String(port) == raw else {
        throw LaunchError("无效的调试端口 \(raw)")
    }
    func updater(_ mode: String) -> Process {
        let task = Process()
        task.executableURL = cli
        task.arguments = ["--extension-\(mode)", data.appendingPathComponent("extensions/v1").path]
        return task
    }
    let resolve = updater("resolve")
    let output = Pipe()
    let errors = Pipe()
    resolve.standardOutput = output
    resolve.standardError = errors
    try resolve.run()
    let detail = String(decoding: errors.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
    resolve.waitUntilExit()
    let result = String(decoding: output.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
    guard resolve.terminationStatus == 0, !result.isEmpty else {
        throw LaunchError("扩展校验失败 " + detail)
    }
    let ext = URL(fileURLWithPath: result)
    guard !ext.path.contains(",") else { throw LaunchError("安装路径不能包含英文逗号。") }
    for file in [chrome, cli, ext.appendingPathComponent("manifest.json")] {
        guard files.isReadableFile(atPath: file.path) else { throw LaunchError("缺少文件 \(file.path)") }
    }
    let fd = socket(AF_INET, SOCK_STREAM, 0)
    guard fd >= 0 else { throw LaunchError("无法创建本机套接字。") }
    var address = sockaddr_in()
    address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    address.sin_family = sa_family_t(AF_INET)
    address.sin_port = port.bigEndian
    address.sin_addr.s_addr = inet_addr("127.0.0.1")
    let status = withUnsafePointer(to: &address) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            Darwin.bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
        }
    }
    close(fd)
    guard status == 0 else { throw LaunchError("无法使用 127.0.0.1:\(port)，请检查是否已启动客户端。") }
    try installCommand()
    let process = Process()
    process.executableURL = chrome
    // en.lproj stays as Chrome's GPU fallback, so pin the UI language explicitly.
    process.arguments = [
        "--no-first-run", "--no-default-browser-check", "--disable-infobars", "--disable-features=NtpFooter",
        "--silent-debugger-extension-api", "--disable-background-mode", "--boss-cli-client",
        "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=\(port)",
        "--user-data-dir=\(profile.path)", "--load-extension=\(ext.path)",
        "-AppleLanguages", "(zh-Hans-CN)", "https://boss-cli.com/skill"
    ]
    try process.run()
    try updater("check").run()
    process.waitUntilExit()
    if process.terminationStatus != 0 {
        throw LaunchError("浏览器退出，代码 \(process.terminationStatus)。配置目录为 \(profile.path)")
    }
}

struct LaunchError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

do {
    try launch()
} catch {
    NSApplication.shared.activate(ignoringOtherApps: true)
    NSAlert(error: error).runModal()
    exit(1)
}
