import UIKit
import Vision
import VisionKit

/// ماسح العربة: الكاميرا تبحث عن الباركود فقط (أسرع وأدق)، وحين يُلتقط تُؤخذ صورة واحدة
/// يُقرأ منها سعر الرف. يعيد { barcode, price? }، أو nil عند الإغلاق.
@MainActor
final class ItemScanner: NSObject, DataScannerViewControllerDelegate {
    private static var current: ItemScanner?

    private var continuation: CheckedContinuation<[String: Any]?, Never>?
    private let scanner: DataScannerViewController
    private let host = ScannerHost()
    private let label = UILabel()
    private var barcode: String?
    private var finished = false
    private var reading = false

    static func run(from presenter: UIViewController) async throws -> [String: Any]? {
        guard DataScannerViewController.isSupported, DataScannerViewController.isAvailable else {
            throw ScanError.unavailable
        }
        let s = ItemScanner()
        current = s
        return await withCheckedContinuation { c in
            s.continuation = c
            s.host.modalPresentationStyle = .fullScreen
            presenter.present(s.host, animated: true) { [weak s] in try? s?.scanner.startScanning() }
        }
    }

    private override init() {
        scanner = DataScannerViewController(
            recognizedDataTypes: [.barcode(symbologies: [.ean13, .ean8, .upce, .code128, .code39, .itf14, .qr, .dataMatrix])],
            qualityLevel: .accurate,
            recognizesMultipleItems: false,
            isHighFrameRateTrackingEnabled: true,
            isPinchToZoomEnabled: true,
            isGuidanceEnabled: false,
            isHighlightingEnabled: true
        )
        super.init()
        scanner.delegate = self
        host.embed(scanner)
        buildOverlay()
    }

    /// الأزرار فوق شاشة الكاميرا في عرض مستقل يستقبل اللمس (overlayContainerView لا يستقبله دائما)
    private func buildOverlay() {
        let v = host.view!
        let close = UIButton(type: .system)
        close.setImage(UIImage(systemName: "xmark.circle.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 30)), for: .normal)
        close.tintColor = .white
        close.accessibilityLabel = Lang.t("إغلاق", "Close")
        close.addAction(UIAction { [weak self] _ in self?.finish(nil) }, for: .touchUpInside)
        close.translatesAutoresizingMaskIntoConstraints = false
        v.addSubview(close)

        let panel = UIView()
        panel.backgroundColor = UIColor.black.withAlphaComponent(0.65)
        panel.layer.cornerRadius = 18
        panel.translatesAutoresizingMaskIntoConstraints = false

        label.text = Lang.t("قرّب الكاميرا من الباركود، وخلّ سعر الرف ظاهرا معه إن أمكن", "Bring the camera close to the barcode, with the shelf price in view if you can")
        label.textColor = .white
        label.font = .systemFont(ofSize: 16, weight: .semibold)
        label.textAlignment = .center
        label.numberOfLines = 3

        let cancel = UIButton(type: .system)
        cancel.setTitle(Lang.t("إلغاء", "Cancel"), for: .normal)
        cancel.tintColor = .white
        cancel.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        cancel.addAction(UIAction { [weak self] _ in self?.finish(nil) }, for: .touchUpInside)

        let manual = UIButton(type: .system)
        manual.setTitle(Lang.t("إدخال يدوي", "Enter manually"), for: .normal)
        manual.tintColor = UIColor(red: 0.95, green: 0.78, blue: 0.47, alpha: 1)
        manual.titleLabel?.font = .systemFont(ofSize: 17, weight: .bold)
        manual.addAction(UIAction { [weak self] _ in self?.finish(self?.barcode.map { ["barcode": $0] } ?? [:]) }, for: .touchUpInside)

        let buttons = UIStackView(arrangedSubviews: [cancel, manual])
        buttons.distribution = .equalSpacing
        let stack = UIStackView(arrangedSubviews: [label, buttons])
        stack.axis = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        panel.addSubview(stack)
        v.addSubview(panel)

        NSLayoutConstraint.activate([
            close.topAnchor.constraint(equalTo: v.safeAreaLayoutGuide.topAnchor, constant: 12),
            close.trailingAnchor.constraint(equalTo: v.safeAreaLayoutGuide.trailingAnchor, constant: -16),
            close.widthAnchor.constraint(equalToConstant: 44),
            close.heightAnchor.constraint(equalToConstant: 44),
            panel.leadingAnchor.constraint(equalTo: v.leadingAnchor, constant: 16),
            panel.trailingAnchor.constraint(equalTo: v.trailingAnchor, constant: -16),
            panel.bottomAnchor.constraint(equalTo: v.safeAreaLayoutGuide.bottomAnchor, constant: -16),
            stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -16),
            stack.topAnchor.constraint(equalTo: panel.topAnchor, constant: 16),
            stack.bottomAnchor.constraint(equalTo: panel.bottomAnchor, constant: -12)
        ])
        // السحب للأسفل يغلق أيضا
        let swipe = UISwipeGestureRecognizer(target: self, action: #selector(swiped))
        swipe.direction = .down
        v.addGestureRecognizer(swipe)
    }

    @objc private func swiped() { finish(nil) }

    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) { take(addedItems) }
    func dataScanner(_ dataScanner: DataScannerViewController, didTapOn item: RecognizedItem) { take([item]) }
    func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) { finish(nil) }

