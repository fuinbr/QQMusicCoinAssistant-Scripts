/*
 * TaskPilot 示例：循环点击入口 -> 随机等待 15~18 秒 -> 返回 QQ 并等待提示层消失
 *
 * 使用前：先加载最新 lib/qq-script-kit.js（需包含 Action.wait）。
 * 修改 CONFIG.clickTexts 为你要循环点击的按钮文字。
 *
 * 说明：
 * - 当前包名仍是 QQ 音乐：视为 QQ 内部页面（包括 QQ 内 WebView），优先点关闭/返回按钮；找不到或无法唯一定位时执行系统返回。
 * - 当前包名不是 QQ 音乐：调用 app.launch(QQ_PACKAGE) 将 QQ 音乐重新切到前台。
 * - 当前 Android API 只开放 app.launch("com.tencent.qqmusic")，没有强制结束任意第三方 App 进程的接口。
 */

(function () {
    "use strict";

    var CONFIG = {
        qqPackage: "com.tencent.qqmusic",
        clickTexts: ["去完成", "立即查看", "看视频", "去浏览"], // 要循环点击的入口，按优先级尝试
        closeTexts: ["关闭", "返回", "取消", "收起"],        // QQ 内部页面优先尝试的关闭/返回按钮
        stayMinSeconds: 15,
        stayMaxSeconds: 18,
        settleSeconds: 4,       // QQ 返回后留出时间，让“已完成”提示层自动消失
        retrySeconds: 2,
        maxRounds: 0 // 0 = 持续循环；可改成 1、5 等限制轮数
    };

    var round = 0;

    function currentPackage() {
        try {
            return String(app.currentPackage() || "");
        } catch (e) {
            log.error("读取当前应用包名失败：" + e);
            return "";
        }
    }

    function returnToQQ() {
        log.warn("检测到已离开 QQ 音乐，当前包名=" + currentPackage());
        if (!app.launch(CONFIG.qqPackage)) {
            log.error("启动 QQ 音乐失败，请检查应用是否安装或系统是否限制启动。");
            return false;
        }
        if (!device.waitForeground(CONFIG.qqPackage, 10000)) {
            log.error("等待 QQ 音乐回到前台超时。");
            return false;
        }
        log.info("QQ 音乐已回到前台，等待 " + CONFIG.settleSeconds + " 秒让页面/提示层稳定。");
        if (!Wait.seconds(CONFIG.settleSeconds)) return false;
        return true;
    }

    function closeQQInnerPage() {
        for (var i = 0; i < CONFIG.closeTexts.length; i++) {
            if (Action.clickText(CONFIG.closeTexts[i], "QQ 内部页面返回/关闭")) {
                log.info("已点击 QQ 内部按钮：" + CONFIG.closeTexts[i]);
                return true;
            }
        }
        log.info("没有找到唯一可点击的关闭/返回按钮，改用系统返回。");
        return Action.back();
    }

    while (CONFIG.maxRounds === 0 || round < CONFIG.maxRounds) {
        round++;
        log.info("========== 循环第 " + round + " 轮 ==========");

        // 每轮开始先确认仍在 QQ 音乐，避免在其他 App 中误点同名按钮。
        if (currentPackage() !== CONFIG.qqPackage) {
            if (!returnToQQ()) {
                if (!device.wait(CONFIG.retrySeconds * 1000)) break;
                continue;
            }
        }

        // 只在 QQ 音乐前台寻找入口；Action.clickText 会拒绝有歧义的匹配。
        var clicked = Action.clickText(CONFIG.clickTexts, "循环任务入口");
        if (!clicked) {
            log.warn("当前页面未能唯一定位到目标按钮，等待后重试。");
            if (!device.wait(CONFIG.retrySeconds * 1000)) break;
            continue;
        }

        log.info("入口已点击，随机等待 " + CONFIG.stayMinSeconds + "~" + CONFIG.stayMaxSeconds + " 秒。");
        if (!Action.wait(CONFIG.stayMinSeconds, CONFIG.stayMaxSeconds)) {
            log.warn("等待被停止请求中断，结束循环。");
            break;
        }

        var pkg = currentPackage();
        log.info("随机等待结束后当前包名：" + pkg);

        if (pkg === CONFIG.qqPackage) {
            log.info("仍处于 QQ 音乐内部页面，尝试关闭或返回。");
            closeQQInnerPage();
            // 操作后重新取前台包名，避免基于旧页面继续动作。
            device.wait(800);
            if (currentPackage() !== CONFIG.qqPackage) {
                returnToQQ();
            } else {
                // QQ 内部返回后也可能出现“已完成”提示层，等待其自动消失。
                log.info("仍在 QQ 音乐，等待 " + CONFIG.settleSeconds + " 秒让完成提示层消失。");
                if (!Wait.seconds(CONFIG.settleSeconds)) break;
            }
        } else {
            // 外部 App 已接管前台：把 QQ 音乐重新切到前台。
            returnToQQ();
        }

        if (!device.wait(500)) break;
    }

    log.info("循环脚本结束，共执行轮数：" + round);
}());
