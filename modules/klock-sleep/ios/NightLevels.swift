import Accelerate
import AVFoundation
import Foundation

final class NightLevels {
  private struct Level: Codable { var at: Double; var count: Double; var db: Double }
  private struct Interval: Codable { var start: Double; var end: Double }
  private struct Sound: Codable { var levels: [Level] = []; var playback: [Interval] = [] }
  private let queue = DispatchQueue(label: "com.slipper.night-levels")
  private let engine = AVAudioEngine()
  private let session = AVAudioSession.sharedInstance()
  private var id: String?
  private var deadline = 0.0
  private var sound = Sound()
  private var timer: DispatchSourceTimer?
  private var tapInstalled = false
  private var ownsSession = false
  private var captureID = UUID()
  private var lastFlush = 0.0
  private var lastInput: Double = 0
  private var current: Double?
  private var observers: [NSObjectProtocol] = []

  init() {
    let center = NotificationCenter.default
    observers = [
      center.addObserver(forName: AVAudioSession.interruptionNotification, object: session, queue: nil) { [weak self] note in
        let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        let options = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
        self?.queue.async { [weak self] in
          guard let self, self.id != nil else { return }
          if type == AVAudioSession.InterruptionType.began.rawValue {
            self.pauseCapture()
            self.flush()
          } else if AVAudioSession.InterruptionOptions(rawValue: options).contains(.shouldResume), Self.now < self.deadline {
            self.openCapture()
          }
        }
      },
      center.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { [weak self] _ in
        self?.queue.async { [weak self] in
          guard let self, self.tapInstalled, !self.engine.isRunning else { return }
          self.pauseCapture()
          if Self.now < self.deadline { self.openCapture() }
        }
      }
    ]
  }

  deinit { observers.forEach(NotificationCenter.default.removeObserver) }

  func start(id: String, deadline: Double) {
    queue.async { [self] in
      guard AVAudioApplication.shared.recordPermission == .granted,
            deadline > Self.now, file(id) != nil else { return }
      stopCapture()
      self.id = id
      self.deadline = deadline
      sound = load(id)
      openCapture()
      guard self.id != nil else { return }
      let timer = DispatchSource.makeTimerSource(queue: queue)
      timer.schedule(deadline: .now() + (deadline - Self.now) / 1000)
      timer.setEventHandler { [weak self] in self?.stopCapture() }
      self.timer = timer
      timer.resume()
    }
  }

  func stop() { queue.sync { stopCapture() } }

  func liveLevel() -> Double? {
    queue.sync { Self.now - lastInput < 3_000 ? current : nil }
  }

  func markPlayback(id: String, start: Double, end: Double) {
    guard end > start else { return }
    queue.sync {
      if self.id == id {
        sound.playback.append(Interval(start: start, end: end))
        flush()
      } else {
        var previous = load(id)
        previous.playback.append(Interval(start: start, end: end))
        save(previous, id: id)
      }
    }
  }

  func read(id: String) -> [String: Any]? {
    queue.sync {
      let value = self.id == id ? sound : load(id)
      guard !value.levels.isEmpty || !value.playback.isEmpty else { return nil }
      return [
        "levels": value.levels.map { ["at": $0.at, "db": $0.db, "count": $0.count] },
        "playback": value.playback.map { ["start": $0.start, "end": $0.end] }
      ]
    }
  }

  func delete(id: String) {
    queue.sync {
      if self.id == id { stopCapture() }
      if let url = file(id) { try? FileManager.default.removeItem(at: url) }
    }
  }

  private func openCapture() {
    guard !tapInstalled, id != nil, Self.now < deadline else { return }
    do {
      try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .mixWithOthers])
      try session.setActive(true)
      ownsSession = true
      let input = engine.inputNode
      let format = input.outputFormat(forBus: 0)
      guard format.channelCount > 0, format.sampleRate > 0 else {
        stopCapture()
        return
      }
      let token = UUID()
      captureID = token
      input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
        guard let channel = buffer.floatChannelData?.pointee, buffer.frameLength > 0 else { return }
        var power: Float = 0
        vDSP_measqv(channel, 1, &power, vDSP_Length(buffer.frameLength))
        let at = Self.now
        let seconds = Double(buffer.frameLength) / format.sampleRate
        self?.queue.async { [weak self] in self?.append(at: at, power: Double(power), seconds: seconds, token: token) }
      }
      tapInstalled = true
      try engine.start()
    } catch {
      stopCapture()
    }
  }

  private func append(at: Double, power: Double, seconds: Double, token: UUID) {
    guard id != nil, token == captureID, at < deadline, power.isFinite else { return }
    let db = 10 * log10(max(1e-8, min(1, power)))
    current = db.rounded()
    lastInput = at
    let bucket = floor(at / 10_000) * 10_000
    let count = min(seconds, 0.5)
    if let last = sound.levels.indices.last, sound.levels[last].at == bucket {
      let previous = sound.levels[last]
      let sum = previous.count + count
      let average = (pow(10, previous.db / 10) * previous.count + pow(10, db / 10) * count) / sum
      sound.levels[last] = Level(at: bucket, count: sum, db: 10 * log10(average))
    } else {
      sound.levels.append(Level(at: bucket, count: count, db: db))
    }
    if at - lastFlush >= 60_000 { flush() }
  }

  private func pauseCapture() {
    captureID = UUID()
    if tapInstalled {
      engine.inputNode.removeTap(onBus: 0)
      tapInstalled = false
    }
    engine.stop()
    current = nil
  }

  private func stopCapture() {
    timer?.cancel()
    timer = nil
    if id != nil { pauseCapture(); flush() }
    id = nil
    if ownsSession {
      try? session.setActive(false, options: .notifyOthersOnDeactivation)
      ownsSession = false
    }
  }

  private func flush() {
    if let id { save(sound, id: id) }
    lastFlush = Self.now
  }

  private func load(_ id: String) -> Sound {
    guard let url = file(id), let data = try? Data(contentsOf: url),
          let sound = try? JSONDecoder().decode(Sound.self, from: data) else { return Sound() }
    return sound
  }

  private func save(_ sound: Sound, id: String) {
    guard let url = file(id), let data = try? JSONEncoder().encode(sound) else { return }
    var directory = url.deletingLastPathComponent()
    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      var resource = URLResourceValues()
      resource.isExcludedFromBackup = true
      try directory.setResourceValues(resource)
      try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    } catch { return }
  }

  private func file(_ id: String) -> URL? {
    guard !id.isEmpty, id.utf8.allSatisfy({ (48...57).contains($0) }),
          let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
    return support.appendingPathComponent("NightLevels", isDirectory: true).appendingPathComponent(id + ".json")
  }

  private static var now: Double { Date().timeIntervalSince1970 * 1000 }
}
