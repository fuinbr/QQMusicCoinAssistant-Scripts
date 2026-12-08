/*
 * Demo 01：主流程 + 子流程
 * 使用前：将 lib/qq-script-kit.js 的内容复制到本文件最前面。
 */
(function () {
    "use strict";

    // 本文件通过 Page.define 注册脚本内临时规则；Page.is/Wait.page 可直接按名称识别。

    Page.define("QQ音乐首页", {
        package: "com.tencent.qqmusic",
        anyText: ["推荐", "视频", "我的"],
        minTextHits: 2,
        hitText: ["推荐", "视频", "我的"]
    });
    Page.define("我的页面", {
        package: "com.tencent.qqmusic",
        anyText: ["会员中心", "本地历史", "收藏", "领现金"],
        minTextHits: 2,
        hitText: ["会员中心", "本地历史", "收藏", "领现金"]
    });
    Page.define("金币中心", {
        package: "com.tencent.qqmusic",
        anyText: ["金币中心", "赚金币", "看视频领金币", "兑好礼"],
        minTextHits: 2,
        hitText: ["金币中心", "赚金币", "看视频领金币", "兑好礼"]
    });
    Page.define("视频任务页", {
        package: "com.tencent.qqmusic",
        anyText: ["视频", "查看详情", "点击打开静音", "观看完视频"],
        minTextHits: 1,
        hitText: ["查看详情", "点击打开静音", "观看完视频"]
    });

    var SubFlow = {
        openCoinCenter: function () {
            if (Page.is("金币中心")) return true;
            if (Page.is("QQ音乐首页")) {
                if (!Action.clickText("我的", "我的入口")) return false;
                if (!Wait.page("我的页面", 12000)) return false;
            } else if (!Page.is("我的页面")) {
                log.warn("当前既不是首页也不是我的页面，停止自动导航，先手动回到已知页面");
                Page.dump("demo-unknown-before-coin");
                return false;
            }
            if (!Action.clickText(["金币中心", "领现金", "赚金币"], "金币中心入口")) return false;
            return !!Wait.page("金币中心", 12000);
        },

        handleOneVideoTask: function () {
            if (!Flow.requirePage("金币中心")) return false;
            if (!Action.clickText(["看视频领金币", "去看视频", "看视频"], "看视频任务")) return false;

            var videoPage = Wait.page("视频任务页", 15000);
            if (!videoPage) {
                log.warn("未识别到视频任务页，不假定任务已开始");
                Page.dump("demo-video-page-not-found");
                return false;
            }

            // 仅示范：在真实播放/浏览页面出现后等待；不伪造播放或完成状态。
            log.info("已识别视频任务页面，请确保内容真实播放/浏览");
            if (!Wait.seconds(15)) return false;

            var resultPage = Page.snapshot();
            if (resultPage && Page.is("金币中心", resultPage)) return true;

            if (!Action.back()) return false;
            return !!Wait.page("金币中心", 10000);
        }
    };

    Flow.step("主流程：确认 QQ 音乐首页/我的/金币中心", function () {
        if (!Page.snapshot()) {
            log.error("当前不是 QQ 音乐可读取页面");
            return false;
        }
        return SubFlow.openCoinCenter();
    });

    Flow.step("主流程：检查是否存在看视频任务", function () {
        if (!Flow.requirePage("金币中心")) return false;
        var p = Page.snapshot();
        if (!Page.hasAnyText(["看视频领金币", "去看视频", "看视频"], p)) {
            log.info("当前页面未发现看视频入口，主流程正常结束");
            return true;
        }
        return Flow.sub("子流程：执行一个看视频任务", SubFlow.handleOneVideoTask);
    });

    log.info("Demo 01 主流程执行结束");
}());
