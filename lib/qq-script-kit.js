/*
 * QQ Script Kit - Rhino ES6
 * 将本文件内容复制到任务脚本最前面，即可使用 Action / Page / View / Wait / Flow。
 * 所有点击均要求唯一、启用；屏幕外的语义控件会先尝试滚动到可见区域，歧义时拒绝点击。
 */
var QQScriptKit = (function () {
    "use strict";

    function str(v) { return v === null || v === undefined ? "" : String(v); }
    function logInfo(s) { log.info("[脚本库] " + s); }
    function logWarn(s) { log.warn("[脚本库] " + s); }
    function logError(s) { log.error("[脚本库] " + s); }

    // Bump this value whenever the public runtime changes. The deployer validates it
    // and the phone log prints it, so an old cached library cannot look current.
    var RUNTIME_BUILD_ID = "20261216-toggle-state-noclamp-v1";
    logInfo("[运行库版本] " + RUNTIME_BUILD_ID);

    function normalizeToggleDescription(value) {
        return str(value).replace(/打开|关闭|开启|关掉|启用|停用/g, "").replace(/\s+/g, "").trim();
    }
    function descriptionFeatureMatches(actual, expected) {
        actual = str(actual);
        expected = str(expected);
        if (actual === expected) return true;
        var stateWords = /打开|关闭|开启|关掉|启用|停用/;
        return stateWords.test(actual) && stateWords.test(expected) &&
            normalizeToggleDescription(actual) === normalizeToggleDescription(expected);
    }

    var profiles = {};
    var namedPages = (typeof QQ_SCRIPT_LIBRARY_DATA !== "undefined" && QQ_SCRIPT_LIBRARY_DATA.pages) || [];
    var namedControls = (typeof QQ_SCRIPT_LIBRARY_DATA !== "undefined" && QQ_SCRIPT_LIBRARY_DATA.controls) || [];

    function parseBounds(value) {
        var nums = str(value).match(/-?\d+/g) || [];
        if (nums.length < 4) return null;
        return nums.slice(0, 4).map(function (v) { return Number(v); });
    }
    // Dynamic clicks always use the center of the current valid recognition area.
    // The learned screenshot coordinate is reserved exclusively for explicit XY fallback.
    function calculateDynamicClickPoint(targetBounds, clickBounds, offsetX, offsetY) {
        var left = Math.max(targetBounds[0], clickBounds[0]);
        var top = Math.max(targetBounds[1], clickBounds[1]);
        var right = Math.min(targetBounds[2], clickBounds[2]);
        var bottom = Math.min(targetBounds[3], clickBounds[3]);
        if (right <= left || bottom <= top) return null;
        var redX = Math.floor((left + right) / 2);
        var redY = Math.floor((top + bottom) / 2);
        var ox = Number(offsetX || 0), oy = Number(offsetY || 0);
        if (!isFinite(ox)) ox = 0;
        if (!isFinite(oy)) oy = 0;
        // Offsets are absolute relative to the effective area's center.
        // Do not clamp to the parent/node bounds; adjacent UI targets are valid.
        var greenX = redX + Math.round(ox);
        var greenY = redY + Math.round(oy);
        return { left:left, top:top, right:right, bottom:bottom,
            redX:redX, redY:redY, x:greenX, y:greenY };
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
        snapshot: function (silent) {
            // Page recognition is cross-app; the saved profile package scopes matching.
            var snapshot = ui.snapshot();
            if (!snapshot && !silent) logWarn("[页面快照] 当前页面暂不可读取");
            return snapshot;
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
        matches: function (profile, snapshot, silent) {
            // Read a fresh accessibility snapshot on every call unless caller explicitly supplies one.
            var p = snapshot || this.snapshot();
            if (!p) { if (!silent) logWarn("[页面特征][失败] 当前无障碍页面快照为空"); return false; }
            profile = typeof profile === "string" ? profiles[profile] : profile;
            if (!profile) return false;
            var expectedPackage = str(profile.package || profile.packageName);
            if (profile.matchPackage !== false && expectedPackage && str(p.packageName).toLowerCase() !== expectedPackage.toLowerCase()) {
                if (!silent) logWarn("[页面特征][包名不匹配] 期望=" + expectedPackage + "；实际=" + str(p.packageName));
                return false;
            }
            var activityPart = str(profile.activityContains);
            if (activityPart && str(p.activity).toLowerCase().indexOf(activityPart.toLowerCase()) < 0) {
                if (!silent) logWarn("[页面特征][Activity不匹配] 期望包含=" + activityPart + "；实际=" + str(p.activity));
                return false;
            }
            var hits = 0, total = 0, controlHits = 0, structureHits = 0;
            var structureMode = str(profile.matchMode || "").toLowerCase() === "structure";
            var textFeatures = profile.matchTexts || profile.hitText || profile.anyText || [];
            for (var i = 0; i < textFeatures.length; i++) { total++; if (this.hasText(textFeatures[i], p)) hits++; }
            var popupFeatures = profile.matchPopupTexts || [];
            for (var j = 0; j < popupFeatures.length; j++) { total++; if (this.hasText(popupFeatures[j], p)) hits++; }
            var nodes = p.allNodes();
            // Numeric wildcard patterns: each * matches one contiguous run of digits.
            var patternFeatures = profile.matchPatterns || [];
            for (var pi = 0; pi < patternFeatures.length; pi++) {
                total++;
                var rawPattern = str(patternFeatures[pi]), escapedPattern = "";
                var regexSpecial = ".^$+?()[]{}|\\";
                for (var pc = 0; pc < rawPattern.length; pc++) {
                    var patternChar = rawPattern.charAt(pc);
                    if (patternChar === "*") {
                        if (pc === 0 || rawPattern.charAt(pc - 1) !== "*") escapedPattern += "\\d+";
                    } else {
                        escapedPattern += (regexSpecial.indexOf(patternChar) >= 0 ? "\\" : "") + patternChar;
                    }
                }
                var patternRegex = null;
                try { patternRegex = new RegExp(escapedPattern); } catch (patternError) {}
                var patternFound = false;
                if (patternRegex) {
                    for (var pn = 0; pn < nodes.size(); pn++) {
                        var patternNode = nodes.get(pn);
                        if (!patternNode.visible) continue;
                        if (patternRegex.test(str(patternNode.text)) ||
                            patternRegex.test(str(patternNode.contentDescription))) {
                            patternFound = true; break;
                        }
                    }
                }
                if (patternFound) hits++;
            }
            var controlFeatures = profile.matchControls || [];
            for (var k = 0; k < controlFeatures.length; k++) {
                total++; var selector = controlFeatures[k] || {}, found = false;
                for (var n = 0; n < nodes.size(); n++) {
                    var node = nodes.get(n); if (!node.visible) continue;
                    if ((selector.resourceId && str(node.viewId) === str(selector.resourceId)) ||
                        (selector.text && str(node.text).toLowerCase().indexOf(str(selector.text).toLowerCase()) >= 0) ||
                        (selector.description && str(node.contentDescription).toLowerCase().indexOf(str(selector.description).toLowerCase()) >= 0)) { found = true; break; }
                }
                if (found) { hits++; controlHits++; }
            }
            var structureFeatures = profile.matchStructure || [];
            for (var si = 0; si < structureFeatures.length; si++) {
                var expectedNode = structureFeatures[si] || {}, structureFound = false;
                total++;
                for (var sn = 0; sn < nodes.size(); sn++) {
                    var actualNode = nodes.get(sn);
                    if (!actualNode.visible) continue;
                    if (expectedNode.className && str(actualNode.className) !== str(expectedNode.className)) continue;
                    if (expectedNode.depth !== undefined && Number(actualNode.depth) !== Number(expectedNode.depth)) continue;
                    if (expectedNode.childCount !== undefined && Number(actualNode.childCount) !== Number(expectedNode.childCount)) continue;
                    var stateFields = ["clickable", "longClickable", "scrollable", "focusable", "enabled"];
                    var stateOK = true;
                    for (var sf = 0; sf < stateFields.length; sf++) {
                        var stateField = stateFields[sf];
                        if (expectedNode[stateField] !== undefined && !!actualNode[stateField] !== !!expectedNode[stateField]) { stateOK = false; break; }
                    }
                    if (!stateOK) continue;
                    var parents = expectedNode.parentClasses || [];
                    var parent = actualNode.parent(), parentOK = true;
                    for (var pp = 0; pp < parents.length; pp++) {
                        if (!parent || str(parent.className) !== str(parents[pp])) { parentOK = false; break; }
                        parent = parent.parent();
                    }
                    if (!parentOK) continue;
                    structureFound = true; break;
                }
                if (structureFound) { hits++; structureHits++; }
            }
            var requiredFeatures = profile.requiredFeatures || [];
            var configuredAuxiliaryCount = textFeatures.length + popupFeatures.length +
                patternFeatures.length + controlFeatures.length + structureFeatures.length;
            if (!silent) logInfo("[页面特征][本次配置] 页面=" + str(profile.name || profile.key || "未命名") +
                "；包名条件=" + (profile.matchPackage !== false && expectedPackage ? expectedPackage : "关闭") +
                "；文字=" + textFeatures.length + "；弹框=" + popupFeatures.length +
                "；识别模式=" + (structureMode ? "结构锚点" : "组合") + "；数字模板=" + patternFeatures.length + "；控件=" + controlFeatures.length +
                "；结构=" + structureFeatures.length + "；必需条件=" + requiredFeatures.length);
            for (var ri = 0; ri < requiredFeatures.length; ri++) {
                var required = requiredFeatures[ri] || {};
                var requiredType = str(required.type), requiredValue = required.value;
                var requiredFound = false;
                if (requiredType === "text" || requiredType === "popup") {
                    requiredFound = this.hasText(str(requiredValue), p);
                } else if (requiredType === "pattern") {
                    var requiredPattern = str(requiredValue), requiredRegexText = "";
                    var requiredSpecial = ".^$+?()[]{}|\\";
                    for (var rc = 0; rc < requiredPattern.length; rc++) {
                        var rch = requiredPattern.charAt(rc);
                        if (rch === "*") {
                            if (rc === 0 || requiredPattern.charAt(rc - 1) !== "*") requiredRegexText += "\\d+";
                        } else {
                            requiredRegexText += (requiredSpecial.indexOf(rch) >= 0 ? "\\" : "") + rch;
                        }
                    }
                    try {
                        var requiredRegex = new RegExp(requiredRegexText);
                        for (var rn = 0; rn < nodes.size(); rn++) {
                            var requiredNode = nodes.get(rn);
                            if (requiredNode.visible && (requiredRegex.test(str(requiredNode.text)) ||
                                requiredRegex.test(str(requiredNode.contentDescription)))) {
                                requiredFound = true; break;
                            }
                        }
                    } catch (requiredPatternError) {}
                } else if (requiredType === "control") {
                    var requiredSelector = requiredValue || {};
                    for (var rni = 0; rni < nodes.size(); rni++) {
                        var requiredControlNode = nodes.get(rni);
                        if (!requiredControlNode.visible) continue;
                        if ((requiredSelector.resourceId && str(requiredControlNode.viewId) === str(requiredSelector.resourceId)) ||
                            (requiredSelector.text && str(requiredControlNode.text).toLowerCase().indexOf(str(requiredSelector.text).toLowerCase()) >= 0) ||
                            (requiredSelector.description && str(requiredControlNode.contentDescription).toLowerCase().indexOf(str(requiredSelector.description).toLowerCase()) >= 0)) {
                            requiredFound = true; break;
                        }
                    }
                }
                if (!requiredFound) {
                    if (!silent) logWarn("[页面特征][必需条件未命中] 类型=" + requiredType + "；条件=" +
                        (typeof requiredValue === "object" ? JSON.stringify(requiredValue) : str(requiredValue)));
                    return false;
                }
            }
            if (structureMode && structureFeatures.length === 0) {
                if (!silent) logWarn("[页面特征][结构配置为空] 结构锚点模式至少需要一个结构锚点");
                return false;
            }
            // Feature categories are independent requirements when both are configured:
            // a page configured with structural anchors + controls must satisfy both groups.
            if (structureFeatures.length > 0 && structureHits < 1) {
                if (!silent) logWarn("[页面特征][结构特征未命中] 结构命中=" + structureHits + "/" + structureFeatures.length + "；结构条件不满足");
                return false;
            }
            if (controlFeatures.length > 0 && controlHits < 1) {
                if (!silent) logWarn("[页面特征][控件特征未命中] 控件命中=" + controlHits + "/" + controlFeatures.length + "；控件条件不满足");
                return false;
            }
            if (!silent && (structureFeatures.length > 0 || controlFeatures.length > 0)) {
                logInfo("[页面特征][分组结果] 结构=" + structureHits + "/" + structureFeatures.length +
                    "（至少命中1个）；控件=" + controlHits + "/" + controlFeatures.length +
                    (structureFeatures.length > 0 && controlFeatures.length > 0 ? "（结构与控件必须同时满足）" : ""));
            }
            var minHits = profile.minFeatureHits !== undefined ? Number(profile.minFeatureHits) :
                (profile.minTextHits !== undefined ? Number(profile.minTextHits) : 1);
            if (!isFinite(minHits) || minHits < 0) minHits = 1;
            if (total > 0) {
                if (!silent) logInfo("[页面特征] 特征命中 " + hits + "/" + total + "；最低要求 " + minHits +
                    " 个；必需条件 " + requiredFeatures.length + "/" + requiredFeatures.length + " 已满足；当前包名=" + str(p.packageName));
                if (hits < minHits) { if (!silent) logWarn("[页面特征][特征不足] 辅助特征未达到当前页面设置的最低命中数"); return false; }
            } else if (requiredFeatures.length > 0) {
                if (!silent) logInfo("[页面特征] 无辅助命中计数项；必需条件全部满足");
            } else if (profile.matchPackage !== false && expectedPackage) {
                if (!silent) logWarn("[页面特征][仅包名模式] 未配置辅助特征，本次仅凭应用包名判断；当前包名=" + str(p.packageName));
            } else { if (!silent) logWarn("[页面特征][配置无效] 至少选择包名或一个辅助/必需特征"); return false; }
            return true;
        },
        is: function (name, categoryPath, snapshot) {
            if (typeof categoryPath !== "string") {
                snapshot = categoryPath && typeof categoryPath === "object" ? categoryPath : snapshot;
                categoryPath = "";
            }
            categoryPath = str(categoryPath).trim();
            var profile = null, matches = 0;
            if (categoryPath) {
                for (var i = 0; i < namedPages.length; i++) {
                    var item = namedPages[i] || {};
                    if (str(item.name) === str(name) &&
                        str(item.categoryPath || "未分类") === categoryPath) {
                        profile = item.profile || item;
                        matches++;
                    }
                }
            } else {
                // Backward compatibility: a Page.define() profile is script-local,
                // so Page.is(name) and Page.wait(name) may resolve it without a library category.
                if (profiles[name]) {
                    profile = profiles[name];
                } else {
                    for (var j = 0; j < namedPages.length; j++) {
                        if (str(namedPages[j].name) === str(name)) matches++;
                    }
                    if (matches > 0) {
                        logWarn("[页面库][缺少分类] 页面=" + name + "；页面库规则调用 Page.is 时必须传入完整分类路径");
                        return false;
                    }
                }
            }
            if (categoryPath && matches > 1) {
                logWarn("[页面库][身份重复] 页面=" + name + "；分类=" + categoryPath +
                    "；匹配记录=" + matches + "；拒绝使用重复记录");
                return false;
            }
            if (!profile) { logWarn("[页面库][未找到] 未找到页面：" + name +
                (categoryPath ? "；分类=" + categoryPath : "")); return false; }
            var keywordMode = str(profile.matchMode) === "keywords";
            var normalized = {
                matchMode: profile.matchMode || "composite",
                matchStructure: profile.matchStructure || [],
                package: profile.package || profile.packageName || "",
                matchPackage: profile.matchPackage !== false,
                activityContains: profile.activityContains || "",
                matchTexts: profile.matchTexts || profile.hitText || profile.anyText || (keywordMode ? [] : (profile.text_features || profile.textFeatures || [])),
                matchPopupTexts: profile.matchPopupTexts || [],
                matchPatterns: profile.matchPatterns || [],
                matchControls: profile.matchControls || [],
                requiredFeatures: profile.requiredFeatures || [],
                minFeatureHits: profile.minFeatureHits !== undefined ? profile.minFeatureHits :
                    (profile.minTextHits !== undefined ? profile.minTextHits : 1)
            };
            var suppliedSnapshot = !!snapshot;
            var current = snapshot || this.snapshot(true);
            var matched = this.matches(normalized, current, true);
            if (!suppliedSnapshot) logInfo("[页面库] " + name +
                (categoryPath ? "；分类=" + categoryPath : "") + "：" + (matched ? "匹配" : "不匹配"));
            return matched;
        },
        test: function (name, categoryPath, suppliedSnapshot) {
            // Preserve legacy three-sample Page.test(name), while supporting the Windows
            // compatibility signature Page.test(name, categoryPath, snapshot).
            if (arguments.length > 1) return this.is(name, categoryPath, suppliedSnapshot);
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
                package: profile.package || profile.packageName || "",
                matchPackage: profile.matchPackage !== false,
                activityContains: profile.activityContains || "",
                matchTexts: profile.matchTexts || (keywordMode ? [] : (profile.text_features || profile.textFeatures || [])),
                matchPopupTexts: profile.matchPopupTexts || [],
                matchPatterns: profile.matchPatterns || [],
                matchControls: profile.matchControls || [],
                requiredFeatures: profile.requiredFeatures || [],
                minFeatureHits: profile.minFeatureHits !== undefined ? profile.minFeatureHits :
                    (profile.minTextHits !== undefined ? profile.minTextHits : 1)
            };
            var sampleCount = 3, matchedCount = 0;
            for (var sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
                var sample = this.snapshot(true);
                if (this.matches(normalized, sample, true)) matchedCount++;
                if (sampleIndex < sampleCount - 1) {
                    try { device.wait(250); } catch (waitError) {}
                }
            }
            var matched = matchedCount >= 2;
            logInfo("[页面测试] " + name + "：" + matchedCount + "/" + sampleCount + " 次匹配，结果=" + (matched ? "通过" : "不通过"));
            return matched;
        },
        wait: function (name, timeoutMs, intervalMs, categoryPath) {
            var timeout = Math.max(0, Number(timeoutMs || 10000));
            var interval = Math.max(200, Number(intervalMs || 500));
            var elapsed = 0;
            while (elapsed <= timeout) {
                var p = this.snapshot();
                if (p && this.is(name, categoryPath || "", p)) return p;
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
            for (var i = 0; i < texts.size(); i++) {
                var t = str(texts.get(i)).trim();
                if (t && out.textFeatures.indexOf(t) < 0) out.textFeatures.push(t);
            }
            var idSeen = {}, classSeen = {};
            for (var j = 0; j < nodes.size(); j++) {
                var n = nodes.get(j);
                if (n.viewId && !idSeen[n.viewId]) {
                    idSeen[n.viewId] = true;
                    out.resourceIdFeatures.push(n.viewId);
                }
                if (n.className && !classSeen[n.className]) {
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
        click: function (name, categoryPath, allowXYFallback) {
            if (typeof categoryPath !== "string" || !str(categoryPath).trim()) {
                logWarn("[控件库][缺少分类] action.click 必须传入完整分类路径；未执行 click");
                return false;
            }
            categoryPath = str(categoryPath).trim();
            var profile = null, matches = 0;
            for (var i = 0; i < namedControls.length; i++) {
                var item = namedControls[i] || {};
                if (str(item.name) === str(name) &&
                    str(item.categoryPath || "未分类") === categoryPath) {
                    profile = item; matches++;
                }
            }
            if (matches !== 1) {
                logWarn("[控件库] " + (matches ? "身份重复" : "未找到") + "：" + name +
                    "；分类=" + categoryPath + "；匹配数=" + matches + "；未执行 click");
                return false;
            }
            if (profile.recordType === "condition") {
                logWarn("[控件库][类型不匹配] " + name + " 是判断条件，不是可点击动作");
                return false;
            }
            var allowXY = allowXYFallback === true ||
                (allowXYFallback !== false && profile.allowXYFallback === true);
            return this.clickControl(profile, allowXY);
        },
        clickControl: function (profile, allowXYFallback) {
            var allowXY = allowXYFallback === true;
            var controlName = profile && (profile.name || profile.key || profile.label) || "未命名控件";
            if (!profile || typeof profile !== "object") {
                logWarn("[控件库][拒绝] 控件定义无效");
                return false;
            }
            logInfo("[控件库] 目标：" + controlName);
            // Explicit XY mode is standalone: skip accessibility lookup and dynamic positioning.
            if (allowXY) {
                logInfo("[CLICK][策略] 用户选择 XY 坐标模式；跳过控件查找与动态定位，直接使用学习时坐标");
                return clickLearnedScreenshotPoint(profile, controlName, false);
            }
            var p = Page.snapshot();
            if (!p) {
                logWarn("[定位][失败] 无法读取当前页面快照；未执行 click");
                return false;
            }
            if (profile.package && str(p.packageName) !== str(profile.package)) {
                logWarn("[定位][拒绝] package 不匹配；期望=" + profile.package + "，当前=" + str(p.packageName) + "；未执行 click");
                return false;
            }
            var all = p.allNodes(), candidates = [], method = "组合特征", evidence = "";
            var stateRules = profile.stateRules || [];
            function stateRuleMatches(actual, spec) {
                actual = str(actual); spec = spec || {};
                var wanted = str(spec.value), mode = str(spec.mode || "exact");
                if (mode === "exact") return actual === wanted;
                if (mode === "contains") return actual.indexOf(wanted) >= 0;
                if (mode === "regex") { try { return new RegExp(wanted).test(actual); } catch (e) { return false; } }
                if (mode === "ignore_numbers") return actual.replace(/\d+/g, "#") === wanted.replace(/\d+/g, "#");
                return false;
            }
            var anyStateMatched = false;
            for (var sri = 0; sri < stateRules.length; sri++) {
                var rule = stateRules[sri] || {}, matchedState = false;
                for (var srn = 0; srn < all.size(); srn++) {
                    var stateNode = all.get(srn);
                    if (!stateNode.visible) continue;
                    if (stateRuleMatches(stateNode.text, rule.text) ||
                        stateRuleMatches(stateNode.contentDescription, rule.text)) { matchedState = true; break; }
                }
                if (matchedState) {
                    anyStateMatched = true;
                    logInfo("[业务状态][命中] " + str(rule.name) + "；blockClick=" + !!rule.blockClick);
                    if (rule.blockClick === true) {
                        logWarn("[业务状态][阻止点击] 当前状态为“" + str(rule.name) + "”，不再执行动作");
                        return false;
                    }
                    break;
                }
            }
            if (stateRules.length && !anyStateMatched) {
                logWarn("[业务状态][拒绝] 未命中任何已配置状态，当前状态不明确，不执行点击");
                return false;
            }
            var match = profile.match || {};
            var matchNodes = match.nodes || [];
            if (matchNodes.length) {
                function nodeFeatureValue(node, field) {
                    if (field === "resourceId") return node.viewId;
                    if (field === "description") return node.contentDescription;
                    if (field === "package") return p.packageName;
                    return node[field];
                }
                function matchAncestorChain(candidate) {
                    var current = candidate, currentLevel = 0;
                    for (var mi = 0; mi < matchNodes.length; mi++) {
                        var spec = matchNodes[mi] || {};
                        var wantedLevel = Math.max(0, Number(spec.level || 0));
                        while (current && currentLevel < wantedLevel) {
                            current = current.parent();
                            currentLevel++;
                        }
                        if (!current) {
                            logInfo("[定位][层级缺失] 目标候选缺少上" + wantedLevel + "级节点");
                            return false;
                        }
                        var features = spec.features || {}, levelOK = true;
                        for (var field in features) {
                            if (!features.hasOwnProperty(field)) continue;
                            var actual = nodeFeatureValue(current, field);
                            var expected = features[field];
                            var equal;
                            if (field === "textMatch") {
                                var specText = expected || {}, textField = str(specText.field || "text");
                                var actualText = str(textField === "description" ? current.contentDescription :
                                    (textField === "hintText" ? current.hintText : current.text));
                                var wantedText = str(specText.value), modeText = str(specText.mode || "exact");
                                if (modeText === "exact") equal = actualText === wantedText;
                                else if (modeText === "contains") equal = actualText.indexOf(wantedText) >= 0;
                                else if (modeText === "regex") {
                                    try { equal = new RegExp(wantedText).test(actualText); }
                                    catch (regexError) { equal = false; }
                                } else if (modeText === "ignore_numbers") {
                                    equal = actualText.replace(/\d+/g, "#") === wantedText.replace(/\d+/g, "#");
                                } else if (modeText === "ignore") equal = true;
                                else equal = false;
                            } else if (field === "description") {
                                // Toggle controls often flip their accessibility description.
                                equal = descriptionFeatureMatches(actual, expected);
                            } else {
                                equal = typeof expected === "boolean"
                                    ? (!!actual === expected)
                                    : (str(actual == null ? "" : actual) === str(expected));
                            }
                            if (!equal) {
                                // Candidate-level mismatches are expected during tree scanning.
                                // Do not emit one log line per field per node; it hides useful hits.
                                levelOK = false;
                            }
                        }
                        if (!levelOK) return false;
                    }
                    return true;
                }
                var exactMode = str(match.mode || "") === "exact";
                var exactDepth = Number(profile.targetLevel != null ? profile.targetLevel : match.targetLevel);
                for (var i = 0; i < all.size(); i++) {
                    var candidate = all.get(i);
                    if (exactMode && (!isFinite(exactDepth) || Number(candidate.depth) !== exactDepth)) continue;
                    if (matchAncestorChain(candidate)) candidates.push(candidate);
                }
                method = "分层祖先特征";
                evidence = "levels=" + matchNodes.map(function(x) { return x.level; }).join(",");
                logInfo("[定位][分层匹配] 层级=" + matchNodes.map(function(x) { return x.level; }).join(",") +
                    "；扫描节点=" + all.size() + "；匹配候选=" + candidates.length);
                if (candidates.length === 0) {
                    // Emit compact, field-level diagnostics so stale/unstable learned
                    // hierarchy features can be identified without enabling unsafe XY fallback.
                    var diagnostics = [];
                    for (var di = 0; di < all.size() && di < 12; di++) {
                        var diagnosticNode = all.get(di), diagnosticCurrent = diagnosticNode;
                        var diagnosticLevel = 0, mismatches = [];
                        for (var dmi = 0; dmi < matchNodes.length; dmi++) {
                            var diagnosticSpec = matchNodes[dmi] || {};
                            var diagnosticWantedLevel = Math.max(0, Number(diagnosticSpec.level || 0));
                            while (diagnosticCurrent && diagnosticLevel < diagnosticWantedLevel) {
                                diagnosticCurrent = diagnosticCurrent.parent();
                                diagnosticLevel++;
                            }
                            if (!diagnosticCurrent) {
                                mismatches.push("L" + diagnosticWantedLevel + ":父级缺失");
                                continue;
                            }
                            var diagnosticFeatures = diagnosticSpec.features || {};
                            for (var diagnosticField in diagnosticFeatures) {
                                if (!diagnosticFeatures.hasOwnProperty(diagnosticField)) continue;
                                var diagnosticExpected = diagnosticFeatures[diagnosticField];
                                var diagnosticActual;
                                var diagnosticEqual;
                                if (diagnosticField === "textMatch") {
                                    var diagnosticTextSpec = diagnosticExpected || {};
                                    var diagnosticTextField = str(diagnosticTextSpec.field || "text");
                                    diagnosticActual = diagnosticTextField === "description"
                                        ? diagnosticCurrent.contentDescription
                                        : (diagnosticTextField === "hintText" ? diagnosticCurrent.hintText : diagnosticCurrent.text);
                                    var diagnosticWanted = str(diagnosticTextSpec.value);
                                    var diagnosticMode = str(diagnosticTextSpec.mode || "exact");
                                    if (diagnosticMode === "ignore") diagnosticEqual = true;
                                    else if (diagnosticMode === "contains") diagnosticEqual = str(diagnosticActual).indexOf(diagnosticWanted) >= 0;
                                    else if (diagnosticMode === "regex") {
                                        try { diagnosticEqual = new RegExp(diagnosticWanted).test(str(diagnosticActual)); }
                                        catch (diagnosticRegexError) { diagnosticEqual = false; }
                                    } else if (diagnosticMode === "ignore_numbers") {
                                        diagnosticEqual = str(diagnosticActual).replace(/\\d+/g, "#") === diagnosticWanted.replace(/\\d+/g, "#");
                                    } else diagnosticEqual = str(diagnosticActual) === diagnosticWanted;
                                } else {
                                    diagnosticActual = nodeFeatureValue(diagnosticCurrent, diagnosticField);
                                    diagnosticEqual = diagnosticField === "description"
                                        ? descriptionFeatureMatches(diagnosticActual, diagnosticExpected)
                                        : (typeof diagnosticExpected === "boolean"
                                            ? (!!diagnosticActual === diagnosticExpected)
                                            : (str(diagnosticActual == null ? "" : diagnosticActual) === str(diagnosticExpected)));
                                }
                                if (!diagnosticEqual) {
                                    mismatches.push("L" + diagnosticWantedLevel + "." + diagnosticField +
                                        "=" + str(diagnosticActual).slice(0, 48) + "≠" + str(diagnosticExpected).slice(0, 48));
                                }
                            }
                        }
                        diagnostics.push("#" + di + " d=" + str(diagnosticNode.depth) +
                            " class=" + str(diagnosticNode.className) +
                            " text=" + str(diagnosticNode.text).slice(0, 28) +
                            " desc=" + str(diagnosticNode.contentDescription).slice(0, 28) +
                            " child=" + str(diagnosticNode.childCount) +
                            " mismatch=" + (mismatches.slice(0, 6).join(",") || "无"));
                    }
                    logWarn("[定位][分层匹配未命中] 所有候选节点均未满足完整特征组合");
                    logInfo("[定位][未命中诊断] " + diagnostics.join(" | "));
                }
            } else {
                // Backward compatibility for controls saved before hierarchical matching.
                var hasConfiguredFeature = !!(profile.resourceId || profile.text || profile.description);
                for (var i = 0; i < all.size(); i++) {
                    var n = all.get(i);
                    var ok = true, used = [];
                    if (match.enabled !== false && !n.enabled) ok = false;
                    if (match.visible === true && !n.visible) ok = false;
                    if (match.resourceId !== false && profile.resourceId) {
                        if (str(n.viewId) !== str(profile.resourceId)) ok = false;
                        else used.push("resource-id");
                    }
                    if (match.text !== false && profile.text) {
                        if (str(n.text) !== str(profile.text)) ok = false;
                        else used.push("text");
                    }
                    if (match.description !== false && profile.description) {
                        if (str(n.contentDescription) !== str(profile.description)) ok = false;
                        else used.push("content-desc");
                    }
                    if (match.className === true && profile.className && str(n.className) !== str(profile.className)) ok = false;
                    if (match.clickable === true && !n.clickable) ok = false;
                    if (match.focusable === true && !n.focusable) ok = false;
                    if (match.selected === true && !n.selected) ok = false;
                    if (match.checked === true && !n.checked) ok = false;
                    if (match.ancestorPath === true && profile.ancestorPath && profile.ancestorPath.length) {
                        var actualPath = [], parent = n.parent();
                        while (parent) {
                            actualPath.unshift(str(parent.text || parent.contentDescription || parent.viewId || parent.className));
                            parent = parent.parent();
                        }
                        var expectedPath = profile.ancestorPath;
                        if (actualPath.length < expectedPath.length) ok = false;
                        else {
                            var offset = actualPath.length - expectedPath.length;
                            for (var ap = 0; ap < expectedPath.length; ap++) {
                                if (actualPath[offset + ap] !== str(expectedPath[ap])) { ok = false; break; }
                            }
                        }
                    }
                    if (hasConfiguredFeature && used.length === 0 && match.className !== true) ok = false;
                    if (ok) candidates.push(n);
                }
            }
            if (profile.resourceId) evidence += "id=" + profile.resourceId + ";";
            if (profile.text) evidence += "text=" + profile.text + ";";
            if (profile.description) evidence += "desc=" + profile.description + ";";

            if (candidates.length === 1) {
                logInfo("[定位][命中] 方式=" + method + "；依据=" + evidence + "；匹配数=1；visible=" + candidates[0].visible + "；enabled=true");
                if (!candidates[0].visible) logInfo("[定位][自动滚动] 目标当前不在屏幕内，交由 Android ACTION_SHOW_ON_SCREEN 自动滚动并重新定位");
                var clickTarget = candidates[0];
                var clickConfig = profile.click || {};
                var parentLevel = Math.max(0, Math.min(8, Number(clickConfig.parentLevel || 0)));
                for (var level = 0; level < parentLevel; level++) {
                    clickTarget = clickTarget ? clickTarget.parent() : null;
                    if (!clickTarget) {
                        logWarn("[CLICK][层级越界] 控件=" + controlName + "；parentLevel=" + parentLevel);
                        return false;
                    }
                }
                if (!clickTarget.enabled || !clickTarget.visible) {
                    logWarn("[CLICK][目标不可用] 指定层级节点未启用或不可见；level=" + parentLevel);
                    return false;
                }
                logInfo("[CLICK][目标] strategy=dynamic_xy；parentLevel=" + parentLevel +
                    "；class=" + str(clickTarget.className) + "；id=" + str(clickTarget.viewId) +
                    "；text=" + str(clickTarget.text));
                var targetBounds = parseBounds(candidates[0].bounds);
                var clickBounds = parseBounds(clickTarget.bounds);
                if (!targetBounds || !clickBounds) {
                    logWarn("[CLICK][动态坐标失败] 当前 bounds 无效");
                    return false;
                }
                var clickConfig = profile.click || {};
                var point = calculateDynamicClickPoint(targetBounds, clickBounds,
                    clickConfig.offsetX, clickConfig.offsetY);
                if (!point) {
                    logWarn("[CLICK][动态坐标失败] 匹配节点与点击层级 bounds 无交集");
                    return false;
                }
                logInfo("[CLICK][动态坐标-v2-no-clamp] 当前有效识别区域=[" + point.left + "," + point.top + "," + point.right + "," + point.bottom +
                    "]；红色中心点=(" + point.redX + "," + point.redY + ")" +
                    "；偏移=(" + Number(clickConfig.offsetX || 0) + "," + Number(clickConfig.offsetY || 0) + ")" +
                    "；绿色最终点击点=(" + point.x + "," + point.y + ")；蓝色学习坐标仅用于显式 XY 兜底");
                var dynamicX = point.x, dynamicY = point.y;
                var clicked = false;
                try { clicked = !!ui.clickAt(dynamicX, dynamicY); }
                catch (e) { logError("[CLICK][动态坐标异常] " + e); return false; }
                if (clicked) logInfo("[CLICK][GESTURE_COMPLETED] 动态坐标触摸手势已派发；仍需验证业务结果");
                else logWarn("[CLICK][FAILED] 动态坐标触摸未确认执行");
                return clicked;
            }
            if (candidates.length > 1) {
                logWarn("[定位][歧义] 方式=" + method + "；依据=" + evidence + "；匹配数=" + candidates.length + "；为防误点，不执行 click");
                return false;
            }
            if (allowXY && profile.tapX !== undefined && profile.tapY !== undefined) {
                logWarn("[定位][兜底] 动态定位未找到按钮；启用学习坐标兜底，交由 Android 校验学习坐标");
                return clickLearnedScreenshotPoint(profile, controlName, false);
            }
            if (profile.tapX !== undefined && profile.tapY !== undefined) {
                logWarn("[定位][已禁止XY兜底] 本次 action.click 未传入 true；拒绝盲点旧坐标");
                return false;
            }
            logWarn("[定位][未命中] 动态特征匹配未找到按钮，且学习坐标兜底未启用或不可用；未执行 click");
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
        wait: function (minSeconds, maxSeconds) {
            // One argument is the convenient millisecond form: Action.wait(1000).
            // Two arguments retain the legacy random seconds range.
            if (arguments.length === 1) {
                var milliseconds = Number(minSeconds);
                if (!isFinite(milliseconds) || milliseconds < 0) {
                    logError("[等待][参数错误] 毫秒数必须是大于或等于 0 的有效数字");
                    return false;
                }
                logInfo("[等待] " + milliseconds + " ms");
                try { return !!device.wait(Math.round(milliseconds)); }
                catch (e) { logError("[等待][异常] " + e); return false; }
            }
            var min = Number(minSeconds), max = Number(maxSeconds);
            if (!isFinite(min) || !isFinite(max) || min < 0 || max < 0) {
                logError("[随机等待][参数错误] min/max 必须是大于或等于 0 的有效秒数");
                return false;
            }
            if (max < min) {
                var swap = min; min = max; max = swap;
            }
            // Use a random duration in milliseconds, including fractional seconds.
            var duration = Math.round((min + Math.random() * (max - min)) * 1000);
            logInfo("[随机等待] 范围=" + min + "-" + max + " 秒；本次=" + (duration / 1000).toFixed(2) + " 秒");
            var ok = false;
            try { ok = !!device.wait(duration); }
            catch (e) { logError("[随机等待][异常] " + e); return false; }
            if (!ok) logWarn("[随机等待] 等待被停止请求中断");
            return ok;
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

    /**
     * Generic learned-view assertion API.
     * Selectors are resolved from a fresh Android accessibility snapshot;
     * coordinate data is never used for assertions.
     */
    function getView(name, categoryPath) {
        categoryPath = str(categoryPath).trim();
        if (!categoryPath) {
            logWarn("[判断库][缺少分类] View.get 必须传入完整分类路径；未执行查找");
            return null;
        }
        function findProfile() {
            var matches = [];
            for (var i = 0; i < namedControls.length; i++) {
                var item = namedControls[i] || {};
                if (item.recordType === "condition" &&
                    (str(item.name) === str(name) || str(item.key) === str(name)) &&
                    str(item.categoryPath || "未分类") === categoryPath) matches.push(item);
            }
            if (matches.length === 0) {
                for (var j = 0; j < namedControls.length; j++) {
                    var candidate = namedControls[j] || {};
                    if ((str(candidate.name) === str(name) || str(candidate.key) === str(name)) &&
                        str(candidate.categoryPath || "未分类") === categoryPath) matches.push(candidate);
                }
            }
            if (matches.length !== 1) {
                logWarn("[判断库]" + (matches.length ? "复合身份重复" : "未找到") + "：" + name +
                    "；分类=" + categoryPath + "；匹配数=" + matches.length);
                return null;
            }
            return matches[0];
        }
        function matchesAncestorPath(node, expected) {
            if (!expected || !expected.length) return true;
            var actual = [], parent = node.parent();
            while (parent) {
                actual.unshift(str(parent.text || parent.contentDescription || parent.viewId || parent.className));
                parent = parent.parent();
            }
            var cursor = 0;
            for (var i = 0; i < expected.length; i++) {
                var token = str(expected[i]).toLowerCase();
                if (!token) continue;
                var matched = false;
                while (cursor < actual.length) {
                    var value = actual[cursor++].toLowerCase();
                    if (value === token || value.indexOf(token) >= 0 || token.indexOf(value) >= 0) { matched = true; break; }
                }
                if (!matched) return false;
            }
            return true;
        }
        function matchesConfiguredHierarchy(candidate, profile, snapshot) {
            var specs = profile.match && profile.match.nodes || [];
            if (!specs.length) return true;
            var current = candidate, currentLevel = 0;
            for (var si = 0; si < specs.length; si++) {
                var spec = specs[si] || {}, wantedLevel = Math.max(0, Number(spec.level || 0));
                while (current && currentLevel < wantedLevel) {
                    current = current.parent();
                    currentLevel++;
                }
                if (!current) return false;
                var features = spec.features || {};
                for (var field in features) {
                    if (!features.hasOwnProperty(field)) continue;
                    var actual = field === "resourceId" ? current.viewId :
                        field === "description" ? current.contentDescription :
                        field === "package" ? snapshot.packageName : current[field];
                    var expected = features[field], equal = false;
                    if (field === "textMatch") {
                        var value = expected || {}, wanted = str(value.value), mode = str(value.mode || "exact");
                        var textField = str(value.field || "text");
                        var actualText = textField === "description" ? str(current.contentDescription) :
                            textField === "hintText" ? str(current.hintText) : str(current.text);
                        if (mode === "exact") equal = actualText === wanted;
                        else if (mode === "contains") equal = actualText.indexOf(wanted) >= 0;
                        else if (mode === "regex") {
                            try { equal = new RegExp(wanted).test(actualText); } catch (e) { equal = false; }
                        } else if (mode === "ignore_numbers") equal = actualText.replace(/\d+/g, "#") === wanted.replace(/\d+/g, "#");
                        else if (mode === "ignore") equal = true;
                    } else {
                        equal = typeof expected === "boolean" ? (!!actual === expected) :
                            str(actual == null ? "" : actual) === str(expected);
                    }
                    if (!equal) return false;
                }
            }
            return true;
        }
        function resolve(snapshot) {
            var profile = findProfile();
            if (!profile || !snapshot) return { profile: profile, nodes: [] };
            if (profile.package && str(snapshot.packageName) !== str(profile.package)) return { profile: profile, nodes: [] };
            var all = snapshot.allNodes(), selectors = [];
            if (profile.resourceId) selectors.push({ field: "viewId", value: str(profile.resourceId) });
            if (profile.description) selectors.push({ field: "contentDescription", value: str(profile.description) });
            if (profile.text) selectors.push({ field: "text", value: str(profile.text) });
            if (profile.className) selectors.push({ field: "className", value: str(profile.className) });
            var match = profile.match || {};
            var limited = profile.levelLimited === true || match.levelLimited === true;
            var target = Number(profile.targetLevel != null ? profile.targetLevel : match.targetLevel);
            if (limited && (!isFinite(target) || target < 0 || Math.floor(target) !== target)) {
                logWarn("[判断库][层级配置错误] targetLevel 必须是从 0 开始的非负整数");
                return { profile: profile, nodes: [] };
            }
            // Hierarchical features are canonical for newly learned records.
            // Legacy top-level selectors are only a fallback for old records.
            var configuredHierarchy = profile.match && profile.match.nodes || [];
            var passes = configuredHierarchy.length
                ? [{ field: "", value: "" }]
                : (selectors.length ? selectors : [{ field: "", value: "" }]);
            for (var si = 0; si < passes.length; si++) {
                var found = [];
                for (var ni = 0; ni < all.size(); ni++) {
                    var node = all.get(ni);
                    if (passes[si].field && str(node[passes[si].field]) !== passes[si].value) continue;
                    if (passes[si].field === "className" && !matchesAncestorPath(node, profile.ancestorPath || [])) continue;
                    // Canonical depth comes from Android AccessibilityNodeInfo: root=0, child=parent+1.
                    if (limited && Number(node.depth) !== target) continue;
                    if (!matchesConfiguredHierarchy(node, profile, snapshot)) continue;
                    found.push(node);
                }
                if (found.length) return { profile: profile, nodes: found, selector: passes[si].field || "hierarchy" };
            }
            return { profile: profile, nodes: [] };
        }
        function single() {
            var p = Page.snapshot();
            var result = resolve(p);
            if (!result.nodes.length) return null;
            // Backward-compatible rule: when several nodes match the same learned
            // control, use the first candidate in Android accessibility tree order.
            if (result.nodes.length > 1) {
                logWarn("[判断库][多重匹配] " + name + "；分类=" + categoryPath +
                    "；命中=" + result.nodes.length + "；按节点树顺序选择第 1 个");
            }
            return result.nodes[0];
        }
        return {
            isExists: function () {
                var p = Page.snapshot(), result = resolve(p);
                return !!result.profile && result.nodes.length > 0;
            },
            isText: function (expected) {
                var node = single();
                return !!node && str(node.text) === str(expected);
            },
            containsText: function (expected) {
                var node = single(), value = str(expected).toLowerCase();
                return !!node && (str(node.text).toLowerCase().indexOf(value) >= 0 ||
                    str(node.contentDescription).toLowerCase().indexOf(value) >= 0);
            },
            isClickable: function () { var node = single(); return !!node && !!node.clickable; },
            canClick: function () {
                var node = single();
                if (!node || !node.visible || !node.enabled) return false;
                if (node.clickable) return true;
                var actions = node.actions || [];
                for (var i = 0; i < actions.size(); i++) {
                    if (str(actions.get(i)).toLowerCase().indexOf("click") >= 0) return true;
                }
                return false;
            },
            isEnabled: function () { var node = single(); return !!node && !!node.enabled; },
            isVisible: function () { var node = single(); return !!node && !!node.visible; },
            isSelected: function () { var node = single(); return !!node && !!node.selected; },
            isChecked: function () { var node = single(); return !!node && !!node.checked; },
            getText: function () { var node = single(); return node ? str(node.text) : null; },
            click: function () {
                // Keep View.get backward-compatible with scripts that call view.click().
                // Resolve again immediately before tapping so the click never uses stale node data.
                var node = single();
                if (!node || !node.visible || !node.enabled) {
                    logWarn("[判断库][点击失败] " + name + "；控件不存在、不可见或不可用");
                    return false;
                }
                var bounds = parseBounds(node.bounds);
                if (!bounds || bounds[2] <= bounds[0] || bounds[3] <= bounds[1]) {
                    logWarn("[判断库][点击失败] " + name + "；控件边界无效");
                    return false;
                }
                var x = Math.floor((bounds[0] + bounds[2]) / 2);
                var y = Math.floor((bounds[1] + bounds[3]) / 2);
                var ok = false;
                try {
                    ok = !!ui.clickAt(x, y);
                } catch (e) {
                    logError("[判断库][点击异常] " + name + "；" + e);
                    return false;
                }
                if (ok) logInfo("[判断库][模拟点击] " + name + "；位置=(" + x + "," + y + ")");
                else logWarn("[判断库][点击失败] " + name + "；Android 未确认模拟触摸手势");
                return ok;
            }
        };
    }

    /**
     * Live text locator: resolve a unique visible/enabled node and simulate a screen tap.
     */
    function findViewByText(text, mode) {
        var query = str(text).trim();
        var matchMode = mode === true ? "exact" : (mode === false || mode == null || mode === "" ? "contains" : String(mode));
        if (["exact", "contains", "regex", "ignore_numbers"].indexOf(matchMode) < 0) {
            logWarn('[View.find][参数错误] 不支持的匹配方式=' + matchMode);
            return null;
        }
        if (!query) { logWarn('[View.find][参数错误] 控件文字不能为空'); return null; }
        var regex = null;
        if (matchMode === "regex") {
            try { regex = new RegExp(query); }
            catch (e) { logWarn('[View.find][正则错误] ' + e); return null; }
        }
        function textMatches(actual) {
            actual = str(actual);
            if (matchMode === "exact") return actual === query;
            if (matchMode === "contains") return actual.indexOf(query) >= 0;
            if (matchMode === "regex") return regex.test(actual);
            if (matchMode === "ignore_numbers")
                return actual.replace(/\d+/g, "#") === query.replace(/\d+/g, "#");
            return false;
        }
        function resolve() {
            var snapshot = Page.snapshot();
            if (!snapshot) return null;
            var nodes = snapshot.allNodes(), found = [];
            for (var i = 0; i < nodes.size(); i++) {
                var node = nodes.get(i);
                if (!node.visible || !node.enabled) continue;
                var bounds = parseBounds(node.bounds);
                if (!bounds || bounds[2] <= bounds[0] || bounds[3] <= bounds[1]) continue;
                var values = [node.text, node.contentDescription, node.hintText];
                var matchedText = null;
                for (var j = 0; j < values.length; j++) {
                    if (str(values[j]).trim() && textMatches(values[j])) { matchedText = str(values[j]); break; }
                }
                if (matchedText !== null) found.push({ node: node, bounds: bounds, matchedText: matchedText });
            }
            if (found.length === 0) {
                logWarn('[View.find][定位失败] 文字=' + query + '；匹配方式=' + matchMode + '；可见启用候选=0');
                return null;
            }
            if (found.length > 1) {
                logWarn('[View.find][多重匹配] 文字=' + query + '；匹配方式=' + matchMode +
                    '；可见启用候选=' + found.length + '；按页面节点顺序使用第一个');
            }
            return found[0];
        }
        if (!resolve()) return null;
        function positionOf(item) {
            var b = item.bounds;
            return { left:b[0], top:b[1], right:b[2], bottom:b[3],
                x:Math.floor((b[0] + b[2]) / 2), y:Math.floor((b[1] + b[3]) / 2) };
        }
        return {
            isExists: function () { return !!resolve(); },
            getText: function () { var item = resolve(); return item ? item.matchedText : null; },
            getPosition: function () { var item = resolve(); return item ? positionOf(item) : null; },
            getBounds: function () { var item = resolve(); return item ? item.bounds.slice(0) : null; },
            getX: function () { var p = this.getPosition(); return p ? p.x : -1; },
            getY: function () { var p = this.getPosition(); return p ? p.y : -1; },
            click: function () {
                // Re-resolve just before tapping to avoid stale coordinates after scrolling/layout changes.
                var item = resolve();
                if (!item) return false;
                var p = positionOf(item);
                logInfo('[View.find][模拟点击] 文字=' + query + '；匹配方式=' + matchMode + '；实际文字=' + item.matchedText + '；位置=(' + p.x + ',' + p.y + ')');
                var ok = false;
                try { ok = !!ui.clickAt(p.x, p.y); }
                catch (e) { logError('[View.find][点击异常] ' + e); return false; }
                if (ok) logInfo('[View.find][点击完成] Android 已完成模拟触摸手势；仍需验证业务结果');
                else logWarn('[View.find][点击失败] Android 未确认模拟触摸手势');
                return ok;
            }
        };
    }
    var View = { get: getView, find: findViewByText };
    var Wait = {
        ms: function (duration) {
            logInfo("等待 " + duration + " ms");
            return !!device.wait(Number(duration));
        },
        seconds: function (seconds) {
            return this.ms(Number(seconds) * 1000);
        },
        page: function (name, timeoutMs, categoryPath) {
            logInfo("等待页面出现：" + name + (categoryPath ? "；分类=" + categoryPath : ""));
            var p = Page.wait(name, timeoutMs || 10000, 500, categoryPath);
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
        requirePage: function (name, categoryPath) {
            if (Page.is(name, categoryPath || "")) return true;
            logError("页面不符合预期：" + name);
            Page.dump("unexpected-" + name);
            return false;
        }
    };

    return { Page: Page, View: View, Action: Action, Wait: Wait, Flow: Flow, getView: getView };
}());

// Canonical namespaces: Page / View / Action / Wait / Flow.
var Page = QQScriptKit.Page;
var View = QQScriptKit.View;
var Action = QQScriptKit.Action;
var Wait = QQScriptKit.Wait;
var Flow = QQScriptKit.Flow;

// Backward-compatible aliases for existing scripts.
var getView = View.get;
var action = Action;
var page = Page;
