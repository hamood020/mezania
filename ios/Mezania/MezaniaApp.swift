import SwiftUI
import UserNotifications

@main
struct MezaniaApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            WebContainer()
                .ignoresSafeArea()
        }
        .onChange(of: phase) { _, newPhase in
            switch newPhase {
            case .active:
                WebBridge.shared.sendEvent("foreground", nil)
            case .background:
                Background.schedule()
            default:
                break
            }
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Store.shared.startSync()
        Background.register()
        Background.schedule()
        return true
    }

    // إظهار التنبيه حتى والتطبيق مفتوح
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }
}
