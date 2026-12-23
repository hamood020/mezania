import UIKit
import VisionKit

enum ScanError: LocalizedError {
    case unavailable
    var errorDescription: String? { Lang.t("الكاميرا الحية غير متاحة على هذا الجهاز. ارفع صورة الفاتورة بدلا منها.", "Live camera isn't available on this device. Upload a photo of the receipt instead.") }
}

/// الكاميرا الحية: تقرأ النص باستمرار، وتعتمد الإجمالي بعد ثباته في ثلاث قراءات متتالية.
@MainActor
final class LiveScanner: NSObject, DataScannerViewControllerDelegate {
    private static var current: LiveScanner?

    private var continuation: CheckedContinuation<[String: Any]?, Never>?
    private let base: String
    private let scanner: DataScannerViewController
    private let label = UILabel()
    private let progress = UIProgressView(progressViewStyle: .default)
    private var lastResult: [String: Any]?
    private var finished = false

    static func run(from presenter: UIViewController, base: String) async throws -> [String: Any]? {
        guard DataScannerViewController.isSupported, DataScannerViewController.isAvailable else {
            throw ScanError.unavailable
        }
        let s = LiveScanner(base: base)
        current = s
        return await withCheckedContinuation { c in
            s.continuation = c
            s.present(from: presenter)
        }
    }

    private init(base: String) {
        self.base = base
        var languages = ["en-US"]
        if let ar = DataScannerViewController.supportedTextRecognitionLanguages.first(where: { $0.hasPrefix("ar") }) {
            languages.append(ar)
        }
        scanner = DataScannerViewController(
            recognizedDataTypes: [.text(languages: languages)],
            qualityLevel: .accurate,
            recognizesMultipleItems: true,
            isHighFrameRateTrackingEnabled: false,
            isHighlightingEnabled: true
        )
        super.init()
        scanner.delegate = self
        Engine.shared.resetStabilizer()
        buildOverlay()
    }

    private func present(from presenter: UIViewController) {
        scanner.modalPresentationStyle = .fullScreen
        presenter.present(scanner, animated: true) { [weak self] in
            try? self?.scanner.startScanning()
        }
    }

    private func buildOverlay() {
        let panel = UIView()
        panel.backgroundColor = UIColor.black.withAlphaComponent(0.65)
        panel.layer.cornerRadius = 18
        panel.translatesAutoresizingMaskIntoConstraints = false

        label.text = Lang.t("وجّه الكاميرا إلى إجمالي الفاتورة", "Point the camera at the receipt total")
        label.textColor = .white
        label.font = .systemFont(ofSize: 17, weight: .semibold)
        label.textAlignment = .center
        label.numberOfLines = 2

        progress.progressTintColor = UIColor(red: 0.95, green: 0.78, blue: 0.47, alpha: 1)
        progress.trackTintColor = UIColor.white.withAlphaComponent(0.2)

        let cancel = UIButton(type: .system)
        cancel.setTitle(Lang.t("إلغاء", "Cancel"), for: .normal)
        cancel.tintColor = .white
        cancel.addAction(UIAction { [weak self] _ in self?.finish(nil) }, for: .touchUpInside)

        let use = UIButton(type: .system)
        use.setTitle(Lang.t("استخدم القراءة الحالية", "Use current reading"), for: .normal)
        use.tintColor = UIColor(red: 0.95, green: 0.78, blue: 0.47, alpha: 1)
        use.addAction(UIAction { [weak self] _ in self?.finish(self?.lastResult) }, for: .touchUpInside)

        let buttons = UIStackView(arrangedSubviews: [cancel, use])
        buttons.distribution = .equalSpacing
        let stack = UIStackView(arrangedSubviews: [label, progress, buttons])
        stack.axis = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        panel.addSubview(stack)

        let host = scanner.overlayContainerView
        host.addSubview(panel)
        NSLayoutConstraint.activate([
            panel.leadingAnchor.constraint(equalTo: host.leadingAnchor, constant: 16),
            panel.trailingAnchor.constraint(equalTo: host.trailingAnchor, constant: -16),
            panel.bottomAnchor.constraint(equalTo: host.safeAreaLayoutGuide.bottomAnchor, constant: -16),
            stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -16),
            stack.topAnchor.constraint(equalTo: panel.topAnchor, constant: 16),
            stack.bottomAnchor.constraint(equalTo: panel.bottomAnchor, constant: -12)
        ])
    }

    // MARK: - القراءة

    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
        read(allItems)
    }

    func dataScanner(_ dataScanner: DataScannerViewController, didUpdate updatedItems: [RecognizedItem], allItems: [RecognizedItem]) {
        read(allItems)
    }

    func dataScanner(_ dataScanner: DataScannerViewController, didRemove removedItems: [RecognizedItem], allItems: [RecognizedItem]) {
        read(allItems)
    }

    func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) {
        finish(nil)
    }

    private func read(_ items: [RecognizedItem]) {
        guard !finished else { return }
        var pieces: [(y: CGFloat, x: CGFloat, text: String)] = []
        for item in items {
            if case .text(let t) = item {
                pieces.append((t.bounds.topLeft.y, t.bounds.topLeft.x, t.transcript))
            }
        }
        let text = OCR.joinRows(pieces, tolerance: 14, topDown: true)
        let result = Engine.shared.parseReceipt(text, base: base)
        let total = (result["total"] as? NSNumber)?.doubleValue
        if total != nil { lastResult = result }
        let (stable, p) = Engine.shared.pushStable(total)
        progress.setProgress(Float(p), animated: true)
        if let total {
            label.text = Lang.t("الإجمالي: ", "Total: ") + String(format: "%.3f", total)
        }
        if stable != nil {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            finish(result)
        }
    }

    private func finish(_ result: [String: Any]?) {
        guard !finished else { return }
        finished = true
        scanner.stopScanning()
        scanner.dismiss(animated: true)
        continuation?.resume(returning: result)
        continuation = nil
        LiveScanner.current = nil
    }
}
