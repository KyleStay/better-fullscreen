"""Render tighter toolbar sizes from the existing gold master without touching store art."""
import argparse
import base64
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "store/assets/icon-gold.png"
SIZES = (16, 24, 32)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check existing toolbar PNGs against regeneration")
    args = parser.parse_args()
    renderer = shutil.which("rsvg-convert")
    if not renderer:
        parser.error("rsvg-convert is required to regenerate the toolbar assets")
    master = base64.b64encode(MASTER.read_bytes()).decode("ascii")
    for size in SIZES:
        # Crop the transparent outer margin only. The original gold raster is unchanged.
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="90 90 1074 1074">'
            f'<image width="1254" height="1254" href="data:image/png;base64,{master}"/>'
            '</svg>'
        ).encode()
        data = subprocess.run([renderer], input=svg, capture_output=True, check=True, timeout=15).stdout
        path = ROOT / f"extension/icons/toolbar-{size}.png"
        if args.check:
            if path.read_bytes() != data:
                raise SystemExit(f"Toolbar asset differs: {path.name}")
        else:
            path.write_bytes(data)


if __name__ == "__main__":
    main()
