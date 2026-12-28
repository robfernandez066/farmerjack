import Capacitor
import UIKit
import WebKit

/// The screen with the game. It adds what the page can't do by itself on an iPhone: vibration, a safe second copy of the farm, and Rob's picture until the page shows its own.
final class GameViewController: CAPBridgeViewController {
    private let phone = Phone()

    override func capacitorDidLoad() {
        guard let page = webView?.configuration.userContentController else { return }
        page.add(phone, name: "fjPhone")
        page.addUserScript(WKUserScript(source: phone.script(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        showPicture()
        // The page hears that it is hidden only seconds after the app is left, and iOS may stop the app before that: ask for the farm right away
        NotificationCenter.default.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            var more = UIBackgroundTaskIdentifier.invalid
            let done = { UIApplication.shared.endBackgroundTask(more); more = .invalid }
            more = UIApplication.shared.beginBackgroundTask(expirationHandler: done)
            self.webView?.evaluateJavaScript("localStorage.getItem('\(Phone.key)')") { farm, _ in
                if let farm = farm as? String { self.phone.keep(farm) }
                done()
            }
        }
    }

    /// The launch screen goes away before the page has drawn anything: its picture stays, in the same place, until the page has it too
    private func showPicture() {
        guard let view = webView else { return }
        let picture = UIImageView(image: UIImage(named: "Splash"))
        picture.contentMode = .scaleAspectFill
        picture.clipsToBounds = true
        picture.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(picture)
        NSLayoutConstraint.activate([
            picture.topAnchor.constraint(equalTo: view.topAnchor), picture.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            picture.leadingAnchor.constraint(equalTo: view.leadingAnchor), picture.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        phone.shown = { [weak picture] in picture?.removeFromSuperview() }
        // never in the way of a page that has trouble
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak picture] in picture?.removeFromSuperview() }
    }
}

/// - Vibration: WebKit has no navigator.vibrate, so the page gets one that uses the iPhone's own taps. Settings > Vibration then shows up by itself.
/// - The farm: iOS may clear a page's storage when the iPhone is full. The farm is also kept as a file, and put back only when that storage is completely empty.
final class Phone: NSObject, WKScriptMessageHandler {
    /// the public build's KEY (src/js/03_state.js)
    static let key = "farmerjack.public"

    /// called when the page shows its own welcome picture
    var shown: () -> Void = {}

    private let light = UIImpactFeedbackGenerator(style: .light)
    private let medium = UIImpactFeedbackGenerator(style: .medium)
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)

    private var file: URL? {
        try? FileManager.default
            .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("farm.json")
    }

    /// Runs before the game, on every load of the page
    func script() -> String {
        var kept = "null"
        if let file, let farm = try? String(contentsOf: file, encoding: .utf8), Phone.isFarm(farm),
           let text = try? JSONEncoder().encode(farm) {
            kept = String(decoding: text, as: UTF8.self)
        }
        return """
        (() => {
          const phone = webkit.messageHandlers.fjPhone, KEY = '\(Phone.key)', kept = \(kept);
          navigator.vibrate = (ms) => { phone.postMessage({ tap: Number(ms) || 0 }); return true; };
          let last = null;
          try { if (kept && !Object.keys(localStorage).some((k) => k.startsWith(KEY))) localStorage.setItem(KEY, kept); } catch (e) {}
          const keep = () => { try { const farm = localStorage.getItem(KEY); if (farm && farm !== last) { last = farm; phone.postMessage({ farm }); } } catch (e) {} };
          // after the game's own listener, which saves
          document.addEventListener('visibilitychange', () => { if (document.hidden) setTimeout(keep); });
          setInterval(keep, 20000);
          const look = setInterval(() => { if (document.querySelector('#wScene.art')) { clearInterval(look); setTimeout(() => phone.postMessage({ shown: true }), 400); } }, 50);
        })();
        """
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let ms = body["tap"] as? Double, ms > 0 {
            (ms < 10 ? light : ms < 25 ? medium : heavy).impactOccurred()
        }
        if let farm = body["farm"] as? String { keep(farm) }
        if body["shown"] != nil { shown() }
    }

    /// a damaged farm never replaces the good copy
    func keep(_ farm: String) {
        guard Phone.isFarm(farm), let file else { return }
        try? Data(farm.utf8).write(to: file, options: .atomic)
    }

    static func isFarm(_ text: String) -> Bool {
        let farm = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any]
        return farm?["v"] is NSNumber && farm?["level"] is NSNumber && farm?["plots"] is [Any]
    }
}
