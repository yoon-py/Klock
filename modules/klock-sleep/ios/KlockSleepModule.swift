import ExpoModulesCore
import HealthKit

public class KlockSleepModule: Module {
  private let health = HKHealthStore()
  private let levels = NightLevels()
  private let sleepType = HKCategoryType(.sleepAnalysis)

  public func definition() -> ModuleDefinition {
    Name("KlockSleep")

    Function("healthAvailable") { HKHealthStore.isHealthDataAvailable() }

    AsyncFunction("requestSleepAccess") { (promise: Promise) in
      self.health.requestAuthorization(toShare: [], read: [self.sleepType]) { success, error in
        if let error { promise.reject(error) }
        else if !success { promise.reject("SLEEP_ACCESS_FAILED", "The authorization request did not finish.") }
        else { promise.resolve(nil) }
      }
    }.runOnQueue(.main)

    AsyncFunction("sleepSamples") { (start: Double, end: Double, promise: Promise) in
      let predicate = HKQuery.predicateForSamples(
        withStart: Date(timeIntervalSince1970: start / 1000),
        end: Date(timeIntervalSince1970: end / 1000)
      )
      let query = HKSampleQuery(sampleType: self.sleepType, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: nil) {
        _, samples, error in
        if let error { promise.reject(error); return }
        let rows = (samples as? [HKCategorySample] ?? []).compactMap(Self.sleepSample)
        promise.resolve(rows)
      }
      self.health.execute(query)
    }

    Function("startLevels") { (id: String, deadline: Double) in self.levels.start(id: id, deadline: deadline) }
    Function("stopLevels") { self.levels.stop() }
    Function("markPlayback") { (id: String, start: Double, end: Double) in self.levels.markPlayback(id: id, start: start, end: end) }
    Function("liveLevel") { self.levels.liveLevel() }
    Function("nightSound") { (id: String) in self.levels.read(id: id) }
    Function("deleteSound") { (id: String) in self.levels.delete(id: id) }
  }

  private static func sleepSample(_ sample: HKCategorySample) -> [String: Any]? {
    let source = sample.sourceRevision
    let fromWatch = source.productType?.hasPrefix("Watch") == true || sample.device?.model == "Watch"
    guard fromWatch, source.source.bundleIdentifier.hasPrefix("com.apple.") else { return nil }
    let stage: String
    switch HKCategoryValueSleepAnalysis(rawValue: sample.value) {
    case .awake: stage = "awake"
    case .asleepCore: stage = "core"
    case .asleepDeep: stage = "deep"
    case .asleepREM: stage = "rem"
    case .asleepUnspecified: stage = "asleep"
    default: return nil
    }
    let sourceID = [source.source.bundleIdentifier, source.productType, sample.device?.localIdentifier]
      .compactMap { $0 }.joined(separator: "/")
    return [
      "source": sourceID, "stage": stage,
      "start": sample.startDate.timeIntervalSince1970 * 1000,
      "end": sample.endDate.timeIntervalSince1970 * 1000
    ]
  }
}
