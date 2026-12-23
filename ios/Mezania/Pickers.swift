import UIKit
import PhotosUI
import UniformTypeIdentifiers

/// اختيار صورة أو ملف، ومشاركة ملف النسخة الاحتياطية.
@MainActor
final class Pickers: NSObject, PHPickerViewControllerDelegate, UIDocumentPickerDelegate {
    private static var current: Pickers?

    private var imageContinuation: CheckedContinuation<UIImage?, Never>?
    private var documentContinuation: CheckedContinuation<URL?, Never>?

    // MARK: - صورة (لا يحتاج إذن الصور)

    static func pickImage(from presenter: UIViewController) async -> UIImage? {
        let p = Pickers()
        current = p
        return await withCheckedContinuation { c in
            p.imageContinuation = c
            var config = PHPickerConfiguration()
            config.filter = .images
            config.selectionLimit = 1
            let picker = PHPickerViewController(configuration: config)
            picker.delegate = p
            presenter.present(picker, animated: true)
        }
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let provider = results.first?.itemProvider, provider.canLoadObject(ofClass: UIImage.self) else {
            finishImage(nil)
            return
        }
        provider.loadObject(ofClass: UIImage.self) { object, _ in
            let image = object as? UIImage
            Task { @MainActor in
                self.finishImage(image.map(Pickers.normalized))
            }
        }
    }

    private func finishImage(_ image: UIImage?) {
        imageContinuation?.resume(returning: image)
        imageContinuation = nil
        Pickers.current = nil
    }

    /// يرسم الصورة باتجاهها الصحيح، لأن cgImage يفقد معلومة الاتجاه
    static func normalized(_ image: UIImage) -> UIImage {
        if image.imageOrientation == .up { return image }
        let format = UIGraphicsImageRendererFormat()
        format.scale = image.scale
        return UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: image.size))
        }
    }

    // MARK: - ملف

    static func pickDocument(from presenter: UIViewController, types: [UTType]) async -> URL? {
        let p = Pickers()
        current = p
        return await withCheckedContinuation { c in
            p.documentContinuation = c
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true)
            picker.delegate = p
            presenter.present(picker, animated: true)
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finishDocument(urls.first)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finishDocument(nil)
    }

    private func finishDocument(_ url: URL?) {
        documentContinuation?.resume(returning: url)
        documentContinuation = nil
        Pickers.current = nil
    }

    // MARK: - مشاركة

    static func share(text: String, fileName: String, from presenter: UIViewController) -> Bool {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
        do {
            try Data(text.utf8).write(to: url, options: .atomic)
        } catch {
            return false
        }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        presenter.present(sheet, animated: true)
        return true
    }
}
