/*
 * TaskPilot 腾讯视频 金币中心 看视频任务，更新action , 更新
 */


(function () {
    "use strict";


    var CONFIG = {
        qqPackage: "com.tencent.qqlive",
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

          var view = View.get("关闭", "腾讯视频 / 广告");
            if(view.isExists()){
                view.click();
            }else{
                view = View.get("关闭A", "腾讯视频 / 广告");
                if(view.isExists()){
                    view.click();
                }else{
                    log.info("兜底按钮");
                    Action.back();
                    //Action.click("关闭[坐标]", "腾讯视频 / 广告", true);
                }
            }



        // if ( Page.is("广告详情页", "腾讯视频")) {
        //     Action.click("关闭", "腾讯视频 / 广告", false);
        //     return;
        // }  else {
        //     log.info("没有找到唯一可点击的关闭/返回按钮，改用系统返回。");
        //     Action.back();
        // }
    }

    while (CONFIG.maxRounds === 0 || round < CONFIG.maxRounds) {
        round++;
        

        var view = View.get("看视频", "腾讯视频 / 金币中心");
        if(Page.is("金币中心浮层", "腾讯视频 / 做任务领更多金币")){
      
            //Action.click("看广告5秒");
            // 控件库命名调用：5秒任务
            device.wait(1000);
            Action.click("做广告任务再领金币", "腾讯视频 / 金币中心", false);
            if (!device.wait(CONFIG.retrySeconds * 1000)) break;

        }else if(Page.is("金币中心", "腾讯视频") && view.isExists()){
        
            var view = View.get("看视频", "腾讯视频 / 金币中心");
            if(view.isExists()){
                view.click();
            }else{
                log.warn("当前页面未能唯一定位到目标按钮，等待后重试。");
                if (!device.wait(CONFIG.retrySeconds * 1000)) break;
                continue;
            }
        }else{

             var pkg = currentPackage();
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


        log.info("========== 循环第 " + round + " 轮 ==========");
        // 每轮开始先确认仍在 QQ 音乐，避免在其他 App 中误点同名按钮。
        if (currentPackage() !== CONFIG.qqPackage) {
            if (!returnToQQ()) {
                if (!device.wait(CONFIG.retrySeconds * 1000)) break;
                continue;
            }
        }

       
        
        log.info("等待3秒，点击详情区域"+pkg);

        if (!device.wait(6000)) break;
        // 控件库命名调用：视频任务详情关闭
        var view = View.get("关闭", "腾讯视频 / 广告");
        if(view.isExists()){
              view.click();
        }else{
            view = View.get("关闭A", "腾讯视频 / 广告");
             if(view.isExists()){
                view.click();
             }else{
                log.info("兜底按钮");
                Action.click("关闭[坐标]", "腾讯视频 / 广告", true);
             }
        }

        if (!device.wait(3000)) break;
        // 控件库命名调用：点击需浏览
        Action.click("点击去浏览", "腾讯视频 / 广告", true);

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
        
         var view = View.get("关闭", "腾讯视频 / 广告");
        if(view.isExists()){
              view.click();
        }else{
            view = View.get("关闭A", "腾讯视频 / 广告");
             if(view.isExists()){
                view.click();
             }else{
                log.info("兜底按钮");
                Action.click("关闭[坐标]", "腾讯视频 / 广告", true);
             }
        }

        if (!device.wait(4000)) break;
    }


    log.info("循环脚本结束，共执行轮数：" + round);
}());
