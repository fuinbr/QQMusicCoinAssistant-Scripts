/*
 * Demo 03：列表扫描 + 循环 + 有限重试
 * 使用前：将 lib/qq-script-kit.js 的内容复制到本文件最前面。
 */
(function () {
    "use strict";

    // 本文件通过 Page.define 注册脚本内临时规则；Page.is/Flow.requirePage 可直接按名称识别。

    Page.define("金币任务列表", {
        package: "com.tencent.qqmusic",
        anyText: ["金币中心", "看视频领金币", "做任务得金币", "赚金币"],
        minTextHits: 1,
        hitText: ["金币中心", "看视频领金币", "做任务得金币", "赚金币"]
    });

    function findTaskEntry() {
        var p = Page.snapshot();
        if (!p || !Page.is("金币任务列表", p)) return false;
        return Page.hasAnyText(["去完成", "立即参与", "看视频领金币", "签到"], p);
    }

    function handleVisibleTask() {
        if (!Flow.requirePage("金币任务列表")) return false;
        // 这里仅以“去完成”为演示入口；真实脚本应根据任务卡片特征进一步缩小范围。
        if (Action.clickText(["去完成", "立即参与"], "当前任务入口")) {
            log.info("任务入口已点击，等待页面跳转");
            Wait.seconds(2);
            var p = Page.snapshot();
            if (p) Page.capture("task-after-click");
            return true;
        }
        log.info("当前屏未找到通用任务入口");
        return false;
    }

    Flow.step("列表任务扫描主流程", function () {
        if (!Flow.requirePage("金币任务列表")) return false;

        var handled = 0;
        var maxScreens = 5;

        for (var screen = 1; screen <= maxScreens; screen++) {
            log.info("扫描第 " + screen + " 屏");
            if (findTaskEntry()) {
                var ok = Flow.sub("处理当前屏任务", handleVisibleTask);
                if (ok) handled++;
                // 每次点击/页面跳转后重新取快照，不沿用旧页面节点。
                var current = Page.snapshot();
                if (!current) return false;
                if (!Page.is("金币任务列表", current)) {
                    log.info("已离开任务列表，本轮扫描结束");
                    break;
                }
            } else {
                log.info("当前屏未发现任务入口");
            }

            if (screen < maxScreens) {
                if (!Flow.requirePage("金币任务列表")) return false;
                if (!Action.scroll("down")) {
                    log.warn("列表滚动失败，停止继续扫描");
                    break;
                }
                if (!Wait.seconds(1)) return false;
                if (!Flow.requirePage("金币任务列表")) return false;
            }
        }

        log.info("列表扫描结束，成功处理入口数=" + handled);
        return true;
    });
}());
