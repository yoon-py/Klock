import Foundation

enum Movement: String {
  case squat, pushup, dance, pose
}

struct BodyPoint {
  let x: Double
  let y: Double
  let visibility: Double

  func distance(to point: Self) -> Double { hypot(x - point.x, y - point.y) }
}

struct MovementReading {
  var tracked = false
  var rep = false
  var moving = false
  var seconds = 0.0
}

struct MovementCounter {
  let mode: Movement
  let options: [String: Double]

  private var lastTime: Double?
  private var side: Int?
  private var baseline: Double?
  private var referenceThigh: Double?
  private var filtered: Double?
  private var downAt: Double?
  private var lastDance: (time: Double, points: [BodyPoint], scale: Double)?
  private var lastMotion: Double?
  private var seconds = 0.0
  private var wasRaised = false

  init(mode: Movement, options: [String: Double]) {
    self.mode = mode
    self.options = options
  }

  mutating func update(_ points: [BodyPoint], at now: Double) -> MovementReading {
    let dt = lastTime.map { now - $0 } ?? 0
    lastTime = now
    if dt > threshold("trackingGap") {
      resetRep()
      lastDance = nil
      lastMotion = nil
      if mode == .pose {
        seconds = 0
        wasRaised = false
      }
    }

    switch mode {
    case .squat, .pushup:
      return readRep(points, now)
    case .dance:
      return readDance(points, now, dt)
    case .pose:
      let tracked = [11, 12, 15, 16].allSatisfy { visible(points, $0) }
      let raised = tracked && points[15].y < points[11].y && points[16].y < points[12].y
      seconds = raised && wasRaised ? seconds + bounded(dt) : 0
      wasRaised = raised
      return MovementReading(tracked: tracked, moving: raised, seconds: seconds)
    }
  }

  private mutating func readRep(_ points: [BodyPoint], _ now: Double) -> MovementReading {
    let joints = mode == .squat ? [[23, 25], [24, 26]] : [[11, 13, 15], [12, 14, 16]]
    let viable = joints.indices.filter { i in joints[i].allSatisfy { visible(points, $0) } }
    let selected = side.flatMap { viable.contains($0) ? $0 : nil } ?? viable.max { lhs, rhs in
      let left = joints[lhs].map { points[$0].visibility }.min() ?? 0
      let right = joints[rhs].map { points[$0].visibility }.min() ?? 0
      return left < right
    }
    guard let selected else {
      resetRep()
      return MovementReading()
    }
    if side != selected { resetRep() }
    side = selected

    let a = points[joints[selected][0]], b = points[joints[selected][1]]
    let level: Double
    let depth: Double
    let returned: Double
    if mode == .squat {
      let thigh = a.distance(to: b)
      guard thigh > 0.035 else { resetRep(); return MovementReading() }
      // 서 있을 때의 허벅지 길이를 유지해 정면에서 원근 때문에 다리가 짧아 보이는 동작도 셉니다.
      let vertical = b.y - a.y
      guard referenceThigh != nil || vertical / thigh > 0.68 else { return MovementReading(tracked: true) }
      if referenceThigh == nil { referenceThigh = thigh }
      level = vertical / max(thigh, referenceThigh ?? thigh)
      depth = threshold("squatDepth")
      returned = threshold("squatReturn")
    } else {
      let c = points[joints[selected][2]]
      guard min(a.distance(to: b), b.distance(to: c)) > 0.028 else { resetRep(); return MovementReading() }
      let dot = (a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)
      let cosine = dot / (a.distance(to: b) * c.distance(to: b))
      level = acos(min(1, max(-1, cosine))) * 180 / .pi
      guard baseline != nil || level >= 125 else { return MovementReading(tracked: true) }
      depth = threshold("pushupDepth")
      returned = threshold("pushupReturn")
    }
    let smooth = filtered.map { 0.48 * $0 + 0.52 * level } ?? level
    filtered = smooth
    let high = baseline ?? smooth
    if let start = downAt {
      let elapsed = now - start
      if elapsed > threshold("repMaxSec") {
        resetRep()
      } else if high - smooth < returned {
        downAt = nil
        return MovementReading(tracked: true, rep: elapsed >= threshold("repMinSec"))
      }
    } else if high - smooth >= depth {
      downAt = now
    } else {
      baseline = max(smooth, high)
    }
    return MovementReading(tracked: true, moving: downAt != nil)
  }

