// OpenEtude Home for Mac: a small window that starts OpenEtude in the background, opens it in the web browser, and stops it when the app
// is quit. Built by tools/build_mac.py. Everything else happens in openetude-home.py, which the Windows version uses too; this only runs
// it (with the Python inside the app) and shows what it says.
import AppKit

final class HomeApp: NSObject, NSApplicationDelegate, NSWindowDelegate {
  private let name = "OpenEtude Home"
  private var window: NSWindow!
  private let status = NSTextField(wrappingLabelWithString: "")
  private let spinner = NSProgressIndicator()
  private lazy var openButton = button("Open OpenEtude", #selector(openInBrowser))
  private lazy var settingsButton = button("Phones, Backups and Settings…", #selector(openSettings))
  private var quitting = false

  // ---------- start and stop ----------
  func applicationDidFinishLaunching(_ note: Notification) {
    // The app may be there twice, on the disk image and in Applications, but both would share one OpenEtude: show the one that is open.
    if ProcessInfo.processInfo.environment["MUSIC_TUTOR_DATA"] == nil,      // (the tests have profiles of their own)
       let open = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "").first(where: { $0 != .current }), let place = open.bundleURL {
      NSWorkspace.shared.openApplication(at: place, configuration: NSWorkspace.OpenConfiguration()) { _, _ in exit(0) }
      return
    }
    buildMenu()
    buildWindow()
    openInBrowser()
  }

  /// Runs openetude-home.py with one command and hands back its answer, or what went wrong in words.
  private func run(_ command: String, _ done: @escaping ([String: Any]?, String) -> Void) {
    let inside = Bundle.main.resourceURL!, p = Process(), out = Pipe(), err = Pipe()
    p.executableURL = inside.appendingPathComponent("python/bin/python3")
    p.arguments = ["-B", "-s", inside.appendingPathComponent("openetude-home.py").path, command, "--with=\(ProcessInfo.processInfo.processIdentifier)"]
    p.currentDirectoryURL = inside
    p.standardInput = FileHandle.nullDevice; p.standardOutput = out; p.standardError = err
    DispatchQueue.global(qos: .userInitiated).async {
      var said = Data(), words = Data()
      do {
        try p.run()
        said = out.fileHandleForReading.readDataToEndOfFile(); words = err.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
      } catch { words = Data(error.localizedDescription.utf8) }
      let answer = (try? JSONSerialization.jsonObject(with: said)) as? [String: Any]
      DispatchQueue.main.async { done(p.isRunning || (p.processIdentifier != 0 && p.terminationStatus != 0) ? nil : answer, String(decoding: words, as: UTF8.self)) }
    }
  }

  @objc private func openInBrowser() { start(andShow: "url") }
  @objc private func openSettings() { start(andShow: "panel") }

  private func start(andShow page: String) {
    guard !quitting, openButton.isEnabled else { return }
    openButton.isEnabled = false; settingsButton.isEnabled = false
    status.stringValue = "Starting OpenEtude…"; spinner.startAnimation(nil)
    run("start") { [self] answer, words in
      spinner.stopAnimation(nil); openButton.isEnabled = true; settingsButton.isEnabled = true
      guard !quitting else { return }
      if let text = answer?[page] as? String, let url = URL(string: text) {
        status.stringValue = "OpenEtude is running. You practise in your web browser. Quitting this app stops it; closing this window doesn’t."
        openButton.title = "Open OpenEtude"
        if ProcessInfo.processInfo.environment["OPENETUDE_NO_BROWSER"] == nil { NSWorkspace.shared.open(url) }      // (that is for the tests)
      } else {
        status.stringValue = words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "OpenEtude could not start. Restart your Mac and try again." : words.trimmingCharacters(in: .whitespacesAndNewlines)
        openButton.title = "Try Again"
        show()
      }
    }
  }

  func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
    if quitting { return .terminateLater }
    quitting = true
    status.stringValue = "Stopping OpenEtude…"; spinner.startAnimation(nil); openButton.isEnabled = false; settingsButton.isEnabled = false
    run("stop") { _, _ in app.reply(toApplicationShouldTerminate: true) }
    return .terminateLater
  }

