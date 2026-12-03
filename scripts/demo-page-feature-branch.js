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
 * Demo 02：页面特征采集 + if/else 页面分支
 * 使用前：将 lib/qq-script-kit.js 的内容复制到本文件最前面。
 */
(function () {
    "use strict";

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
