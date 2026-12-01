/* QQ Music coin task runner - Rhino ES6 interpreter mode. */
(function () {
    "use strict";
    var QQ = "com.tencent.qqmusic";
    var MAX_VIDEO = 30, MAX_BONUS = 20, POLL = 500;

    function info(s) { log.info("[金币任务] " + s); }
    function warn(s) { log.warn("[金币任务] " + s); }
    function stop(s, dump) {
        log.error("[金币任务] " + s);
        if (dump) debug.dumpTree(dump);
        return false;
    }
    function pkg() { return String(app.currentPackage() || ""); }
    function launchQQ() {
        if (pkg() === QQ) return true;
        info("当前不在 QQ 音乐，正在启动/切回 QQ 音乐");
        if (!app.launch(QQ) || !device.waitForeground(QQ, 15000)) {
            return stop("无法启动或切回 QQ 音乐", "qq-launch-failed");
        }
        device.wait(1000);
        return pkg() === QQ;
    }
    function page() { return pkg() === QQ ? ui.snapshot() : null; }
    function texts(p) {
        if (p === null) return [];
        var a = p.textList(), out = [];
        for (var i = 0; i < a.size(); i++) {
            var s = String(a.get(i) || "").trim();
            if (s && out.indexOf(s) < 0) out.push(s);
        }
        return out;
    }
    function has(p, word) {
        var a = texts(p);
        for (var i = 0; i < a.length; i++)
            if (a[i].toLowerCase().indexOf(word.toLowerCase()) >= 0) return true;
        return false;
    }
    function all(p, words) {
        for (var i = 0; i < words.length; i++) if (!has(p, words[i])) return false;
        return true;
    }
    function anyCount(p, words) {
        var n = 0;
        for (var i = 0; i < words.length; i++) if (has(p, words[i])) n++;
        return n;
    }
    function home(p) { return all(p, ["首页", "视频", "我的"]); }
    function myPage(p) { return all(p, ["会员中心", "本地历史", "收藏", "领现金"]); }
    function coinCenter(p) {
        return anyCount(p, ["金币中心", "转金币", "兑好礼", "看视频领金币"]) >= 2;
    }
    function dump(name, p) {
        info("页面文字：" + texts(p).slice(0, 50).join(" | "));
        debug.dumpTree(name);
    }
    function waitPage(test, ms, name) {
        var elapsed = 0;
        while (elapsed <= ms) {
            if (pkg() !== QQ) return null;
            var p = page();
            if (p && test(p)) return p;
            if (!device.wait(POLL)) return null;
            elapsed += POLL;
        }
        warn("等待页面超时：" + name);
        return page();
    }
    function click(p, words, desc) {
        for (var i = 0; i < words.length; i++) {
            var n = p.findText(words[i], false);
            if (n !== null && n.visible && n.enabled) {
                info("点击 " + desc + "：" + words[i]);
                if (!n.click()) { warn("点击失败：" + words[i]); return false; }
                device.wait(900);
                return true;
            }
        }
        return false;
    }
    function backOrClose(p, desc) {
        if (click(p, ["关闭", "返回"], desc + "关闭/返回")) return true;
        warn(desc + "未找到唯一关闭/返回文字，尝试系统返回");
        return device.back();
    }
    function waitReturn(seconds, desc) {
        if (pkg() !== QQ) {
            info(desc + "已跳转外部应用，等待 " + seconds + " 秒");
            device.wait(seconds * 1000);
            if (!launchQQ()) return false;
            device.wait(1000);
            return true;
        }
        info(desc + "仍在 QQ 音乐内，按 WebView 处理，等待 " + seconds + " 秒");
        device.wait(seconds * 1000);
        var p = page();
        if (!p) return stop(desc + "等待后页面不可读", "webview-no-page");
        if (coinCenter(p)) return true;
        if (!backOrClose(p, desc)) return stop(desc + "无法关闭内部页面", "webview-close-failed");
        device.wait(900);
        return true;
    }
    function navigateCoinCenter() {
        var p = page();
        if (!p) return stop("无法读取 QQ 音乐页面", "no-current-page");
        dump("initial-page", p);
        if (coinCenter(p)) { info("当前已在金币中心"); return p; }

        if (!home(p) && !myPage(p)) {
            info("当前页面不是首页/我的/金币中心，尝试返回上级页面");
            var found = false;
            for (var i = 0; i < 5; i++) {
                device.back(); device.wait(900);
                if (pkg() !== QQ && !launchQQ()) return false;
                p = page();
                if (!p) return stop("返回后页面不可读", "back-no-page");
                if (home(p) || myPage(p) || coinCenter(p)) { found = true; break; }
            }
            if (!found) return stop("无法识别当前页面，停止导航", "unknown-page");
            if (coinCenter(p)) return p;
        }
        if (home(p)) {
            info("确认在 QQ 音乐首页，点击我的");
            if (!click(p, ["我的"], "我的入口")) return stop("无法唯一定位我的入口", "home-my-missing");
            p = waitPage(myPage, 12000, "我的页面");
        }
        if (!p || !myPage(p)) return stop("未能确认我的页面", "my-page-missing");
        if (!click(p, ["领现金"], "领现金入口")) return stop("无法唯一定位领现金", "cash-entry-missing");
        p = waitPage(coinCenter, 12000, "金币中心");
        if (!p || !coinCenter(p)) return stop("未能确认进入金币中心", "coin-center-missing");
        info("已进入金币中心");
        dump("coin-center", p);
        return p;
    }
    function reward(p) {
        return has(p, "恭喜已获得奖励") || has(p, "恭喜获得") || has(p, "获得奖励");
    }
    function bonus(p) {
        return has(p, "浏览5秒") || has(p, "浏览 5 秒");
    }
    function settleBonus() {
        var p = page();
        if (!p) return false;
        if (reward(p)) {
            info("检测到奖励到账提示");
            if (!backOrClose(p, "奖励提示")) return false;
            device.wait(700); p = page();
        }
        var rounds = 0;
        while (p && bonus(p) && rounds < MAX_BONUS) {
            rounds++;
            info("处理第 " + rounds + " 个浏览5秒奖励");
            if (!click(p, ["浏览5秒再领", "浏览 5 秒再领", "浏览5秒", "浏览 5 秒", "去浏览", "立即浏览"], "浏览5秒奖励")) {
                return stop("检测到浏览5秒奖励但无法唯一定位入口", "bonus-entry-ambiguous");
            }
            if (!waitReturn(5, "浏览5秒奖励")) return false;
            device.wait(700); p = page();
            if (p && reward(p)) {
                info("浏览奖励已到账");
                if (!backOrClose(p, "浏览奖励提示")) return false;
                device.wait(700); p = page();
            }
        }
        if (rounds >= MAX_BONUS && p && bonus(p))
            return stop("浏览5秒奖励超过安全轮数上限", "bonus-limit");
        info("没有待处理的浏览5秒奖励");
        return true;
    }
    function doVideo(number) {
        var p = page();
        if (!p || !coinCenter(p)) return stop("执行看视频前未确认金币中心", "not-in-center");
        info("开始第 " + number + " 个看视频任务");
        if (!click(p, ["看视频领金币", "去看视频", "看视频"], "看视频任务"))
            return stop("无法唯一定位看视频入口", "video-entry-missing");

        if (pkg() !== QQ) {
            if (!waitReturn(15, "看视频广告")) return false;
            p = page();
            if (!p || !coinCenter(p)) return stop("外部视频返回后未确认金币中心", "external-video-return");
            if (reward(p) && !backOrClose(p, "视频奖励提示")) return false;
            return settleBonus();
        }

        p = waitPage(function (x) {
            return !coinCenter(x) && (has(x, "点击后") || has(x, "查看详情"));
        }, 12000, "视频任务详情");
        if (!p) return stop("进入视频任务后页面不可读", "video-detail-no-page");
        dump("video-task-" + number, p);
        if (has(p, "查看详情")) {
            if (!click(p, ["查看详情"], "查看详情")) return stop("无法唯一定位查看详情", "detail-missing");
        }
        if (!waitReturn(15, "看视频广告")) return false;
        device.wait(900);
        p = page();
        if (!p) return stop("视频结束后页面不可读", "after-video-no-page");
        if (reward(p)) {
            info("检测到视频奖励到账");
            if (!backOrClose(p, "视频奖励提示")) return false;
            device.wait(700); p = page();
        } else if (!coinCenter(p)) {
            if (!backOrClose(p, "视频任务结果页")) return false;
            device.wait(900); p = page();
        }
        if (!p || !coinCenter(p)) return stop("视频任务后未返回金币中心", "video-not-returned");
        return settleBonus();
    }

    info("脚本启动，检查 QQ 音乐前台状态");
    if (!launchQQ()) return;
    info("当前 Activity：" + String(app.currentActivity() || "(unknown)"));
    if (!navigateCoinCenter()) return;

    var done = 0;
    while (done < MAX_VIDEO) {
        if (pkg() !== QQ && !launchQQ()) return;
        var p = page();
        if (!p) { stop("任务循环无法读取页面", "loop-no-page"); return; }
        if (!coinCenter(p)) {
            p = waitPage(coinCenter, 5000, "返回金币中心");
            if (!p || !coinCenter(p)) { stop("任务循环离开金币中心", "loop-left-center"); return; }
        }
        if (bonus(p)) {
            if (!settleBonus()) return;
            continue;
        }
        if (!has(p, "看视频")) {
            info("金币中心已无看视频任务，结束本轮");
            dump("no-more-video-task", p);
            break;
        }
        done++;
        if (!doVideo(done)) return;
        info("第 " + done + " 个看视频任务处理结束");
    }
    if (done >= MAX_VIDEO) warn("达到单次任务上限 " + MAX_VIDEO + "，停止以避免无限循环");
    info("脚本结束，本次处理看视频任务数：" + done);
}());