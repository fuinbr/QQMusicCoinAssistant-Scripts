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
    var namedPages = (typeof QQ_SCRIPT_LIBRARY_DATA !== "undefined" && QQ_SCRIPT_LIBRARY_DATA.pages) || [];
    var namedControls = (typeof QQ_SCRIPT_LIBRARY_DATA !== "undefined" && QQ_SCRIPT_LIBRARY_DATA.controls) || [];

    function parseBounds(value) {
        var nums = str(value).match(/-?\d+/g) || [];
        if (nums.length < 4) return null;
        return nums.slice(0, 4).map(function (v) { return Number(v); });
    }
    function isScreenContainer(node, profile) {
        var bounds = parseBounds(node && node.bounds);
        var width = Number(profile && profile.tapScreenWidth || 0);
        var height = Number(profile && profile.tapScreenHeight || 0);
        if (!bounds || width <= 0 || height <= 0) return false;
        var area = Math.max(0, bounds[2] - bounds[0]) * Math.max(0, bounds[3] - bounds[1]);
        return area >= width * height * 0.85;
    }
    function clickLearnedScreenshotPoint(profile, controlName, requireFreshTap) {
        var x = Number(profile && profile.tapX), y = Number(profile && profile.tapY);
        var sw = Number(profile && profile.tapScreenWidth || 0);
        var sh = Number(profile && profile.tapScreenHeight || 0);
        var rotation = Number(profile && profile.tapRotation);
        if (!isFinite(x) || !isFinite(y) || sw <= 0 || sh <= 0 || rotation < 0 ||
            x < 0 || y < 0 || x >= sw || y >= sh) {
            logWarn("[定位][拒绝] 控件缺少有效的手机截图坐标或校准信息；请重新学习");
            return false;
        }
        if (requireFreshTap && str(profile.tapSource) !== "windows_screenshot_selection") {
            logWarn("[定位][拒绝] 命中的是全屏容器节点，旧控件坐标可能是区域中心而非真实按钮位置；请在手机截图上重新点选实际按钮并保存");
            return false;
        }
        logInfo("[定位][坐标点击] 使用手机截图真实点选坐标；x=" + x + "；y=" + y + "；来源=" + str(profile.tapSource));
        var ok = false;
        try { ok = !!ui.clickAtScreenshot(x, y, sw, sh, rotation); }
        catch (e) { logError("[CLICK][异常] ui.clickAtScreenshot：" + e); return false; }
        if (ok) logInfo("[CLICK][GESTURE_COMPLETED] Android 已完成坐标手势；页面状态仍需确认");
        else logWarn("[CLICK][FAILED] Android 坐标手势未确认生效");
        return ok;
    }

    var Page = {
        define: function (name, profile) {
            if (!name || !profile) throw new Error("页面名称和特征不能为空");
            profiles[name] = profile;
            return profile;
        },
        snapshot: function () {
            // Page recognition is cross-app; the saved profile package scopes matching.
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

            var packageName = str(profile.package || profile.packageName || app.currentPackage());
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
                logInfo("[页面特征] 关键字命中 " + hits + "/" + candidates.length + "；要求至少 " + minHits + " 个");
                if (hits < minHits) return false;
            }
            return true;
        },
        is: function (name, snapshot) {
            var profile = profiles[name];
            if (!profile) {
                for (var i = 0; i < namedPages.length; i++) {
                    if (str(namedPages[i].name) === str(name) || str(namedPages[i].key) === str(name)) {
                        profile = namedPages[i].profile || namedPages[i]; break;
                    }
                }
            }
            if (!profile) { logWarn("[页面库][未找到] 未定义页面：" + name); return false; }
            var keywordMode = str(profile.matchMode) === "keywords";
            var normalized = {
                package: profile.package || profile.packageName || str(app.currentPackage()),
                // Keyword mode deliberately ignores Activity and unstable view/resource IDs.
                activityContains: keywordMode ? "" : (profile.activityContains || profile.activity || ""),
                allText: keywordMode ? [] : (profile.required_texts || profile.allText || []),
                anyText: keywordMode ? [] : (profile.anyText || profile.text_features || profile.textFeatures || []),
                anyResourceIds: keywordMode ? [] : (profile.anyResourceIds || profile.resource_id_features || profile.resourceIdFeatures || []),
                hitText: keywordMode ? (profile.matchTexts || []) : (profile.hitText || profile.text_features || profile.textFeatures || []),
                minTextHits: keywordMode ? Math.max(1, Number(profile.minTextHits || 1)) : (profile.minTextHits || 0)
            };
            var matched = this.matches(normalized, snapshot);
            logInfo("[页面库] 页面=" + name + "；识别结果=" + (matched ? "匹配" : "不匹配"));
            return matched;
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
                    logInfo("[定位][命中] 方式=text；依据=" + terms[t] + "；匹配数=1");
                    logInfo("[CLICK] 调用 node.click()；目标=" + (label || "按钮"));
                    var ok = false;
                    try { ok = !!found[0].click(); }
                    catch (e) { logError("[CLICK][异常] text=" + terms[t] + "；" + e); return false; }
                    if (ok) logInfo("[CLICK][SUCCESS] node.click()；方式=text；依据=" + terms[t]);
                    else logWarn("[CLICK][FAILED] node.click()；方式=text；依据=" + terms[t]);
                    return ok;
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
            logInfo("[定位][命中] 方式=resource-id；依据=" + resourceId + "；匹配数=1");
            logInfo("[CLICK] 调用 node.click()；目标=" + (label || resourceId));
            var clicked = false;
            try { clicked = !!found[0].click(); }
            catch (e) { logError("[CLICK][异常] resource-id=" + resourceId + "；" + e); return false; }
            if (clicked) logInfo("[CLICK][SUCCESS] node.click()；方式=resource-id；依据=" + resourceId);
            else logWarn("[CLICK][FAILED] node.click()；方式=resource-id；依据=" + resourceId);
            return clicked;
        },
        click: function (name) {
            var profile = null, matches = 0;
            for (var i = 0; i < namedControls.length; i++) {
                if (str(namedControls[i].name) === str(name) || str(namedControls[i].key) === str(name) || str(namedControls[i].label) === str(name)) {
                    profile = namedControls[i]; matches++;
                }
            }
            if (matches === 0) { logWarn("[控件库][未找到] 未找到命名控件：" + name + "；未执行 click"); return false; }
            if (matches > 1) { logWarn("[控件库][名称歧义] 名称=" + name + "；匹配记录=" + matches + "；为防误点，不执行 click"); return false; }
            return this.clickControl(profile);
        },
        clickControl: function (profile) {
            var controlName = profile && (profile.name || profile.key || profile.label) || "未命名控件";
            if (!profile || typeof profile !== "object") {
                logWarn("[控件库][拒绝] 控件定义无效");
                return false;
            }
            logInfo("[控件库] 目标：" + controlName);
            var p = Page.snapshot();
            if (!p) {
                logWarn("[定位][失败] 无法读取当前页面快照；未执行 click");
                return false;
            }
            if (profile.package && str(p.packageName) !== str(profile.package)) {
                logWarn("[定位][拒绝] package 不匹配；期望=" + profile.package + "，当前=" + str(p.packageName) + "；未执行 click");
                return false;
            }
            var all = p.allNodes(), byId = [], byText = [], byDesc = [];
            for (var i = 0; i < all.size(); i++) {
                var n = all.get(i);
                if (!n.visible || !n.enabled) continue;
                if (profile.resourceId && str(n.viewId) === str(profile.resourceId)) byId.push(n);
                else if (profile.text && str(n.text) === str(profile.text)) byText.push(n);
                else if (profile.description && str(n.contentDescription) === str(profile.description)) byDesc.push(n);
            }
            var candidates = [], method = "", evidence = "";
            if (byId.length > 0) { candidates = byId; method = "resource-id"; evidence = profile.resourceId; }
            else if (byText.length > 0) { candidates = byText; method = "text"; evidence = profile.text; }
            else if (byDesc.length > 0) { candidates = byDesc; method = "content-desc"; evidence = profile.description; }

            if (candidates.length === 1) {
                if (isScreenContainer(candidates[0], profile)) {
                    logWarn("[定位][容器节点] 命中节点覆盖手机屏幕大部分区域，不调用 node.click()，避免点击全屏容器中心");
                    return clickLearnedScreenshotPoint(profile, controlName, true);
                }
                logInfo("[定位][命中] 方式=" + method + "；依据=" + evidence + "；匹配数=1；visible=true；enabled=true");
                logInfo("[CLICK] 调用 node.click()；控件=" + controlName);
                var clicked = false;
                try { clicked = !!candidates[0].click(); }
                catch (e) { logError("[CLICK][异常] " + e); return false; }
                if (clicked) logInfo("[CLICK][SUCCESS] node.click() 已执行；方式=" + method + "；依据=" + evidence);
                else logWarn("[CLICK][FAILED] node.click() 返回失败；方式=" + method + "；依据=" + evidence);
                return clicked;
            }
            if (candidates.length > 1) {
                logWarn("[定位][歧义] 方式=" + method + "；依据=" + evidence + "；匹配数=" + candidates.length + "；为防误点，不执行 click");
                return false;
            }
            if (profile.tapX !== undefined && profile.tapY !== undefined) {
                logWarn("[定位][兜底] 语义节点未命中，交由 Android 校验截图坐标");
                return clickLearnedScreenshotPoint(profile, controlName, false);
            }
            logWarn("[定位][未命中] resource-id/text/content-desc 均未找到；没有可用 xy 坐标；未执行 click");
            return false;
        },
        clickAt: function (x, y, label) {
            logInfo("[定位] 方式=xy；坐标=(" + x + "," + y + ")；目标=" + (label || "未命名控件"));
            logInfo("[CLICK] 调用 ui.clickAt(" + Number(x) + ", " + Number(y) + ")");
            var clicked = false;
            try { clicked = !!ui.clickAt(Number(x), Number(y)); }
            catch (e) { logError("[CLICK][异常] xy=(" + x + "," + y + ")；" + e); return false; }
            if (clicked) logInfo("[CLICK][SUCCESS] ui.clickAt；方式=xy；坐标=(" + x + "," + y + ")");
            else logWarn("[CLICK][FAILED] ui.clickAt；方式=xy；坐标=(" + x + "," + y + ")");
            return clicked;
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
var action = Action;
var page = Page;
