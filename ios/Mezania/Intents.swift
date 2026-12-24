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

/// إضافة سريعة بلغة طبيعية عبر Siri أو الاختصارات: «أضف قهوة ٥٠٠ بيسة إلى ميزانيتي».
/// المبلغ والاسم يُستخرجان في core.js (quickAdd)، فالسلوك نفسه في كل مكان.
struct QuickAddExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "إضافة مصروف سريع"
    static var description = IntentDescription("أضف مصروفا بجملة واحدة مثل «قهوة 1.5»، دون فتح التطبيق.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "المصروف", description: "المبلغ مع الوصف، مثل: قهوة 1.5")
    var text: String

    static var parameterSummary: some ParameterSummary {
        Summary("أضف \(\.$text) إلى ميزانيتي")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let outcome = Store.shared.quickAdd(text: text)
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
        AppShortcut(
            intent: QuickAddExpenseIntent(),
            phrases: [
                "أضف مصروفا في \(.applicationName)",
                "سجل مصروف في \(.applicationName)",
                "أضف إلى \(.applicationName)"
            ],
            shortTitle: "مصروف سريع",
            systemImageName: "plus.circle"
        )
    }
}
