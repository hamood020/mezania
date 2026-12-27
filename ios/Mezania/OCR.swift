import UIKit
import Vision
import PDFKit

/// قراءة النص من صورة أو من الصفحة الأولى من PDF، على الجهاز.
enum OCR {
    static func text(from image: CGImage) async -> String {
        await Task.detached(priority: .userInitiated) { recognize(image) }.value
    }

    static func text(fromPDF url: URL) async -> String {
        guard let doc = PDFDocument(url: url), let page = doc.page(at: 0) else { return "" }
        // ملف PDF نصي: لا حاجة للقراءة البصرية
        if let s = page.string, s.trimmingCharacters(in: .whitespacesAndNewlines).count > 20 { return s }
        let bounds = page.bounds(for: .mediaBox)
        let scale: CGFloat = 2.5
        let image = page.thumbnail(of: CGSize(width: bounds.width * scale, height: bounds.height * scale), for: .mediaBox)
        guard let cg = image.cgImage else { return "" }
        return await text(from: cg)
    }

    /// كشف حساب: نص كل الصفحات (حتى 40 صفحة). يُعتمد نص PDF إن كانت أسطره فيها تاريخ ومبلغ معا،
    /// وإلا تُقرأ الصفحات بصريا فتخرج كل حركة في سطر واحد.
    static func statementText(fromPDF url: URL) async -> String {
        guard let doc = PDFDocument(url: url) else { return "" }
        let count = min(doc.pageCount, 40)
        var plain: [String] = []
        for i in 0..<count { plain.append(doc.page(at: i)?.string ?? "") }
        let joined = plain.joined(separator: "\n")
        if rowLikeLines(joined) >= 3 { return joined }
        var out: [String] = []
        for i in 0..<count {
            guard let page = doc.page(at: i) else { continue }
            let bounds = page.bounds(for: .mediaBox)
            let image = page.thumbnail(of: CGSize(width: bounds.width * 2.5, height: bounds.height * 2.5), for: .mediaBox)
            if let cg = image.cgImage { out.append(await text(from: cg)) }
        }
        let ocr = out.joined(separator: "\n")
        return rowLikeLines(ocr) >= rowLikeLines(joined) ? ocr : joined
    }

    /// عدد الأسطر التي فيها تاريخ ومبلغ بخانات عشرية
    static func rowLikeLines(_ text: String) -> Int {
        let date = try? NSRegularExpression(pattern: "\\d{1,4}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{1,2}[ -][A-Za-z]{3}[ -]\\d{2,4}")
        let money = try? NSRegularExpression(pattern: "\\d[.,]\\d{2,3}\\b")
        return text.split(separator: "\n").reduce(0) { n, line in
            let s = String(line), r = NSRange(s.startIndex..., in: s)
            return n + ((date?.firstMatch(in: s, range: r) != nil && money?.firstMatch(in: s, range: r) != nil) ? 1 : 0)
        }
    }

    static func recognize(_ image: CGImage) -> String {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        var languages = ["en-US"]
        if let supported = try? request.supportedRecognitionLanguages(),
           let ar = supported.first(where: { $0.hasPrefix("ar") }) {
            languages.append(ar)
        }
        request.recognitionLanguages = languages
        do {
            try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
        } catch {
            return ""
        }
        let observations = request.results ?? []
        // إحداثيات Vision من الأسفل إلى الأعلى
        let pieces = observations.compactMap { obs -> (y: CGFloat, x: CGFloat, text: String)? in
            guard let s = obs.topCandidates(1).first?.string else { return nil }
            return (obs.boundingBox.midY, obs.boundingBox.minX, s)
        }
        return joinRows(pieces, tolerance: 0.012, topDown: false)
    }

    /// يجمع القطع المتجاورة أفقيا في سطر واحد، مثل «TOTAL» و«9.450»
    static func joinRows(_ pieces: [(y: CGFloat, x: CGFloat, text: String)], tolerance: CGFloat, topDown: Bool) -> String {
        let sorted = pieces.sorted { topDown ? $0.y < $1.y : $0.y > $1.y }
        var rows: [[(y: CGFloat, x: CGFloat, text: String)]] = []
        for p in sorted {
            if let last = rows.last?.first, abs(last.y - p.y) <= tolerance {
                rows[rows.count - 1].append(p)
            } else {
                rows.append([p])
            }
        }
        return rows.map { row in row.sorted { $0.x < $1.x }.map(\.text).joined(separator: " ") }.joined(separator: "\n")
    }
}
