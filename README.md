# QQMusicCoinAssistant Scripts

Independent Groovy scripts for the native Android QQ Music Coin Assistant.

## Channels
- `stable`: scripts intended for normal use.
- `dev`: scripts under active development.

## Runtime contract
Scripts run inside the Android app's embedded Apache Groovy 6.0.0 Android runtime. The app provides the host APIs documented in `docs/api-reference.md`. The runtime is not a security sandbox: scripts execute in the app process, so only use repositories and scripts you own and trust. The app exposes a deliberately limited host API, but Groovy code must still be treated as executable code.

## Safety
- Do not fabricate video, ad, listening, or browsing time.
- Do not bypass human verification or platform restrictions.
- Confirm the current page before any click or scroll.
- Re-snapshot the accessibility tree after every navigation or UI mutation.
- On an ambiguous match, log diagnostics and stop rather than guessing.

## Development
Edit scripts in this repository. The Android app checks `manifest.json`, downloads the selected channel, verifies SHA-256 hashes, and caches the last known-good version locally. In the app, select a downloaded script and tap **Run selected script**; use **Stop current script** to send a cooperative cancellation request. A script that loops without calling the host APIs may not respond to stop.

## Script catalog

The app reads the `scripts` array in `manifest.json`. Each entry has a stable `id`, display `name`, optional `description`, `entrypoint`, SHA-256 of the exact UTF-8 file contents, and script `version`. Add another entry to make it appear in the app's script picker. The app's **Get / Update scripts** action refreshes the manifest and downloads every listed script; each file is hash-verified before it is made selectable. Scripts are cached by version so a failed update does not replace the previous known-good copy.

Example entry:

```json
{
  "id": "video-task",
  "name": "看视频任务",
  "description": "看视频任务流程",
  "entrypoint": "scripts/video-task.groovy",
  "sha256": "<64-character SHA-256>",
  "version": "0.1.0"
}
```

Only publish scripts you control and trust. SHA-256 verifies file integrity; it does not authenticate the repository publisher.
