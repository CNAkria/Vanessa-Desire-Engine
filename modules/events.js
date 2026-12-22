// modules/events.js — SillyTavern & Luker Android WebView lifecycle hooks, prompt sync, micro burn-after-send & parallel-world stripping

import { getSTContext, getSettings, getChatState, ensureCharacterDossier } from './storage.js';
import { detectAndBindV10Worldbook, clearWorldbookSyncCache } from './worldbook_sync.js';
import { syncAllExtensionPrompts, clearAllExtensionPrompts } from './prompt_composer.js';
import { consumeMicroAfterSend } from './micro_director.js';
import { extractInlineStatusTagsFromMessage } from './desire_statusbar.js';
import { evaluateTempoBaton, runPostGenDossierScan } from './api_director.js';
import { captureParallelWorldFromFloor, generateVanessaFloorWhisper } from './vanessa_curtain.js';
import { UIManager } from './ui_manager.js';

const HIDDEN_TAG_TEXT_RE = /<parallel_world>[\s\S]*?<\/parallel_world>|<vde_status_update>[\s\S]*?<\/vde_status_update>|&lt;parallel_world&gt;[\s\S]*?&lt;\/parallel_world&gt;|&lt;vde_status_update&gt;[\s\S]*?&lt;\/vde_status_update&gt;/gi;
const PROTECTED_NODE_SELECTOR = '[data-sw-void-core="1"], .sw-void-core-dock, .sigea-world-comment-card, .sw-thought-chip, [data-vde-core="1"], .vde-core-dock, .vde-whisper-card';

function isProtectedExtensionElement(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
        if (typeof el.matches === 'function' && el.matches(PROTECTED_NODE_SELECTOR)) return true;
        if (typeof el.closest === 'function' && el.closest(PROTECTED_NODE_SELECTOR)) return true;
    } catch {
        // Fallback attribute/class checks for lightweight DOM mocks
    }
    const cls = String(el.className || '');
    return Boolean(
        el.hasAttribute?.('data-sw-void-core') ||
        el.hasAttribute?.('data-vde-core') ||
        /\b(?:sw-void-core-dock|sigea-world-comment-card|sw-thought-chip|vde-core-dock|vde-whisper-card)\b/.test(cls)
    );
}

/**
 * Lossless node-level scrubbing of <parallel_world> and <vde_status_update> inside .mes_text.
 * NEVER overwrites textEl.innerHTML, preserving sibling extension DOM identities & event listeners 100%.
 */
export function stripParallelTagFromFloorDom(mesEl) {
    if (!mesEl) return false;
    const textEl = mesEl.querySelector?.('.mes_text');
    if (!textEl) return false;

    let changed = false;
    const emptyParentsToCheck = new Set();

    const walk = (node) => {
        if (!node) return;
        if (node.nodeType === 1) {
            if (isProtectedExtensionElement(node)) return;
            const tag = String(node.tagName || '').toLowerCase();
            if (tag === 'parallel_world' || tag === 'vde_status_update') {
                const parent = node.parentNode || node.parentElement;
                node.remove?.();
                if (parent) emptyParentsToCheck.add(parent);
                changed = true;
                return;
            }
            const children = Array.from(node.childNodes || node.children || []);
            for (const child of children) {
                walk(child);
            }
            return;
        }
        if (node.nodeType === 3) {
            const val = String(node.nodeValue ?? '');
            if (val.includes('parallel_world') || val.includes('vde_status_update')) {
                const next = val.replace(HIDDEN_TAG_TEXT_RE, '');
                if (next !== val) {
                    node.nodeValue = next;
                    const parent = node.parentNode || node.parentElement;
                    if (parent) emptyParentsToCheck.add(parent);
                    changed = true;
                }
            }
        }
    };

    walk(textEl);

    // Clean up <p> wrappers left completely empty after tag removal (never touching protected nodes)
    for (const parent of emptyParentsToCheck) {
        if (!parent || parent === textEl || isProtectedExtensionElement(parent)) continue;
        const pTag = String(parent.tagName || '').toLowerCase();
        if (pTag !== 'p') continue;
        const hasProtectedDescendant = typeof parent.querySelector === 'function' && Boolean(parent.querySelector(PROTECTED_NODE_SELECTOR));
        if (!hasProtectedDescendant && String(parent.textContent || '').trim() === '') {
            parent.remove?.();
        }
    }

    return changed;
}

