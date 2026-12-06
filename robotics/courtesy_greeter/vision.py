"""Deterministic green-card segmentation; no downloaded models or network.

This is a visual cue, NOT identity recognition or a secure consent mechanism.
Input is rows of RGB triples. Picamera2 BGR888 supplies this channel order.
"""
from colorsys import rgb_to_hsv
from dataclasses import dataclass


@dataclass(frozen=True)
class Detection:
    card: bool
    area_fraction: float
    fill_fraction: float
    bbox: tuple | None
    reason: str


def detect_card(rgb) -> Detection:
    h = len(rgb)
    w = len(rgb[0]) if h else 0
    if h < 8 or w < 8 or any(len(row) != w for row in rgb):
        raise ValueError("Expected rectangular RGB frame, at least 8 x 8")
    mask = set()
    for y, row in enumerate(rgb):
        for x, pixel in enumerate(row):
            if len(pixel) != 3:
                raise ValueError("Expected RGB triples")
            r, g, b = (float(v) for v in pixel)
            if not all(0 <= v <= 255 for v in (r, g, b)):
                raise ValueError("RGB values must be finite and within 0-255")
            hue, sat, val = rgb_to_hsv(r / 255, g / 255, b / 255)
            if 0.22 <= hue <= 0.45 and sat >= 0.45 and val >= 0.25:
                mask.add((x, y))
    largest = []
    while mask:
        seed = mask.pop()
        component = [seed]
        stack = [seed]
        while stack:
            x, y = stack.pop()
            for p in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
                if p in mask:
                    mask.remove(p)
                    component.append(p)
                    stack.append(p)
        if len(component) > len(largest):
            largest = component
    if not largest:
        return Detection(False, 0.0, 0.0, None, "no green component")
    xs, ys = zip(*largest)
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    width, height = x1-x0+1, y1-y0+1
    area = len(largest)/(w*h)
    fill = len(largest)/(width*height)
    centered = 0.25 <= (x0+x1+1)/(2*w) <= 0.75
    accepted = (0.04 <= area <= 0.45 and fill >= 0.75
                and 0.6 <= width/height <= 1.7 and centered)
    return Detection(accepted, area, fill, (x0, y0, x1, y1),
                     "green card geometry accepted" if accepted else "green geometry rejected")


def fixture(kind="green", width=64, height=48):
    """Synthetic test pixels. Never describe these as robot photographs."""
    frame = [[(70, 70, 70) for _ in range(width)] for _ in range(height)]
    colors = {"green": (20, 190, 40), "red": (220, 30, 30),
              "blue": (20, 30, 220), "dark": (3, 20, 5)}
    if kind in colors:
        for y in range(14, 34):
            for x in range(22, 42):
                frame[y][x] = colors[kind]
    elif kind == "background":
        frame = [[(0, 200, 0) for _ in range(width)] for _ in range(height)]
    elif kind == "noise":
        for y in range(0, height, 3):
            for x in range(0, width, 3):
                frame[y][x] = (0, 200, 0)
    elif kind == "offcenter":
        for y in range(14, 34):
            for x in range(0, 20):
                frame[y][x] = (0, 200, 0)
    return frame
