import Foundation
import UserNotifications

/// التنبيهات المحلية. الفورية تُرسل مباشرة، والمجدولة (plan-*) تُستبدل كلها في كل مرة.
enum Notifier {
    static func requestAuth() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    static func post(_ n: [String: Any]) {
        let content = UNMutableNotificationContent()
        content.title = n["title"] as? String ?? ""
        content.body = n["body"] as? String ?? ""
        content.sound = .default
        let id = n["id"] as? String ?? UUID().uuidString
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
    }

    static func replacePlan(_ items: [[String: Any]]) {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { pending in
            let old = pending.map(\.identifier).filter { $0.hasPrefix("plan-") }
            center.removePendingNotificationRequests(withIdentifiers: old)

            let iso = ISO8601DateFormatter()
            iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            let now = Date()
            for item in items {
                guard let id = item["id"] as? String,
                      let atString = item["at"] as? String,
                      let at = iso.date(from: atString), at > now else { continue }
                let content = UNMutableNotificationContent()
                content.title = item["title"] as? String ?? ""
                content.body = item["body"] as? String ?? ""
                content.sound = .default
                let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: at)
                let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
                center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
            }
        }
    }
}
