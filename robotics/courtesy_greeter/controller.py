"""Courtesy Greeter policy. Pure Python; importing this module cannot move a robot.

AI-assisted implementation prepared 2026-12-06. Hardware validation pending.
"""
from dataclasses import dataclass
import math


@dataclass(frozen=True)
class Config:
    stop_cm: float = 35.0
    greet_min_cm: float = 45.0
    greet_max_cm: float = 120.0
    sensor_max_cm: float = 400.0
    max_age_s: float = 0.8
    confirm_frames: int = 3
    release_frames: int = 3
    greeting_s: float = 1.0
    cooldown_s: float = 5.0


@dataclass(frozen=True)
class Observation:
    sampled_at: float
    frame_id: int
    distance_cm: float | None
    card: bool
    camera_ok: bool = True
    operator_stop: bool = False


@dataclass(frozen=True)
class Decision:
    state: str
    command: str
    reason: str


class Controller:
    """Fail closed; faults/stops need a new process and operator re-arming."""

    def __init__(self, config=Config()):
        self.c = config
        self.state = "WAITING"
        self.last_frame = -1
        self.last_now = None
        self.confirmed = 0
        self.released = 0
        self.must_release = False
        self.greeting_until = 0.0
        self.cooldown_until = 0.0

    def decide(self, o: Observation, now: float) -> Decision:
        if self.state in ("FAULT", "STOPPED"):
            return Decision(self.state, "stop", "latched; operator must restart")
        if o.operator_stop:
            self.state = "STOPPED"
            return Decision(self.state, "stop", "operator stop")
        if not math.isfinite(now) or (self.last_now is not None and now < self.last_now):
            self.state = "FAULT"
            return Decision(self.state, "stop", "invalid or reversed monotonic clock")
        self.last_now = now
        age = now - o.sampled_at
        d = o.distance_cm
        if (not math.isfinite(age) or age < 0 or age > self.c.max_age_s
                or not o.camera_ok or d is None or not math.isfinite(d)
                or not 2.0 <= d <= self.c.sensor_max_cm
                or not isinstance(o.frame_id, int) or o.frame_id < 0):
            self.state = "FAULT"
            return Decision(self.state, "stop", "invalid, failed, or stale sensing")
        if o.frame_id < self.last_frame:
            self.state = "FAULT"
            return Decision(self.state, "stop", "camera frame counter reversed")
        fresh = o.frame_id > self.last_frame
        if fresh:
            self.last_frame = o.frame_id
            if not o.card:
                self.released += 1
                if self.released >= self.c.release_frames:
                    self.must_release = False
            else:
                self.released = 0
        if d <= self.c.stop_cm:
            self.state = "BLOCKED"
            self.confirmed = 0
            return Decision(self.state, "stop", "personal-space distance violated")
        in_zone = self.c.greet_min_cm <= d <= self.c.greet_max_cm
        if self.state == "GREETING":
            if not in_zone or not o.card:
                self.state = "COOLDOWN"
                return Decision(self.state, "stop", "greeting interrupted: consent or zone lost")
            if now < self.greeting_until:
                return Decision(self.state, "hold", "bounded greeting in progress")
            self.state = "COOLDOWN"
            return Decision(self.state, "stop", "greeting window complete")
        if now < self.cooldown_until or self.must_release:
            self.confirmed = 0
            self.state = "COOLDOWN"
            return Decision(self.state, "stop", "waiting for cooldown and card removal")
        if not in_zone or not o.card:
            self.confirmed = 0
            self.state = "WAITING"
            return Decision(self.state, "stop", "need card and distance 45-120 cm")
        if fresh:
            self.confirmed += 1
        if self.confirmed < self.c.confirm_frames:
            self.state = "CONFIRMING"
            return Decision(self.state, "stop", "confirming distinct camera frames")
        self.state = "GREETING"
        self.confirmed = 0
        self.released = 0
        self.must_release = True
        self.greeting_until = now + self.c.greeting_s
        self.cooldown_until = self.greeting_until + self.c.cooldown_s
        return Decision(self.state, "greet", "card plus distance confirmed")
