import WidgetKit
import SwiftUI

// ودجت الشاشة الرئيسية لميزانيتي: يعرض لقطة صغيرة يكتبها التطبيق في مجموعة التطبيقات.
// لا يحسب الودجت شيئا ولا يقرأ كامل الحالة؛ أرقام العرض فقط (todaySpent, remaining, …).

private let suiteName = "group.om.mezania.app"
private let snapshotKey = "snapshot"

struct Snap {
    var todaySpent = 0.0, dailyLimit = 0.0, todayLeft = 0.0, remaining = 0.0, budget = 0.0, spent = 0.0
    var currency = "OMR", hideAmounts = false

    static func load() -> Snap {
        var s = Snap()
        guard let d = UserDefaults(suiteName: suiteName)?.dictionary(forKey: snapshotKey) else { return s }
        func num(_ k: String) -> Double { (d[k] as? NSNumber)?.doubleValue ?? 0 }
        s.todaySpent = num("todaySpent"); s.dailyLimit = num("dailyLimit"); s.todayLeft = num("todayLeft")
        s.remaining = num("remaining"); s.budget = num("budget"); s.spent = num("spent")
        s.currency = (d["currency"] as? String) ?? "OMR"
        s.hideAmounts = (d["hideAmounts"] as? Bool) ?? false
        return s
    }
}

private func decimals(_ c: String) -> Int { ["OMR", "BHD", "KWD"].contains(c) ? 3 : 2 }
private func shortCur(_ c: String) -> String {
    ["OMR": "ر.ع", "AED": "د.إ", "SAR": "ر.س", "QAR": "ر.ق", "BHD": "د.ب", "KWD": "د.ك",
     "USD": "$", "EUR": "€", "GBP": "£", "INR": "₹"][c] ?? c
}
private func money(_ v: Double, _ c: String, _ hidden: Bool) -> String {
    if hidden { return "••• " + shortCur(c) }
    let f = NumberFormatter(); f.numberStyle = .decimal
    f.minimumFractionDigits = decimals(c); f.maximumFractionDigits = decimals(c)
    return (f.string(from: NSNumber(value: v)) ?? "0") + " " + shortCur(c)
}

struct Entry: TimelineEntry { let date: Date; let snap: Snap }

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), snap: Snap()) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: Date(), snap: Snap.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        // يُحدَّث فورا عند كتابة التطبيق (reloadAllTimelines)؛ ومرة كل ساعة احتياطا
        let entry = Entry(date: Date(), snap: Snap.load())
        let next = Calendar.current.date(byAdding: .hour, value: 1, to: Date()) ?? Date().addingTimeInterval(3600)
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

struct MezaniaWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    var body: some View {
        let s = entry.snap
        let hasBudget = s.budget > 0
        VStack(alignment: .trailing, spacing: 6) {
            HStack {
                Spacer()
                Text("ميزانيتي").font(.caption2).foregroundStyle(.secondary)
            }
            if hasBudget {
                label("المتبقي من الميزانية", money(s.remaining, s.currency, s.hideAmounts), big: true)
                if family != .systemSmall {
                    Divider()
                    HStack {
                        label("حد اليوم", money(max(0, s.todayLeft), s.currency, s.hideAmounts))
                        Spacer(minLength: 12)
                        label("صرف اليوم", money(s.todaySpent, s.currency, s.hideAmounts))
                    }
                }
            } else {
                label("صرف اليوم", money(s.todaySpent, s.currency, s.hideAmounts), big: true)
                if family != .systemSmall {
                    Text("حدد ميزانيتك ليظهر المتبقي").font(.caption2).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
        }
        .environment(\.layoutDirection, .rightToLeft)
        .containerBackground(for: .widget) { Color(.systemBackground) }
    }

    private func label(_ title: String, _ value: String, big: Bool = false) -> some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text(title).font(.caption2).foregroundStyle(.secondary)
            Text(value).font(big ? .title3.bold() : .subheadline.weight(.semibold))
                .minimumScaleFactor(0.6).lineLimit(1)
        }
    }
}

struct MezaniaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MezaniaWidget", provider: Provider()) { entry in
            MezaniaWidgetView(entry: entry)
        }
        .configurationDisplayName("ميزانيتي")
        .description("المتبقي من ميزانيتك وحد اليوم.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct MezaniaWidgetBundle: WidgetBundle {
    var body: some Widget { MezaniaWidget() }
}
