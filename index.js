// index.js — Vanessa Desire Engine v1.1.0 native ES module entry point (SillyTavern PC & Luker Android)

import { INIT_GUARD_KEY, GLOBAL_HANDLE_KEY, EXTENSION_VERSION } from './modules/config.js';
import { getSTContext, getSettings, getChatState, resetSettingsToV9Baseline } from './modules/storage.js';
import { detectAndBindV10Worldbook, toggleManagedUid, getBoundWorldbookStatus } from './modules/worldbook_sync.js';
import { syncAllExtensionPrompts, composeControlPrompt, composeDirectorPrompt, composeWardrobePrompt } from './modules/prompt_composer.js';
import { UIManager } from './modules/ui_manager.js';
import { EventManager } from './modules/events.js';
import { setVanessaPersonaOverride } from './modules/vanessa_persona.js';

let booted = false;
let bootingPromise = null;

async function boot() {
    if (booted) return;
    if (typeof window !== 'undefined' && window[INIT_GUARD_KEY]) {
        booted = true;
        return;
    }
    if (bootingPromise) return bootingPromise;

    bootingPromise = (async () => {
        try {
            getSettings();
            getChatState();
            await detectAndBindV10Worldbook(false).catch(() => {});
            await UIManager.init();
            EventManager.init();
            syncAllExtensionPrompts();

            booted = true;
            if (typeof window !== 'undefined') {
                window[INIT_GUARD_KEY] = true;
                window[GLOBAL_HANDLE_KEY] = {
                    version: EXTENSION_VERSION,
                    open: () => UIManager.openModal(),
                    close: () => UIManager.closeModal(),
                    toggle: () => UIManager.toggleModal(),
                    refreshDock: () => UIManager.mountOrUpdateDock(),
                    getWorldbookStatus: () => getBoundWorldbookStatus(),
                    toggleUid: (uid, opts) => toggleManagedUid(uid, opts),
                    syncPrompts: (opts) => syncAllExtensionPrompts(opts),
                    composeControlPrompt,
                    composeDirectorPrompt,
                    composeWardrobePrompt,
                    resetV9Baseline: () => resetSettingsToV9Baseline(),
                    setVanessaPersonaOverride,
                    clean,
                    UIManager,
                    EventManager,
                };
            }
        } catch (err) {
            console.error('[Vanessa Desire Engine] Boot error:', err);
        } finally {
            bootingPromise = null;
        }
    })();

    return bootingPromise;
}

export function activate() {
    return boot();
}

export function clean() {
    EventManager.destroy();
    UIManager.destroy();
    booted = false;
    if (typeof window !== 'undefined') {
        delete window[INIT_GUARD_KEY];
        delete window[GLOBAL_HANDLE_KEY];
    }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const startWhenReady = () => {
        const ctx = getSTContext();
        const eventSource = ctx?.eventSource;
        const appReadyEvt = ctx?.event_types?.APP_READY;

        if (eventSource && appReadyEvt && !document.getElementById('top-settings-holder')) {
            eventSource.once?.(appReadyEvt, () => boot());
        }

        if (typeof window.jQuery === 'function') {
            window.jQuery(() => setTimeout(() => boot(), 320));
        } else if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => setTimeout(() => boot(), 320), { once: true });
        } else {
            setTimeout(() => boot(), 320);
        }
    };

    startWhenReady();
}
