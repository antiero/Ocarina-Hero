"""Monophonic pitch detection (YIN) and note tracking for the HORI Electric Ocarina.

The ocarina only sounds while its PLAY button is held, and it plays one clean
note at a time, so a level gate plus a pitch tracker is enough to recover
note-on / note-off events from its headphone output.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np


def level_db(frame: np.ndarray) -> float:
    """RMS level of a frame in dBFS (-120 for silence)."""
    rms = float(np.sqrt(np.mean(np.square(frame, dtype=np.float64))))
    return 20.0 * math.log10(rms) if rms > 1e-6 else -120.0


def yin(frame: np.ndarray, sr: int, fmin: float = 150.0, fmax: float = 2000.0,
        threshold: float = 0.15) -> tuple[float, float]:
    """Estimate the fundamental frequency of `frame` with the YIN algorithm.

    Returns (frequency_hz, confidence). Frequency is 0.0 when no periodic
    signal was found. Confidence is 1 - the normalised difference at the
    chosen lag, so a clean tone is close to 1.0.
    """
    x = np.asarray(frame, dtype=np.float64)
    x = x - x.mean()
    n = len(x)
    tau_max = min(int(sr / fmin) + 1, n // 2)
    tau_min = max(2, int(sr / fmax))
    w = n - tau_max  # integration window
    if w <= 0 or tau_min >= tau_max:
        return 0.0, 0.0

    # Difference function d(tau) = sum_j (x[j] - x[j+tau])^2, j < w, via FFT.
    size = 1 << (n + w - 1).bit_length()
    corr = np.fft.irfft(np.conj(np.fft.rfft(x[:w], size)) * np.fft.rfft(x, size), size)
    corr = corr[: tau_max + 1]
    energy = np.concatenate(([0.0], np.cumsum(x * x)))
    e0 = energy[w]
    e_tau = energy[w: w + tau_max + 1] - energy[: tau_max + 1]
    d = np.maximum(e0 + e_tau - 2.0 * corr, 0.0)

    # Cumulative mean normalised difference.
    cmnd = np.ones_like(d)
    running = np.cumsum(d[1:])
    taus = np.arange(1, tau_max + 1)
    with np.errstate(divide="ignore", invalid="ignore"):
        cmnd[1:] = np.where(running > 0, d[1:] * taus / running, 1.0)

    # First dip below the threshold, then walk down to its local minimum.
    tau = -1
    for t in range(tau_min, tau_max):
        if cmnd[t] < threshold:
            while t + 1 < tau_max and cmnd[t + 1] < cmnd[t]:
                t += 1
            tau = t
            break
    if tau == -1:
        tau = tau_min + int(np.argmin(cmnd[tau_min:tau_max]))

    confidence = float(max(0.0, 1.0 - cmnd[tau]))

    # Parabolic interpolation for sub-sample accuracy.
    if 1 <= tau < tau_max:
        a, b, c = cmnd[tau - 1], cmnd[tau], cmnd[tau + 1]
        denom = a - 2 * b + c
        shift = 0.5 * (a - c) / denom if denom != 0 else 0.0
        if abs(shift) > 1:
            shift = 0.0
    else:
        shift = 0.0
    period = tau + shift
    if period <= 0:
        return 0.0, 0.0
    return sr / period, confidence


def hz_to_midi(freq: float) -> float:
    return 69.0 + 12.0 * math.log2(freq / 440.0)


NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def note_name(note: int) -> str:
    return f"{NOTE_NAMES[note % 12]}{note // 12 - 1}"


@dataclass(frozen=True)
class NoteEvent:
    kind: str  # "on" or "off"
    note: int
    velocity: int = 0
    time: float = 0.0  # seconds, filled in by the caller


@dataclass
class TrackerSettings:
    on_threshold_db: float = -45.0    # level needed to start a note
    off_threshold_db: float = -50.0   # level below which a held note ends
    min_confidence: float = 0.80      # YIN confidence needed to trust a pitch
    onset_frames: int = 2             # consistent frames before a new note
    release_frames: int = 2           # quiet/unpitched frames before note-off
    hysteresis: float = 0.35          # extra semitones before leaving a held note
    transpose: int = 0                # semitones added to every note
    fixed_velocity: int | None = None # None = derive velocity from level
    velocity_floor_db: float = -45.0  # level mapped to the lowest velocity
    velocity_ceiling_db: float = -6.0 # level mapped to velocity 127


class NoteTracker:
    """Turns per-frame (frequency, confidence, level) into note events."""

    def __init__(self, settings: TrackerSettings | None = None):
        self.s = settings or TrackerSettings()
        self.current: int | None = None       # sounding note (before transpose)
        self._candidate: int | None = None
        self._candidate_count = 0
        self._quiet_count = 0

    def _velocity(self, db: float) -> int:
        if self.s.fixed_velocity is not None:
            return self.s.fixed_velocity
        lo, hi = self.s.velocity_floor_db, self.s.velocity_ceiling_db
        frac = (db - lo) / (hi - lo) if hi > lo else 1.0
        return int(round(40 + 87 * min(1.0, max(0.0, frac))))

    def _out(self, note: int) -> int:
        return min(127, max(0, note + self.s.transpose))

    def process(self, freq: float, confidence: float, db: float) -> list[NoteEvent]:
        s = self.s
        gate = s.off_threshold_db if self.current is not None else s.on_threshold_db
        voiced = freq > 0 and confidence >= s.min_confidence and db >= gate
        events: list[NoteEvent] = []

        if not voiced:
            self._candidate, self._candidate_count = None, 0
            if self.current is not None:
                self._quiet_count += 1
                if self._quiet_count >= s.release_frames:
                    events.append(NoteEvent("off", self._out(self.current)))
                    self.current = None
                    self._quiet_count = 0
            return events

        self._quiet_count = 0
        midi = hz_to_midi(freq)
        nearest = int(round(midi))

        # Stay on the held note unless the pitch clearly moved away from it.
        if self.current is not None and abs(midi - self.current) < 0.5 + s.hysteresis:
            self._candidate, self._candidate_count = None, 0
            return events

        if nearest == self._candidate:
            self._candidate_count += 1
        else:
            self._candidate, self._candidate_count = nearest, 1

        if self._candidate_count >= s.onset_frames:
            new = self._candidate
            # Legato: start the new note before ending the old one.
            events.append(NoteEvent("on", self._out(new), self._velocity(db)))
            if self.current is not None:
                events.append(NoteEvent("off", self._out(self.current)))
            self.current = new
            self._candidate, self._candidate_count = None, 0
        return events

    def flush(self) -> list[NoteEvent]:
        """End any held note (call on shutdown)."""
        if self.current is None:
            return []
        ev = NoteEvent("off", self._out(self.current))
        self.current = None
        return [ev]


class Analyzer:
    """Feeds audio blocks through a sliding window into YIN and the tracker."""

    def __init__(self, sr: int, window: int = 1024, hop: int = 256,
                 fmin: float = 150.0, fmax: float = 2000.0,
                 settings: TrackerSettings | None = None):
        if hop > window:
            raise ValueError("hop must not exceed window")
        self.sr, self.window, self.hop = sr, window, hop
        self.fmin, self.fmax = fmin, fmax
        self.tracker = NoteTracker(settings)
        self._buf = np.zeros(window, dtype=np.float64)
        self._pending = np.zeros(0, dtype=np.float64)
        self.samples_seen = 0
        self.last = (0.0, 0.0, -120.0)  # freq, confidence, level for monitoring

    def feed(self, block: np.ndarray) -> list[NoteEvent]:
        """Add mono samples; returns events with times in seconds."""
        self._pending = np.concatenate((self._pending, np.asarray(block, dtype=np.float64)))
        events: list[NoteEvent] = []
        while len(self._pending) >= self.hop:
            chunk, self._pending = self._pending[: self.hop], self._pending[self.hop:]
            self._buf = np.concatenate((self._buf[self.hop:], chunk))
            self.samples_seen += self.hop
            db = level_db(self._buf[-self.hop * 2:])
            freq, conf = yin(self._buf, self.sr, self.fmin, self.fmax) if db > -90 else (0.0, 0.0)
            self.last = (freq, conf, db)
            t = self.samples_seen / self.sr
            for ev in self.tracker.process(freq, conf, db):
                events.append(NoteEvent(ev.kind, ev.note, ev.velocity, t))
        return events

    def flush(self) -> list[NoteEvent]:
        t = self.samples_seen / self.sr
        return [NoteEvent(e.kind, e.note, e.velocity, t) for e in self.tracker.flush()]
