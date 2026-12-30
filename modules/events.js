// modules/events.js — SillyTavern & Luker lifecycle hooks, Swipe sync, MutationObserver & visibilitychange power-saving

import { getSTContext, userState } from './storage.js';
import { CommentRenderer, getCurrentFloorSwipeId } from './comment_renderer.js';
import { assistantManager } from './assistant_manager.js';
import { EntityManager } from './entity_manager.js';
import { InnerWorldManager } from './inner_world_manager.js';
import { clearWorldbookCache } from './worldbook_bridge.js';
import { FastChannel, getFastChannelRecord } from './fast_channel.js';
import { ProseColorizer } from './prose_colorizer.js';
import { OptionDock } from './option_dock.js';
import { detectLegacyPresetRendererActive } from './legacy_guard.js';
import { purifyMessage } from './purifier.js';
import { isErrorOrEmptyFloor } from './jailbreak.js';
import { DesireEngine, getDesireState } from './desire_engine.js';
import {
    BUILTIN_WORLDBOOK_NAME,
    clearDesireWorldbookCache,
    fetchDesireWorldbook,
    flushPendingWorldbookWrites,
    getDesireWorldbookStatus,
    hasCachedDesireWorldbook,
    syncBuiltinWorldbookGlobalActivation,
    unmountBuiltinGlobalWorldbookOnly,
} from './desire_worldbook_bridge.js';
import { syncDesirePrompts, clearDesirePrompts, applyPostHistoryAuthorityOnPromptReady } from './desire_prompt_composer.js';

export const THOUGHT_FOLD_PROMPT_KEY = 'sigea_world_thought_fold';
export const THOUGHT_FOLD_PROMPT_TEXT = '【角色表里潜台词心声点睛规约】：当除 {{user}} 外的在场角色出现口是心非、嘴硬找补、认知失调或表面镇定下闪过失控杂念的关键反差瞬间时，可克制地单独另起一行，仅用单星号包裹写出该角色未出口的半截真实闪念（格式示例：*……明明只是为了任务而已，为什么手完全推不开他。*）；每轮最多点染 1 至 3 处，严禁每句台词后机械复读，严禁写成上帝视角心理剖析说明书。';

export const SWIPE_GUARD_SELECTOR = '[data-sw-void-core="1"], #lilith-wrapper-cn, #lilith-panel-cn, #vde-master-modal, #luker-top-status-dock, #qr--bar, #qr--popout, .qr--bar, .qr--buttons, #form_sheld, input[type="range"]';

function resolveTouchElementNode(target) {
    if (!target || typeof target !== 'object') return null;
    if (target.nodeType === 3) return target.parentElement || target.parentNode || null;
    if (target.nodeType === 1 || typeof target.closest === 'function' || typeof target.getAttribute === 'function') {
        return target;
    }
    return null;
}

function getSafeComputedOverflowX(node) {
    try {
        const getStyleFn = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function')
            ? window.getComputedStyle
            : (typeof globalThis !== 'undefined' && typeof globalThis.getComputedStyle === 'function'
                ? globalThis.getComputedStyle
                : null);
        const cs = getStyleFn ? getStyleFn(node) : null;
        const fromComputed = String(cs?.overflowX || cs?.overflow || '').trim().toLowerCase();
        if (fromComputed) return fromComputed;
    } catch { /* ignore */ }
    return String(node?.style?.overflowX || node?.style?.overflow || '').trim().toLowerCase();
}

function matchesDirectSwipeGuardNode(node) {
    if (!node || typeof node !== 'object') return false;
    const tag = String(node.tagName || '').toUpperCase();
    const nid = String(node.id || '');
    if (
        node.getAttribute?.('data-sw-void-core') === '1' ||
        nid === 'lilith-wrapper-cn' ||
        nid === 'lilith-panel-cn' ||
        nid === 'vde-master-modal' ||
        nid === 'luker-top-status-dock' ||
        nid === 'qr--bar' ||
        nid === 'qr--popout' ||
        nid === 'form_sheld' ||
        node.classList?.contains?.('qr--bar') ||
        node.classList?.contains?.('qr--buttons') ||
        (tag === 'INPUT' && String(node.type || node.getAttribute?.('type') || '').toLowerCase() === 'range')
    ) {
        return true;
    }
    return false;
}

