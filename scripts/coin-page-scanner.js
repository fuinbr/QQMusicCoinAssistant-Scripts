/* QQ Music coin-page scanner - Rhino ES6 interpreter mode.
 * Read-only diagnostic helper: reports text matches, resource IDs and clickable ancestors.
 * It deliberately does not click, scroll, install, download or launch external apps.
 */
(function () {
    "use strict";

    var QQ = "com.tencent.qqmusic";
    var TERMS = [
        "我的",
        "领现金",
        "金币中心",
        "赚金币",
        "兑好礼",
        "看视频",
        "看视频领金币",
        "看视频得高额金币",
        "看视频拆现金红包",
        "浏览5秒",
        "恭喜您获得",
        "查看详情",
        "关闭",
        "去看看",
        "领金币"
    ];
    var MAX_MATCHES_PER_TERM = 8;
    var MAX_ANCESTORS = 6;

    function str(value) {
        if (value === null || value === undefined) return "";
        return String(value);
    }

    function field(node, name) {
        try { return str(node[name]); } catch (e) { return ""; }
    }

    function nodeSummary(node, level) {
        return "level=" + level +
            " text=\"" + field(node, "text") + "\"" +
            " contentDescription=\"" + field(node, "contentDescription") + "\"" +
            " viewId=\"" + field(node, "viewId") + "\"" +
            " class=\"" + field(node, "className") + "\"" +
            " clickable=" + field(node, "clickable") +
            " enabled=" + field(node, "enabled") +
            " visible=" + field(node, "visible") +
            " depth=" + field(node, "depth") +
            " bounds=\"" + field(node, "bounds") + "\"";
    }

    function listSize(list) {
        try { return list === null ? 0 : list.size(); } catch (e) { return 0; }
    }

    function scanTerm(snapshot, term) {
        var matches;
        try {
            matches = snapshot.findAll(term, false);
        } catch (e) {
            log.warn("[页面扫描] findAll 失败：" + term + " / " + e);
            return;
        }

        var count = listSize(matches);
        if (count === 0) return;

        log.info("[页面扫描] 关键词=\"" + term + "\"，匹配数量=" + count);
        var limit = Math.min(count, MAX_MATCHES_PER_TERM);

        for (var i = 0; i < limit; i++) {
            var node = matches.get(i);
            log.info("[页面扫描] 命中#" + (i + 1) + " " + nodeSummary(node, 0));

            var parent = node;
            for (var level = 1; level <= MAX_ANCESTORS; level++) {
                try { parent = parent.parent(); } catch (e) { parent = null; }
                if (parent === null || parent === undefined) break;

                var clickable = field(parent, "clickable") === "true";
                log.info("[页面扫描]   父节点 " + nodeSummary(parent, level) +
                    (clickable ? "  <<< CLICKABLE ANCESTOR" : ""));

                if (clickable) break;
            }
        }

        if (count > limit) {
            log.info("[页面扫描] 其余 " + (count - limit) + " 个匹配未展开");
        }
    }

    log.info("========== QQ 音乐金币页面结构扫描开始 ==========");
    var currentPackage = str(app.currentPackage());
    var currentActivity = str(app.currentActivity());
    log.info("[页面扫描] package=" + currentPackage);
    log.info("[页面扫描] activity=" + currentActivity);

    if (currentPackage !== QQ) {
        log.warn("[页面扫描] 当前前台不是 QQ 音乐。请先手动切换到需要检查的 QQ 音乐页面，再运行扫描。");
    }

    var snapshot = ui.snapshot();
    if (snapshot === null) {
        log.error("[页面扫描] 无法获取 Accessibility Snapshot，请检查无障碍服务和当前窗口。");
        debug.dumpTree("coin-page-scan-no-snapshot");
        return;
    }

    var labels = snapshot.textList();
    var labelCount = labels === null ? 0 : labels.size();
    log.info("[页面扫描] 当前文本节点数=" + labelCount);

    var shown = Math.min(labelCount, 100);
    var textOutput = [];
    for (var i = 0; i < shown; i++) {
        var label = str(labels.get(i)).trim();
        if (label) textOutput.push(label);
    }
    log.info("[页面扫描] 页面文本（最多100项）：" + textOutput.join(" | "));

    for (var t = 0; t < TERMS.length; t++) {
        scanTerm(snapshot, TERMS[t]);
    }

    var dumpPath = debug.dumpTree("coin-page-scan");
    log.info("[页面扫描] 完整节点树已保存：" + str(dumpPath));
    log.info("========== QQ 音乐金币页面结构扫描结束 ==========");
}());
