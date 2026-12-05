/*
 * TaskPilot 喂养
 *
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
        if (d)
            return;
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


        // 控件库命名调用：喂食

        var clicked = action.click("喂食");
        if (!clicked) {
            log.warn("当前页面未能唯一定位到目标按钮，等待后重试。");
            if (!device.wait(CONFIG.retrySeconds * 1000)) break;
            continue;
        }


        //var pkg = currentPackage();
        log.info("等待4秒，显示天降福袋");
        if (!device.wait(6000)) break;
        // 控件库命名调用：浏览15秒广告
        action.click("浏览15秒广告");
        if (!device.wait(3000)) break;



        var pkg = currentPackage();
        log.info("15 秒后当前包名：" + pkg);

        if (pkg === CONFIG.qqPackage) {
            log.info("仍处于 QQ 音乐内部页面，尝试关闭或返回。");
            if (page.is("广告详情页")) {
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


            } else if (page.is("下载页")) {

                log.info("入口已点击，随机等待 " + CONFIG.stayMinSeconds + "~" + CONFIG.stayMaxSeconds + " 秒。");
                if (!Action.wait(CONFIG.stayMinSeconds, CONFIG.stayMaxSeconds)) {
                    log.warn("等待被停止请求中断，结束循环。");
                    break;
                }
                closeQQInnerPage();
                // 操作后重新取前台包名，避免基于旧页面继续动作。
                if (currentPackage() !== CONFIG.qqPackage) {
                    returnToQQ();
                }
            } else {
                log.info("当前不是任务");
                continue;
            }









        } else {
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

        }


        device.wait(3000)

        // 控件库命名调用：立即收下
        action.click("立即收下");
        log.info("总任务完成，返回QQ游戏页");


        // 控件库命名调用：关闭广告详情
        //action.click("关闭广告详情");


        if (!device.wait(4000)) break;
    }

    log.info("循环脚本结束，共执行轮数：" + round);
}());
