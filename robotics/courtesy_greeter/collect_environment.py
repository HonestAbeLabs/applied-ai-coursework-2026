#!/usr/bin/env python3
"""Read-only Pi/software evidence. Does not import pidog or actuate hardware.

No hostname, serial number, IP address, credentials, or username is collected.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import importlib.metadata
import json
from pathlib import Path
import platform
import subprocess
import sys


def read_file(path):
    try:
        return Path(path).read_text().replace("\x00", "").strip()
    except OSError:
        return "UNAVAILABLE"


def command(args):
    try:
        p = subprocess.run(args, capture_output=True, text=True, timeout=5)
        return p.stdout.strip() if p.returncode == 0 else "UNAVAILABLE"
    except (OSError, subprocess.TimeoutExpired):
        return "UNAVAILABLE"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default="environment_evidence.json")
    a = parser.parse_args()
    model = read_file("/proc/device-tree/model")
    versions = {}
    for package in ("pidog", "robot-hat", "picamera2", "numpy"):
        try:
            versions[package] = importlib.metadata.version(package)
        except importlib.metadata.PackageNotFoundError:
            versions[package] = "NOT INSTALLED AS PACKAGE"
    files = {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
             for p in Path(__file__).parent.glob("*.py")}
    result = dict(utc=datetime.now(timezone.utc).isoformat(), board_model=model,
                  is_raspberry_pi_5="Raspberry Pi 5" in model,
                  os_release=read_file("/etc/os-release"), platform=platform.system(),
                  machine=platform.machine(), python=sys.version, packages=versions,
                  temperature=command(["vcgencmd", "measure_temp"]),
                  throttling=command(["vcgencmd", "get_throttled"]),
                  pidog_git_commit=command(["git", "-C", str(Path.home()/"pidog"), "rev-parse", "HEAD"]),
                  code_sha256=files, motors_commanded=False)
    with open(a.output, "x", encoding="utf-8") as f:
        json.dump(result, f, indent=2)
    print("Saved", a.output, "| Pi 5:", result["is_raspberry_pi_5"])


if __name__ == "__main__":
    main()