  private mutating func readDance(_ points: [BodyPoint], _ now: Double, _ dt: Double) -> MovementReading {
    let joints = [11, 12, 13, 14, 15, 16, 23, 24]
    guard visible(points, 11), visible(points, 12),
          joints.dropFirst(2).contains(where: { visible(points, $0) }) else {
      lastDance = nil
      lastMotion = nil
      return MovementReading(seconds: seconds)
    }
    let scale = max(points[11].distance(to: points[12]), 0.09)
    if let sample = lastDance {
      if now - sample.time >= threshold("danceSampleSec") {
        let matched = joints.filter { visible(points, $0) && visible(sample.points, $0) }
        let distances = matched.map { points[$0].distance(to: sample.points[$0]) }.sorted(by: >)
        if distances.count >= 2,
           (distances[0] + distances[1]) / (2 * max(scale, sample.scale)) >= threshold("danceMotion") {
          lastMotion = now
        }
        lastDance = (now, points, scale)
      }
    } else {
      lastDance = (now, points, scale)
    }
    let moving = lastMotion.map { now - $0 <= threshold("danceGraceSec") } ?? false
    if moving { seconds += bounded(dt) }
    return MovementReading(tracked: true, moving: moving, seconds: seconds)
  }

  private func threshold(_ name: String) -> Double { options[name] ?? 0 }

  private func visible(_ points: [BodyPoint], _ index: Int) -> Bool {
    points.indices.contains(index) && points[index].visibility >= threshold("visibility")
  }

  private func bounded(_ dt: Double) -> Double {
    dt > 0 && dt <= threshold("trackingGap") ? dt : 0
  }

  private mutating func resetRep() {
    side = nil
    baseline = nil
    referenceThigh = nil
    filtered = nil
    downAt = nil
  }
}

#if os(iOS)
import AVFoundation
import ExpoModulesCore
import MediaPipeTasksVision
import UIKit

