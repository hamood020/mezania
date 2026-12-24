import UIKit

/// حفظ صور الإيصالات المرفقة بالحركات داخل التطبيق (Application Support/receipts).
/// الصورة ملف JPEG باسم معرّف الحركة؛ تُحمى بتشفير الملفات حتى يعمل الوصول والهاتف مقفل
/// بعد أول فتح. الصور لا تُرفع إلى iCloud (قد تكون كبيرة ومخزن القيم-المفاتيح صغير)،
/// فتبقى على الجهاز؛ الحالة تحمل اسم الملف فقط (txn.receipt).
enum ReceiptStore {
    private static var dir: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let d = base.appendingPathComponent("receipts", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }

    /// يحفظ صورة مضغوطة ويعيد اسم الملف (يُخزَّن في txn.receipt).
    static func save(_ image: UIImage, id: String) -> String? {
        let scaled = downscale(image, maxDimension: 1600)
        guard let data = scaled.jpegData(compressionQuality: 0.7) else { return nil }
        let name = sanitize(id) + ".jpg"
        do {
            try data.write(to: dir.appendingPathComponent(name), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            return name
        } catch {
            NSLog("Mezania: receipt save failed %@", error.localizedDescription)
            return nil
        }
    }

    /// يعيد الصورة كـ data URL لعرضها في الصفحة (<img src=...>).
    static func dataURL(_ name: String) -> String? {
        let url = dir.appendingPathComponent(sanitize(name))
        guard let data = try? Data(contentsOf: url) else { return nil }
        return "data:image/jpeg;base64," + data.base64EncodedString()
    }

    static func delete(_ name: String) {
        try? FileManager.default.removeItem(at: dir.appendingPathComponent(sanitize(name)))
    }

    // يمنع الخروج من المجلد عبر الاسم
    private static func sanitize(_ s: String) -> String {
        return s.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "..", with: "_")
    }

    private static func downscale(_ image: UIImage, maxDimension: CGFloat) -> UIImage {
        let w = image.size.width, h = image.size.height
        let m = max(w, h)
        guard m > maxDimension else { return image }
        let scale = maxDimension / m
        let size = CGSize(width: w * scale, height: h * scale)
        let r = UIGraphicsImageRenderer(size: size)
        return r.image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
    }
}
