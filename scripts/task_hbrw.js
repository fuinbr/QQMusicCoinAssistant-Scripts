/*
 * TaskPilot 示例：循环点击入口 -> 等待 15 秒 -> 判断是否跳出 QQ 音乐
 *
 * 使用前：先加载最新 lib/qq-script-kit.js。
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
        staySeconds: 15,
        stayMinSeconds: 15,
        stayMaxSeconds: 18,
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
        log.info("QQ 音乐已回到前台。");
        return true;
    }

    function closeQQInnerPage() {
        var d = Action.click("视频关闭");
        if(d)
            return;
        log.info("没有找到唯一可点击的关闭/返回按钮，改用系统返回。");
        return Action.back();
    }

    while (CONFIG.maxRounds === 0 || round < CONFIG.maxRounds) {
        round++;

        var gk = false;

        if(Page.is("弹框5秒小任务")){
            //Action.click("看广告5秒");
            // 控件库命名调用：5秒任务
            device.wait(1000);
            Action.click("看广告5秒");
            if (!device.wait(CONFIG.retrySeconds * 1000)) break;


            log.info("入口已点击，随机等待 5~8 秒。");
            if (!Action.wait(5, 8)) {
                log.warn("等待被停止请求中断，结束循环。");
                break;
            }

             var pkg = currentPackage();
             log.info("5 秒后当前包名：" + pkg);

            if (pkg === CONFIG.qqPackage) {
                log.info("仍处于 QQ 音乐内部页面，尝试关闭或返回。");
                closeQQInnerPage();
                // 操作后重新取前台包名，避免基于旧页面继续动作。
                if (currentPackage() !== CONFIG.qqPackage) {
                    returnToQQ();
                }
            } else {
                // 外部 App 已接管前台：把 QQ 音乐重新切到前台。
                returnToQQ();
            }

            gk =false;

            if (!device.wait(4000)) break;
            continue;
        }else if(page.is("观看下一条")){
            device.wait(1000);
            gk = true;
            // 控件库命名调用：观看下一条
            action.click("观看下一条");
            //Action.click("看广告5秒");

            if (!device.wait(4000)) break;
            continue;
        }





        log.info("========== 循环第 " + round + " 轮 ==========");

        // 每轮开始先确认仍在 QQ 音乐，避免在其他 App 中误点同名按钮。
        if (currentPackage() !== CONFIG.qqPackage) {
            if (!returnToQQ()) {
                if (!device.wait(CONFIG.retrySeconds * 1000)) break;
                continue;
            }
        }

        if(!gk){
            // 只在 QQ 音乐前台寻找入口；Action.clickText 会拒绝有歧义的匹配。
            var clicked = Action.click("看视频");
            if (!clicked) {
                log.warn("当前页面未能唯一定位到目标按钮，等待后重试。");
                if (!device.wait(CONFIG.retrySeconds * 1000)) break;
                continue;
            }
        }

        var pkg = currentPackage();
        
        
        log.info("等待3秒，点击详情区域"+pkg);

        //device.wait(3000);

        //action.click("看视频1");

        if (!device.wait(CONFIG.retrySeconds * 1000)) break;
        // 控件库命名调用：视频任务详情关闭
        action.click("视频任务详情关闭");
        if (!device.wait(CONFIG.retrySeconds * 1000)) break;

        // 控件库命名调用：点击需浏览
        action.click("点击需浏览");


        log.info("入口已点击，随机等待 " + CONFIG.stayMinSeconds + "~" + CONFIG.stayMaxSeconds + " 秒。");
        if (!Action.wait(CONFIG.stayMinSeconds, CONFIG.stayMaxSeconds)) {
            log.warn("等待被停止请求中断，结束循环。");
            break;
        }

        var pkg = currentPackage();
        log.info("15 秒后当前包名：" + pkg);

        if (pkg === CONFIG.qqPackage) {
            log.info("仍处于 QQ 音乐内部页面，尝试关闭或返回。");
            closeQQInnerPage();
            // 操作后重新取前台包名，避免基于旧页面继续动作。
            if (currentPackage() !== CONFIG.qqPackage) {
                returnToQQ();
            }
        } else {
            // 外部 App 已接管前台：把 QQ 音乐重新切到前台。
            returnToQQ();
        }


        device.wait(3000)
        log.info("任务完成，返回QQ主页面");
        

        // 控件库命名调用：关闭广告详情
        action.click("关闭广告详情");


        if (!device.wait(4000)) break;
    }

    log.info("循环脚本结束，共执行轮数：" + round);
}());
