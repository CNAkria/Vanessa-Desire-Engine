// modules/storage.js — Isolated extensionSettings & chatMetadata persistence for Vanessa Desire Engine

import {
    SETTINGS_KEY,
    CHAT_META_KEY,
    DEFAULT_SETTINGS,
    DEFAULT_API_CONFIG,
    DEFAULT_SYSTEM_PARAMS,
    createV9BaselineUidStates,
    createDefaultChatState,
    createDefaultCharacterDossier,
} from './config.js';

const fallbackSettingsStore = {};
const fallbackChatMetaStore = {};

function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
}

export function getSTContext() {
    try {
        if (typeof globalThis !== 'undefined' && globalThis.SillyTavern && typeof globalThis.SillyTavern.getContext === 'function') {
            return globalThis.SillyTavern.getContext();
        }
    } catch {
        // Ignore host probing errors
    }
    return null;
}

export function getRequestHeadersSafe() {
    const base = { 'Content-Type': 'application/json' };
    try {
        const ctx = getSTContext();
        if (ctx && typeof ctx.getRequestHeaders === 'function') {
            return { ...ctx.getRequestHeaders(), ...base };
        }
        if (typeof globalThis !== 'undefined' && globalThis.SillyTavern && typeof globalThis.SillyTavern.getRequestHeaders === 'function') {
            return { ...globalThis.SillyTavern.getRequestHeaders(), ...base };
        }
        const token = (typeof globalThis !== 'undefined' && globalThis.token) || ctx?.token;
        if (token) {
            base['X-CSRF-Token'] = token;
        }
    } catch {
        // Ignore header probing error
    }
    return base;
}

export function getSettings() {
    const ctx = getSTContext();
    let root;
    if (!ctx) {
        if (!fallbackSettingsStore[SETTINGS_KEY]) {
            fallbackSettingsStore[SETTINGS_KEY] = cloneDeep(DEFAULT_SETTINGS);
        }
        root = fallbackSettingsStore[SETTINGS_KEY];
    } else {
        if (!ctx.extensionSettings || typeof ctx.extensionSettings !== 'object') {
            ctx.extensionSettings = {};
        }
        if (!ctx.extensionSettings[SETTINGS_KEY] || typeof ctx.extensionSettings[SETTINGS_KEY] !== 'object') {
            ctx.extensionSettings[SETTINGS_KEY] = cloneDeep(DEFAULT_SETTINGS);
        }
        root = ctx.extensionSettings[SETTINGS_KEY];
    }
    return ensureSettingsShape(root);
}

export function ensureSettingsShape(s) {
    for (const [k, defVal] of Object.entries(DEFAULT_SETTINGS)) {
        if (s[k] === undefined) {
            s[k] = typeof defVal === 'object' && defVal !== null ? cloneDeep(defVal) : defVal;
        }
    }
    if (!['worldbook', 'api_director', 'vanessa'].includes(s.runtimeMode)) {
        s.runtimeMode = 'worldbook';
    }
    s.apiConfig = { ...DEFAULT_API_CONFIG, ...(s.apiConfig || {}) };
    s.quickModuleIcons = { ...DEFAULT_SETTINGS.quickModuleIcons, ...(s.quickModuleIcons || {}) };
    s.activeSubRail = { ...DEFAULT_SETTINGS.activeSubRail, ...(s.activeSubRail || {}) };

    const baseUids = createV9BaselineUidStates();
    if (!s.uidStates || typeof s.uidStates !== 'object') {
        s.uidStates = baseUids;
    } else {
        for (const [uid, defOn] of Object.entries(baseUids)) {
            if (s.uidStates[uid] === undefined) {
                s.uidStates[uid] = defOn;
            }
        }
    }

    if (!s.contrastAxes || typeof s.contrastAxes !== 'object') {
        s.contrastAxes = {};
    }

    const baseSys = cloneDeep(DEFAULT_SYSTEM_PARAMS);
    if (!s.systemParams || typeof s.systemParams !== 'object') {
        s.systemParams = baseSys;
    } else {
        for (const [sysKey, sysDef] of Object.entries(baseSys)) {
            s.systemParams[sysKey] = { ...sysDef, ...(s.systemParams[sysKey] || {}) };
        }
    }
    s.vanessaWhisperProb = Math.max(0, Math.min(100, Number(s.vanessaWhisperProb) || 0));
    s.systemParams.peachDice.probability = Math.max(10, Math.min(100, Number(s.systemParams.peachDice.probability) || 25));
    return s;
}

export function saveSettings() {
    const ctx = getSTContext();
    if (!ctx) return;
    try {
        if (typeof ctx.saveSettingsDebounced === 'function') {
            ctx.saveSettingsDebounced();
        } else if (typeof ctx.saveSettings === 'function') {
            ctx.saveSettings();
        }
    } catch {
        // Ignore host save failure in non-host environments
    }
}

