import Foundation

@main
struct CheckMovements {
  static let invisible = BodyPoint(x: 0, y: 0, visibility: 0)

  static func pose(_ coordinates: [Int: (Double, Double)]) -> [BodyPoint] {
    var points = Array(repeating: invisible, count: 33)
    for (index, position) in coordinates {
      points[index] = BodyPoint(x: position.0, y: position.1, visibility: 0.95)
    }
    return points
  }

  static func main() throws {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    let options = try JSONDecoder().decode([String: Double].self, from: data)

    func counter(_ mode: Movement) -> MovementCounter {
      MovementCounter(mode: mode, options: options)
    }

    func read(_ counter: inout MovementCounter, _ points: [BodyPoint], _ frames: Int, _ now: inout Double) -> Int {
      var reps = 0
      for _ in 0..<frames {
        now += 0.06
        if counter.update(points, at: now).rep { reps += 1 }
      }
      return reps
    }

    let standing = pose([11: (0.12, 0.27), 23: (0.25, 0.47), 25: (0.26, 0.71)])
    let shallow = pose([11: (0.13, 0.32), 23: (0.25, 0.53), 25: (0.26, 0.73)])
    let lean = pose([11: (0.31, 0.35), 23: (0.25, 0.47), 25: (0.26, 0.71)])
    var time = 0.0
    var squat = counter(.squat)
    var squatReps = read(&squat, standing, 6, &time)
    for _ in 0..<5 {
      squatReps += read(&squat, shallow, 6, &time)
      squatReps += read(&squat, standing, 6, &time)
    }
    precondition(squatReps == 5, "Five shallow front-view squats should count with a single visible knee and no ankles")
    var falseReps = read(&squat, lean, 8, &time) + read(&squat, standing, 6, &time)
    falseReps += read(&squat, shallow, 6, &time)
    falseReps += read(&squat, [], 4, &time)
    falseReps += read(&squat, standing, 6, &time)
    precondition(falseReps == 0, "Leaning or returning after tracking loss should not count")

    var pushup = counter(.pushup)
    let extended = pose([11: (0.15, 0.42), 13: (0.15, 0.57), 15: (0.15, 0.72)])
    let bent = pose([11: (0.23, 0.52), 13: (0.16, 0.58), 15: (0.15, 0.72)])
    var pushes = read(&pushup, extended, 6, &time)
    for _ in 0..<3 {
      pushes += read(&pushup, bent, 6, &time)
      pushes += read(&pushup, extended, 6, &time)
    }
    precondition(pushes == 3, "Partial pushups should count with only one arm and no lower body")

    var dance = counter(.dance)
    func dancePose(_ shift: Double) -> [BodyPoint] {
      pose([11: (0.15, 0.45), 12: (0.33, 0.45), 15: (0.09 + shift, 0.36), 16: (0.37 - shift, 0.38)])
    }
    let still = dancePose(0)
    var danceReading = MovementReading()
    for _ in 0..<25 {
      time += 0.06
      danceReading = dance.update(still, at: time)
    }
    precondition(danceReading.seconds == 0, "Standing still should not count as dancing")
    for frame in 0..<35 {
      time += 0.06
      danceReading = dance.update(dancePose(Double(frame % 10) * 0.02), at: time)
    }
    precondition(danceReading.seconds > 1.5, "Upper-body movement should advance dance time")
    for _ in 0..<12 {
      time += 0.06
      danceReading = dance.update(still, at: time)
    }
    let pausedAt = danceReading.seconds
    time += 0.6
    danceReading = dance.update([], at: time)
    precondition(!danceReading.moving && danceReading.seconds == pausedAt, "Loss of tracking should pause without losing time")
    for frame in 0..<35 {
      time += 0.06
      danceReading = dance.update(dancePose(Double(frame % 10) * 0.02), at: time)
    }
    precondition(danceReading.seconds > pausedAt + 1.5, "Dancing again should resume the timer")

    var hold = counter(.pose)
    let raised = pose([11: (0.15, 0.45), 12: (0.33, 0.45), 15: (0.09, 0.35), 16: (0.39, 0.35)])
    var holdReading = MovementReading()
    for _ in 0..<25 {
      time += 0.06
      holdReading = hold.update(raised, at: time)
    }
    precondition(holdReading.seconds < 2, "Pose must last the whole target duration")
    time += 0.06
    precondition(hold.update([], at: time).seconds == 0, "Tracking loss must reset an unfinished hold")
    for _ in 0..<36 {
      time += 0.06
      holdReading = hold.update(raised, at: time)
    }
    precondition(holdReading.seconds >= 2, "An uninterrupted pose should pass")
    print("Movement checks passed (squat, pushup, dance and pose).")
  }
}
