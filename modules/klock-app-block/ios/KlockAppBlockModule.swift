import DeviceActivity
import ExpoModulesCore
import FamilyControls
import ManagedSettings
import SwiftUI

public final class KlockAppBlockModule: Module {
    public func definition() -> ModuleDefinition {
        Name("KlockAppBlock")

        AsyncFunction("authorizationStatus") { () -> String in
            Self.status
        }.runOnQueue(.main)

        AsyncFunction("authorize") { () async throws -> String in
            try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            return Self.status
        }

        AsyncFunction("pick") { (value: String?, all: Bool, promise: Promise) in
            guard Self.status == "approved",
                  let presenter = self.appContext?.utilities?.currentViewController() else {
                promise.reject("PICKER_UNAVAILABLE", "스크린타임 권한을 확인해 주세요.")
                return
            }
            let sheet = ActivityPickerSheet(initial: AppBlockRules.selection(value), all: all) { result in
                promise.resolve(result as Any?)
            }
            let controller = UIHostingController(rootView: sheet)
            controller.modalPresentationStyle = .formSheet
            controller.isModalInPresentation = true
            presenter.present(controller, animated: true)
        }.runOnQueue(.main)

        AsyncFunction("activeUntil") { (alarmId: String) -> Double? in
            guard Self.status == "approved" else { return nil }
            let now = Date()
            return AppBlockRules.load().values.compactMap { rule -> Double? in
                guard (rule.alarmId ?? rule.id) == alarmId, rule.contains(now) else { return nil }
                let shield = ManagedSettingsStore(named: .init(rule.activity.rawValue)).shield
                guard !(shield.applications?.isEmpty ?? true) || shield.applicationCategories != nil else { return nil }
                if let until = rule.onceUntil { return until }
                guard let interval = rule.schedule.nextInterval, interval.contains(now) else { return nil }
                return interval.end.timeIntervalSince1970 * 1000
            }.max()
        }.runOnQueue(.main)

        AsyncFunction("sync") { (json: String) -> Bool in
            let rules = try JSONDecoder().decode([AppBlockRule].self, from: Data(json.utf8))
            let center = DeviceActivityCenter()
            let running = center.activities.filter { $0.rawValue.hasPrefix(AppBlockRules.prefix) }
            let previous = AppBlockRules.load()
            guard !rules.isEmpty || !running.isEmpty || !previous.isEmpty else { return true }
            guard Self.status == "approved" else { return rules.isEmpty }
            let desired = Dictionary(uniqueKeysWithValues: rules.map { ($0.activity.rawValue, $0) })
            let obsolete = running.filter { desired[$0.rawValue] != previous[$0.rawValue] || desired[$0.rawValue] == nil }
            var applied = desired
            try AppBlockRules.save(applied)
            if !obsolete.isEmpty { center.stopMonitoring(obsolete) }
            let retained = Set(running).subtracting(obsolete)
            var failure: Error?
            for rule in rules where !retained.contains(rule.activity) {
                do {
                    try center.startMonitoring(rule.activity, during: rule.schedule)
                } catch {
                    applied.removeValue(forKey: rule.activity.rawValue)
                    failure = error
                }
            }
            if failure != nil {
                for rule in rules where rule.alarmId != nil && applied[rule.activity.rawValue] == nil {
                    let key = AppBlockRules.prefix + (rule.alarmId ?? rule.id)
                    applied[key]?.skipFrom = nil
                    applied[key]?.skipUntil = nil
                }
                try AppBlockRules.save(applied)
            }
            let known = Set(previous.keys).union(desired.keys).union(running.map(\.rawValue))
            for key in known { AppBlockRules.refresh(DeviceActivityName(key)) }
            if let failure { throw failure }
            return true
        }.runOnQueue(.main)

        View(AppBlockIconsView.self) {
            Prop("selection") { (view: AppBlockIconsView, value: String?) in
                view.update(value)
            }
        }
    }

    private static var status: String {
        let state = AuthorizationCenter.shared.authorizationStatus
        if state == .approved { return "approved" }
        if #available(iOS 26.4, *), state == .approvedWithDataAccess { return "approved" }
        return state == .denied ? "denied" : "notDetermined"
    }
}

private struct ActivityPickerSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var selection: FamilyActivitySelection
    @State private var error: String?
    let all: Bool
    let completion: ([String: Any]?) -> Void

    init(initial: FamilyActivitySelection, all: Bool, completion: @escaping ([String: Any]?) -> Void) {
        _selection = State(initialValue: initial)
        self.all = all
        self.completion = completion
    }

    var body: some View {
        NavigationStack {
            FamilyActivityPicker(selection: $selection)
                .navigationTitle("Choose Activities")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("취소", systemImage: "xmark") { close(nil) }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("완료", systemImage: "checkmark", action: confirm)
                    }
                }
                .alert("앱 선택", isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } })) {
                    Button("확인", role: .cancel) {}
                } message: { Text(error ?? "") }
        }
    }

    private func confirm() {
        if !selection.webDomainTokens.isEmpty {
            error = "이 알람에서는 웹사이트 대신 앱을 선택해 주세요."
            return
        }
        if all && !selection.categoryTokens.isEmpty {
            error = "허용할 앱은 카테고리를 열고 개별 앱으로 선택해 주세요."
            return
        }
        if selection.categoryTokens.count > 50 || (all && selection.applicationTokens.count > 50) {
            error = "카테고리와 허용 앱은 각각 최대 50개까지 설정할 수 있어요."
            return
        }
        do {
            close([
                "encoded": try JSONEncoder().encode(selection).base64EncodedString(),
                "apps": selection.applicationTokens.count,
                "categories": selection.categoryTokens.count
            ])
        } catch {
            self.error = "선택한 앱을 저장하지 못했어요. 다시 시도해 주세요."
        }
    }

    private func close(_ result: [String: Any]?) {
        dismiss()
        completion(result)
    }
}

final class AppBlockIconsView: ExpoView {
    private let host = UIHostingController(rootView: AppBlockIcons(selection: FamilyActivitySelection()))

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        host.view.backgroundColor = .clear
        addSubview(host.view)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        host.view.frame = bounds
    }

    func update(_ value: String?) {
        host.rootView = AppBlockIcons(selection: AppBlockRules.selection(value))
    }
}

private struct AppBlockIcons: View {
    let selection: FamilyActivitySelection

    var body: some View {
        HStack(spacing: 8) {
            ForEach(Array(selection.applicationTokens).prefix(6).map { $0 }, id: \.self) { token in
                Label(token).labelStyle(.iconOnly).font(.system(size: 28)).frame(width: 34, height: 34)
            }
            ForEach(Array(selection.categoryTokens).prefix(max(0, 6 - selection.applicationTokens.count)).map { $0 }, id: \.self) { token in
                Label(token).labelStyle(.iconOnly).font(.system(size: 25)).frame(width: 34, height: 34)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
