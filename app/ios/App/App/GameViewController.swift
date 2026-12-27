import Capacitor
import UIKit
import WebKit

/// The screen with the game. It adds what the page can't do by itself on an iPhone: vibration and a safe second copy of the farm.
final class GameViewController: CAPBridgeViewController {
    private let phone = Phone()

    override func capacitorDidLoad() {
        guard let page = webView?.configuration.userContentController else { return }
        page.add(phone, name: "fjPhone")
        page.addUserScript(WKUserScript(source: phone.script(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // the app may be stopped any moment after this
        NotificationCenter.default.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            self.phone.log("resign")
            let more = UIApplication.shared.beginBackgroundTask()
            self.webView?.evaluateJavaScript("localStorage.getItem('\(Phone.key)')") { farm, error in
                self.phone.log("asked: \((farm as? String)?.count ?? -1) \(String(describing: error))")
                if let farm = farm as? String { self.phone.keep(farm) }
                UIApplication.shared.endBackgroundTask(more)
            }
        }
    }
}

/// - Vibration: WebKit has no navigator.vibrate, so the page gets one that uses the iPhone's own taps. Settings > Vibration then shows up by itself.
/// - The farm: iOS may clear a page's storage when the iPhone is full. The farm is also kept as a file, and put back only when that storage is completely empty.
final class Phone: NSObject, WKScriptMessageHandler {
    /// the public build's KEY (src/js/00_config.js)
    static let key = "farmerjack.public"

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
          phone.postMessage({ log: 'page starts, keys ' + Object.keys(localStorage) });
          document.addEventListener('visibilitychange', () => { phone.postMessage({ log: 'hidden ' + document.hidden }); if (document.hidden) setTimeout(keep); });
          setInterval(keep, 20000);
        })();
        """
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let ms = body["tap"] as? Double, ms > 0 {
            (ms < 10 ? light : ms < 25 ? medium : heavy).impactOccurred()
        }
        if let farm = body["farm"] as? String { log("farm \(farm.count)"); keep(farm) }
        if let text = body["log"] as? String { log(text) }
    }

    func log(_ text: String) {
        guard let file else { return }
        let to = file.deletingLastPathComponent().appendingPathComponent("log.txt"), old = (try? String(contentsOf: to, encoding: .utf8)) ?? ""
        try? (old + "\(Date()) \(text)\n").write(to: to, atomically: true, encoding: .utf8)
    }

    /// a damaged farm never replaces the good copy
    func keep(_ farm: String) {
        guard Phone.isFarm(farm), let file else { return log("not a farm") }
        do { try Data(farm.utf8).write(to: file, options: .atomic) } catch { log("write: \(error)") }
    }

    static func isFarm(_ text: String) -> Bool {
        let farm = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any]
        return farm?["v"] is NSNumber && farm?["level"] is NSNumber && farm?["plots"] is [Any]
    }
}
