"""Fetch pinned simulator dependencies from their official sources."""
import base64
import hashlib
import io
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def arduino():
    with urllib.request.urlopen("https://downloads.arduino.cc/cores/staging/avr-1.8.6.tar.bz2", timeout=50) as r:
        data = r.read()
    if hashlib.sha256(data).hexdigest() != "ff1d17274b5a952f172074bd36c3924336baefded0232e10982f8999c2f7c3b6":
        raise ValueError("Arduino AVR core integrity mismatch")
    board = ROOT / "vendor" / "arduino-avr"
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        for item in archive:
            if not item.isfile() or "/" not in item.name:
                continue
            name = item.name.lstrip("./").split("/", 1)[-1]
            if not (name.startswith(("cores/arduino/", "variants/standard/")) or name in ("LICENSE", "LICENSE.txt", "platform.txt")):
                continue
            target = (board / name).resolve()
            if not target.is_relative_to(board):
                raise ValueError(name)
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(archive.extractfile(item).read())
    if not (board / "cores/arduino/Arduino.h").exists():
        raise ValueError("Missing core")
    print("Arduino AVR Boards 1.8.6 OK")

def install():
    arduino()
    vendor = ROOT / "vendor"
    vendor.mkdir(exist_ok=True)
    with urllib.request.urlopen("https://registry.npmjs.org/avr8js/-/avr8js-0.21.2.tgz", timeout=35) as r:
        data = r.read()
    if base64.b64encode(hashlib.sha512(data).digest()).decode() != "34BmWrIMenJOU/jP95ODk9epPMgNTsgEyTUMIQNkcXsdNCxu4u0Qg8tEwHY0KetsoUT/1iT0oa+D+ynHx6N/0A==":
        raise ValueError("AVR8js integrity mismatch")
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        for item in archive:
            if not item.isfile():
                continue
            name = item.name.removeprefix("package/")
            if not (name.startswith("dist/esm/") or name in ("LICENSE","LICENSE.md","README.md","package.json")):
                continue
            target = (vendor / "avr8js" / name).resolve()
            if not target.is_relative_to(vendor / "avr8js"):
                raise ValueError(name)
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(archive.extractfile(item).read())
    print("AVR8js 0.21.2 OK",flush=True)
    dest = ROOT / "tools" / "wokwi-cli.exe"
    sha = "45292e3c4f32ba4cfbcc7a457a6df48aad95fdb3269a218cb83423da9dc483b2"
    if dest.is_file() and hashlib.sha256(dest.read_bytes()).hexdigest() == sha:
        return
    with urllib.request.urlopen("https://github.com/wokwi/wokwi-cli/releases/download/v0.29.1/wokwi-cli-win-x64.exe",timeout=100) as r:
        data = r.read()
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError("Wokwi CLI integrity mismatch")
    dest.write_bytes(data)
    print("Wokwi CLI v0.29.1 OK")

if __name__ == "__main__":
    install()
