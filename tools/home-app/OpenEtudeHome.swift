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
  private var people = ""                       // "--one" or "--several", once somebody has said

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
    run("status") { [self] answer, _ in
      let testing = ProcessInfo.processInfo.environment["OPENETUDE_NO_BROWSER"] != nil      // (nobody is there to answer)
      if answer?["new"] as? Bool == true && !testing { askWho(several: answer?["several"] as? Bool == true) } else { openInBrowser() }
    }
  }

  /// When it has just been installed: for one person or for several? (On Windows the installer asks this and the next question.)
  private func askWho(several: Bool) {
    let a = NSAlert(), text = "Check this box for a multi-person installation. If selected, each person will need to create their own account when they log in the first time."
    a.messageText = "Who will use OpenEtude?"
    a.informativeText = "If you leave the box empty, OpenEtude simply opens on this Mac, without a login. Anybody who uses this Mac can open it then. There are no accounts and no passwords.\n\nTo change this later, make a backup, choose “Remove OpenEtude Home…” in the menu, and install it again."
    let box = NSButton(checkboxWithTitle: text, target: nil, action: nil)
    box.cell?.wraps = true; box.cell?.lineBreakMode = .byWordWrapping
    box.frame = NSRect(origin: .zero, size: box.cell!.cellSize(forBounds: NSRect(x: 0, y: 0, width: 300, height: 1000)))
    box.state = several ? .on : .off                     // (installed again, and people have accounts from before)
    a.accessoryView = box
    a.addButton(withTitle: "Continue")
    a.beginSheetModal(for: window) { [self] _ in people = box.state == .on ? "--several" : "--one"; DispatchQueue.main.async { [self] in askWhere() } }
  }

  /// And may it be reached over the internet?
  private func askWhere() {
    let a = NSAlert()
    a.messageText = "Allow remote connectivity?"
    a.informativeText = """
      With it, you can use OpenEtude away from home, for example on your phone, while this Mac is on. It’s free and needs no Cloudflare account.

      \(people == "--one" ? "OpenEtude shows you a private link. Open it on your phone, and OpenEtude opens there without a login. Whoever has the link can use it, so don’t pass it on. Its address" : "Anyone who has the address can open the sign-in page, so give every profile a good password. The address") is a new one each time OpenEtude starts.

      You can change this at any time under “Phones, Backups and Settings.”
      """
    let note = NSMutableAttributedString(string: "Note: This uses a Cloudflare tunnel to connect to your system. Please review their privacy policy here: ")
    func link(_ address: String) -> NSAttributedString { NSAttributedString(string: address, attributes: [.link: URL(string: "https://" + address + "/")!]) }
    note.append(link("www.cloudflare.com/privacypolicy"))
    note.append(NSAttributedString(string: "\n\nOpenEtude downloads Cloudflare’s program cloudflared (about 20 MB). Their terms of use apply, too: "))
    note.append(link("www.cloudflare.com/website-terms"))
    note.addAttributes([.font: NSFont.systemFont(ofSize: NSFont.smallSystemFontSize)], range: NSRange(location: 0, length: note.length))
    let text = NSTextField(wrappingLabelWithString: "")
    text.allowsEditingTextAttributes = true; text.isSelectable = true         // (or its links can't be clicked)
    text.attributedStringValue = note
    text.frame = NSRect(origin: .zero, size: text.sizeThatFits(NSSize(width: 300, height: 1000)))
    a.accessoryView = text
    a.addButton(withTitle: "Don’t Allow")
    a.addButton(withTitle: "Allow")
    a.beginSheetModal(for: window) { [self] choice in start(andShow: "url", choice == .alertSecondButtonReturn ? "away" : "start") }
  }

  /// Runs openetude-home.py with one command and hands back its answer, or what went wrong in words.
  private func run(_ command: String, _ progress: @escaping (String) -> Void = { _ in }, _ done: @escaping ([String: Any]?, String) -> Void) {
    let inside = Bundle.main.resourceURL!, p = Process(), out = Pipe(), err = Pipe()
    p.executableURL = inside.appendingPathComponent("python/bin/python3")
    p.arguments = ["-B", "-s", inside.appendingPathComponent("openetude-home.py").path, command, "--with=\(ProcessInfo.processInfo.processIdentifier)"] + (people.isEmpty ? [] : [people])
    people = ""                                         // (written down now)
    p.currentDirectoryURL = inside
    p.standardInput = FileHandle.nullDevice; p.standardOutput = out; p.standardError = err
    DispatchQueue.global(qos: .userInitiated).async {
      var said = Data(), words = Data()
      do {
        try p.run()
        while case let piece = err.fileHandleForReading.availableData, !piece.isEmpty {      // what it is doing just now; its answer is one short line at the end
          words.append(piece)
          let line = String(decoding: piece, as: UTF8.self).split(separator: "\n").last.map(String.init) ?? ""
          DispatchQueue.main.async { progress(line.trimmingCharacters(in: .whitespaces)) }
        }
        said = out.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
      } catch { words = Data(error.localizedDescription.utf8) }
      let answer = (try? JSONSerialization.jsonObject(with: said)) as? [String: Any]
      DispatchQueue.main.async { done(p.isRunning || (p.processIdentifier != 0 && p.terminationStatus != 0) ? nil : answer, String(decoding: words, as: UTF8.self)) }
    }
  }

  @objc private func openInBrowser() { start(andShow: "url") }
  @objc private func openSettings() { start(andShow: "panel") }

  private func start(andShow page: String, _ command: String = "start") {
    guard !quitting, openButton.isEnabled else { return }
    openButton.isEnabled = false; settingsButton.isEnabled = false
    status.stringValue = "Starting OpenEtude…"; spinner.startAnimation(nil)
    run(command, { [self] line in if command == "away" && !line.isEmpty && !quitting { status.stringValue = line } }) { [self] answer, words in
      spinner.stopAnimation(nil); openButton.isEnabled = true; settingsButton.isEnabled = true
      guard !quitting else { return }
      if let text = answer?[page] as? String, let url = URL(string: text + (page == "panel" ? "#access" : "")) {      // (the page that most people come for)
        status.stringValue = running
        if command == "away" { tellAddress(answer) } else if answer?["remote"] as? Bool == true { run("away") { [self] answer, _ in if !quitting { tellAddress(answer) } } }
        openButton.title = "Open OpenEtude"
        if ProcessInfo.processInfo.environment["OPENETUDE_NO_BROWSER"] == nil { NSWorkspace.shared.open(url) }      // (that is for the tests)
      } else {
        status.stringValue = words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "OpenEtude could not start. Restart your Mac and try again." : words.trimmingCharacters(in: .whitespacesAndNewlines)
        openButton.title = "Try Again"
        show()
      }
    }
  }

  private let running = "OpenEtude is running. You practice in your web browser. Quitting this app stops it; closing this window doesn’t."
  private func tellAddress(_ answer: [String: Any]?) {
    if let address = answer?["away"] as? String { let own = answer?["private"] as? Bool == true; status.stringValue = running + (own ? "\n\nPrivate link for your phone: " : "\n\nRemote address: ") + address + (own ? "\nIts address" : "\nIt") + " is a new one each time OpenEtude starts." + (own ? " Don’t pass it on. “Phones, Backups and Settings” shows it as a code for the phone’s camera, too." : "") }
    else if let trouble = answer?["trouble"] as? String { status.stringValue = running + "\n\nRemote address: not yet. " + trouble }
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
    status.isSelectable = true                          // (to copy the address for away from home)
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
                item("Phones, Backups and Settings…", #selector(openSettings), ",", self), item("Remove \(name)…", #selector(removeApp), "", self), .separator(),
                item("Hide \(name)", #selector(NSApplication.hide(_:)), "h"), .separator(), item("Quit \(name)", #selector(NSApplication.terminate(_:)), "q")])
    menu("File", [item("Open OpenEtude", #selector(openInBrowser), "o", self), .separator(), item("Close Window", #selector(NSWindow.performClose(_:)), "w")])
    let help = NSMenu(title: "Help"), top = NSMenuItem()
    help.addItem(item("Home Guide", #selector(openGuide), "?", self)); top.submenu = help; bar.addItem(top)
    NSApp.mainMenu = bar; NSApp.helpMenu = help
  }

  /// What an uninstaller does on Windows. Installed again, the app asks once more who will use it.
  @objc private func removeApp() {
    let a = NSAlert(), box = NSButton(checkboxWithTitle: "Also delete every profile and all progress", target: nil, action: nil)
    a.messageText = "Remove \(name) from this Mac?"
    a.informativeText = "The app goes to the Trash. What has been practiced stays on this Mac, so you can install OpenEtude again later and choose anew who will use it. To be safe, make a backup first, under “Phones, Backups and Settings.”"
    a.accessoryView = box
    a.addButton(withTitle: "Remove"); a.addButton(withTitle: "Cancel")
    a.beginSheetModal(for: window) { [self] choice in
      guard choice == .alertFirstButtonReturn else { return }
      run(box.state == .on ? "remove-all" : "remove") { [self] answer, trouble in
        guard answer != nil else { status.stringValue = trouble; return }
        NSWorkspace.shared.recycle([Bundle.main.bundleURL]) { _, error in DispatchQueue.main.async { [self] in if let error = error { status.stringValue = "OpenEtude has stopped. Now move \(name) to the Trash yourself. (\(error.localizedDescription))" } else { exit(0) } } }
      }
    }
  }

  @objc private func quitApp() { NSApp.terminate(nil) }
  @objc private func openGuide() { NSWorkspace.shared.open(Bundle.main.resourceURL!.appendingPathComponent("app/editions/home/web/guides/home.html")) }
}

let app = NSApplication.shared, delegate = HomeApp()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