    private func take(_ items: [RecognizedItem]) {
        guard !finished, !reading else { return }
        for item in items {
            if case .barcode(let b) = item, let v = b.payloadStringValue, !v.isEmpty {
                barcode = v
                reading = true
                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                label.text = "✓ " + Lang.t("الباركود", "Barcode") + "  ·  " + Lang.t("أقرأ السعر…", "Reading price…")
                Task { await self.readPrice() }
                return
            }
        }
    }

    /// صورة واحدة بعد التقاط الباركود، يُبحث فيها عن سعر الرف (بحد أقصى ثانيتين)
    private func readPrice() async {
        var price: Double?
        if let photo = try? await scanner.capturePhoto(), let cg = photo.cgImage {
            let o = ItemScanner.cgOrientation(photo.imageOrientation)
            let pieces = await Task.detached(priority: .userInitiated) { ItemScanner.textPieces(cg, o) }.value
            price = Engine.shared.shelfPrice(pieces)
        }
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        var r: [String: Any] = [:]
        if let barcode { r["barcode"] = barcode }
        if let price { r["price"] = price }
        finish(r)
    }

    nonisolated static func cgOrientation(_ o: UIImage.Orientation) -> CGImagePropertyOrientation {
        switch o {
        case .up: return .up
        case .down: return .down
        case .left: return .left
        case .right: return .right
        case .upMirrored: return .upMirrored
        case .downMirrored: return .downMirrored
        case .leftMirrored: return .leftMirrored
        case .rightMirrored: return .rightMirrored
        @unknown default: return .up
        }
    }

    nonisolated static func textPieces(_ image: CGImage, _ orientation: CGImagePropertyOrientation) -> [[String: Any]] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .fast
        request.usesLanguageCorrection = false
        request.recognitionLanguages = ["en-US"]
        do { try VNImageRequestHandler(cgImage: image, orientation: orientation, options: [:]).perform([request]) } catch { return [] }
        return (request.results ?? []).compactMap { obs in
            guard let s = obs.topCandidates(1).first?.string else { return nil }
            return ["text": s, "h": Double(obs.boundingBox.height)]
        }
    }

    private func finish(_ result: [String: Any]?) {
        guard !finished else { return }
        finished = true
        scanner.stopScanning()
        host.dismiss(animated: true)
        continuation?.resume(returning: result)
        continuation = nil
        ItemScanner.current = nil
    }
}

/// حاوية تضع شاشة الكاميرا تحت الأزرار
final class ScannerHost: UIViewController {
    override func viewDidLoad() { super.viewDidLoad(); view.backgroundColor = .black }
    func embed(_ child: UIViewController) {
        addChild(child)
        child.view.frame = view.bounds
        child.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.insertSubview(child.view, at: 0)
        child.didMove(toParent: self)
    }
}
