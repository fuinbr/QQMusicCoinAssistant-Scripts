/*
 * QQ Script Kit - Rhino ES6
 * 将本文件内容复制到任务脚本最前面，即可使用 Action / Page / Wait / Flow。
 * 所有点击均要求唯一、可见、启用的控件；歧义时拒绝点击。
 */
var QQScriptKit = (function () {
    "use strict";

    function str(v) { return v === null || v === undefined ? "" : String(v); }
    function logInfo(s) { log.info("[脚本库] " + s); }
    function logWarn(s) { log.warn("[脚本库] " + s); }
    function logError(s) { log.error("[脚本库] " + s); }

    var profiles = {};

    var Page = {
        define: function (name, profile) {
            if (!name || !profile) throw new Error("页面名称和特征不能为空");
            profiles[name] = profile;
            return profile;
        },
        snapshot: function () {
            if (str(app.currentPackage()) !== "com.tencent.qqmusic") return null;
            return ui.snapshot();
        },
        hasText: function (text, snapshot) {
            var p = snapshot || this.snapshot();
            return !!p && p.findAll(str(text), false).size() > 0;
        },
        hasAllText: function (words, snapshot) {
            var p = snapshot || this.snapshot();
            if (!p) return false;
            for (var i = 0; i < words.length; i++) {
                if (!this.hasText(words[i], p)) return false;
            }
            return true;
        },
        hasAnyText: function (words, snapshot) {
            var p = snapshot || this.snapshot();
            if (!p) return false;
            for (var i = 0; i < words.length; i++) {
                if (this.hasText(words[i], p)) return true;
            }
            return false;
        },
        matches: function (profile, snapshot) {
            var p = snapshot || this.snapshot();
            if (!p) return false;
            profile = typeof profile === "string" ? profiles[profile] : profile;
            if (!profile) return false;

            var packageName = str(profile.package || "com.tencent.qqmusic");
            if (packageName && str(p.packageName).toLowerCase() !== packageName.toLowerCase()) return false;

            var activityPart = str(profile.activityContains);
            if (activityPart && str(p.activity).toLowerCase().indexOf(activityPart.toLowerCase()) < 0) return false;

            var allText = profile.allText || [];
            for (var i = 0; i < allText.length; i++) {
                if (!this.hasText(allText[i], p)) return false;
            }

            var anyText = profile.anyText || [];
            if (anyText.length && !this.hasAnyText(anyText, p)) return false;

            var ids = profile.anyResourceIds || [];
            if (ids.length) {
                var idHit = false;
                for (var j = 0; j < ids.length; j++) {
                    if (p.findById(str(ids[j])).size() > 0) { idHit = true; break; }
                }
                if (!idHit) return false;
            }

            var minHits = Number(profile.minTextHits || 0);
            if (minHits > 0) {
                var candidates = profile.hitText || [];
                var hits = 0;
                for (var k = 0; k < candidates.length; k++) {
                    if (this.hasText(candidates[k], p)) hits++;
                }
                if (hits < minHits) return false;
            }
            return true;
        },
        is: function (name, snapshot) {
            if (!profiles[name]) {
                logWarn("未定义页面特征：" + name);
                return false;
            }
            return this.matches(profiles[name], snapshot);
        },
        wait: function (name, timeoutMs, intervalMs) {
            var timeout = Math.max(0, Number(timeoutMs || 10000));
            var interval = Math.max(200, Number(intervalMs || 500));
            var elapsed = 0;
            while (elapsed <= timeout) {
                var p = this.snapshot();
                if (p && this.is(name, p)) return p;
                if (!device.wait(Math.min(interval, Math.max(1, timeout - elapsed)))) return null;
                elapsed += interval;
            }
            return null;
        },
        capture: function (label) {
            var p = this.snapshot();
            if (!p) {
                logError("当前页面不可读，无法采集特征");
                return null;
            }
            var texts = p.textList(), nodes = p.allNodes();
            var out = {
                package: str(p.packageName),
                activity: str(p.activity),
                signature: str(p.signature()),
                textFeatures: [],
                resourceIdFeatures: [],
                classFeatures: []
            };
            for (var i = 0; i < texts.size() && out.textFeatures.length < 60; i++) {
                var t = str(texts.get(i)).trim();
                if (t && out.textFeatures.indexOf(t) < 0) out.textFeatures.push(t);
            }
            var idSeen = {}, classSeen = {};
            for (var j = 0; j < nodes.size(); j++) {
                var n = nodes.get(j);
                if (n.visible && n.viewId && !idSeen[n.viewId] && out.resourceIdFeatures.length < 40) {
                    idSeen[n.viewId] = true;
                    out.resourceIdFeatures.push(n.viewId);
                }
                if (n.visible && n.className && !classSeen[n.className] && out.classFeatures.length < 20) {
                    classSeen[n.className] = true;
                    out.classFeatures.push(n.className);
                }
            }
            logInfo("页面特征[" + (label || "当前页面") + "] package=" + out.package);
            logInfo("activity=" + out.activity);
            logInfo("textFeatures=" + out.textFeatures.join(" | "));
            logInfo("resourceIdFeatures=" + out.resourceIdFeatures.join(" | "));
            logInfo("signature=" + out.signature);
            return out;
        },
        dump: function (label) {
            var p = this.snapshot();
            if (p) logInfo("页面文本：" + p.textList().toString());
            return debug.dumpTree(label || "page-feature");
        }
    };

    var Action = {
        clickText: function (terms, label) {
            if (typeof terms === "string") terms = [terms];
            var p = Page.snapshot();
            if (!p) { logError("点击前无法读取当前页面"); return false; }
            for (var t = 0; t < terms.length; t++) {
                var matches = p.findAll(str(terms[t]), false), found = [];
                for (var i = 0; i < matches.size(); i++) {
                    var n = matches.get(i);
                    if (n.visible && n.enabled) found.push(n);
                }
                if (found.length > 1) {
                    logWarn("拒绝点击：\"" + terms[t] + "\" 匹配到 " + found.length + " 个可见控件");
                    return false;
                }
                if (found.length === 1) {
                    logInfo("点击 " + (label || "按钮") + "：" + terms[t]);
                    var ok = found[0].click();
                    if (!ok) logWarn("点击动作返回失败：" + terms[t]);
                    return !!ok;
                }
            }
            logWarn("未找到按钮：" + terms.join(" / "));
            return false;
        },
        clickId: function (resourceId, label) {
            var p = Page.snapshot();
            if (!p) return false;
            var matches = p.findById(str(resourceId)), found = [];
            for (var i = 0; i < matches.size(); i++) {
                var n = matches.get(i);
                if (n.visible && n.enabled) found.push(n);
            }
            if (found.length !== 1) {
                logWarn("控件 ID " + resourceId + " 匹配数量=" + found.length + "，拒绝点击");
                return false;
            }
            logInfo("点击控件 " + (label || resourceId));
            return !!found[0].click();
        },
        clickAt: function (x, y, label) {
            logWarn("使用屏幕坐标点击：" + (label || (x + "," + y)));
            return !!ui.clickAt(Number(x), Number(y));
        },
        back: function () {
            logInfo("执行系统返回");
            return !!device.back();
        },
        scroll: function (direction) {
            var p = Page.snapshot();
            if (!p) return false;
            logInfo("页面滚动：" + direction);
            return !!ui.scroll(str(direction), null);
        }
    };

    var Wait = {
        ms: function (duration) {
            logInfo("等待 " + duration + " ms");
            return !!device.wait(Number(duration));
        },
        seconds: function (seconds) {
            return this.ms(Number(seconds) * 1000);
        },
        page: function (name, timeoutMs) {
            logInfo("等待页面出现：" + name);
            var p = Page.wait(name, timeoutMs || 10000, 500);
            if (!p) logWarn("等待页面超时：" + name);
            return p;
        },
        text: function (text, timeoutMs) {
            var timeout = Number(timeoutMs || 10000), elapsed = 0;
            while (elapsed <= timeout) {
                var p = Page.snapshot();
                if (p && Page.hasText(text, p)) return p;
                if (!device.wait(500)) return null;
                elapsed += 500;
            }
            logWarn("等待文字超时：" + text);
            return null;
        }
    };

    var Flow = {
        step: function (name, fn) {
            logInfo("▶ " + name);
            try {
                var result = fn();
                if (result === false || result === null) logWarn("步骤未成功：" + name);
                else logInfo("✓ " + name);
                return result;
            } catch (e) {
                logError("步骤异常[" + name + "]：" + e);
                return false;
            }
        },
        sub: function (name, fn) {
            logInfo("━━ 子流程开始：" + name);
            var ok = this.step(name, fn);
            logInfo("━━ 子流程结束：" + name + "，结果=" + (!!ok));
            return !!ok;
        },
        requirePage: function (name) {
            if (Page.is(name)) return true;
            logError("页面不符合预期：" + name);
            Page.dump("unexpected-" + name);
            return false;
        }
    };

    return { Page: Page, Action: Action, Wait: Wait, Flow: Flow };
}());

var Page = QQScriptKit.Page;
var Action = QQScriptKit.Action;
var Wait = QQScriptKit.Wait;
var Flow = QQScriptKit.Flow;


/*
 * Demo 01：主流程 + 子流程
 * 使用前：将 lib/qq-script-kit.js 的内容复制到本文件最前面。
 */
(function () {
    "use strict";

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
