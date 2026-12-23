import Foundation

/// لغة الواجهة كما اختارها المستخدم في إعدادات التطبيق ("ar" أو "en").
enum Lang {
    static let key = "lang"
    static var isEnglish: Bool { UserDefaults.standard.string(forKey: key) == "en" }
    static func set(_ code: String) { UserDefaults.standard.set(code == "en" ? "en" : "ar", forKey: key) }
    static func t(_ ar: String, _ en: String) -> String { isEnglish ? en : ar }
}
