// index.js — Vanessa Desire Engine v1.1.1 (Sigea-world v4.3.2 full shell) native ES module entry point

import { validateState, getSTContext } from './modules/storage.js';
import { loadSigeaSeed } from './modules/persona.js';
import { CommentRenderer } from './modules/comment_renderer.js';
import { assistantManager } from './modules/assistant_manager.js';
import { EntityManager } from './modules/entity_manager.js';
import { UIManager } from './modules/ui_manager.js';
import { EventManager } from './modules/events.js';
import { UpdateManager } from './modules/update_manager.js';
import { FastChannel } from './modules/fast_channel.js';
import { ProseColorizer } from './modules/prose_colorizer.js';
import { OptionDock, registerVoidCoreTab } from './modules/option_dock.js';
import * as PaletteRegistry from './modules/palette_registry.js';
import { DesireEngine } from './modules/desire_engine.js';
import * as DesireWorldbookBridge from './modules/desire_worldbook_bridge.js';
import * as DesirePromptComposer from './modules/desire_prompt_composer.js';
import { DesireMasterModal } from './modules/desire_master_modal.js';
import { renderDesireDrawerPane, getDesireDrawerSignature } from './modules/desire_drawer_ui.js';

let booted = false;
let bootingPromise = null;

export function registerVanessaVoidCoreTab() {
    return registerVoidCoreTab({
        id: 'desire',
        icon: '🦋',
        label: '欲望',
        short: '欲望',
        title: '梵妮莎欲望引擎',
        getSig: () => getDesireDrawerSignature(),
        render: (opts) => renderDesireDrawerPane(opts),
    });
}

async function boot() {
    if (booted) return;
    if (typeof window !== 'undefined' && window.__VANESSA_DESIRE_ENGINE_INITIALIZED__) {
        booted = true;
        return;
    }
    if (bootingPromise) return bootingPromise;

    bootingPromise = (async () => {
        try {
            validateState();
            await loadSigeaSeed();

            // Register 4th Void Core capsule [🦋 欲望] via native modular registry
            registerVanessaVoidCoreTab();
            DesireMasterModal.configure({
                onRefreshHost: () => OptionDock.mountOrUpdate(),
            });
            await DesireEngine.init();
            DesirePromptComposer.syncDesirePrompts();

            EntityManager.assistant = assistantManager;
            assistantManager.bindUI(UIManager);
            CommentRenderer.configure({
                onTriggerFloor: (mesId) => assistantManager.triggerFloorComment(mesId),
                onRefreshComment: (mesId, commentId, personaId) =>
                    assistantManager.triggerFloorComment(mesId, {
                        personaIdOverride: personaId,
                        replaceCommentId: commentId,
                    }),
                onReplyComment: (mesId, commentId, replyText) =>
                    assistantManager.replyToFloorComment(mesId, commentId, replyText),
                onQuoteToChat: (mesId, commentDisplay) =>
                    UIManager.openQuoteToChat(mesId, commentDisplay),
                onSummonPersona: (mesId, pickedId) =>
                    assistantManager.triggerFloorComment(mesId, {
                        personaIdOverride: pickedId,
                        replyToExistingFloorComments: true,
                    }),
            });

            await UIManager.init();
            OptionDock.init();
            EventManager.init(UIManager);
            assistantManager.startHeartbeat();
            UpdateManager.checkUpdate(true).catch(() => {});

            booted = true;
            if (typeof window !== 'undefined') {
                const apiSurface = {
                    open: () => UIManager.openModal(),
                    close: () => UIManager.closeModal(),
                    toggle: () => UIManager.toggleModal(),
                    openDesireModal: (tab) => DesireMasterModal.open(tab),
                    closeDesireModal: () => DesireMasterModal.close(),
                    commentLatest: () => assistantManager.manualComment(),
                    commentFloor: (mesId, opts) => assistantManager.triggerFloorComment(mesId, opts),
                    clearFloorComments: (mesId, opts) => CommentRenderer.clearFloorComments(mesId, opts),
                    clearAllChatComments: () => CommentRenderer.clearAllChatComments(),
                    runFastChannel: (mesId, opts) => FastChannel.runForFloor(mesId, opts),
                    renderAllColorizer: () => ProseColorizer.renderAllFloors(),
                    clean,
                    UIManager,
                    assistantManager,
                    CommentRenderer,
                    EntityManager,
                    FastChannel,
                    ProseColorizer,
                    OptionDock,
                    PaletteRegistry,
                    DesireEngine,
                    DesireWorldbookBridge,
                    DesirePromptComposer,
                    DesireMasterModal,
                };
                window.__VANESSA_DESIRE_ENGINE_INITIALIZED__ = true;
                window.__SIGEA_WORLD_INITIALIZED__ = true;
                window.VanessaDesireEngine = apiSurface;
                if (!window.SigeaWorld) {
                    window.SigeaWorld = apiSurface;
                }
            }
            console.log('[Vanessa Desire Engine] v1.1.1 (Sigea shell v4.3.2) initialized successfully.');
        } catch (err) {
            console.error('[Vanessa Desire Engine] Boot error:', err);
        } finally {
            bootingPromise = null;
        }
    })();

    return bootingPromise;
}

/**
 * Synchronous SillyTavern extension lifecycle hook: activate()
 */
export function activate() {
    boot();
}

/**
 * Synchronous SillyTavern extension lifecycle hook: clean()
 */
export function clean() {
    EventManager.destroy();
    OptionDock.destroy();
    DesireMasterModal.destroy();
    DesirePromptComposer.clearDesirePrompts();
    ProseColorizer.clearAllFloors();
    assistantManager.stopHeartbeat();
    UIManager.destroy();
    booted = false;
    if (typeof window !== 'undefined') {
        delete window.__VANESSA_DESIRE_ENGINE_INITIALIZED__;
        if (window.SigeaWorld === window.VanessaDesireEngine) {
            delete window.SigeaWorld;
            delete window.__SIGEA_WORLD_INITIALIZED__;
        }
        delete window.VanessaDesireEngine;
    }
}

// Auto-boot safely on APP_READY or DOM ready in browser environments
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const startWhenReady = () => {
        const ctx = getSTContext();
        const eventSource = ctx?.eventSource;
        const appReadyEvt = ctx?.event_types?.APP_READY;

        if (eventSource && appReadyEvt && !document.getElementById('top-settings-holder')) {
            eventSource.once?.(appReadyEvt, () => boot());
        }

        if (typeof window.jQuery === 'function') {
            window.jQuery(() => {
                setTimeout(() => boot(), 350);
            });
        } else if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => setTimeout(() => boot(), 350), { once: true });
        } else {
            setTimeout(() => boot(), 350);
        }
    };

    startWhenReady();
}
