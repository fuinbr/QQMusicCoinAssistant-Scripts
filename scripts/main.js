/*
 * QQ Music coin-task page inspector.
 * Runtime: Rhino JavaScript interpreter (optimizationLevel = -1).
 * This version only inspects the current page; it does not click tasks.
 */
(function main() {
    "use strict";
    var QQ_MUSIC = "com.tencent.qqmusic";
    log.info("JavaScript script started (Rhino)");
    var packageName = app.currentPackage();
    log.info("Foreground package: " + packageName);
    if (packageName !== QQ_MUSIC) {
        log.info("QQ Music is not foreground; launching it");
        if (!app.launch(QQ_MUSIC)) {
            log.error("Unable to launch QQ Music");
            return;
        }
        if (!device.waitForeground(QQ_MUSIC, 15000)) {
            log.error("QQ Music did not become foreground in time");
            debug.dumpTree("launch-timeout");
            return;
        }
    }
    var page = ui.snapshot();
    if (page === null) {
        log.error("No active accessibility root; stopping safely");
        debug.dumpTree("empty-snapshot");
        return;
    }
    var labels = page.textList();
    var count = Math.min(labels.size(), 80);
    var visible = [];
    for (var i = 0; i < count; i++) visible.push(String(labels.get(i)));
    log.info("Initial accessibility snapshot captured");
    log.info("Visible labels: " + visible.join(" | "));
    debug.dumpTree("initial-page");
    log.info("Inspection-only script finished; no task was clicked");
}());
