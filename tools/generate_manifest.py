#!/usr/bin/env python3
"""Generate manifest SHA-256 values and bump versions for changed scripts/shared runtime."""
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "manifest.json"


def changed_script_paths():
    before = os.environ.get("MANIFEST_BASE_SHA", "").strip()
    after = os.environ.get("MANIFEST_HEAD_SHA", "").strip()
    if before and after and set(before) != {"0"}:
        result = subprocess.run(
            ["git", "diff", "--name-only", before, after, "--", "scripts/", "lib/"],
            cwd=ROOT, check=True, capture_output=True, text=True,
        )
        return {line.strip() for line in result.stdout.splitlines() if line.strip()}

    # Local/manual fallback: inspect the latest commit.
    result = subprocess.run(
        ["git", "diff", "--name-only", "HEAD^", "HEAD", "--", "scripts/", "lib/"],
        cwd=ROOT, check=False, capture_output=True, text=True,
    )
    return {line.strip() for line in result.stdout.splitlines() if line.strip()}


def bump_patch(value, field_name):
    value = str(value or "0.1.0")
    match = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", value)
    if not match:
        raise SystemExit(f"Invalid {field_name} semantic version: {value!r}")
    major, minor, patch = (int(part) for part in match.groups())
    return f"{major}.{minor}.{patch + 1}"


def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    scripts = manifest.get("scripts")
    if not isinstance(scripts, list) or not scripts:
        raise SystemExit("manifest.json: scripts must be a non-empty array")

    changed = changed_script_paths()
    changed_scripts = {path for path in changed if path.startswith("scripts/") and path.endswith(".js")}
    changed_shared = {path for path in changed if path.startswith("lib/") and path.endswith(".js")}

    seen_ids = set()
    script_paths = set()
    bumped = []
    for item in scripts:
        script_id = item.get("id")
        path = item.get("entrypoint")
        if not script_id or script_id in seen_ids:
            raise SystemExit(f"Missing or duplicate script id: {script_id!r}")
        seen_ids.add(script_id)
        if not isinstance(path, str) or not path.startswith("scripts/") or ".." in Path(path).parts:
            raise SystemExit(f"Invalid script entrypoint: {path!r}")
        if Path(path).suffix.lower() != ".js":
            raise SystemExit(f"Unsupported script type: {path}")
        file_path = ROOT / path
        if not file_path.is_file():
            raise SystemExit(f"Script file does not exist: {path}")

        item["sha256"] = hashlib.sha256(file_path.read_bytes()).hexdigest()
        item.setdefault("version", "0.1.0")
        if path in changed_scripts:
            old_version = item["version"]
            item["version"] = bump_patch(old_version, f"{script_id}.version")
            bumped.append(f"{script_id}: {old_version} -> {item['version']}")
        script_paths.add(path)

    # Bump the catalog version once per push that changes task or shared-runtime JS.
    if changed_scripts or changed_shared:
        old_catalog_version = manifest.get("scriptVersion", "0.1.0")
        manifest["scriptVersion"] = bump_patch(old_catalog_version, "scriptVersion")
        print(f"scriptVersion: {old_catalog_version} -> {manifest['scriptVersion']}")
    else:
        print("No script or shared-runtime source changes detected; version numbers unchanged.")

    # Preserve shared runtime/data files, but rebuild all script entries from the catalog.
    old_files = manifest.get("files", [])
    shared_paths = []
    for item in old_files:
        path = item.get("path") if isinstance(item, dict) else None
        if path and not path.startswith("scripts/") and path not in shared_paths:
            shared_paths.append(path)

    files = []
    for path in sorted(script_paths):
        digest = next(item["sha256"] for item in scripts if item["entrypoint"] == path)
        files.append({"path": path, "sha256": digest})
    for path in shared_paths:
        file_path = ROOT / path
        if not file_path.is_file():
            raise SystemExit(f"Shared file listed in manifest does not exist: {path}")
        entry = {"path": path}
        if file_path.suffix.lower() in {".js", ".json"}:
            entry["sha256"] = hashlib.sha256(file_path.read_bytes()).hexdigest()
        files.append(entry)

    manifest["files"] = files
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Updated hashes for {len(scripts)} scripts and {len(files)} downloadable files.")
    for line in bumped:
        print("Bumped task version: " + line)


if __name__ == "__main__":
    main()
