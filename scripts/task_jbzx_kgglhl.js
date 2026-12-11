/*
 * TaskPilot 金币中心 看视频领任务
 */


(function () {
    "use strict";


    var CONFIG = {
        qqPackage: "com.tencent.qqmusic",
        staySeconds: 15,
        stayMinSeconds: 15,
        stayMaxSeconds: 18,
        retrySeconds: 2,
        maxRounds: 10 // 0 = 持续循环；可改成 1、5 等限制轮数
    };

     var BTN = {
        ws: "喂食[召唤神宠]",
        ll15mgg: "浏览15秒广告2[召唤神宠]",
        qq_gb_xzxq: "关闭[下载详情页]",
        ljsx: "立即收下[召唤神宠]",
        qq_gb_ggxq: "关闭[广告详情页]",
        qq_djqll: "点击去浏览[广告详情页]",
        sj_ljsx: "升级立即收下[召唤神宠]",
        qq_jbzx_kgg5m: "浮窗任务-观看5秒广告[金币中心]",
        qq_jbzx_kspljb: "看视频领取金币[金币中心]",
        qq_jbzx_llgg100:"浮窗任务-浏览广告100[金币中心]",
        qq_jbzx_gkxyt:"浮窗提示-观看下一条[金币中心]"
    }

    var PAGE = {
        qq_xzxq: "下载详情页[QQ音乐]",
        qq_zhss: "召唤神兽[QQ音乐]",
        qq_ggxq: "广告详情页[QQ音乐]",
        qq_azxq: "安装详情页[QQ音乐]",
        qq_weblx: "WEB浏览页[QQ音乐]",
        qq_jbzx: "金币中心[QQ音乐]",
        qq_jbzx_fc: "金币中心-浮窗任务[QQ音乐]",
        qq_jbzx_fc_llgg100:"金币中心-浮窗任务-浏览广告100[QQ音乐]",
        qq_jbzx_gkxyt: "金币中心-浮窗任务-观看下一条[QQ音乐]",
        qq_ggksp: "广告看视频页[QQ音乐]"
    }

    var PAGE_CATEGORY = "未分类"; // 当前页面库记录均未设置分类，按兼容规则归入未分类。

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
        if (Page.is(PAGE.qq_xzxq, PAGE_CATEGORY)) {
            action.click(BTN.qq_gb_xzxq, "未分类", true);
            return;
        } else if (Page.is(PAGE.qq_ggxq, PAGE_CATEGORY) || Page.is(PAGE.qq_azxq, PAGE_CATEGORY) || Page.is(PAGE.qq_weblx, PAGE_CATEGORY)) {
            action.click(BTN.qq_gb_ggxq, "未分类", true);
        } else {
            log.info("没有找到唯一可点击的关闭/返回按钮，改用系统返回。");
            Action.back();
        }
    }

    function kgg() {
        var pkg = currentPackage();
        log.info("15 秒后当前包名：" + pkg);

        if (pkg === CONFIG.qqPackage) {
            log.info("仍处于 QQ 音乐内部页面，尝试关闭或返回。");
            if (page.is(PAGE.qq_ggxq, PAGE_CATEGORY)) {

                if (!device.wait(CONFIG.retrySeconds * 1000)) return;
                // 控件库命名调用：视频任务详情关闭
                action.click(BTN.qq_gb_ggxq, "未分类", true);
                if (!device.wait(CONFIG.retrySeconds * 1000)) return;

                // 控件库命名调用：点击需浏览
                action.click(BTN.qq_djqll, "未分类", true);


                log.info("入口已点击，随机等待 " + CONFIG.stayMinSeconds + "~" + CONFIG.stayMaxSeconds + " 秒。");
                if (!Action.wait(CONFIG.stayMinSeconds, CONFIG.stayMaxSeconds)) {
                    log.warn("等待被停止请求中断，结束循环。");
                    return;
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


                Action.wait(3000)
                log.info("任务完成，返回QQ主页面");


                // 控件库命名调用：关闭广告详情
                action.click(BTN.qq_gb_ggxq, "未分类", true);

            } else if (page.is(PAGE.qq_xzxq, PAGE_CATEGORY) || page.is(PAGE.qq_azxq, PAGE_CATEGORY) || page.is(PAGE.qq_weblx, PAGE_CATEGORY)) {

                log.info("入口已点击，随机等待 " + CONFIG.stayMinSeconds + "~" + CONFIG.stayMaxSeconds + " 秒。");
                if (!Action.wait(CONFIG.stayMinSeconds, CONFIG.stayMaxSeconds)) {
                    log.warn("等待被停止请求中断，结束循环。");
                    return;
                }
                closeQQInnerPage();
                // 操作后重新取前台包名，避免基于旧页面继续动作。
                if (currentPackage() !== CONFIG.qqPackage) {
                    returnToQQ();
                }
            } else {
                log.info("入口已点击，随机等待 " + CONFIG.stayMinSeconds + "~" + CONFIG.stayMaxSeconds + " 秒。");
                if (!Action.wait(CONFIG.stayMinSeconds, CONFIG.stayMaxSeconds)) {
                    log.warn("等待被停止请求中断，结束循环。");
                    return;
                }
                log.info("没有识别到是什么页面，尝试关闭或返回。");
                closeQQInnerPage();
                // 操作后重新取前台包名，避免基于旧页面继续动作。
                if (currentPackage() !== CONFIG.qqPackage) {
                    returnToQQ();
                }
            }

        } else {
            log.info("入口已点击，随机等待 " + CONFIG.stayMinSeconds + "~" + CONFIG.stayMaxSeconds + " 秒。");
            if (!Action.wait(CONFIG.stayMinSeconds, CONFIG.stayMaxSeconds)) {
                log.warn("等待被停止请求中断，结束循环。");
                return;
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
    }

    function closeQQInnerPage() {
        if (Page.is(PAGE.qq_xzxq, PAGE_CATEGORY)) {
            action.click(BTN.qq_gb_xzxq, "未分类", true);
            return;
        } else if (Page.is(PAGE.qq_ggksp, PAGE_CATEGORY) || Page.is(PAGE.qq_ggxq, PAGE_CATEGORY) || Page.is(PAGE.qq_azxq, PAGE_CATEGORY) || Page.is(PAGE.qq_weblx, PAGE_CATEGORY)) {
            action.click(BTN.qq_gb_ggxq, "未分类", true);
        } else {
            log.info("没有找到唯一可点击的关闭/返回按钮，改用系统返回。");
            Action.back();
        }
    }


    while (CONFIG.maxRounds === 0 || round < CONFIG.maxRounds) {
        round++;

        if(Page.is("看广告领好礼", "金币中心")){
            //Action.click("看广告5秒");
            // 控件库命名调用：5秒任务
            device.wait(1000);
            // 控件统一调用示例：去浏览
            // 控件分类：金币中心 / 看广告领好礼
            var view1 = View.get("去浏览", "金币中心 / 看广告领好礼");
            var view2 = View.get("去完成", "金币中心 / 看广告领好礼");
            
            if(view1.isExists()){
              view1.click();
               kgg();
            }else if(view2.isExists()){
               view2.click();
               kgg();
            }else{
              log.info("任务已全部完成");
              break;
            }

        }

        device.wait(3000)
        if (!device.wait(4000)) break;
    }


    log.info("循环脚本结束，共执行轮数：" + round);
}());
