#!/usr/bin/env python3
"""Offline evaluation for candidate night-audio models. Input timestamps are seconds from recording start."""
import argparse
import json
import wave
from pathlib import Path
from statistics import mean


WINDOW = 15600
HOP = 7680
SAMPLE_RATE = 16000
SNORING_INDEX = 38


def detect_snore(args):
    import numpy as np
    from ai_edge_litert.interpreter import Interpreter

    model = Interpreter(model_path=str(args.model), num_threads=2)
    model.allocate_tensors()
    input_details = model.get_input_details()[0]
    output = next((item for item in model.get_output_details() if item["shape"][-1] == 521), None)
    if input_details["dtype"] != np.float32 or np.prod(input_details["shape"]) != WINDOW or output is None:
        raise ValueError("Use the float32 YAMNet Lite audio classification model (15600 samples, 521 scores).")
    events = []
    with wave.open(str(args.wav), "rb") as stream:
        if (stream.getframerate(), stream.getnchannels(), stream.getsampwidth()) != (SAMPLE_RATE, 1, 2):
            raise ValueError("Convert audio to 16 kHz mono 16-bit PCM WAV first.")
        duration = stream.getnframes() / SAMPLE_RATE
        start = 0
        while start + WINDOW <= stream.getnframes():
            stream.setpos(start)
            samples = np.frombuffer(stream.readframes(WINDOW), dtype="<i2").astype(np.float32) / 32768
            model.set_tensor(input_details["index"], samples.reshape(input_details["shape"]))
            model.invoke()
            score = float(model.get_tensor(output["index"]).reshape(-1)[SNORING_INDEX])
            left, right = start / SAMPLE_RATE, (start + WINDOW) / SAMPLE_RATE
            if score >= args.threshold:
                if events and events[-1][1] >= left:
                    events[-1][1] = right
                else:
                    events.append([left, right])
            start += HOP
    return {"duration": duration, "snore": events, "threshold": args.threshold}


def event_matches(reference, predicted, minimum_iou):
    pairs = []
    for i, (left, right) in enumerate(reference):
        for j, (start, end) in enumerate(predicted):
            overlap = max(0, min(right, end) - max(left, start))
            union = max(right, end) - min(left, start)
            if union > 0 and overlap / union >= minimum_iou:
                pairs.append((overlap / union, i, j))
    used_reference, used_predicted = set(), set()
    for _, i, j in sorted(pairs, reverse=True):
        if i in used_reference or j in used_predicted:
            continue
        used_reference.add(i)
        used_predicted.add(j)
    return len(used_reference)


def sleep_metrics(reference, predicted):
    if len(reference) != len(predicted):
        raise ValueError("Use equal-length, aligned 30-second sleep/awake epoch sequences.")
    if set(reference) - {"sleep", "awake"} or set(predicted) - {"sleep", "awake", "unknown"}:
        raise ValueError("Epoch labels must be sleep/awake, and predictions may also be unknown.")
    actual_sleep = [i for i, label in enumerate(reference) if label == "sleep"]
    estimated_sleep = [i for i, label in enumerate(predicted) if label == "sleep"]
    known_awake = [i for i, label in enumerate(reference) if label == "awake" and predicted[i] != "unknown"]
    coverage = 1 - predicted.count("unknown") / len(predicted) if predicted else 0
    # With unknown epochs, downstream validation must separately measure how often estimates can be reported.
    estimate_total = abs(len(actual_sleep) - len(estimated_sleep)) / 2 if coverage == 1 and actual_sleep else None
    predicted_onset = next((i for i in range(len(predicted) - 2) if predicted[i:i + 3] == ["sleep"] * 3), None)
    onset_error = abs(actual_sleep[0] - predicted_onset) / 2 if actual_sleep and predicted_onset is not None else None
    return coverage, onset_error, estimate_total, len(known_awake), sum(predicted[i] == "awake" for i in known_awake)


def evaluate(args):
    nights = json.loads(args.manifest.read_text())
    if not nights:
        raise ValueError("Provide a nonempty evaluation set.")
    matches = reference_events = predicted_events = duration = 0
    coverages, onset_errors, total_errors = [], [], []
    awake_epochs = correct_awake = 0
    for night in nights:
        if "snore" in night:
            events = night["snore"]
            if not night["duration"] > 0:
                raise ValueError("Evaluation duration must be positive.")
            matches += event_matches(events["reference"], events["predicted"], args.iou)
            reference_events += len(events["reference"])
            predicted_events += len(events["predicted"])
            duration += night["duration"]
        if "epochs" in night:
            epochs = night["epochs"]
            coverage, onset, total, awake, correct = sleep_metrics(epochs["reference"], epochs["predicted"])
            coverages.append(coverage)
            if onset is not None:
                onset_errors.append(onset)
            if total is not None:
                total_errors.append(total)
            awake_epochs += awake
            correct_awake += correct
    return {
        "snore": {
            "precision": matches / predicted_events if predicted_events else None,
            "recall": matches / reference_events if reference_events else None,
            "false_positives_per_hour": (predicted_events - matches) * 3600 / duration if duration else None,
            "reference_events": reference_events, "predicted_events": predicted_events, "recorded_hours": duration / 3600,
        },
        "sleep": {
            "nights": len(coverages),
            "mean_epoch_coverage": mean(coverages) if coverages else None,
            "awake_specificity_on_known_epochs": correct_awake / awake_epochs if awake_epochs else None,
            "onset_mae_minutes": mean(onset_errors) if onset_errors else None,
            "onset_nights": len(onset_errors),
            "total_sleep_mae_minutes": mean(total_errors) if total_errors else None,
            "total_sleep_nights": len(total_errors),
        },
    }


def unit_interval(text):
    value = float(text)
    if not 0 < value <= 1:
        raise argparse.ArgumentTypeError("must be between 0 (exclusive) and 1")
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    detect = commands.add_parser("snore", help="Run YAMNet Lite against a local WAV file.")
    detect.add_argument("model", type=Path)
    detect.add_argument("wav", type=Path)
    detect.add_argument("--threshold", required=True, type=unit_interval, help="Experiment threshold, selected on a separate development set.")
    detect.set_defaults(run=detect_snore)
    score = commands.add_parser("evaluate", help="Evaluate labeled snore intervals and/or aligned sleep epochs.")
    score.add_argument("manifest", type=Path, help='JSON list, each entry optionally contains snore: {reference, predicted}, duration, and/or epochs: {reference, predicted}.')
    score.add_argument("--iou", default=0.3, type=unit_interval)
    score.set_defaults(run=evaluate)
    args = parser.parse_args()
    print(json.dumps(args.run(args), indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
