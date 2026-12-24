// modules/update_manager.js — Lightweight local version metadata helper (in-panel online update checker removed in v1.4.0; use SillyTavern/Luker native extension updater)

import { EXTENSION_VERSION, EXT_BASE_URL } from './config.js';

export function getInstalledFolderName() {
    try {
        const parsed = new URL(EXT_BASE_URL);
        const segs = parsed.pathname.split('/').filter(Boolean);
        const last = segs[segs.length - 1];
        if (last) return decodeURIComponent(last);
    } catch {
        // Fallback below
    }
    return 'Vanessa-Desire-Engine';
}

export const UpdateManager = {
    localVersion: EXTENSION_VERSION,
    hasUpdate: false,
    remoteVersion: null,
    initialized: true,

    async init() {
        this.localVersion = EXTENSION_VERSION;
        this.initialized = true;
    },

    async checkUpdate() {
        // Disabled in v1.4.0: rely on SillyTavern / Luker native extension manager (zero network failure popups)
        return { ok: true, disabled: true, hasUpdate: false, localVersion: this.localVersion, remoteVersion: null };
    },

    showUpdateBadge() {
        // No-op in v1.4.0
    },
};
