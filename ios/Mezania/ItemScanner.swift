import UIKit
import VisionKit

/// ماسح العربة: يقرأ الباركود وسعر الرف معا. يعيد { barcode, price } عند ضغط «إضافة»،
/// أو تلقائيا بعد ثبات الباركود والسعر في ثلاث قراءات متتالية.
@MainActor
final class ItemScanner: NSObject, DataScannerViewControllerDelegate {
    private static var current: ItemScanner?

    private var continuation: CheckedContinuation<[String: Any]?, Never>?
    private let scanner: DataScannerViewController
    private let label = UILabel()
    private var barcode: String?
    private var price: Double?
    private var lastKey = ""
    private var stableCount = 0
    private var finished = false

    static func run(from presenter: UIViewController) async throws -> [String: Any]? {
        guard DataScannerViewController.isSupported, DataScannerViewController.isAvailable else {
            throw ScanError.unavailable
        }
        let s = ItemScanner()
        current = s
        return await withCheckedContinuation { c in
            s.continuation = c
            s.scanner.modalPresentationStyle = .fullScreen
            presenter.present(s.scanner, animated: true) { [weak s] in try? s?.scanner.startScanning() }
        }
    }

    private override init() {
        scanner = DataScannerViewController(
            recognizedDataTypes: [
                .barcode(symbologies: [.ean13, .ean8, .upce, .code128, .code39, .itf14, .qr]),
                .text(languages: ["en-US"])
            ],
            qualityLevel: .balanced,
            recognizesMultipleItems: true,
            isHighFrameRateTrackingEnabled: false,
            isHighlightingEnabled: true
        )
        super.init()
        scanner.delegate = self
        buildOverlay()
    }

    private func buildOverlay() {
        let panel = UIView()
        panel.backgroundColor = UIColor.black.withAlphaComponent(0.65)
        panel.layer.cornerRadius = 18
        panel.translatesAutoresizingMaskIntoConstraints = false

        label.text = Lang.t("وجّه الكاميرا إلى الباركود وسعر الرف معا", "Point the camera at the barcode and the shelf price")
        label.textColor = .white
        label.font = .systemFont(ofSize: 17, weight: .semibold)
        label.textAlignment = .center
        label.numberOfLines = 3

        let gold = UIColor(red: 0.95, green: 0.78, blue: 0.47, alpha: 1)
        let cancel = UIButton(type: .system)
        cancel.setTitle(Lang.t("إلغاء", "Cancel"), for: .normal)
        cancel.tintColor = .white
        cancel.addAction(UIAction { [weak self] _ in self?.finish(nil) }, for: .touchUpInside)

        let use = UIButton(type: .system)
        use.setTitle(Lang.t("إضافة", "Add"), for: .normal)
        use.tintColor = gold
        use.titleLabel?.font = .systemFont(ofSize: 17, weight: .bold)
        use.addAction(UIAction { [weak self] _ in self?.finish(self?.reading()) }, for: .touchUpInside)

        let buttons = UIStackView(arrangedSubviews: [cancel, use])
        buttons.distribution = .equalSpacing
        let stack = UIStackView(arrangedSubviews: [label, buttons])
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

    private func reading() -> [String: Any] {
        var r: [String: Any] = [:]
        if let barcode { r["barcode"] = barcode }
        if let price { r["price"] = price }
        return r
    }

    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) { read(allItems) }
    func dataScanner(_ dataScanner: DataScannerViewController, didUpdate updatedItems: [RecognizedItem], allItems: [RecognizedItem]) { read(allItems) }
    func dataScanner(_ dataScanner: DataScannerViewController, didRemove removedItems: [RecognizedItem], allItems: [RecognizedItem]) { read(allItems) }
    func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) { finish(nil) }

    private func read(_ items: [RecognizedItem]) {
        guard !finished else { return }
        var pieces: [[String: Any]] = []
        for item in items {
            switch item {
            case .barcode(let b):
                if let v = b.payloadStringValue, !v.isEmpty { barcode = v }
            case .text(let t):
                let h = abs(t.bounds.bottomLeft.y - t.bounds.topLeft.y)
                pieces.append(["text": t.transcript, "h": Double(h)])
            @unknown default:
                break
            }
        }
        if let p = Engine.shared.shelfPrice(pieces) { price = p }

        var parts: [String] = []
        parts.append(barcode != nil ? "✓ " + Lang.t("الباركود", "Barcode") : Lang.t("ابحث عن الباركود…", "Looking for barcode…"))
        if let price { parts.append(Lang.t("السعر ", "Price ") + String(format: "%.3f", price)) }
        label.text = parts.joined(separator: "  ·  ")

        let key = (barcode ?? "") + "|" + (price.map { String(format: "%.3f", $0) } ?? "")
        if barcode != nil, price != nil, key == lastKey { stableCount += 1 } else { stableCount = 0 }
        lastKey = key
        if stableCount >= 3 {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            finish(reading())
        }
    }

    private func finish(_ result: [String: Any]?) {
        guard !finished else { return }
        finished = true
        scanner.stopScanning()
        scanner.dismiss(animated: true)
        continuation?.resume(returning: result)
        continuation = nil
        ItemScanner.current = nil
    }
}
