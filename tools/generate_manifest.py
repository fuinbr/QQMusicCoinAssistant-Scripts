#!/usr/bin/env python3
"""Generate manifest SHA-256 values and the downloadable files list."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "manifest.json"

def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    scripts = manifest.get("scripts")
    if not isinstance(scripts, list) or not scripts:
        raise SystemExit("manifest.json: scripts must be a non-empty array")

    seen_ids = set()
    script_paths = set()
    for item in scripts:
        script_id = item.get("id")
        path = item.get("entrypoint")
        if not script_id or script_id in seen_ids:
            raise SystemExit(f"Missing or duplicate script id: {script_id!r}")
        seen_ids.add(script_id)
        if not isinstance(path, str) or not path.startswith("scripts/") or ".." in Path(path).parts:
            raise SystemExit(f"Invalid script entrypoint: {path!r}")
        if Path(path).suffix.lower() not in {".js", ".groovy"}:
            raise SystemExit(f"Unsupported script type: {path}")
        file_path = ROOT / path
        if not file_path.is_file():
            raise SystemExit(f"Script file does not exist: {path}")
        digest = hashlib.sha256(file_path.read_bytes()).hexdigest()
        item["sha256"] = digest
        item.setdefault("version", "0.1.0")
        script_paths.add(path)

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
        files.append({"path": path})

    manifest["files"] = files
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Updated hashes for {len(scripts)} scripts and {len(files)} downloadable files.")

if __name__ == "__main__":
    main()