function findSwipeGuardedContainer(target) {
    const el = resolveTouchElementNode(target);
    if (!el) return null;
    try {
        if (typeof el.closest === 'function') {
            const matched = el.closest(SWIPE_GUARD_SELECTOR);
            if (matched) return matched;
        }
    } catch { /* ignore mock DOM selector edge cases */ }

    let node = el;
    let steps = 0;
    while (node && steps < 40) {
        steps += 1;
        const tag = String(node.tagName || '').toUpperCase();
        const nid = String(node.id || '');
        if (
            tag === 'BODY' ||
            tag === 'HTML' ||
            nid === 'chat' ||
            nid === 'sheld' ||
            node.classList?.contains?.('mes')
        ) {
            break;
        }
        if (matchesDirectSwipeGuardNode(node)) {
            return node;
        }
        // Dynamic detection for any third-party horizontal-scroll plugin bar (never match prose containers themselves)
        if (!node.classList?.contains?.('mes_text') && !node.classList?.contains?.('mes_block')) {
            const sw = Number(node.scrollWidth) || 0;
            const cw = Number(node.clientWidth) || 0;
            if (sw > cw + 2 && /(?:auto|scroll)/.test(getSafeComputedOverflowX(node))) {
                return node;
            }
        }
        node = node.parentElement || node.parentNode || null;
    }
    return null;
}

/**
 * Return true when touch target sits inside floor dock, extension panels, #qr--bar,
 * input[type=range], or any third-party horizontally scrollable plugin bar.
 * Strictly returns false for normal prose inside `.mes_text` so native ST floor swipe stays intact.
 */
export function isSwipeGuardedTarget(target) {
    return Boolean(findSwipeGuardedContainer(target));
}

/**
 * Layer 2 capture-phase global touch/swipe isolation guards on `document`:
 * - Stamps `data-swipe-ignore="true"` in capture `touchstart` so `swiped-events.min.js` exits on line 1;
 * - Attaches passive bubble-phase `touchmove` stopper on matched horizontal bar / `#qr--bar` so horizontal pan
 *   never bubbles to `#sheld / #chat / .mes` without breaking click / touchend synthesis;
 * - Blocks capture-phase `swiped-left / swiped-right / swipeleft / swiperight` when the active touch or target is guarded.
 */