final class SquatView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate, PoseLandmarkerLiveStreamDelegate {
  let onPose = EventDispatcher()
  let onRep = EventDispatcher()

  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "klock.movement")
  private let preview = AVCaptureVideoPreviewLayer()
  private let bones = CAShapeLayer()
  private let joints = CAShapeLayer()
  private var rotation: AVCaptureDevice.RotationCoordinator?
  private var landmarker: PoseLandmarker?
  private var options: [String: Double] = [:]
  private var counter: MovementCounter?
  private var mode: Movement = .squat
  private var active = false
  private var attached = false
  private var initialized = false
  private var failure: String?
  private var dimensions = CGSize.zero
  private var lastTimestamp = -1
  private var lastPoseEvent = -1
  private var lastTracked: Bool?
  private var lastMoving: Bool?
  private var acceptAfterTimestamp = -1

  private static let connections = [
    (0, 2), (2, 5), (0, 5), (2, 7), (5, 8),
    (11, 12), (11, 13), (13, 15), (12, 14), (14, 16),
    (15, 17), (15, 19), (15, 21), (17, 19), (16, 18), (16, 20), (16, 22), (18, 20),
    (11, 23), (12, 24), (23, 24), (23, 25), (24, 26), (25, 27), (26, 28),
    (27, 29), (28, 30), (29, 31), (30, 32), (27, 31), (28, 32),
  ]

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    preview.session = session
    preview.videoGravity = .resizeAspectFill
    layer.addSublayer(preview)
    bones.strokeColor = UIColor(red: 0.04, green: 0.91, blue: 0.53, alpha: 0.93).cgColor
    bones.fillColor = nil
    bones.lineWidth = 2.5
    bones.lineCap = .round
    joints.fillColor = UIColor.white.cgColor
    joints.strokeColor = bones.strokeColor
    joints.lineWidth = 1.5
    layer.addSublayer(bones)
    layer.addSublayer(joints)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    preview.frame = bounds
    bones.frame = bounds
    joints.frame = bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    let hasWindow = window != nil
    queue.async {
      self.attached = hasWindow
      self.resetCounter()
      if hasWindow {
        if !self.initialized { self.setUp() }
        if let failure = self.failure { self.report(failure) }
        if self.failure != "camera", !self.session.isRunning { self.session.startRunning() }
      } else if self.session.isRunning {
        self.session.stopRunning()
      }
    }
  }

  func setMovement(_ value: String) {
    guard let movement = Movement(rawValue: value) else { return }
    queue.async {
      self.mode = movement
      self.resetCounter()
    }
  }

  func setThresholds(_ values: [String: Double]) {
    queue.async {
      self.options = values
      self.resetCounter()
    }
  }

  func setActive(_ active: Bool) {
    queue.async {
      guard self.active != active else { return }
      self.active = active
      self.resetCounter()
    }
  }

  private func resetCounter() {
    acceptAfterTimestamp = lastTimestamp
    counter = options.isEmpty ? nil : MovementCounter(mode: mode, options: options)
    lastTracked = nil
    lastMoving = nil
  }

  private func setUp() {
    initialized = true
    do {
      guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front) else {
        failure = "camera"
        return
      }
      let input = try AVCaptureDeviceInput(device: device)
      let output = AVCaptureVideoDataOutput()
      output.alwaysDiscardsLateVideoFrames = true
      output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
      output.setSampleBufferDelegate(self, queue: queue)
      session.beginConfiguration()
      defer { session.commitConfiguration() }
      if session.canSetSessionPreset(.vga640x480) { session.sessionPreset = .vga640x480 }
      guard session.canAddInput(input) else { failure = "camera"; return }
      session.addInput(input)
      guard session.canAddOutput(output) else { failure = "camera"; return }
      session.addOutput(output)
      let coordinator = AVCaptureDevice.RotationCoordinator(device: device, previewLayer: preview)
      rotation = coordinator
      if let c = output.connection(with: .video) {
        c.automaticallyAdjustsVideoMirroring = false
        if c.isVideoMirroringSupported { c.isVideoMirrored = false }
        let angle = coordinator.videoRotationAngleForHorizonLevelCapture
        if c.isVideoRotationAngleSupported(angle) { c.videoRotationAngle = angle }
      }
      DispatchQueue.main.async {
        if let c = self.preview.connection {
          c.automaticallyAdjustsVideoMirroring = false
          if c.isVideoMirroringSupported { c.isVideoMirrored = true }
          let angle = coordinator.videoRotationAngleForHorizonLevelPreview
          if c.isVideoRotationAngleSupported(angle) { c.videoRotationAngle = angle }
        }
      }
    } catch {
      failure = "camera"
      NSLog("Klock camera setup: %@", String(describing: error))
      return
    }
    do {
      landmarker = try makeLandmarker()
    } catch {
      failure = "model"
      NSLog("Klock MediaPipe setup: %@", String(describing: error))
    }
  }

  private func makeLandmarker() throws -> PoseLandmarker {
    let owner = Bundle(for: SquatView.self)
    let bundles = [owner, Bundle.main]
    let model = bundles.lazy.compactMap { bundle in
      bundle.url(forResource: "SlipperVision", withExtension: "bundle")
        .flatMap(Bundle.init(url:))?.path(forResource: "pose_landmarker_lite", ofType: "task")
        ?? bundle.path(forResource: "pose_landmarker_lite", ofType: "task")
    }.first
    guard let model else { throw CocoaError(.fileNoSuchFile) }
    let options = PoseLandmarkerOptions()
    options.baseOptions.modelAssetPath = model
    options.runningMode = .liveStream
    options.numPoses = 1
    options.poseLandmarkerLiveStreamDelegate = self
    return try PoseLandmarker(options: options)
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard attached, let landmarker, let pixels = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    let seconds = CMSampleBufferGetPresentationTimeStamp(sampleBuffer).seconds
    guard seconds.isFinite else { return }
    let ms = Int(seconds * 1000)
    guard ms > lastTimestamp else { return }
    lastTimestamp = ms
    dimensions = CGSize(width: CVPixelBufferGetWidth(pixels), height: CVPixelBufferGetHeight(pixels))
    do {
      try landmarker.detectAsync(image: MPImage(sampleBuffer: sampleBuffer), timestampInMilliseconds: ms)
    } catch {
      sendFrameError(error, at: ms)
    }
  }

  func poseLandmarker(_ poseLandmarker: PoseLandmarker, didFinishDetection result: PoseLandmarkerResult?, timestampInMilliseconds timestamp: Int, error: Error?) {
    queue.async {
      guard self.attached, timestamp > self.acceptAfterTimestamp else { return }
      if let error {
        self.sendFrameError(error, at: timestamp)
        return
      }
      let landmarks = result?.landmarks.first ?? []
      let size = self.dimensions
      let ratio = size.width / max(1, size.height)
      let visibility = self.options["visibility"] ?? 0.45
      let raw = landmarks.map { landmark in
        BodyPoint(x: Double(landmark.x), y: Double(landmark.y), visibility: landmark.visibility?.doubleValue ?? 0)
      }
      let points = raw.map { point in
        let inside = (0...1).contains(point.x) && (0...1).contains(point.y)
        return BodyPoint(x: point.x * ratio, y: point.y, visibility: inside ? point.visibility : 0)
      }
      let reading = self.counter?.update(points, at: Double(timestamp) / 1000) ?? MovementReading()
      let active = self.active
      let shouldSend = reading.tracked != self.lastTracked || reading.moving != self.lastMoving || timestamp - self.lastPoseEvent >= 100
      if shouldSend {
        self.lastTracked = reading.tracked
        self.lastMoving = reading.moving
        self.lastPoseEvent = timestamp
      }
      DispatchQueue.main.async {
        guard self.window != nil else { return }
        self.draw(raw, size: size, visibility: visibility)
        if shouldSend {
          self.onPose(["tracked": reading.tracked, "moving": active && reading.moving, "seconds": active ? reading.seconds : 0])
        }
        if active && reading.rep { self.onRep() }
      }
    }
  }

  private func sendFrameError(_ error: Error, at timestamp: Int) {
    guard timestamp - lastPoseEvent >= 300 else { return }
    lastPoseEvent = timestamp
    resetCounter()
    NSLog("Klock MediaPipe frame: %@", String(describing: error))
    report("tracking")
  }

  private func report(_ error: String) {
    DispatchQueue.main.async {
      self.draw([], size: .zero, visibility: 0)
      self.onPose(["tracked": false, "moving": false, "seconds": 0, "error": error])
    }
  }

  private func draw(_ points: [BodyPoint], size: CGSize, visibility: Double) {
    let lines = UIBezierPath(), dots = UIBezierPath()
    if size.width > 0, size.height > 0 {
      let scale = max(bounds.width / size.width, bounds.height / size.height)
      let width = size.width * scale, height = size.height * scale
      let dx = (bounds.width - width) / 2, dy = (bounds.height - height) / 2
      let screen = points.map { point -> CGPoint? in
        guard point.visibility >= visibility, (0...1).contains(point.x), (0...1).contains(point.y) else { return nil }
        return CGPoint(x: (1 - point.x) * width + dx, y: point.y * height + dy)
      }
      for (a, b) in Self.connections where screen.indices.contains(a) && screen.indices.contains(b) {
        guard let from = screen[a], let to = screen[b] else { continue }
        lines.move(to: from)
        lines.addLine(to: to)
      }
      for point in screen.compactMap({ $0 }) {
        dots.append(UIBezierPath(ovalIn: CGRect(x: point.x - 3, y: point.y - 3, width: 6, height: 6)))
      }
    }
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    bones.path = lines.cgPath
    joints.path = dots.cgPath
    CATransaction.commit()
  }
}
#endif
