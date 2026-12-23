import AppIntents

/// الإجراء الذي تستدعيه أتمتة «الرسالة» في تطبيق الاختصارات عند وصول رسالة البنك.
struct AddBankMessageIntent: AppIntent {
    static var title: LocalizedStringResource = "إضافة رسالة بنك"
    static var description = IntentDescription("يقرأ رسالة البنك ويضيف الخصم أو الإيداع إلى ميزانيتي، دون فتح التطبيق.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "الرسالة", description: "نص رسالة البنك. اختر «محتوى» من «إدخال الاختصار».")
    var message: String

    @Parameter(title: "المرسل", description: "اختياري. تُتجاهل الرسائل الواردة من أرقام هواتف كاملة.")
    var sender: String?

    static var parameterSummary: some ParameterSummary {
        Summary("أضف \(\.$message) إلى ميزانيتي") {
            \.$sender
        }
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let outcome = Store.shared.ingest(text: message, sender: sender)
        return .result(dialog: "\(outcome.message)")
    }
}

struct MezaniaShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AddBankMessageIntent(),
            phrases: ["أضف رسالة بنك إلى \(.applicationName)"],
            shortTitle: "رسالة بنك",
            systemImageName: "banknote"
        )
    }
}
