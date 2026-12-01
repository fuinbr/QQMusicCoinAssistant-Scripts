/* QQ Music: one dedicated "看视频领金币" task.
 * Runs one video task per invocation. Does not install apps, download files,
 * interact with unrelated apps, or mark a task complete without evidence.
 */
(function () {
    "use strict";

    var QQ = "com.tencent.qqmusic";
    var VIDEO_ENTRY = "看视频领金币";
    var BONUS_ENTRY = ["浏览5秒再领99金币", "浏览5秒再领", "浏览 5 秒再领"];
    var VIDEO_SIGNATURES = ["观看完视频", "点击打开静音", "视频播放"];
    var REWARD_SIGNATURES = ["恭喜您获得", "恭喜获得", "获得奖励", "领取成功", "已获得金币"];
    var POLL_MS = 500;
    var VIDEO_MIN_WAIT_MS = 15000;
    var VIDEO_MAX_WAIT_MS = 60000;

    function info(s) { log.info("[看视频领金币] " + s); }
    function warn(s) { log.warn("[看视频领金币] " + s); }
    function fail(s, dumpName) {
        log.error("[看视频领金币] " + s);
        if (dumpName) debug.dumpTree(dumpName);
        return false;
    }
    function pkg() { return String(app.currentPackage() || ""); }
    function wait(ms) { return device.wait(ms); }
    function page() { return pkg() === QQ ? ui.snapshot() : null; }

    function texts(p) {
        if (!p) return [];
        var list = p.textList(), out = [];
        for (var i = 0; i < list.size(); i++) {
            var value = String(list.get(i) || "").trim();
            if (value && out.indexOf(value) < 0) out.push(value);
        }
        return out;
    }
    function hasAny(p, words) {
        if (!p) return false;
        for (var j = 0; j < words.length; j++) {
            var matches = p.findAll(String(words[j]), false);
            for (var i = 0; i < matches.size(); i++) {
                var node = matches.get(i);
                if (!node.visible) continue;
                var value = String(node.text || "") + " " + String(node.contentDescription || "");
                if (value.toLowerCase().indexOf(String(words[j]).toLowerCase()) >= 0) return true;
            }
        }
        return false;
    }
    function hasCoinCenterSignature(p) {
        return hasAny(p, ["金币中心"]) ||
            (hasAny(p, [VIDEO_ENTRY]) && hasAny(p, ["做任务得金币", "赚金币", "兑好礼"]));
    }
    function balance(p) {
        var labels = texts(p), max = 0;
        for (var i = 0; i < labels.length; i++) {
            var matches = labels[i].match(/\d[\d,]*/g) || [];
            for (var j = 0; j < matches.length; j++) {
                var n = parseInt(matches[j].replace(/,/g, ""), 10);
                if (!isNaN(n) && n >= 100000 && n > max) max = n;
            }
        }
        return max;
    }
    function hasRewardEvidence(p, beforeBalance) {
        if (hasAny(p, REWARD_SIGNATURES)) return true;
        var afterBalance = balance(p);
        return beforeBalance > 0 && afterBalance > beforeBalance;
    }
    function dump(name, p) {
        info("当前页面文字：" + texts(p).slice(0, 65).join(" | "));
        debug.dumpTree(name);
    }
    function findUniqueVisible(p, terms, label) {
        for (var t = 0; t < terms.length; t++) {
            var matches = p.findAll(terms[t], false);
            var found = [];
            for (var i = 0; i < matches.size(); i++) {
                var node = matches.get(i);
                if (node.visible && node.enabled) found.push(node);
            }
            if (found.length === 1) return { node: found[0], term: terms[t] };
            if (found.length > 1) {
                warn(label + "匹配到多个可见节点（" + terms[t] + "，数量=" + found.length + "），不执行盲点");
                return { ambiguous: true, term: terms[t], count: found.length };
            }
        }
        return null;
    }
    function clickUnique(p, terms, label) {
        var target = findUniqueVisible(p, terms, label);
        if (!target) return { ok: false, reason: "missing" };
        if (target.ambiguous) return { ok: false, reason: "ambiguous" };
        info("点击" + label + "：" + target.term);
        return { ok: target.node.click(), reason: "click" };
    }
    function waitForCoinCenter(timeoutMs) {
        var elapsed = 0;
        while (elapsed <= timeoutMs) {
            if (pkg() !== QQ) return null;
            var p = page();
            if (p && hasCoinCenterSignature(p)) return p;
            if (!wait(POLL_MS)) return null;
            elapsed += POLL_MS;
        }
        return page();
    }
    function waitForVideoPage(timeoutMs) {
        var elapsed = 0;
        while (elapsed <= timeoutMs) {
            if (pkg() !== QQ) return "external";
            var p = page();
            if (p && hasAny(p, VIDEO_SIGNATURES)) return p;
            if (!wait(POLL_MS)) return null;
            elapsed += POLL_MS;
        }
        return null;
    }
    function waitForResultPage(timeoutMs, beforeBalance) {
        var elapsed = 0;
        while (elapsed <= timeoutMs) {
            if (pkg() !== QQ) return null;
            var p = page();
            if (p && (hasCoinCenterSignature(p) ||
                hasRewardEvidence(p, beforeBalance) ||
                hasAny(p, BONUS_ENTRY))) return p;
            if (!wait(POLL_MS)) return null;
            elapsed += POLL_MS;
        }
        return page();
    }
    function returnFromExternal() {
        info("任务跳转到了 QQ 音乐以外的页面；仅等待播放，不操作外部应用");
        if (!wait(VIDEO_MIN_WAIT_MS)) return false;
        if (pkg() === QQ) return true;
        info("等待结束，尝试一次系统返回以回到 QQ 音乐");
        device.back();
        var elapsed = 0;
        while (elapsed <= 15000) {
            if (pkg() === QQ) return true;
            if (!wait(POLL_MS)) return false;
            elapsed += POLL_MS;
        }
        return false;
    }
    function completeVideoWait(videoPage) {
        var elapsed = 0;
        info("已识别视频/广告播放页面，至少等待15秒");
        while (elapsed < VIDEO_MIN_WAIT_MS) {
            if (!wait(POLL_MS)) return false;
            elapsed += POLL_MS;
            if (pkg() !== QQ) return returnFromExternal();
            var current = page();
            if (current && hasRewardEvidence(current, 0)) return true;
        }

        while (elapsed < VIDEO_MAX_WAIT_MS) {
            var p = page();
            if (!p) return false;
            if (hasRewardEvidence(p, 0) || hasCoinCenterSignature(p)) return true;
            if (!hasAny(p, VIDEO_SIGNATURES)) return true;
            if (!wait(POLL_MS)) return false;
            elapsed += POLL_MS;
        }
        return false;
    }
    function settleBrowseBonus(beforeBalance) {
        var p = page();
        if (!p) return { ok: false, claimed: false };
        var target = findUniqueVisible(p, BONUS_ENTRY, "浏览5秒奖励入口");
        if (!target) {
            info("当前没有发现可领取的浏览5秒奖励");
            return { ok: true, claimed: false };
        }
        if (target.ambiguous) return { ok: false, claimed: false };
        var bonusBeforeBalance = balance(p);
        info("发现浏览5秒奖励，开始领取；领取前余额=" + (bonusBeforeBalance || "未识别"));
        if (!target.node.click()) return { ok: false, claimed: false };
        if (!wait(5000)) return { ok: false, claimed: false };

        var elapsed = 0;
        while (elapsed <= 5000) {
            p = page();
            if (p && hasRewardEvidence(p, bonusBeforeBalance)) {
                info("已检测到浏览奖励到账提示或金币余额增加");
                return { ok: true, claimed: true };
            }
            if (!wait(POLL_MS)) return { ok: false, claimed: false };
            elapsed += POLL_MS;
        }
        dump("video-bonus-unconfirmed", p);
        return { ok: false, claimed: true };
    }

    info("独立视频任务脚本启动：本次只执行一个看视频领金币任务");
    if (pkg() !== QQ) {
        warn("当前不在 QQ 音乐，尝试启动 QQ 音乐");
        if (!app.launch(QQ) || !device.waitForeground(QQ, 15000)) {
            fail("无法启动 QQ 音乐", "video-task-launch-failed");
            return;
        }
    }

    var coinPage = waitForCoinCenter(8000);
    if (!coinPage || !hasCoinCenterSignature(coinPage)) {
        fail("未能确认金币中心。请先打开金币首页后再运行本脚本", "video-task-not-in-coin-center");
        return;
    }
    var beforeBalance = balance(coinPage);
    info("已确认金币中心；执行前可识别金币余额=" + (beforeBalance || "未识别"));
    dump("video-task-before", coinPage);

    var entry = clickUnique(coinPage, [VIDEO_ENTRY], "看视频领金币任务");
    if (!entry.ok) {
        fail(entry.reason === "ambiguous" ?
            "看视频任务入口不唯一，已停止避免误点" :
            "未找到可点击的看视频领金币入口", "video-task-entry-not-unique");
        return;
    }

    var videoPage = waitForVideoPage(20000);
    if (videoPage === "external") {
        if (!returnFromExternal()) {
            fail("外部播放结束后未能自动返回 QQ 音乐；请手动返回后重新运行诊断", "video-task-external-return");
            return;
        }
    } else if (videoPage) {
        dump("video-task-player", videoPage);
        if (!completeVideoWait(videoPage)) {
            fail("视频页面等待超过60秒仍未出现可确认的完成状态", "video-task-playback-timeout");
            return;
        }
    } else {
        fail("点击入口后没有识别到视频播放页面；不假定任务已开始", "video-task-player-not-detected");
        return;
    }

    coinPage = waitForResultPage(15000, beforeBalance);
    if (!coinPage || (!hasCoinCenterSignature(coinPage) &&
        !hasRewardEvidence(coinPage, beforeBalance) && !hasAny(coinPage, BONUS_ENTRY))) {
        fail("视频流程结束后既未返回金币中心，也未发现奖励结果页", "video-task-center-return");
        return;
    }

    if (hasRewardEvidence(coinPage, beforeBalance)) {
        info("视频任务已出现奖励证据");
    } else {
        warn("已返回金币中心，但暂未发现明确奖励到账证据");
    }

    var bonusResult = settleBrowseBonus(beforeBalance);
    if (!bonusResult.ok) {
        fail("浏览5秒奖励流程未能确认完成；请检查页面快照", "video-task-bonus-failed");
        return;
    }

    var finalPage = page();
    var finalBalance = balance(finalPage);
    if (hasRewardEvidence(finalPage, beforeBalance) || (beforeBalance > 0 && finalBalance > beforeBalance)) {
        info("本次视频任务已确认有奖励到账证据；执行前余额=" + beforeBalance + "，当前余额=" + (finalBalance || "未识别"));
    } else {
        warn("脚本已完成视频页面流程，但没有捕获到明确的奖励到账证据，状态记为待核验");
    }
    dump("video-task-after", finalPage);
    info("独立视频任务脚本结束；本次最多处理一个视频任务");
}());