  // Clicking the Dock icon brings the window back; closing the window leaves OpenEtude running.
  func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { show(); return false }
  func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { false }
  func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
  private func show() { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }

  // ---------- the window and the menu ----------
  private func button(_ title: String, _ action: Selector) -> NSButton { let b = NSButton(title: title, target: self, action: action); b.bezelStyle = .rounded; return b }

  private func buildWindow() {
    let icon = NSImageView(image: NSApp.applicationIconImage)
    icon.setAccessibilityElement(false)
    let title = NSTextField(labelWithString: name)
    title.font = .systemFont(ofSize: 20, weight: .semibold)
    status.font = .systemFont(ofSize: 13)
    status.isSelectable = false
    spinner.style = .spinning; spinner.controlSize = .small; spinner.isDisplayedWhenStopped = false
    openButton.keyEquivalent = "\r"
    let quit = button("Quit", #selector(quitApp))
    let words = NSStackView(views: [title, status]); words.orientation = .vertical; words.alignment = .leading; words.spacing = 8
    let buttons = NSStackView(views: [spinner, quit, settingsButton, openButton]); buttons.spacing = 10
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 520, height: 190), styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
    window.title = name; window.isReleasedWhenClosed = false; window.delegate = self
    let view = NSView(); window.contentView = view
    for v in [icon, words, buttons] { v.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(v) }
    NSLayoutConstraint.activate([
      view.widthAnchor.constraint(equalToConstant: 520),
      icon.widthAnchor.constraint(equalToConstant: 72), icon.heightAnchor.constraint(equalToConstant: 72),
      icon.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 22), icon.topAnchor.constraint(equalTo: view.topAnchor, constant: 18),
      words.leadingAnchor.constraint(equalTo: icon.trailingAnchor, constant: 16), words.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
      words.topAnchor.constraint(equalTo: view.topAnchor, constant: 22), status.widthAnchor.constraint(equalTo: words.widthAnchor),
      buttons.topAnchor.constraint(greaterThanOrEqualTo: words.bottomAnchor, constant: 22), buttons.topAnchor.constraint(greaterThanOrEqualTo: icon.bottomAnchor, constant: 18),
      buttons.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24), buttons.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -20),
    ])
    window.center()
    show()
  }

  private func buildMenu() {
    let bar = NSMenu()
    func menu(_ title: String, _ items: [NSMenuItem]) { let top = NSMenuItem(), m = NSMenu(title: title); items.forEach(m.addItem); top.submenu = m; bar.addItem(top) }
    func item(_ title: String, _ action: Selector, _ key: String = "", _ target: AnyObject? = nil) -> NSMenuItem { let i = NSMenuItem(title: title, action: action, keyEquivalent: key); i.target = target; return i }
    menu(name, [item("About \(name)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(),
                item("Phones, Backups and Settings…", #selector(openSettings), ",", self), .separator(),
                item("Hide \(name)", #selector(NSApplication.hide(_:)), "h"), .separator(), item("Quit \(name)", #selector(NSApplication.terminate(_:)), "q")])
    menu("File", [item("Open OpenEtude", #selector(openInBrowser), "o", self), .separator(), item("Close Window", #selector(NSWindow.performClose(_:)), "w")])
    let help = NSMenu(title: "Help"), top = NSMenuItem()
    help.addItem(item("Home Guide", #selector(openGuide), "?", self)); top.submenu = help; bar.addItem(top)
    NSApp.mainMenu = bar; NSApp.helpMenu = help
  }

  @objc private func quitApp() { NSApp.terminate(nil) }
  @objc private func openGuide() { NSWorkspace.shared.open(Bundle.main.resourceURL!.appendingPathComponent("app/editions/home/web/guides/home.html")) }
}

let app = NSApplication.shared, delegate = HomeApp()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