export function installSwipeIsolationGuards(doc = (typeof document !== 'undefined' ? document : null)) {
    if (!doc || typeof doc.addEventListener !== 'function') {
        return () => {};
    }
    let activeGuardedTouch = false;
    let activeGuardedTouchTs = 0;
    let releaseTimer = null;
    const boundContainers = new Set();
    const containerCleanups = [];

    const ensureContainerMoveStopper = (containerNode) => {
        if (!containerNode || typeof containerNode.addEventListener !== 'function') return;
        if (boundContainers.has(containerNode)) return;
        // Floor dock already installs its own direct bubble touch isolation in OptionDock
        if (containerNode.getAttribute?.('data-sw-void-core') === '1') return;
        boundContainers.add(containerNode);
        const onContainerTouchMove = (e) => {
            e?.stopPropagation?.();
        };
        containerNode.addEventListener('touchmove', onContainerTouchMove, { passive: true });
        containerCleanups.push(() => {
            try {
                containerNode.removeEventListener?.('touchmove', onContainerTouchMove, { passive: true });
            } catch { /* ignore */ }
        });
    };

    const onCaptureTouchStart = (e) => {
        if (releaseTimer) {
            clearTimeout(releaseTimer);
            releaseTimer = null;
        }
        const guardedContainer = findSwipeGuardedContainer(e?.target);
        if (guardedContainer) {
            activeGuardedTouch = true;
            activeGuardedTouchTs = Date.now();
            const targetEl = resolveTouchElementNode(e?.target);
            if (targetEl && typeof targetEl.setAttribute === 'function' && targetEl.getAttribute?.('data-swipe-ignore') !== 'true') {
                targetEl.setAttribute('data-swipe-ignore', 'true');
            }
            if (typeof guardedContainer.setAttribute === 'function' && guardedContainer.getAttribute?.('data-swipe-ignore') !== 'true') {
                guardedContainer.setAttribute('data-swipe-ignore', 'true');
            }
            ensureContainerMoveStopper(guardedContainer);
        } else {
            activeGuardedTouch = false;
            activeGuardedTouchTs = 0;
        }
    };

    const onCaptureTouchEnd = () => {
        if (!activeGuardedTouch) return;
        if (releaseTimer) clearTimeout(releaseTimer);
        // Keep session guard alive through bubble-phase touchend -> synchronous swiped-left/right dispatch
        releaseTimer = setTimeout(() => {
            releaseTimer = null;
            activeGuardedTouch = false;
            activeGuardedTouchTs = 0;
        }, 120);
    };

    const onCaptureSwiped = (e) => {
        const sessionGuarded = activeGuardedTouch && (Date.now() - activeGuardedTouchTs < 3000);
        if (sessionGuarded || isSwipeGuardedTarget(e?.target)) {
            e?.preventDefault?.();
            e?.stopPropagation?.();
            e?.stopImmediatePropagation?.();
        }
    };

    doc.addEventListener('touchstart', onCaptureTouchStart, { capture: true, passive: true });
    doc.addEventListener('touchend', onCaptureTouchEnd, { capture: true, passive: true });
    doc.addEventListener('touchcancel', onCaptureTouchEnd, { capture: true, passive: true });
    const swipeEvents = ['swiped-left', 'swiped-right', 'swipeleft', 'swiperight'];
    for (const swEvt of swipeEvents) {
        doc.addEventListener(swEvt, onCaptureSwiped, true);
    }

    return () => {
        if (releaseTimer) {
            clearTimeout(releaseTimer);
            releaseTimer = null;
        }
        activeGuardedTouch = false;
        activeGuardedTouchTs = 0;
        try { doc.removeEventListener('touchstart', onCaptureTouchStart, { capture: true, passive: true }); } catch { /* ignore */ }
        try { doc.removeEventListener('touchend', onCaptureTouchEnd, { capture: true, passive: true }); } catch { /* ignore */ }
        try { doc.removeEventListener('touchcancel', onCaptureTouchEnd, { capture: true, passive: true }); } catch { /* ignore */ }
        for (const swEvt of swipeEvents) {
            try { doc.removeEventListener(swEvt, onCaptureSwiped, true); } catch { /* ignore */ }
        }
        for (const fn of containerCleanups) {
            fn();
        }
        containerCleanups.length = 0;
        boundContainers.clear();
    };
}

/**
 * Sync lightweight literary italic thought-fold guidance into SillyTavern extension prompts.
 * Strictly active ONLY when `userState.enableThoughtFold === true && !detectLegacyPresetRendererActive()`.
 * Cleared immediately to '' whenever disabled or legacy renderer is active (never modifies user preset).
 */
export function syncThoughtFoldPrompt() {
    const ctx = getSTContext();
    if (!ctx || typeof ctx.setExtensionPrompt !== 'function') return false;
    const active = userState.enableThoughtFold === true && !detectLegacyPresetRendererActive();
    const pos = ctx.extension_prompt_types?.IN_CHAT ?? 1;
    const role = ctx.extension_prompt_roles?.SYSTEM ?? 0;
    try {
        ctx.setExtensionPrompt(
            THOUGHT_FOLD_PROMPT_KEY,
            active ? THOUGHT_FOLD_PROMPT_TEXT : '',
            pos,
            2,
            false,
            role
        );
        return active;
    } catch (err) {
        console.warn('[Sigea world] syncThoughtFoldPrompt failed:', err);
        return false;
    }
}