export function getChatState() {
    const ctx = getSTContext();
    let root;
    if (!ctx) {
        if (!fallbackChatMetaStore[CHAT_META_KEY]) {
            fallbackChatMetaStore[CHAT_META_KEY] = createDefaultChatState();
        }
        root = fallbackChatMetaStore[CHAT_META_KEY];
    } else {
        if (!ctx.chatMetadata || typeof ctx.chatMetadata !== 'object') {
            ctx.chatMetadata = {};
        }
        if (!ctx.chatMetadata[CHAT_META_KEY] || typeof ctx.chatMetadata[CHAT_META_KEY] !== 'object') {
            ctx.chatMetadata[CHAT_META_KEY] = createDefaultChatState();
        }
        root = ctx.chatMetadata[CHAT_META_KEY];
    }
    return ensureChatStateShape(root);
}

export function ensureChatStateShape(c) {
    const def = createDefaultChatState();
    for (const [k, defVal] of Object.entries(def)) {
        if (c[k] === undefined) {
            c[k] = typeof defVal === 'object' && defVal !== null ? cloneDeep(defVal) : defVal;
        }
    }
    c.microState = { ...def.microState, ...(c.microState || {}) };
    if (!Array.isArray(c.microState.queuedItems)) c.microState.queuedItems = [];
    if (!Array.isArray(c.microState.queuedPoses)) c.microState.queuedPoses = [];

    c.wardrobe = {
        ...def.wardrobe,
        ...(c.wardrobe || {}),
        slots: {
            character: { ...def.wardrobe.slots.character, ...(c.wardrobe?.slots?.character || {}) },
            user: { ...def.wardrobe.slots.user, ...(c.wardrobe?.slots?.user || {}) },
        },
    };
    if (!c.roleTags || typeof c.roleTags !== 'object') c.roleTags = {};
    if (!Array.isArray(c.customRoles)) c.customRoles = [];
    if (!c.characters || typeof c.characters !== 'object') c.characters = {};
    if (!Array.isArray(c.calendarEvents)) c.calendarEvents = [];
    if (!Array.isArray(c.unlockedAchievements)) c.unlockedAchievements = [];
    if (!Array.isArray(c.customAchievements)) c.customAchievements = [];
    if (!Array.isArray(c.parallelWorldLogs)) c.parallelWorldLogs = [];
    if (!Array.isArray(c.vanessaChat)) c.vanessaChat = [];
    if (!c.vanessaWhispers || typeof c.vanessaWhispers !== 'object') c.vanessaWhispers = {};
    c.lastTempoState = { ...def.lastTempoState, ...(c.lastTempoState || {}) };
    return c;
}

export function saveChatState() {
    const ctx = getSTContext();
    if (!ctx) return;
    try {
        if (typeof ctx.saveMetadataDebounced === 'function') {
            ctx.saveMetadataDebounced();
        } else if (typeof ctx.saveMetadata === 'function') {
            ctx.saveMetadata();
        } else if (typeof ctx.saveChatConditional === 'function') {
            ctx.saveChatConditional();
        } else if (typeof ctx.saveChat === 'function') {
            ctx.saveChat();
        }
    } catch {
        // Ignore in sandbox
    }
}

export function getCurrentCharacterName() {
    const ctx = getSTContext();
    if (ctx) {
        if (ctx.name2 && typeof ctx.name2 === 'string' && ctx.name2.trim()) {
            return ctx.name2.trim();
        }
        if (Array.isArray(ctx.characters) && ctx.characterId !== undefined && ctx.characters[ctx.characterId]?.name) {
            return String(ctx.characters[ctx.characterId].name).trim();
        }
    }
    return '当前角色';
}

export function getUserName() {
    const ctx = getSTContext();
    if (ctx && typeof ctx.name1 === 'string' && ctx.name1.trim()) {
        return ctx.name1.trim();
    }
    return '{{user}}';
}

export function ensureCharacterDossier(charName) {
    const cs = getChatState();
    const targetName = String(charName || cs.activeDossierChar || getCurrentCharacterName()).trim() || '当前角色';
    if (!cs.characters[targetName] || typeof cs.characters[targetName] !== 'object') {
        cs.characters[targetName] = createDefaultCharacterDossier(targetName);
    } else {
        const def = createDefaultCharacterDossier(targetName);
        const rec = cs.characters[targetName];
        rec.name = targetName;
        rec.surface = { ...def.surface, ...(rec.surface || {}) };
        rec.inner = { ...def.inner, ...(rec.inner || {}) };
        rec.purity = { ...def.purity, ...(rec.purity || {}) };
        rec.cycle = { ...def.cycle, ...(rec.cycle || {}) };
        if (!Array.isArray(rec.cycle.records)) rec.cycle.records = [];
        rec.bodyParts = { ...def.bodyParts, ...(rec.bodyParts || {}) };
    }
    if (!cs.activeDossierChar) {
        cs.activeDossierChar = targetName;
    }
    return cs.characters[targetName];
}

export function resetSettingsToV9Baseline() {
    const s = getSettings();
    s.uidStates = createV9BaselineUidStates();
    s.contrastAxes = {};
    s.systemParams = cloneDeep(DEFAULT_SYSTEM_PARAMS);
    s.proseDualMode = false;
    saveSettings();
    return s;
}

export function resetFallbackStoresForTest() {
    delete fallbackSettingsStore[SETTINGS_KEY];
    delete fallbackChatMetaStore[CHAT_META_KEY];
}
