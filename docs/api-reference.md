# Android-to-Groovy API

The Android app embeds Apache Groovy 6.0.0 using the Android `grooid` runtime. The script engine binds the following objects into each selected script.

## Global objects

- `app`: package/activity inspection and restricted app launch.
- `ui`: immutable accessibility snapshot, unique text lookup, guarded click and scroll.
- `device`: back navigation and cancellable waits.
- `debug`: accessibility hierarchy export and screenshot capability status.
- `log`: structured local operation logging.

## Methods

### app
- `app.currentPackage()` -> String
- `app.currentActivity()` -> String
- `app.launch(packageName)` -> boolean. Currently only `com.tencent.qqmusic` is allowed.

### ui
- `ui.snapshot()` -> snapshot or null. Snapshot data is immutable and belongs to one tree generation.
- `snapshot.textList()` -> List<String>
- `snapshot.hasAll(labels)` -> boolean
- `snapshot.findText(text, exact=true)` -> node only when exactly one match exists
- `snapshot.findAll(text)` -> matching nodes
- Node fields: `text`, `contentDescription`, `viewId`, `className`, `bounds`, `clickable`, `enabled`, `visible`, `depth`
- Node methods: `click()`, `clickParent()`, `parent()`, `children()`
- `ui.scroll(direction, container=null)` -> boolean. Direction accepts `down/forward` or `up/backward`; the app only scrolls a visible scrollable container while QQ Music is foreground.

A click is re-resolved against a fresh tree. It is rejected unless exactly one visible, enabled node matches. The host then clicks that node or its nearest clickable ancestor. A script must take a new snapshot after every click, back action, or scroll.

### device
- `device.back()` -> boolean
- `device.waitForeground(packageName, durationMs)` -> boolean
- `device.wait(durationMs)` -> boolean

Wait durations are capped at 120 seconds and respond to the runtime's stop request.

### debug
- `debug.dumpTree(label)` -> absolute path of a locally saved hierarchy dump.
- `debug.screenshot(label)` -> boolean. Screenshot capture is not yet implemented and currently returns false with a warning in the operation log.

### log
- `log.info(message)`
- `log.warn(message)`
- `log.error(message)`

## Safety and runtime limitations

1. Scripts execute as code inside the app process. Groovy is **not sandboxed**; a script from an untrusted source may access app-process capabilities. Only run scripts from a repository you own and trust.
2. SHA-256 checks file integrity against the downloaded manifest; it does not authenticate the publisher or protect against a compromised repository.
3. Verify package and page before every action.
4. Never scroll unless the expected task-list page is confirmed.
5. Take a fresh snapshot after every click, back action, or scroll.
6. Do not treat a WebView as an external app solely because its content changed.
7. Do not skip actual foreground viewing/listening time or fake completion.
8. If a match is ambiguous, export diagnostics and stop.
9. Stop is cooperative for host waits and interruptible operations. It cannot forcibly terminate arbitrary Groovy code that ignores interruption or loops without calling the host.
