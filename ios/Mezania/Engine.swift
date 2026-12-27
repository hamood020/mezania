import Foundation
import JavaScriptCore

/// يشغّل web/core.js نفسه الذي تستعمله الواجهة والاختبارات، داخل JavaScriptCore.
/// يُستعمل من الاختصار (دون واجهة) ومن الكاميرا والتحديث في الخلفية.
final class Engine {
    static let shared = Engine()

    private let context: JSContext
    private let lock = NSLock()

    private init() {
        context = JSContext()!
        context.exceptionHandler = { _, exception in
            NSLog("Mezania JS error: %@", exception?.toString() ?? "unknown")
        }
        if let url = Bundle.main.url(forResource: "core", withExtension: "js", subdirectory: "web"),
           let source = try? String(contentsOf: url, encoding: .utf8) {
            context.evaluateScript(source, withSourceURL: url)
        } else {
            NSLog("Mezania: web/core.js missing from bundle")
        }
        context.evaluateScript("var __stab = Core.makeStabilizer(3);")
    }

    private func invoke(_ name: String, _ args: [Any]) -> JSValue? {
        lock.lock()
        defer { lock.unlock() }
        guard let core = context.objectForKeyedSubscript("Core"), !core.isUndefined else { return nil }
        return core.invokeMethod(name, withArguments: args)
    }

    private func object(_ json: String?) -> Any? {
        guard let data = json?.data(using: .utf8) else { return nil }
        return try? JSONSerialization.jsonObject(with: data)
    }

    static func isoString(_ date: Date) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: date)
    }

    /// يمرر رسالة البنك للمحرك، ويعيد الحالة الجديدة والتنبيهات والجدول.
    func processSms(stateJson: String?, text: String, sender: String?, receivedAt: Date) -> [String: Any]? {
        var input: [String: Any] = ["text": text, "receivedAt": Engine.isoString(receivedAt)]
        if let sender { input["sender"] = sender }
        guard let inputData = try? JSONSerialization.data(withJSONObject: input),
              let inputJson = String(data: inputData, encoding: .utf8) else { return nil }
        let r = invoke("processSms", [stateJson ?? NSNull(), inputJson, Engine.isoString(Date())])
        return object(r?.toString()) as? [String: Any]
    }

    /// إضافة سريعة بلغة طبيعية (Siri/الحقل السريع): «قهوة 1.5».
    func quickAdd(stateJson: String?, text: String) -> [String: Any]? {
        let r = invoke("quickAddJSON", [stateJson ?? NSNull(), text, Engine.isoString(Date())])
        return object(r?.toString()) as? [String: Any]
    }

    func plan(stateJson: String) -> [[String: Any]] {
        let r = invoke("planJSON", [stateJson, Engine.isoString(Date())])
        return object(r?.toString()) as? [[String: Any]] ?? []
    }

    func parseReceipt(_ text: String, base: String) -> [String: Any] {
        let r = invoke("receiptJSON", [text, base])
        return object(r?.toString()) as? [String: Any] ?? [:]
    }

    // سعر الرف في ماسح العربة: [{text, h}] → رقم أو nil
    func shelfPrice(_ pieces: [[String: Any]]) -> Double? {
        guard !pieces.isEmpty else { return nil }
        let r = invoke("shelfPrice", [pieces])
        guard let r, r.isNumber else { return nil }
        return r.toDouble()
    }

    // تثبيت الإجمالي في الكاميرا الحية: ثلاث قراءات متتالية متطابقة
    func resetStabilizer() {
        lock.lock(); defer { lock.unlock() }
        context.evaluateScript("__stab = Core.makeStabilizer(3);")
    }

    /// يعيد الإجمالي حين يثبت، ونسبة الثبات من 0 إلى 1
    func pushStable(_ value: Double?) -> (stable: Double?, progress: Double) {
        lock.lock(); defer { lock.unlock() }
        guard let stab = context.objectForKeyedSubscript("__stab") else { return (nil, 0) }
        let r = stab.invokeMethod("push", withArguments: [value.map { NSNumber(value: $0) } ?? NSNull()])
        let progress = stab.invokeMethod("progress", withArguments: [])?.toDouble() ?? 0
        if let r, r.isNumber { return (r.toDouble(), progress) }
        return (nil, progress)
    }
}
