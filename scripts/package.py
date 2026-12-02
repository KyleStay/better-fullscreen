"""Build the extension ZIP locally."""
from argparse import ArgumentParser
from pathlib import Path
from subprocess import run
from urllib.parse import urlencode
from xml.etree import ElementTree
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
STORE_ITEM_ID = "kafmeofjcelaphbnbcemcilfhkcigbmd"
UPDATE_NAMESPACE = {"u": "http://www.google.com/update2/response"}


def version_key(version):
    if not isinstance(version, str) or not re.fullmatch(r"(0|[1-9][0-9]{0,4})([.](0|[1-9][0-9]{0,4})){0,3}", version):
        raise ValueError(f"Invalid Chrome extension version {version!r}")
    parts = tuple(int(part) for part in version.split("."))
    if not any(parts) or max(parts) > 65535:
        raise ValueError(f"Invalid Chrome extension version {version!r}")
    return parts + (0,) * (4 - len(parts))


def published_version():
    query = urlencode({
        "response": "updatecheck",
        # Query as a future Chrome version to avoid filtering by minimum browser version.
        "prodversion": "9999.0.0.0",
        "acceptformat": "crx3",
        "x": f"id={STORE_ITEM_ID}&uc",
    })
    try:
        response = run([
            "curl", "-q", "--silent", "--show-error", "--fail", "--max-time", "10",
            "--header", "Cache-Control: no-cache",
            f"https://clients2.google.com/service/update2/crx?{query}",
        ], capture_output=True, text=True)
        if response.returncode:
            raise ValueError(response.stderr.strip() or "Update request failed")
        update = ElementTree.fromstring(response.stdout)
        checks = update.findall(
            f"u:app[@appid='{STORE_ITEM_ID}'][@status='ok']/u:updatecheck[@status='ok']",
            UPDATE_NAMESPACE,
        )
        if len(checks) != 1:
            raise ValueError(f"Expected one update version for item {STORE_ITEM_ID}")
        version = checks[0].get("version")
        version_key(version)
        return version
    except (OSError, ValueError, ElementTree.ParseError) as error:
        raise ValueError(f"Could not verify the published Chrome Web Store version. {error}") from error


def build_zip(output, manifest):
    extension = ROOT / "extension"
    manifest["name"] = manifest["action"]["default_title"] = "Better Fullscreen"
    manifest["background"]["service_worker"] = "background.js"
    manifest["permissions"] = [permission for permission in manifest["permissions"] if permission != "scripting"]
    manifest.pop("key", None)
    manifest.pop("externally_connectable", None)
    files = {}
    for path in sorted(p for p in extension.rglob("*") if p.is_file()):
        name = path.relative_to(extension).as_posix()
        if name == "dev-background.js":
            continue
        data = path.read_bytes()
        if name == "manifest.json":
            data = (json.dumps(manifest, indent=2) + "\n").encode()
        if name in ("background.js", "bridge.js", "page.js"):
            marker = b'const BUILD = "dev";'
            assert data.count(marker) == 1, f"Expected one build marker in {name}"
            data = data.replace(marker, b'const BUILD = "release";')
        files[name] = data
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in files.items():
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)
    return files


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--fixture-dir", type=Path, help="Write fixture.zip for offline QA")
    args = parser.parse_args()
    manifest = json.loads((ROOT / "extension/manifest.json").read_text())
    version = manifest["version"]
    if args.fixture_dir is not None:
        output = args.fixture_dir / "fixture.zip"
        build_zip(output, manifest)
        print(output)
        return

    try:
        candidate = version_key(version)
        if version != json.loads((ROOT / "package.json").read_text())["version"]:
            raise ValueError("Set the same version in extension/manifest.json and package.json.")
        published = published_version()
        if candidate <= version_key(published):
            raise ValueError(
                f"Version {version} must be higher than published version {published}. "
                "Bump extension/manifest.json and package.json before packaging."
            )
    except ValueError as error:
        raise SystemExit(f"Packaging stopped. {error}") from None

    artifacts = ROOT / "artifacts"
    output = artifacts / f"better-fullscreen-{version}.zip"
    files = build_zip(output, manifest)
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    (artifacts / "checksums.txt").write_text(f"{digest}  {output.name}\n")
    (artifacts / "manifest.json").write_text(json.dumps({
        "name": manifest["name"], "version": version,
        "source": "uncommitted workspace snapshot", "archive": output.name,
        "published_version_at_build": published,
        "sha256": digest, "runtime_verification": "unverified; see repository docs/qa.md",
        "files": [{"path": name, "sha256": hashlib.sha256(data).hexdigest()} for name, data in files.items()]
    }, indent=2) + "\n")
    print(f"Chrome Web Store {published} → local {version}\n{output}\nSHA256 {digest}")


if __name__ == "__main__":
    main()
