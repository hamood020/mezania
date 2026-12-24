import Foundation

/// حفظ البيانات في ملف واحد داخل التطبيق.
/// الواجهة والاختصار يكتبان الملف نفسه، فيُرفض أي حفظ مبني على نسخة قديمة (رقم rev).
final class Store {
    static let shared = Store()

    enum SaveResult {
        case ok
        case conflict(String?)
    }

    struct IngestOutcome {
        var message: String
        var changed: Bool
    }

    private let queue = DispatchQueue(label: "om.mezania.store")

    private var url: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent("state.json")
    }

    func load() -> String? {
        queue.sync { readDisk() }
    }

    func save(_ json: String, rev: Int) -> SaveResult {
        let result: SaveResult = queue.sync {
            let disk = readDisk()
            let diskRev = disk.flatMap(Store.rev(of:)) ?? 0
            guard rev == diskRev + 1 else { return .conflict(disk) }
            writeDisk(json)
            return .ok
        }
        if case .ok = result { ICloudSync.shared.push(json) }
        return result
    }

    /// يبدأ مزامنة iCloud. يُستدعى مرة عند الإقلاع.
    func startSync() {
        ICloudSync.shared.start { [weak self] remote in
            self?.adoptRemote(remote)
        }
    }

    /// نسخة وصلت من جهاز آخر عبر iCloud: تُتبنّى فقط إن كان rev أحدث من المحلي.
    /// آخِر-من-يكتب-يفوز عبر rev، فلا تُفقد التعديلات الأحدث على هذا الجهاز.
    private func adoptRemote(_ remote: String) {
        var adopted: String?
        queue.sync {
            let remoteRev = Store.rev(of: remote) ?? 0
            let diskRev = readDisk().flatMap(Store.rev(of:)) ?? 0
            guard remoteRev > diskRev else { return }
            writeDisk(remote)
            adopted = remote
        }
        guard let adopted else { return }
        Notifier.replacePlan(Engine.shared.plan(stateJson: adopted))
        Task { @MainActor in WebBridge.shared.sendEvent("stateChanged", adopted) }
    }

    /// رسالة بنك وصلت عبر الاختصار: تُقرأ وتُحفظ وتُنبَّه دون فتح التطبيق
    func ingest(text: String, sender: String?) -> IngestOutcome {
        var outcome = IngestOutcome(message: Lang.t("تعذرت قراءة الرسالة", "Couldn't read the message"), changed: false)
        var notifications: [[String: Any]] = []
        var plan: [[String: Any]] = []
        var newState: String?

        queue.sync {
            let disk = readDisk()
            guard let r = Engine.shared.processSms(stateJson: disk, text: text, sender: sender, receivedAt: Date()) else { return }
            outcome.message = r["message"] as? String ?? outcome.message
            notifications = r["notifications"] as? [[String: Any]] ?? []
            plan = r["plan"] as? [[String: Any]] ?? []
            if r["changed"] as? Bool == true,
               let state = r["state"],
               let data = try? JSONSerialization.data(withJSONObject: state),
               let json = String(data: data, encoding: .utf8) {
                writeDisk(json)
                newState = json
                outcome.changed = true
            }
        }

        if let newState { ICloudSync.shared.push(newState) }

        notifications.forEach { Notifier.post($0) }
        if outcome.changed { Notifier.replacePlan(plan) }
        if let newState {
            Task { @MainActor in WebBridge.shared.sendEvent("stateChanged", newState) }
        }
        return outcome
    }

    /// إضافة سريعة بلغة طبيعية من Siri، دون فتح التطبيق. المنطق نفسه في core.js.
    func quickAdd(text: String) -> IngestOutcome {
        var outcome = IngestOutcome(message: Lang.t("اكتب المبلغ مع الوصف", "Type an amount with a name"), changed: false)
        var notifications: [[String: Any]] = []
        var plan: [[String: Any]] = []
        var newState: String?

        queue.sync {
            let disk = readDisk()
            guard let r = Engine.shared.quickAdd(stateJson: disk, text: text) else { return }
            outcome.message = r["message"] as? String ?? outcome.message
            notifications = r["notifications"] as? [[String: Any]] ?? []
            plan = r["plan"] as? [[String: Any]] ?? []
            if r["changed"] as? Bool == true,
               let state = r["state"],
               let data = try? JSONSerialization.data(withJSONObject: state),
               let json = String(data: data, encoding: .utf8) {
                writeDisk(json)
                newState = json
                outcome.changed = true
            }
        }

        if let newState { ICloudSync.shared.push(newState) }
        notifications.forEach { Notifier.post($0) }
        if outcome.changed { Notifier.replacePlan(plan) }
        if let newState {
            Task { @MainActor in WebBridge.shared.sendEvent("stateChanged", newState) }
        }
        return outcome
    }

    // MARK: - الملف

    private func readDisk() -> String? {
        try? String(contentsOf: url, encoding: .utf8)
    }

    private func writeDisk(_ json: String) {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            // متاح بعد أول فتح للقفل، حتى يعمل الاختصار والهاتف مقفل
            try Data(json.utf8).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            NSLog("Mezania: save failed %@", error.localizedDescription)
        }
    }

    static func rev(of json: String) -> Int? {
        guard let data = json.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return (obj["rev"] as? NSNumber)?.intValue
    }
}
