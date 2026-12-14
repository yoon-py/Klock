import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings

struct AppBlockRule: Codable, Equatable {
    let id: String
    let start: Int
    let duration: Int
    let startWeekdays: [Int]
    let onceFrom: Double?
    let onceUntil: Double?
    var skipFrom: Double?
    var skipUntil: Double?
    let alarmId: String?
    let all: Bool
    let selection: String?

    var activity: DeviceActivityName { DeviceActivityName("klock.block." + id) }

    var schedule: DeviceActivitySchedule {
        if let onceFrom, let onceUntil {
            let calendar = Calendar.current
            let fields: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute]
            return DeviceActivitySchedule(
                intervalStart: calendar.dateComponents(fields, from: Date(timeIntervalSince1970: onceFrom / 1000)),
                intervalEnd: calendar.dateComponents(fields, from: Date(timeIntervalSince1970: onceUntil / 1000)),
                repeats: false
            )
        }
        let end = (start + duration) % 1440
        return DeviceActivitySchedule(
            intervalStart: DateComponents(hour: start / 60, minute: start % 60),
            intervalEnd: DateComponents(hour: end / 60, minute: end % 60),
            repeats: true
        )
    }

    func contains(_ date: Date) -> Bool {
        let milliseconds = date.timeIntervalSince1970 * 1000
        if let skipFrom, let skipUntil, skipFrom <= milliseconds && milliseconds < skipUntil {
            return false
        }
        if let onceFrom, let onceUntil {
            return onceFrom <= milliseconds && milliseconds < onceUntil
        }
        let calendar = Calendar.current
        let parts = calendar.dateComponents([.weekday, .hour, .minute], from: date)
        guard let weekday = parts.weekday, let hour = parts.hour, let minute = parts.minute else { return false }
        let current = hour * 60 + minute
        if current >= start {
            return startWeekdays.contains(weekday - 1) && current < start + duration
        }
        return startWeekdays.contains((weekday + 5) % 7) && current + 1440 < start + duration
    }
}

enum AppBlockRules {
    static let prefix = "klock.block."

    static func fileURL() throws -> URL {
        guard let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.slipper.app.appblock") else {
            throw CocoaError(.fileNoSuchFile)
        }
        return folder.appendingPathComponent("app-block-rules.json")
    }

    static func load() -> [String: AppBlockRule] {
        guard let data = try? Data(contentsOf: fileURL()) else { return [:] }
        return (try? JSONDecoder().decode([String: AppBlockRule].self, from: data)) ?? [:]
    }

    static func save(_ rules: [String: AppBlockRule]) throws {
        let data = try JSONEncoder().encode(rules)
        try data.write(to: fileURL(), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    static func selection(_ value: String?) -> FamilyActivitySelection {
        guard let value, let data = Data(base64Encoded: value) else { return FamilyActivitySelection() }
        return (try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)) ?? FamilyActivitySelection()
    }

    static func refresh(_ activity: DeviceActivityName) {
        let store = ManagedSettingsStore(named: .init(activity.rawValue))
        guard let rule = load()[activity.rawValue], rule.contains(Date()) else {
            if #available(iOS 26.5, *) {
                store.deleteStore()
            } else {
                store.clearAllSettings()
            }
            return
        }
        let selection = selection(rule.selection)
        if rule.all {
            store.shield.applications = nil
            store.shield.applicationCategories = .all(except: selection.applicationTokens)
        } else {
            store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
            store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
        }
    }
}
