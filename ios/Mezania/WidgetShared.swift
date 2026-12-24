import Foundation
import WidgetKit

/// لقطة صغيرة تُشارك مع ودجت الشاشة الرئيسية عبر مجموعة التطبيقات (App Group).
/// الصفحة تحسب الأرقام (core.js) وترسلها عبر الجسر، فنكتبها هنا ونطلب تحديث الودجت.
/// لا نعيد الحساب في Swift ولا نشارك كامل الحالة — أرقام العرض فقط.
enum WidgetShared {
    static let suiteName = "group.om.mezania.app"
    static let key = "snapshot"

    static func write(_ dict: [String: Any]) {
        guard let defaults = UserDefaults(suiteName: suiteName) else { return }
        // أبقِ القيم بسيطة (أرقام ونصوص) لتخزينها بأمان
        var snap: [String: Any] = [:]
        for k in ["todaySpent", "dailyLimit", "todayLeft", "remaining", "budget", "spent"] {
            if let n = (dict[k] as? NSNumber)?.doubleValue { snap[k] = n }
        }
        snap["currency"] = (dict["currency"] as? String) ?? "OMR"
        snap["hideAmounts"] = (dict["hideAmounts"] as? Bool) ?? false
        snap["updatedAt"] = Date().timeIntervalSince1970
        defaults.set(snap, forKey: key)
        WidgetCenter.shared.reloadAllTimelines()
    }
}
