import Foundation

/// مزامنة الحالة عبر iCloud باستخدام مخزن القيم-المفاتيح (NSUbiquitousKeyValueStore).
///
/// الحالة ملف JSON واحد صغير، فتُرفع كاملة تحت مفتاح واحد. يناسب هذا مخزنَ القيم-المفاتيح
/// لأنه مجاني وفوري ويعمل دون نمذجة سجلات كما في CloudKit الكامل. حدوده: ~1 ميغابايت
/// للمفتاح الواحد و~1 ميغابايت للمخزن كله، وهو كافٍ لميزانية شخصية (آلاف الحركات).
///
/// حسم التعارض مملوك لـ Store عبر رقم `rev`: تُتبنّى النسخة البعيدة فقط إن كان rev أحدث،
/// وهو آخِر-من-يكتب-يفوز بين أجهزة المستخدم نفسه. لا يلمس هذا الملف المحرك ولا الواجهة.
///
/// التفعيل يتطلب من حساب مطوّر Apple:
///   • تمكين قدرة iCloud → Key-value storage في Xcode (Signing & Capabilities).
///   • الصلاحية `com.apple.developer.ubiquity-kvstore-identifier`
///     بقيمة `$(TeamIdentifierPrefix)om.mezania.app` في ملف Mezania.entitlements.
/// بدون الصلاحية يبقى هذا الكائن صامتا ويعمل التطبيق محليا كما كان.
final class ICloudSync {
    static let shared = ICloudSync()

    private let store = NSUbiquitousKeyValueStore.default
    private let key = "mezania.state"
    private let maxBytes = 900_000          // احتياط تحت حد ~1MB
    private var onRemote: ((String) -> Void)?

    private init() {}

    /// يُستدعى مرة عند الإقلاع. يستمع للتغيّرات الخارجية ويتبنّى أي نسخة بعيدة أحدث فورا.
    /// `onRemote` يملك قرار التبنّي (مقارنة rev) في Store.
    func start(onRemote: @escaping (String) -> Void) {
        self.onRemote = onRemote
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(changedExternally(_:)),
            name: NSUbiquitousKeyValueStore.didChangeExternallyNotification,
            object: store)
        store.synchronize()
        applyRemote()               // تبنَّ أحدث نسخة سحابية عند الفتح إن وُجدت
    }

    /// تُرفع الحالة إلى iCloud بعد كل حفظ محلي ناجح. تتجاهل بصمت إن تجاوزت الحد.
    func push(_ json: String) {
        guard json.utf8.count <= maxBytes else {
            NSLog("Mezania: state %d bytes exceeds iCloud KV limit; local only", json.utf8.count)
            return
        }
        store.set(json, forKey: key)
        store.synchronize()
    }

    @objc private func changedExternally(_ note: Notification) {
        // تغيّر خارجي (جهاز آخر أو تعارض): اعرض النسخة البعيدة على Store ليقرر.
        applyRemote()
    }

    private func applyRemote() {
        guard let remote = store.string(forKey: key), let onRemote else { return }
        onRemote(remote)
    }
}
