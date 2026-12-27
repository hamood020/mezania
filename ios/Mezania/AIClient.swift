import Foundation
import Security

/// مفتاح Claude الخاص بالمستخدم، محفوظ في Keychain على الجهاز فقط.
enum AIKey {
    private static let service = "om.mezania.ai"
    private static let account = "anthropic"

    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: account]
    }

    static func save(_ key: String) -> Bool {
        delete()
        var q = query
        q[kSecValueData as String] = Data(key.utf8)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    static func load() -> String? {
        var q = query
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    @discardableResult
    static func delete() -> Bool { SecItemDelete(query as CFDictionary) == errSecSuccess }
}

/// الاتصال الوحيد بالإنترنت في التطبيق: سؤال Claude بمفتاح المستخدم، بسقف صرف ثابت.
@MainActor
enum AIClient {
    static let endpoint = URL(string: "https://api.anthropic.com/v1/messages")!
    static let model = "claude-opus-5-5"
    /// السقف الكلي بالدولار. لا يُرسل أي سؤال قد يتجاوزه.
    static let capUSD = 2.0
    static let maxTokens = 3000
    // نحسب بسعر أعلى من سعر النموذج ($4/$20) احتياطا لو أجاب النموذج البديل
    static let inPerToken = 5.0 / 1_000_000
    static let outPerToken = 25.0 / 1_000_000

    private static let spentKey = "aiSpentUSD"
    static var spent: Double {
        get { UserDefaults.standard.double(forKey: spentKey) }
        set { UserDefaults.standard.set(newValue, forKey: spentKey) }
    }

    static func status() -> [String: Any] {
        ["hasKey": AIKey.load() != nil, "spent": spent, "cap": capUSD]
    }

    /// أسوأ تكلفة ممكنة للطلب قبل إرساله
    static func worstCase(_ body: Data) -> Double {
        Double(body.count) / 2.0 * inPerToken + Double(maxTokens) * outPerToken
    }

    static func ask(system: String, messages: [Any]) async -> (Any?, String?) {
        guard let key = AIKey.load(), !key.isEmpty else {
            return (nil, Lang.t("أضف مفتاح Claude من الإعدادات أولا.", "Add your Claude key in Settings first."))
        }
        let payload: [String: Any] = [
            "model": model,
            "max_tokens": maxTokens,
            "system": system,
            "messages": messages,
            "output_config": ["effort": "low"],
            "fallbacks": "default"
        ]
        guard let body = try? JSONSerialization.data(withJSONObject: payload) else { return (nil, "bad body") }
        let worst = worstCase(body)
        if spent + worst > capUSD {
            return (nil, Lang.t(String(format: "بلغت السقف (%.2f$ من 2$). لن يُرسل التطبيق أسئلة أخرى.", spent),
                                String(format: "Spending cap reached ($%.2f of $2). No more questions will be sent.", spent)))
        }

        var req = URLRequest(url: endpoint, timeoutInterval: 90)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        req.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta")
        req.httpBody = body

        // نحجز أسوأ تكلفة قبل الإرسال، ثم نصححها بالاستهلاك الفعلي
        spent += worst
        let data: Data, resp: URLResponse
        do {
            (data, resp) = try await URLSession.shared.data(for: req)
        } catch {
            spent -= worst
            return (nil, Lang.t("تعذر الاتصال. تأكد من الإنترنت.", "Could not connect. Check your internet."))
        }
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]

        guard code == 200 else {
            spent -= worst
            let msg = ((json["error"] as? [String: Any])?["message"] as? String) ?? ""
            switch code {
            case 401, 403: return (nil, Lang.t("المفتاح غير صحيح. أدخله من جديد في الإعدادات.", "Invalid key. Enter it again in Settings."))
            case 429: return (nil, Lang.t("طلبات كثيرة. حاول بعد دقيقة.", "Too many requests. Try again in a minute."))
            case 529, 500...599: return (nil, Lang.t("خدمة Claude مشغولة الآن. حاول لاحقا.", "Claude is busy. Try later."))
            default:
                if msg.lowercased().contains("credit") {
                    return (nil, Lang.t("لا يوجد رصيد في حساب Anthropic. اشحن من Billing.", "No credit in your Anthropic account. Top up in Billing."))
                }
                return (nil, Lang.t("رفض الطلب: ", "Request refused: ") + msg)
            }
        }

        let usage = json["usage"] as? [String: Any] ?? [:]
        func n(_ k: String) -> Double { (usage[k] as? NSNumber)?.doubleValue ?? 0 }
        let tokensIn = n("input_tokens") + n("cache_creation_input_tokens") + n("cache_read_input_tokens")
        let tokensOut = n("output_tokens")
        let cost = tokensIn * inPerToken + tokensOut * outPerToken
        spent = max(0, spent - worst + cost)

        let content = json["content"] as? [Any] ?? []
        let text = content.compactMap { b -> String? in
            guard let d = b as? [String: Any], d["type"] as? String == "text" else { return nil }
            return d["text"] as? String
        }.joined(separator: "\n")
        let stop = json["stop_reason"] as? String ?? ""
        if stop == "refusal" {
            return (["text": Lang.t("لم يستطع Claude الإجابة عن هذا السؤال.", "Claude could not answer this question."),
                     "content": [], "cost": cost, "spent": spent, "cap": capUSD], nil)
        }
        return (["text": text, "content": content, "cost": cost, "spent": spent, "cap": capUSD], nil)
    }
}
