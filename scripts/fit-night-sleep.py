#!/usr/bin/env python3
"""Research baseline for sleep/wake classification with aligned bedside WAV and PSG epochs."""
import argparse
import json
import wave
from pathlib import Path

import numpy as np


RATE = 16_000
EPOCH_SECONDS = 30
ENVELOPE_RATE = 10
FEATURE_VERSION = 1


def epoch_features(pcm):
    signal = pcm.astype(np.float64) / 32768
    blocks = signal.reshape((-1, RATE // ENVELOPE_RATE))
    rms = np.sqrt(np.mean(blocks ** 2, axis=1))
    level = 20 * np.log10(np.maximum(rms, 1e-5))
    spread = np.percentile(level, 90) - np.percentile(level, 10)
    power = np.abs(np.fft.rfft((level - level.mean()) * np.hanning(len(level)))) ** 2
    frequencies = np.fft.rfftfreq(len(level), 1 / ENVELOPE_RATE)
    breathing = power[(frequencies >= .12) & (frequencies <= .55)]
    transients = np.abs(np.diff(level))
    return np.array([
        np.median(level), spread, np.mean(transients), np.mean(transients > 8),
        np.sum(breathing) / max(np.sum(power[1:]), 1e-6),
        np.max(breathing) / max(np.sum(breathing), 1e-6),
        np.mean(np.abs(signal) >= .99),
    ])


def read_epochs(path):
    with wave.open(str(path), "rb") as stream:
        if (stream.getframerate(), stream.getnchannels(), stream.getsampwidth()) != (RATE, 1, 2):
            raise ValueError(f"{path} must be a 16 kHz mono 16-bit PCM WAV.")
        count = RATE * EPOCH_SECONDS
        rows = [
            epoch_features(np.frombuffer(stream.readframes(count), dtype="<i2"))
            for _ in range(stream.getnframes() // count)
        ]
    if not rows:
        raise ValueError(f"{path} has no complete 30-second epochs.")
    return np.stack(rows)


def train(args):
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler

    rows, labels, participants = [], [], set()
    for record in json.loads(args.manifest.read_text()):
        participant = record["participant"]
        if not participant:
            raise ValueError("Each training night needs a participant ID.")
        participants.add(participant)
        features = read_epochs(args.manifest.parent / record["wav"])
        stages = record["epochs"]
        if len(features) != len(stages) or set(stages) - {"sleep", "awake", "unknown"}:
            raise ValueError("Provide a sleep/awake/unknown label for each 30-second audio epoch.")
        for row, stage in zip(features, stages):
            if stage != "unknown" and row[0] > -94 and row[-1] < .02:
                rows.append(row)
                labels.append(stage == "sleep")
    if len(participants) < 2 or set(labels) != {True, False}:
        raise ValueError("Training requires at least two participants and both sleep and awake examples.")
    scaler = StandardScaler().fit(rows)
    classifier = LogisticRegression(class_weight="balanced", max_iter=500).fit(scaler.transform(rows), labels)
    return {
        "version": FEATURE_VERSION,
        "scaler_mean": scaler.mean_.tolist(), "scaler_scale": scaler.scale_.tolist(),
        "weights": classifier.coef_[0].tolist(), "intercept": float(classifier.intercept_[0]),
        "training_participants": sorted(participants),
    }


def predict(args):
    model = json.loads(args.model.read_text())
    if model.get("version") != FEATURE_VERSION or not .5 < args.confidence < 1:
        raise ValueError("Use a matching feature version and a confidence threshold between 0.5 and 1.")
    if not args.participant or args.participant in model["training_participants"]:
        raise ValueError("Use a participant held out from training.")
    features = read_epochs(args.wav)
    logits = ((features - model["scaler_mean"]) / model["scaler_scale"]) @ model["weights"] + model["intercept"]
    scores = 1 / (1 + np.exp(-np.clip(logits, -40, 40)))
    epochs = []
    for score, row in zip(scores, features):
        if row[0] <= -94 or row[-1] >= .02:
            epochs.append("unknown")
        elif score >= args.confidence:
            epochs.append("sleep")
        elif score <= 1 - args.confidence:
            epochs.append("awake")
        else:
            epochs.append("unknown")
    # Require three adjacent sleep epochs to mark a plausible onset.
    onset = next((i * EPOCH_SECONDS for i in range(len(epochs) - 2) if epochs[i:i + 3] == ["sleep"] * 3), None)
    total = epochs.count("sleep") * EPOCH_SECONDS if onset is not None and "unknown" not in epochs else None
    return {"epochs": epochs, "estimated_onset_seconds": onset, "estimated_total_seconds": total}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    training = commands.add_parser("train")
    training.add_argument("manifest", type=Path, help='JSON list of {"participant": "...", "wav": "file.wav", "epochs": [...]}.')
    training.set_defaults(run=train)
    inference = commands.add_parser("predict")
    inference.add_argument("model", type=Path)
    inference.add_argument("wav", type=Path)
    inference.add_argument("--participant", required=True)
    inference.add_argument("--confidence", required=True, type=float)
    inference.set_defaults(run=predict)
    args = parser.parse_args()
    print(json.dumps(args.run(args), indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
