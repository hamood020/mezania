import UIKit
import WebKit
import UniformTypeIdentifiers

/// الجسر بين الصفحات وiOS. الصفحة تستدعي:
///   window.webkit.messageHandlers.bridge.postMessage({ method, args })
/// فتعود النتيجة وعدًا (Promise). وiOS يخبر الصفحة بالأحداث عبر window.onNativeEvent(name, data).
@MainActor
final class WebBridge: NSObject, WKScriptMessageHandlerWithReply {
    static let shared = WebBridge()

    weak var webView: WKWebView?
    weak var presenter: UIViewController?

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        let body = message.body as? [String: Any] ?? [:]
        let method = body["method"] as? String ?? ""
        let args = body["args"]
        let dict = args as? [String: Any] ?? [:]
        let base = dict["base"] as? String ?? "OMR"

        switch method {
        case "loadState":
            return (orNull(Store.shared.load()), nil)

        case "saveState":
            guard let json = dict["json"] as? String, let rev = (dict["rev"] as? NSNumber)?.intValue else {
                return (nil, "bad args")
            }
            switch Store.shared.save(json, rev: rev) {
            case .ok:
                return (["ok": true], nil)
            case .conflict(let disk):
                return (["ok": false, "json": orNull(disk)], nil)
            }

        case "schedule":
            Notifier.replacePlan(args as? [[String: Any]] ?? [])
            return (true, nil)

        case "notify":
            Notifier.post(dict)
            return (true, nil)

        case "requestNotifications":
            return (await Notifier.requestAuth(), nil)

        case "scanLive":
            guard let presenter else { return (NSNull(), nil) }
            do {
                return (orNull(try await LiveScanner.run(from: presenter, base: base)), nil)
            } catch {
                return (nil, error.localizedDescription)
            }

        case "pickPhoto":
            guard let presenter, let image = await Pickers.pickImage(from: presenter),
                  let cg = image.cgImage else { return (NSNull(), nil) }
            let text = await OCR.text(from: cg)
            return (Engine.shared.parseReceipt(text, base: base), nil)

        case "pickPDF":
            guard let presenter, let url = await Pickers.pickDocument(from: presenter, types: [.pdf]) else { return (NSNull(), nil) }
            let text = await OCR.text(fromPDF: url)
            return (Engine.shared.parseReceipt(text, base: base), nil)

        case "exportBackup":
            guard let presenter, let json = dict["json"] as? String else { return (false, nil) }
            let name = dict["name"] as? String ?? "mezania-backup.json"
            return (Pickers.share(text: json, fileName: name, from: presenter), nil)

        case "importBackup":
            guard let presenter, let url = await Pickers.pickDocument(from: presenter, types: [.json, .plainText]) else { return (NSNull(), nil) }
            return (orNull(try? String(contentsOf: url, encoding: .utf8)), nil)

        case "haptic":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            return (true, nil)

        case "setLanguage":
            Lang.set((args as? String) ?? ((args as? [Any])?.first as? String) ?? "ar")
            return (true, nil)

        case "openShortcuts":
            if let url = URL(string: "shortcuts://") { _ = await UIApplication.shared.open(url) }
            return (true, nil)

        default:
            return (nil, "unknown method \(method)")
        }
    }

    private func orNull(_ value: Any?) -> Any { value ?? NSNull() }

    func sendEvent(_ name: String, _ data: String?) {
        guard let webView else { return }
        let js = "window.onNativeEvent && window.onNativeEvent(\(Self.jsString(name)), \(data.map(Self.jsString) ?? "null"))"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    static func jsString(_ s: String) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: [s]),
              let arr = String(data: data, encoding: .utf8) else { return "\"\"" }
        return String(arr.dropFirst().dropLast())
    }
}
