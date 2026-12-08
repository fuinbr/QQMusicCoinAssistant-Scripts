/*
 * Demo 02：页面特征采集 + if/else 页面分支
 * 使用前：将 lib/qq-script-kit.js 的内容复制到本文件最前面。
 */
(function () {
    "use strict";

    // 本文件通过 Page.define 注册脚本内临时规则；Page.is 可直接按名称识别。

    Page.define("金币中心", {
        package: "com.tencent.qqmusic",
        anyText: ["金币中心", "看视频领金币", "赚金币", "兑好礼"],
        minTextHits: 2,
        hitText: ["金币中心", "看视频领金币", "赚金币", "兑好礼"]
    });
    Page.define("任务结果页", {
        package: "com.tencent.qqmusic",
        anyText: ["领取成功", "恭喜获得", "获得奖励", "已获得金币"]
    });
    Page.define("视频播放页", {
        package: "com.tencent.qqmusic",
        anyText: ["点击打开静音", "观看完视频", "视频播放", "查看详情"]
    });

    Flow.step("获取当前页面特征", function () {
        var feature = Page.capture("demo-current-page");
        if (!feature) return false;
        log.info("将上面采集到的 package/activity/text/id 作为 Page.define 的识别依据");
        return true;
    });

    Flow.step("根据当前页面特征选择处理分支", function () {
        if (Page.is("金币中心")) {
            log.info("分支 A：当前是金币中心");
            if (Page.hasText("看视频领金币")) {
                log.info("检测到看视频任务入口，可进入对应子流程");
            } else {
                log.info("金币中心当前没有识别到看视频入口");
            }
        } else if (Page.is("视频播放页")) {
            log.info("分支 B：当前是视频播放页");
            log.info("先确认真实内容已开始，再等待或由用户完成观看");
            if (!Wait.seconds(5)) return false;
        } else if (Page.is("任务结果页")) {
            log.info("分支 C：当前是任务结果页，检查奖励提示");
            Page.dump("demo-reward-result");
        } else {
            log.warn("分支 D：当前页面不在已定义的页面规则中，不执行点击");
            Page.dump("demo-unknown-page");
            return false;
        }
        return true;
    });
}());
