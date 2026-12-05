# QQMusicCoinAssistant Scripts

Independent Rhino JavaScript scripts for the native Android QQ Music Coin Assistant.

## Channels
- `stable`: scripts intended for normal use.
- `dev`: scripts under active development.

## Runtime contract
Scripts run inside the Android app's embedded Mozilla Rhino 1.7.15.1 JavaScript runtime. The app provides the host APIs documented in `docs/api-reference.md`. The runtime is not a security sandbox: scripts execute in the app process, so only use repositories and scripts you own and trust. The app exposes a deliberately limited host API, but JavaScript code must still be treated as executable code.

## Safety
- Do not fabricate video, ad, listening, or browsing time.
- Do not bypass human verification or platform restrictions.
- Confirm the current page before any click or scroll.
- Re-snapshot the accessibility tree after every navigation or UI mutation.
- On an ambiguous match, log diagnostics and stop rather than guessing.


## Reusable JavaScript script kit

The Android runtime executes JavaScript with Rhino ES6. The reusable helper library is at `lib/qq-script-kit.js`. It exposes:

- `Action.clickText(["按钮文字", "备用文字"])`, `Action.clickId(resourceId)`, `Action.clickAt(x, y)`, `Action.back()`, `Action.scroll("down")`
- `Page.define("页面名", profile)`, `Page.is("页面名")`, `Page.hasText("文字")`, `Page.hasAllText([...])`, `Page.hasAnyText([...])`
- `Page.capture("采集说明")` logs package/activity/text/resource-id features; `Page.dump("标签")` exports the full accessibility tree.
- `Wait.seconds(5)`, `Wait.page("页面名", timeoutMs)`, `Wait.text("文字", timeoutMs)`
- `Flow.step("步骤名", fn)` and `Flow.sub("子流程名", fn)`

The helper is intentionally a copy-in library: because the runtime currently evaluates one selected JavaScript entrypoint and does not provide a module loader, copy the contents of `lib/qq-script-kit.js` to the top of a demo or task script before running it. The files under `examples/` are readable source templates; three bundled runnable copies are also published in the script picker.

### Examples

- `examples/01-main-and-subflows.js`: main flow plus reusable subflows, navigation, page checks, waits and one-task processing.
- `examples/02-page-feature-branch.js`: capture current page features and branch with if/else based on page profiles.
- `examples/03-list-loop-and-retry.js`: guarded list scan, finite loop, scrolling and page revalidation.

### Page profile format

```javascript
Page.define("金币中心", {
    package: "com.tencent.qqmusic",
    activityContains: "Activity",       // optional
    allText: ["金币中心"],               // every item must exist
    anyText: ["看视频领金币", "赚金币"],  // at least one must exist
    anyResourceIds: ["com.tencent.qqmusic:id/example"],
    hitText: ["金币中心", "赚金币"],
    minTextHits: 2
});

if (Page.is("金币中心")) {
    Action.clickText(["看视频领金币", "去看视频"]);
}
```

Use the current page capture output to choose stable text and resource IDs. Avoid relying on the full `signature` hash for page identity because dynamic counters, ads, and list contents can change it. A profile should use a combination of package, stable activity fragments, visible text, and resource IDs. Every navigation/action must be followed by a fresh snapshot/page check. Click helpers refuse ambiguous matches instead of guessing.

## Shared Windows learning libraries

Windows learning mode stores reusable controls in `control_library.json` and page recognition profiles in `page_library.json`. In the Windows page-library tab (or script manager), use **Publish control/page libraries to GitHub** to merge and publish both files to `data/` in this repository. The operation requires a GitHub Fine-grained Token with Contents read/write access to this repository.

The Android and Windows **Update scripts** actions download these shared JSON libraries together with the JavaScript runtime kit and task scripts. Each client caches the downloaded resources locally for offline use. Windows local records override records with the same `key`; other records already published to GitHub are preserved.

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
  "entrypoint": "scripts/video-task.js",
  "version": "0.1.0"
}
```

Only publish scripts you control and trust. SHA-256 verifies file integrity; it does not authenticate the repository publisher.


## Add scripts directly on GitHub (no manual SHA-256)

You can create or edit JavaScript files using GitHub's web editor. No local upload,
terminal, or manual hash calculation is required.

1. Create the script under `scripts/`, for example `scripts/daily-check.js`.
2. Edit `manifest.json` in GitHub and add one object to the `scripts` array:

   ```json
   {
     "id": "daily-check",
     "name": "每日检查",
     "description": "执行每日检查任务",
     "entrypoint": "scripts/daily-check.js",
     "version": "0.1.0"
   }
   ```

   Do not add a `sha256` field. You may omit the `files` entry too.
3. Commit the changes to `main`. GitHub Actions automatically calculates SHA-256
   for every catalog script and rebuilds the script entries in `files`.
4. Wait for **Generate script manifest hashes** to finish, then use **Update scripts**
   in the Android app.

The generator fails if an entrypoint is missing, a script ID is duplicated, or a path
is invalid. SHA-256 is still generated and used by Android to detect corrupted or
unexpected downloads; you simply no longer need to calculate it yourself.

Scripts without a SHA-256 are accepted by the Android app as a compatibility fallback,
but the recommended workflow is to let GitHub Actions generate the hash before updating
the app.
