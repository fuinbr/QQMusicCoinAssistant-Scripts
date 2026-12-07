/*
 * TaskPilot 喂养，缺任务完成暂停,更新action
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

    var BTN = {
        ws: "喂食[召唤神宠]",
        ll15mgg: "浏览15秒广告2[召唤神宠]",
        qq_gb_xzxq: "关闭[下载详情页]",
        ljsx: "立即收下[召唤神宠]",
        qq_gb_ggxq: "关闭[广告详情页]",
        qq_djqll: "点击去浏览[广告详情页]",
        sj_ljsx: "升级立即收下[召唤神宠]"
    }

    var PAGE = {
        qq_xzxq: "下载详情页[QQ音乐]",
        qq_zhss: "召唤神兽[QQ音乐]",
        qq_ggxq: "广告详情页[QQ音乐]",
        qq_azxq: "安装详情页[QQ音乐]",
        qq_weblx: "WEB浏览页[QQ音乐]"
    }

    var PAGE_CATEGORY = "未分类"; // 当前页面库记录均未设置分类，按兼容规则归入未分类。

    var round = 0;
    var count = 0;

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

    while (CONFIG.maxRounds === 0 || round < CONFIG.maxRounds) {
        round++;
        log.info("========== 循环第 " + round + " 轮 ==========");
        var flag = 0; //1 表示喂食，2表示浏览15秒 ，3 接受
        if (page.is(PAGE.qq_zhss, PAGE_CATEGORY)) {
            //不清楚当前页面处于什么状态，先点击浏览15秒广告，不会误触。
            if (!action.click(BTN.ll15mgg, "未分类", true)) {
                if (!action.click(BTN.ljsx, "未分类", true)) {
                    if (!action.click(BTN.ws, "未分类", true)) {
                        log.info("最终得到是需要喂养。");
                    }
                } else {
                    log.info("点击了立即收下按钮");
                }
            } else {
                //log.info("点击了浏览15秒广告按钮");
                Action.wait(2000);
                if (page.is(PAGE.qq_zhss, PAGE_CATEGORY)) {
                    if (action.click(BTN.ljsx, "未分类", true)) {
                        Action.wait(2000);
                        if (page.is(PAGE.qq_zhss, PAGE_CATEGORY)) {
                            if (action.click(BTN.sj_ljsx, "未分类", true)) {
                                Action.wait(2000);
                                if (page.is(PAGE.qq_zhss, PAGE_CATEGORY)) {
                                    action.click(BTN.ws, "未分类", true);
                                    log.info("点击了喂食按钮");
                                    flag = 1;
                                } else {
                                    flag = 3;
                                }
                            } else {
                                flag = 3;
                            }
                        } else {
                            flag = 3;
                            log.info("点击了立即收下按钮");
                        }

                    } else {
                        if (action.click(BTN.ws, "未分类", true)) {
                            log.info("点击了喂食按钮");
                            flag = 1;
                        }
                    }
                } else {
                    log.info("点击了浏览15秒广告按钮");
                    flag = 2;
                }
            }

        } else {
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

        if (flag == 1) {
            log.info("喂食完成，等待5秒福袋降落");
            Action.wait(5000);
            count++;
        } else if (flag == 2) {
            kgg();
            count =0;
        } else if (flag == 3) {

        }

        if(count>3)break;
        if (!device.wait(4000)) break;
    }

    log.info("循环脚本结束，共执行轮数：" + round);
}());
