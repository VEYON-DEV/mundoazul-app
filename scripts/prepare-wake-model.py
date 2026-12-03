#!/usr/bin/env python3
"""Prepare the pinned, public Apache-2.0 Spanish model for an offline Android build."""
import argparse
import hashlib
import json
import urllib.request
import zipfile
from pathlib import Path

MODEL = "vosk-model-small-es-0.42"
SHA256 = "09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f"
URL = f"https://alphacephei.com/vosk/models/{MODEL}.zip"
ROOT = Path(__file__).resolve().parents[1]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Use an already downloaded archive without network access")
    args = parser.parse_args()
    archive = args.archive or ROOT / ".dev-logs/wake-model" / (MODEL + ".zip")
    if not archive.exists():
        if args.archive:
            raise SystemExit("Archive does not exist")
        archive.parent.mkdir(parents=True, exist_ok=True)
        temporary = archive.with_suffix(".downloading")
        with urllib.request.urlopen(URL, timeout=30) as source, temporary.open("wb") as output:
            total = 0
            while block := source.read(65536):
                total += len(block)
                if total > 45_000_000:
                    raise SystemExit("Unexpected archive size")
                output.write(block)
        temporary.rename(archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA256:
        raise SystemExit("Model archive checksum mismatch; nothing was installed")
    destination = ROOT / "apps/mobile/modules/companion/android/src/main/assets/mundo-wake-es-0.42"
    manifest = []
    with zipfile.ZipFile(archive) as bundle:
        files = [entry for entry in bundle.infolist() if not entry.is_dir()]
        if len(files) > 40 or sum(entry.file_size for entry in files) > 100_000_000:
            raise SystemExit("Unexpected model contents")
        for entry in files:
            relative = Path(entry.filename).relative_to(MODEL)
            if relative.is_absolute() or ".." in relative.parts:
                raise SystemExit("Unsafe archive member")
            data = bundle.read(entry)
            path = destination / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            manifest.append({"path": relative.as_posix(), "sha256": hashlib.sha256(data).hexdigest()})
    (destination / "manifest.json").write_text(json.dumps({"model": MODEL, "archiveSha256": SHA256,
        "source": URL, "license": "Apache-2.0", "files": manifest}, indent=2) + "\n")
    print(f"Prepared {len(manifest)} verified public model files; runtime needs no download.")

if __name__ == "__main__":
    main()
