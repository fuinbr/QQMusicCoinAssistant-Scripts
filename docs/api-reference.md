# Android-to-JavaScript API

The Android app embeds Mozilla Rhino 1.7.15.1. Scripts run in Rhino interpreter mode with optimizationLevel = -1, so the engine does not generate JVM class files for Android ART to load.

## Global objects

- app: package/activity inspection and restricted app launch.
- ui: immutable accessibility snapshot, unique text lookup, guarded click and scroll.
- device: back navigation and cancellable waits.
- debug: accessibility hierarchy export and screenshot capability status.
- log: structured local operation logging.

## Methods

### app
- app.currentPackage() -> String
- app.currentActivity() -> String
- app.launch(packageName) -> boolean. Currently only com.tencent.qqmusic is allowed.

### ui
- ui.snapshot() -> snapshot or null.
- snapshot.textList() -> Java List<String>; use size() and get(index) from JavaScript.
- snapshot.hasAll(labels) -> boolean
- snapshot.findText(text, exact) -> node only when exactly one match exists; exact defaults to true.
- snapshot.findAll(text, exact) -> matching nodes; exact defaults to false.
- Node fields: text, contentDescription, viewId, className, bounds, clickable, enabled, visible, depth.
- Node methods: click(), clickParent(), parent(), children().
- ui.scroll(direction, null) -> boolean. Direction accepts down/forward or up/backward; pass the second argument explicitly as null.

A click is re-resolved against a fresh tree. It is rejected unless exactly one visible, enabled node matches. A script must take a new snapshot after every click, back action, or scroll.

### device
- device.back() -> boolean
- device.waitForeground(packageName, durationMs) -> boolean
- device.wait(durationMs) -> boolean

Wait durations are capped at 120 seconds. Rhino's instruction observer checks the stop request periodically, allowing CPU-bound JavaScript loops to be interrupted.

### debug
- debug.dumpTree(label) -> absolute path of a locally saved hierarchy dump.
- debug.screenshot(label) -> boolean. Screenshot capture is not yet implemented and currently returns false with a warning in the operation log.

### log
- log.info(message)
- log.warn(message)
- log.error(message)

## JavaScript example

    (function () {
        var page = ui.snapshot();
        if (page === null) {
            log.warn("No accessibility page is available");
            return;
        }
        var labels = page.textList();
        var visible = [];
        for (var i = 0; i < Math.min(labels.size(), 80); i++) {
            visible.push(String(labels.get(i)));
        }
        log.info(visible.join(" | "));
    }());

## Safety and runtime limitations

1. Scripts execute as code inside the app process. Rhino is not a security sandbox; only run scripts from a repository you own and trust.
2. SHA-256 checks file integrity against the downloaded manifest; it does not authenticate the publisher.
3. Verify package and page before every action.
4. Never scroll unless the expected task-list page is confirmed.
5. Take a fresh snapshot after every click, back action, or scroll.
6. Do not treat a WebView as an external app solely because its content changed.
7. Do not skip actual foreground viewing/listening time or fake completion.
8. If a match is ambiguous, export diagnostics and stop.
9. Stop is cooperative for host waits and checked periodically by Rhino's instruction observer. It cannot safely interrupt a long-running native Java method that does not return.