function scrubLatestAiFloorDom() {
    if (typeof document === 'undefined') return;
    const mesList = Array.from(document.querySelectorAll('#chat .mes'));
    for (let i = mesList.length - 1; i >= 0; i--) {
        const el = mesList[i];
        if (el.getAttribute?.('is_user') === 'true' || el.getAttribute?.('is_system') === 'true') continue;
        stripParallelTagFromFloorDom(el);
        break;
    }
}

export const EventManager = {
    unsubscribers: [],
    chatObserver: null,
    visibilityHandler: null,
    isGenerating: false,
    isPausedInBackground: false,
    mountTimer: null,

    init() {
        this.destroy();
        const ctx = getSTContext();
        const eventSource = ctx?.eventSource;
        const evt = ctx?.event_types || {};

        const bind = (name, fn) => {
            if (!eventSource || !name || typeof eventSource.on !== 'function') return;
            eventSource.on(name, fn);
            this.unsubscribers.push(() => {
                try {
                    if (typeof eventSource.removeListener === 'function') eventSource.removeListener(name, fn);
                    else if (typeof eventSource.off === 'function') eventSource.off(name, fn);
                } catch {
                    // Ignore listener cleanup errors
                }
            });
        };

        const scheduleDockRefresh = (delay = 140) => {
            if (this.isGenerating || this.isPausedInBackground) return;
            if (this.mountTimer) clearTimeout(this.mountTimer);
            this.mountTimer = setTimeout(() => {
                this.mountTimer = null;
                if (this.isGenerating || this.isPausedInBackground) return;
                scrubLatestAiFloorDom();
                UIManager.mountOrUpdateDock();
                UIManager.renderLatestFloorWhisper();
            }, delay);
        };

        // 1. Before combining prompts: roll peach dice if enabled & sync all 3 isolated prompts (zero mutation of chat[].mes)
        bind(evt.GENERATE_BEFORE_COMBINE_PROMPTS || 'generate_before_combine_prompts', () => {
            syncAllExtensionPrompts({ rollPeachDice: true });
        });

        // 2. Generation started: mark streaming active, fire async tempo pre-evaluation if applicable
        bind(evt.GENERATION_STARTED || 'generation_started', () => {
            this.isGenerating = true;
            syncAllExtensionPrompts({ rollPeachDice: false });
        });

        // 3. Generation stopped: clear streaming lock and restore dock
        bind(evt.GENERATION_STOPPED || 'generation_stopped', () => {
            this.isGenerating = false;
            scheduleDockRefresh(150);
        });

        // 4. Generation ended: burn single-shot micro directives, capture <parallel_world>, extract inline tags, scan achievements/API dossier, and trigger Vanessa whisper
        bind(evt.GENERATION_ENDED || 'generation_ended', async () => {
            this.isGenerating = false;
            const consumed = consumeMicroAfterSend();
            if (consumed) {
                syncAllExtensionPrompts();
            }

            const curCtx = getSTContext();
            const chat = Array.isArray(curCtx?.chat) ? curCtx.chat : [];
            const lastIdx = chat.length - 1;
            const lastMsg = chat[lastIdx];

            if (lastMsg && !lastMsg.is_user && !lastMsg.is_system && typeof lastMsg.mes === 'string') {
                const rawMes = lastMsg.mes;
                captureParallelWorldFromFloor(rawMes, lastIdx);
                extractInlineStatusTagsFromMessage(rawMes);

                if (typeof document !== 'undefined') {
                    const mesEl = document.querySelector(`#chat .mes[mesid="${lastIdx}"]`);
                    if (mesEl) stripParallelTagFromFloorDom(mesEl);
                }

                UIManager.mountOrUpdateDock();

                if (!this.isPausedInBackground) {
                    const s = getSettings();
                    await runPostGenDossierScan(rawMes, lastIdx).catch(() => {});
                    if (s.runtimeMode !== 'worldbook') {
                        await evaluateTempoBaton().catch(() => {});
                    }
                    if (s.runtimeMode === 'vanessa') {
                        await generateVanessaFloorWhisper(lastIdx, rawMes).catch(() => {});
                    }
                    UIManager.refreshAllUi();
                }
            } else {
                scheduleDockRefresh(120);
            }
        });

        // 5. Floor render / swipe / update hooks (with lossless parallel/status tag scrubbing on latest AI floor)
        [
            evt.CHARACTER_MESSAGE_RENDERED || 'character_message_rendered',
            evt.MESSAGE_UPDATED || 'message_updated',
            evt.MESSAGE_SWIPED || 'message_swiped',
        ].forEach(name => {
            bind(name, () => {
                if (!this.isGenerating) scrubLatestAiFloorDom();
                scheduleDockRefresh(120);
            });
        });

        bind(evt.USER_MESSAGE_RENDERED || 'user_message_rendered', () => scheduleDockRefresh(120));

        // 6. Chat changed: re-detect V10 worldbook, ensure character dossier, sync prompts & re-mount entries
        bind(evt.CHAT_CHANGED || 'chat_changed', async () => {
            this.isGenerating = false;
            clearWorldbookSyncCache();
            ensureCharacterDossier();
            await detectAndBindV10Worldbook(false).catch(() => {});
            syncAllExtensionPrompts();
            setTimeout(() => {
                UIManager.mountTopbarEntry();
                UIManager.mountWandEntry();
                UIManager.refreshAllUi();
            }, 220);
        });

        // 7. Luker Android WebView background visibility power-saving
        if (typeof document !== 'undefined') {
            this.visibilityHandler = () => {
                this.isPausedInBackground = Boolean(document.hidden);
                if (!this.isPausedInBackground) {
                    scheduleDockRefresh(200);
                }
            };
            document.addEventListener('visibilitychange', this.visibilityHandler);
        }

        // 8. Lightweight MutationObserver ignoring own & Sigea-world nodes
        if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
            const chatEl = document.getElementById('chat');
            if (chatEl) {
                const isIgnoredNode = (node) => {
                    if (!node || node.nodeType !== 1) return false;
                    return Boolean(
                        node.hasAttribute?.('data-vde-core') ||
                        node.hasAttribute?.('data-sw-void-core') ||
                        node.classList?.contains('vde-core-dock') ||
                        node.classList?.contains('vde-whisper-card') ||
                        node.classList?.contains('sw-void-core-dock') ||
                        node.closest?.('[data-vde-core="1"], .vde-whisper-card, [data-sw-void-core="1"]')
                    );
                };

                this.chatObserver = new MutationObserver((mutations) => {
                    if (this.isGenerating || this.isPausedInBackground) return;
                    for (const mut of mutations) {
                        if (mut.type !== 'childList') continue;
                        for (const added of mut.addedNodes) {
                            if (added.nodeType === 1 && !isIgnoredNode(added) && (added.classList?.contains('mes') || added.querySelector?.('.mes'))) {
                                scheduleDockRefresh(160);
                                return;
                            }
                        }
                    }
                });
                this.chatObserver.observe(chatEl, { childList: true, subtree: true });
            }
        }

        syncAllExtensionPrompts();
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
        if (this.mountTimer) {
            clearTimeout(this.mountTimer);
            this.mountTimer = null;
        }
        this.isGenerating = false;
        this.isPausedInBackground = false;
        clearAllExtensionPrompts();
    },
};
