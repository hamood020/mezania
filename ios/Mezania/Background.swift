import Foundation
import BackgroundTasks

/// تحديث دوري في الخلفية يعيد حساب جدول التنبيهات. النظام يقرر موعده الفعلي.
enum Background {
    static let taskId = "om.mezania.app.refresh"

    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: taskId, using: nil) { task in
            schedule()
            refreshPlan()
            task.setTaskCompleted(success: true)
        }
    }

    static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: taskId)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 2 * 3600)
        try? BGTaskScheduler.shared.submit(request)
    }

    static func refreshPlan() {
        guard let json = Store.shared.load() else { return }
        Notifier.replacePlan(Engine.shared.plan(stateJson: json))
    }
}
