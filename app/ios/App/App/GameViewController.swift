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
    }
}

/// - Vibration: WebKit has no navigator.vibrate, so the page gets one that uses the iPhone's own taps. Settings > Vibration then shows up by itself.
/// - The farm: iOS may clear a page's storage when the iPhone is full. The farm is also kept as a file, and put back only when that storage is completely empty.
final class Phone: NSObject, WKScriptMessageHandler {
    private let light = UIImpactFeedbackGenerator(style: .light)
    private let medium = UIImpactFeedbackGenerator(style: .medium)
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)

    private var file: URL? {
        try? FileManager.default
            .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("farm.json")
    }

    /// Runs before the game, on every load of the page. The key is the public build's KEY (src/js)
    func script() -> String {
        var kept = "null"
        if let file, let farm = try? String(contentsOf: file, encoding: .utf8), Phone.isFarm(farm),
           let text = try? JSONEncoder().encode(farm) {
            kept = String(decoding: text, as: UTF8.self)
        }
        return """
        (() => {
          const phone = webkit.messageHandlers.fjPhone, KEY = 'farmerjack.public', kept = \(kept);
          navigator.vibrate = (ms) => { phone.postMessage({ tap: Number(ms) || 0 }); return true; };
          let last = null;
          try { if (kept && !Object.keys(localStorage).some((k) => k.startsWith(KEY))) localStorage.setItem(KEY, kept); } catch (e) {}
          const keep = () => { try { const farm = localStorage.getItem(KEY); if (farm && farm !== last) { last = farm; phone.postMessage({ farm }); } } catch (e) {} };
          // on the window: the game's own listener on the document has saved by then
          window.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
          window.addEventListener('pagehide', keep);
          setInterval(keep, 60000);
        })();
        """
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let ms = body["tap"] as? Double, ms > 0 {
            (ms < 10 ? light : ms < 25 ? medium : heavy).impactOccurred()
        }
        // a damaged farm never replaces the good copy
        if let farm = body["farm"] as? String, Phone.isFarm(farm), let file {
            try? Data(farm.utf8).write(to: file, options: .atomic)
        }
    }

    static func isFarm(_ text: String) -> Bool {
        let farm = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any]
        return farm?["v"] is NSNumber && farm?["level"] is NSNumber && farm?["plots"] is [Any]
    }
}