export const EventManager = {
    unsubscribers: [],
    chatObserver: null,
    visibilityHandler: null,
    swipeClickHandler: null,
    uninstallSwipeGuards: null,
    acuHandler: null,
    dashDebounceTimer: null,
    renderDebounceMap: new Map(),
    ui: null,
    isGenerating: false,

    isMainModelStreaming() {
        return Boolean(this.isGenerating || getSTContext()?.streamingProcessor);
    },

    init(uiRef) {
        this.destroy();
        this.ui = uiRef || null;

        const ctx = getSTContext();
        const eventSource = ctx?.eventSource;
        const eventTypes = ctx?.event_types || {};

        const bindSTEvent = (evtName, handler) => {
            if (!eventSource || !evtName) return;
            if (typeof eventSource.on === 'function') {
                eventSource.on(evtName, handler);
                this.unsubscribers.push(() => {
                    try {
                        if (typeof eventSource.removeListener === 'function') {
                            eventSource.removeListener(evtName, handler);
                        } else if (typeof eventSource.off === 'function') {
                            eventSource.off(evtName, handler);
                        }
                    } catch {
                        // Ignore
                    }
                });
            }
        };

        // 1. Re-attach sidecar comments & floor trigger buttons whenever ST renders, updates, or swipes messages
        const scheduleFloorRender = (mesId, delay = 110) => {
            const parsedId = typeof mesId === 'object' && mesId !== null
                ? (mesId.messageId ?? mesId.mesId ?? mesId.id)
                : mesId;
            const numId = parsedId !== undefined && parsedId !== null ? Number(parsedId) : NaN;
            const key = Number.isFinite(numId) ? String(numId) : 'all';

            if (this.renderDebounceMap.has(key)) {
                clearTimeout(this.renderDebounceMap.get(key));
            }
            const timer = setTimeout(() => {
                this.renderDebounceMap.delete(key);
                if (this.isMainModelStreaming()) return;
                if (Number.isFinite(numId)) {
                    ProseColorizer.renderFloor(numId);
                    CommentRenderer.renderFloorById(numId);
                } else {
                    ProseColorizer.renderAllFloors();
                    CommentRenderer.renderAllFloors();
                }
                OptionDock.mountOrUpdate();
                this.ui?.injectEmbeddedDashboard?.();
            }, delay);
            this.renderDebounceMap.set(key, timer);
        };

        // 0. Track main-model streaming lifecycle so mobile Luker stays silky-smooth during 200s+ long streams
        bindSTEvent(eventTypes.GENERATION_STARTED || 'generation_started', () => {
            this.isGenerating = true;
            syncThoughtFoldPrompt();
            syncDesirePrompts();
        });
        bindSTEvent(eventTypes.GENERATION_STOPPED || 'generation_stopped', () => {
            this.isGenerating = false;
            scheduleFloorRender(null, 120);
        });

        [
            eventTypes.CHARACTER_MESSAGE_RENDERED,
            eventTypes.USER_MESSAGE_RENDERED,
            'message_rendered',
        ].forEach(evt => bindSTEvent(evt, (messageId) => {
            if (this.isMainModelStreaming()) return;
            scheduleFloorRender(messageId, 110);
        }));

        bindSTEvent(eventTypes.MESSAGE_UPDATED || 'message_updated', (messageId) => {
            if (this.isMainModelStreaming()) return;
            scheduleFloorRender(messageId, 120);
        });

        // 1b. MESSAGE_SWIPED: 0ms immediate swipe cache render + VDE swipe snapshot rollback + auto-trigger FastChannel on latest AI floor when uncached
        bindSTEvent(eventTypes.MESSAGE_SWIPED || 'message_swiped', (messageId) => {
            const parsedId = typeof messageId === 'object' && messageId !== null
                ? (messageId.messageId ?? messageId.mesId ?? messageId.id)
                : messageId;
            const numId = parsedId !== undefined && parsedId !== null ? Number(parsedId) : NaN;
            if (Number.isFinite(numId)) {
                const swNow = getCurrentFloorSwipeId(numId);
                DesireEngine.restoreFloorSwipeState(numId, swNow);
                ProseColorizer.renderFloor(numId);
                OptionDock.mountOrUpdate();

                // If swiped to an unparsed branch on the latest AI floor (e.g., Re-Roll / new swipe), trigger FastChannel automatically
                if (
                    userState.enableProseColorizer !== false ||
                    userState.enableActionChoices !== false ||
                    DesireEngine.shouldPiggybackFastChannel()
                ) {
                    const curChat = getSTContext()?.chat || [];
                    let latestAiIdx = -1;
                    for (let i = curChat.length - 1; i >= 0; i--) {
                        if (curChat[i] && !curChat[i].is_user && !curChat[i].is_system) {
                            latestAiIdx = i;
                            break;
                        }
                    }
                    if (numId === latestAiIdx) {
                        setTimeout(() => {
                            if (this.isMainModelStreaming()) return;
                            const sw = getCurrentFloorSwipeId(numId);
                            if (getFastChannelRecord(numId, sw)) return;
                            if (FastChannel.isFloorInFlight(numId, sw)) return;
                            FastChannel.runForFloor(numId, { mode: 'both', force: false }).catch(() => {});
                        }, 220);
                    }
                }
            }
            scheduleFloorRender(messageId, 70);
        });

        // 1c. MESSAGE_DELETED: roll back floor dossier & stat counters to pre-floor baseline
        bindSTEvent(eventTypes.MESSAGE_DELETED || 'message_deleted', (messageId) => {
            const parsedId = typeof messageId === 'object' && messageId !== null
                ? (messageId.messageId ?? messageId.mesId ?? messageId.id)
                : messageId;
            const numId = parsedId !== undefined && parsedId !== null ? Number(parsedId) : NaN;
            if (Number.isFinite(numId)) {
                DesireEngine.handleFloorDeleted(numId);
            }
            scheduleFloorRender(null, 90);
        });

        // 1d. WORLD_INFO_ACTIVATED: record runtime World Info activation telemetry & ensure Flirt 6.4.3 direct fallback
        bindSTEvent(eventTypes.WORLD_INFO_ACTIVATED || 'world_info_activated', (entries) => {
            DesireEngine.onWorldInfoActivated?.(entries);
        });

        // 1e. CHAT_COMPLETION_PROMPT_READY: prefill-safe post-history authority override & final prompt telemetry
        bindSTEvent(eventTypes.CHAT_COMPLETION_PROMPT_READY || 'chat_completion_prompt_ready', (eventData) => {
            applyPostHistoryAuthorityOnPromptReady(eventData);
        });

        // 2. Chat changed -> preserve builtin book cache, switch per-chat isolated desire dossier, self-heal Luker topbar/wand & re-mount floors
        bindSTEvent(eventTypes.CHAT_CHANGED, () => {
            this.isGenerating = false;
            clearWorldbookCache();
            clearDesireWorldbookCache();
            DesireEngine.onChatChanged();
            const deNow = getDesireState();
            const masterOn = deNow.engineMasterEnabled !== false;
            const isNativeMode = deNow.worldbookEngineMode === 'native_worldbook';
            if (masterOn && isNativeMode) {
                syncBuiltinWorldbookGlobalActivation(true).catch?.(() => {});
                const wbSt = getDesireWorldbookStatus();
                const activeBook = wbSt.bookName || wbSt.configuredBookName || BUILTIN_WORLDBOOK_NAME;
                if (activeBook && !hasCachedDesireWorldbook(activeBook)) {
                    fetchDesireWorldbook(activeBook, { forceRefresh: false }).catch(() => {});
                }
            } else {
                // Never stealth-mount 70MB native worldbook in local_fast mode or when master toggle is OFF
                syncBuiltinWorldbookGlobalActivation(false).catch?.(() => {});
                unmountBuiltinGlobalWorldbookOnly().catch?.(() => {});
            }
            assistantManager.clearAutoEvaluatedSwipes();
            assistantManager.onChatChanged();
            FastChannel.clearCompletedFloors();
            syncThoughtFoldPrompt();
            syncDesirePrompts();
            if (masterOn) {
                try {
                    const curChat = getSTContext()?.chat || [];
                    for (let i = curChat.length - 1; i >= 0; i--) {
                        const m = curChat[i];
                        if (m && !m.is_user && !m.is_system && m.mes) {
                            DesireEngine.parseFloorLiveStatus(m.mes);
                            break;
                        }
                    }
                } catch { /* ignore */ }
            }
            setTimeout(() => {
                this.ui?.mountTopbarEntry?.();
                this.ui?.mountWandMenuEntry?.();
                this.ui?.syncTheaterBar?.();
                ProseColorizer.renderAllFloors();
                CommentRenderer.renderAllFloors();
                OptionDock.mountOrUpdate();
                this.ui?.injectEmbeddedDashboard?.();
                this.ui?.refreshWorldbookStatus?.();
            }, 250);
        });

        // 3. Character selected -> refresh worldbook cache & optional entity sync
        bindSTEvent(eventTypes.CHARACTER_SELECTED, () => {
            clearWorldbookCache();
            setTimeout(() => {
                this.ui?.refreshWorldbookStatus?.();
                this.ui?.syncTheaterBar?.();
                if (userState.entityEnabled === true) {
                    EntityManager.updateWorldbook().catch(() => {});
                }
            }, 400);
        });

        // 4. Generation ended -> clear streaming lock, optional entity/passive tags + single-shot FastChannel & auto-comment roll
        bindSTEvent(eventTypes.GENERATION_ENDED, async () => {
            this.isGenerating = false;
            const currentCtx = getSTContext();
            const chat = currentCtx?.chat || [];
            if (chat.length === 0) return;

            const lastIdx = chat.length - 1;
            const lastMsg = chat[lastIdx];
            if (!lastMsg) return;

            if (((userState.entityEnabled === true && userState.entityAllowMainQuestTags === true) || userState.captureStoryStatTags === true) && lastMsg.mes) {
                await EntityManager.processTags(lastMsg.mes, lastIdx).catch(() => {});
            }

            this.ui?.injectEmbeddedDashboard?.();

            if (!lastMsg.is_user && !lastMsg.is_system) {
                const rawFloorMes = String(lastMsg.mes || '');
                const purifiedCheck = purifyMessage(rawFloorMes, { ...userState, kunlunPipeline: true });
                const isInvalidFloor = !rawFloorMes.trim() || isErrorOrEmptyFloor(rawFloorMes, purifiedCheck);

                if (!isInvalidFloor) {
                    // Channel A (In-Scene Fast Channel): immediate 0ms local prepass + 260ms idempotent re-render (guards against Luker late DOM repaint) + single merged secondary API call
                    ProseColorizer.renderFloor(lastIdx);
                    OptionDock.mountOrUpdate();
                    setTimeout(() => {
                        if (this.isMainModelStreaming()) return;
                        ProseColorizer.renderFloor(lastIdx);
                        OptionDock.mountOrUpdate();
                    }, 280);
                    if (
                        userState.enableProseColorizer !== false ||
                        userState.enableActionChoices !== false ||
                        DesireEngine.shouldPiggybackFastChannel()
                    ) {
                        setTimeout(() => {
                            FastChannel.runForFloor(lastIdx, { mode: 'both', force: false }).catch(() => {});
                        }, 180);
                    }

                    // Vanessa Desire Engine: strictly skipped when master switch is OFF (0 background scan / 0 achievements / 0 state API)
                    if (getDesireState().engineMasterEnabled !== false) {
                        DesireEngine.clearMicroQueue();
                        const swipeIdForVde = getCurrentFloorSwipeId(lastIdx);
                        DesireEngine.onFloorGenerated(lastIdx, swipeIdForVde, rawFloorMes).then(() => {
                            syncDesirePrompts();
                            OptionDock.mountOrUpdate();
                        }).catch(() => {});
                    }

                    // Channel B (Off-Scene / Companion Commentary): independent probabilistic roll
                    const freq = Number(userState.commentFrequency);
                    const effectiveFreq = Number.isFinite(freq) ? freq : 30;
                    if (effectiveFreq > 0 && Math.random() * 100 < effectiveFreq) {
                        setTimeout(() => {
                            if (typeof document !== 'undefined' && document.hidden) return;
                            assistantManager.triggerFloorComment(lastIdx, { isAuto: true });
                        }, 900);
                    }
                }
            }
        });

        // 5. Before combine prompts -> flush any debounced worldbook writes, sync thought-fold & desire prompts, strip legacy [莉莉丝] inline tags
        bindSTEvent(eventTypes.GENERATE_BEFORE_COMBINE_PROMPTS, async (data) => {
            await flushPendingWorldbookWrites().catch(() => {});
            syncThoughtFoldPrompt();
            syncDesirePrompts();
            if (!data) return;

            if (userState.entityEnabled === true && EntityManager.lastMaterializationContent) {
                const prefix = `### SIGEA_WORLD_ENTITY_INJECTION ###\n${EntityManager.lastMaterializationContent}\n### END_SIGEA_WORLD_ENTITY_INJECTION ###\n\n`;
                if (typeof data.description === 'string' && !data.description.startsWith(prefix)) {
                    data.description = prefix + data.description;
                }
            }

            if (Array.isArray(data.chat)) {
                for (const msg of data.chat) {
                    if (msg && typeof msg.mes === 'string' && msg.mes.includes('[莉莉丝]')) {
                        msg.mes = msg.mes.replace(/\[莉莉丝\][\s\S]*?\[\/莉莉丝\]/g, '').trim();
                    }
                }
            }
        });

        // 6. ACU database live refresh listener
        if (typeof window !== 'undefined') {
            this.acuHandler = () => {
                const iwContainer = document.getElementById('lilith-inner-world');
                if (iwContainer && userState.isInnerWorld) {
                    InnerWorldManager.render(iwContainer, (m) => assistantManager.notify(m, 'info'), (m) => assistantManager.notify(m, 'info'));
                }
                this.ui?.injectEmbeddedDashboard?.();
            };
            window.addEventListener('acu:data_updated', this.acuHandler);
        }

        // 7. Luker Android WebView visibilitychange power-saving (pause timers in background)
        if (typeof document !== 'undefined') {
            this.visibilityHandler = () => {
                if (document.hidden) {
                    assistantManager.pauseHeartbeatTimer();
                } else {
                    assistantManager.resumeHeartbeatTimer();
                }
            };
            document.addEventListener('visibilitychange', this.visibilityHandler);
        }

        // 7b. Layer 2 global capture-phase swipe isolation guards (#qr--bar, floor dock, horizontal plugin rails)
        if (typeof document !== 'undefined') {
            this.uninstallSwipeGuards = installSwipeIsolationGuards(document);
        }

        // 8. Fallback delegated swipe arrow click sync on #chat (.swipe_left / .swipe_right)
        if (typeof document !== 'undefined') {
            const chatEl = document.getElementById('chat');
            if (chatEl) {
                this.swipeClickHandler = (e) => {
                    const arrow = e.target?.closest?.('.swipe_left, .swipe_right');
                    if (!arrow) return;
                    const mesEl = arrow.closest('.mes');
                    const mesId = mesEl ? parseInt(mesEl.getAttribute('mesid'), 10) : NaN;
                    setTimeout(() => {
                        if (Number.isFinite(mesId)) {
                            ProseColorizer.renderFloor(mesId);
                            CommentRenderer.renderFloorById(mesId);
                        } else {
                            ProseColorizer.renderAllFloors();
                            CommentRenderer.renderAllFloors();
                        }
                        OptionDock.mountOrUpdate();
                        this.ui?.injectEmbeddedDashboard?.();
                    }, 80);
                };
                chatEl.addEventListener('click', this.swipeClickHandler, true);
            }
        }

        // 9. MutationObserver on #chat for newly mounted .mes elements
        if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
            const chatEl = document.getElementById('chat');
            if (chatEl) {
                const isOwnNode = (node) => {
                    if (!node || node.nodeType !== 1) return false;
                    return (
                        node.classList.contains('sigea-world-comment-card') ||
                        node.classList.contains('sigea-floor-trigger-btn') ||
                        node.classList.contains('sigea-floor-summon-btn') ||
                        node.classList.contains('sw-summon-bar') ||
                        node.classList.contains('sw-stat-float') ||
                        node.classList.contains('sw-colored-span') ||
                        node.classList.contains('sw-fc-shimmer-bar') ||
                        node.classList.contains('acu-embedded-options-container') ||
                        node.classList.contains('sw-void-core-dock') ||
                        node.classList.contains('sigea-embedded-dashboard-container') ||
                        Boolean(node.closest?.('.sigea-world-comment-card, .sw-summon-bar, .sigea-embedded-dashboard-container, .acu-embedded-options-container, .sw-void-core-dock'))
                    );
                };

                this.chatObserver = new MutationObserver((mutations) => {
                    // Skip heavy ProseColorizer & ACU DB inspection while main model is actively streaming text
                    if (this.isMainModelStreaming()) return;
                    const touchedFloors = new Set();
                    let needDash = false;

                    for (const mut of mutations) {
                        const targetEl = mut.target.nodeType === 3 ? mut.target.parentElement : mut.target;
                        if (isOwnNode(targetEl)) continue;

                        if (mut.type === 'childList') {
                            for (const added of mut.addedNodes) {
                                if (added.nodeType !== 1 || isOwnNode(added)) continue;
                                if (added.classList.contains('mes')) {
                                    touchedFloors.add(added);
                                    needDash = true;
                                } else {
                                    const nested = added.querySelectorAll?.('.mes');
                                    if (nested && nested.length > 0) {
                                        nested.forEach(n => touchedFloors.add(n));
                                        needDash = true;
                                    }
                                }
                            }
                        }
                    }

                    if (touchedFloors.size > 0) {
                        touchedFloors.forEach(mesEl => {
                            ProseColorizer.renderFloor(mesEl);
                            CommentRenderer.renderFloor(mesEl);
                        });
                        OptionDock.mountOrUpdate();
                    }
                    if (needDash) {
                        if (this.dashDebounceTimer) clearTimeout(this.dashDebounceTimer);
                        this.dashDebounceTimer = setTimeout(() => {
                            this.ui?.injectEmbeddedDashboard?.();
                        }, 450);
                    }
                });

                this.chatObserver.observe(chatEl, { childList: true, subtree: true });
            }
        }

        // Immediate 0ms mount for already-rendered floors + sync thought-fold prompt + delayed self-healing
        syncThoughtFoldPrompt();
        syncDesirePrompts();
        this.ui?.mountTopbarEntry?.();
        this.ui?.mountWandMenuEntry?.();
        ProseColorizer.renderAllFloors();
        CommentRenderer.renderAllFloors();
        OptionDock.mountOrUpdate();
        this.ui?.injectEmbeddedDashboard?.();

        setTimeout(() => {
            this.ui?.mountTopbarEntry?.();
            this.ui?.mountWandMenuEntry?.();
            ProseColorizer.renderAllFloors();
            CommentRenderer.renderAllFloors();
            OptionDock.mountOrUpdate();
            this.ui?.injectEmbeddedDashboard?.();
        }, 350);
        setTimeout(() => {
            this.ui?.mountTopbarEntry?.();
            this.ui?.mountWandMenuEntry?.();
        }, 1800);
    },

    destroy() {
        for (const unsub of this.unsubscribers) {
            try { unsub(); } catch { /* ignore */ }
        }
        this.unsubscribers = [];

        if (this.chatObserver) {
            this.chatObserver.disconnect();
            this.chatObserver = null;
        }
        if (this.visibilityHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.visibilityHandler);
            this.visibilityHandler = null;
        }
        if (this.swipeClickHandler && typeof document !== 'undefined') {
            document.getElementById('chat')?.removeEventListener('click', this.swipeClickHandler, true);
            this.swipeClickHandler = null;
        }
        if (typeof this.uninstallSwipeGuards === 'function') {
            try { this.uninstallSwipeGuards(); } catch { /* ignore */ }
            this.uninstallSwipeGuards = null;
        }
        if (this.acuHandler && typeof window !== 'undefined') {
            window.removeEventListener('acu:data_updated', this.acuHandler);
            this.acuHandler = null;
        }
        if (this.dashDebounceTimer) {
            clearTimeout(this.dashDebounceTimer);
            this.dashDebounceTimer = null;
        }
        for (const timer of this.renderDebounceMap.values()) {
            clearTimeout(timer);
        }
        this.renderDebounceMap.clear();
        this.isGenerating = false;
        const ctx = getSTContext();
        if (ctx && typeof ctx.setExtensionPrompt === 'function') {
            try {
                ctx.setExtensionPrompt(THOUGHT_FOLD_PROMPT_KEY, '', ctx.extension_prompt_types?.IN_CHAT ?? 1, 2, false, 0);
            } catch { /* ignore */ }
        }
        clearDesirePrompts();
    },
};
