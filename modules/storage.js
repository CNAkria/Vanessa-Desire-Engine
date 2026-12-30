// modules/storage.js — Isolated SillyTavern settings & chat-scoped theater persistence (sigea_world v2.1.2)

import {
    SETTINGS_KEY,
    LEGACY_SIGEA_SETTINGS_KEY,
    THEATER_META_KEY,
    SCHEMA_VERSION,
    DEFAULT_GLOBAL_STATE,
    DEFAULT_PERSONA_STATE,
    DEFAULT_API_CONFIG,
    DEFAULT_FAST_CHANNEL_API_CONFIG,
    DEFAULT_EXCLUSION_TAGS,
    LEGACY_DEFAULT_POOLS,
    BUBBLE_LAYOUT_IDS,
    normalizeBubbleAvatarSize,
    normalizeBubbleAvatarSide,
} from './config.js';

const fallbackStore = {};
let desireStateNormalizer = null;
let desirePresetApplier = null;

export function registerDesireStateNormalizer(fn) {
    if (typeof fn === 'function') {
        desireStateNormalizer = fn;
        if (userState && Object.keys(userState).length > 0) {
            userState.desireEngine = desireStateNormalizer(userState.desireEngine);
        }
    }
}

export function registerDesirePresetApplier(fn) {
    if (typeof fn === 'function') {
        desirePresetApplier = fn;
    }
}

export const BUILTIN_PLUGIN_PROFILES = Object.freeze([
    {
        id: 'universal_default',
        name: '🌐 通用标准默认预设',
        builtin: true,
        desc: '适配全平台 SillyTavern（桌面网页、手机浏览器、云酒馆与 Luker）：默认原版莉莉丝（毒舌魅魔）伴生、标准纯净副 API 协议、自动容器嗅探与 V9 欲望默认基准，保留梵妮莎占位符随时可切，不锁死推理挡位。',
        desirePresetId: 'v9_default',
        desireApiMode: 'fast_channel',
        patch: Object.freeze({
            enableSigeaBuiltinPack: false,
            activePersona: 'toxic',
            builtinPersonaId: 'toxic',
            personaSource: 'builtin',
            containerCompatMode: 'auto',
            purifierPresetId: 'generic_clean',
            kunlunPipeline: true,
            keepInlineSubtext: true,
            kunlunJailbreakEnabled: false,
            subApiProtocol: 'standard',
            reasoningEffort: 'low',
            fastChannelReasoningEffort: 'low',
        }),
    },
    {
        id: 'operator_sigea_kunlun',
        name: '👑 Sigea × 昆仑全套适配预设',
        builtin: true,
        desc: '完整挂载 423 名西吉亚角色与阵营调色板、昆仑四轮校准握手与 <content><hidden> 双层容器兼容锁、快通道与正文着色全量参数（完整保留已填写的 API 配置）。',
        desirePresetId: null,
        desireApiMode: 'fast_channel',
        patch: Object.freeze({
            enableSigeaBuiltinPack: true,
            containerCompatMode: 'kunlun_content_hidden',
            kunlunJailbreakEnabled: true,
            subApiProtocol: 'kunlun_handshake',
            purifierPresetId: 'sigea_kunlun_default',
            kunlunPipeline: true,
            keepInlineSubtext: true,
            showVoidCoreDock: true,
            enableProseColorizer: true,
            colorizerMode: 'api_with_prepass',
            enableActionChoices: true,
            optionCardStyle: 'style_2',
            enableThoughtFold: true,
            fastChannelReasoningEffort: 'low',
        }),
    },
]);

export function getSTContext() {
    try {
        if (typeof globalThis !== 'undefined' && globalThis.SillyTavern && typeof globalThis.SillyTavern.getContext === 'function') {
            return globalThis.SillyTavern.getContext();
        }
    } catch (err) {
        console.warn('[Sigea world] Unable to read SillyTavern context:', err);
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

export function getExtensionSettings() {
    const ctx = getSTContext();
    if (!ctx) {
        if (!fallbackStore[SETTINGS_KEY]) fallbackStore[SETTINGS_KEY] = {};
        return fallbackStore[SETTINGS_KEY];
    }
    if (!ctx.extensionSettings) {
        ctx.extensionSettings = {};
    }
    if (!ctx.extensionSettings[SETTINGS_KEY]) {
        // First-launch seamless read-only clone from legacy sigea_world settings (never mutates sigea_world)
        const legacySrc = ctx.extensionSettings[LEGACY_SIGEA_SETTINGS_KEY];
        if (legacySrc && typeof legacySrc === 'object') {
            try {
                const cloned = JSON.parse(JSON.stringify(legacySrc));
                cloned._migratedFromLegacySigea = true;
                ctx.extensionSettings[SETTINGS_KEY] = cloned;
            } catch {
                ctx.extensionSettings[SETTINGS_KEY] = {};
            }
        } else {
            ctx.extensionSettings[SETTINGS_KEY] = {};
        }
    }
    return ctx.extensionSettings[SETTINGS_KEY];
}

export function saveExtensionSettings() {
    const ctx = getSTContext();
    if (!ctx) return;
    if (ctx.name1) {
        userState.userName = ctx.name1;
    }
    if (typeof ctx.saveSettingsDebounced === 'function') {
        ctx.saveSettingsDebounced();
    } else if (typeof ctx.saveSettings === 'function') {
        ctx.saveSettings();
    }
}

export function saveChatMetadataSafe() {
    const ctx = getSTContext();
    if (!ctx) return;
    try {
        if (typeof ctx.saveMetadataDebounced === 'function') {
            ctx.saveMetadataDebounced();
        } else if (typeof ctx.saveMetadata === 'function') {
            ctx.saveMetadata();
        } else if (typeof ctx.saveChatConditional === 'function') {
            ctx.saveChatConditional();
        } else if (typeof ctx.saveChatDebounced === 'function') {
            ctx.saveChatDebounced();
        } else if (typeof ctx.saveChat === 'function') {
            ctx.saveChat();
        }
    } catch (err) {
        console.warn('[Sigea world] saveChatMetadataSafe failed:', err);
    }
}

/**
 * Persist chat message `.extra` fields (FastChannel spans/choices & sidecar comments) directly to .jsonl.
 * Strictly prefers saveChatDebounced -> saveChatConditional -> saveChat over saveMetadataDebounced.
 */
export function saveChatMessagesSafe() {
    const ctx = getSTContext();
    if (!ctx) return false;
    try {
        if (typeof ctx.saveChatDebounced === 'function') {
            ctx.saveChatDebounced();
            return true;
        }
        if (typeof ctx.saveChatConditional === 'function') {
            ctx.saveChatConditional();
            return true;
        }
        if (typeof ctx.saveChat === 'function') {
            ctx.saveChat();
            return true;
        }
        if (typeof globalThis !== 'undefined' && typeof globalThis.SillyTavern?.saveChat === 'function') {
            globalThis.SillyTavern.saveChat();
            return true;
        }
        saveChatMetadataSafe();
        return true;
    } catch (err) {
        console.warn('[Sigea world] saveChatMessagesSafe failed:', err);
        return false;
    }
}

export const userState = {};
export const panelChatHistory = [];

const GLOBAL_KEYS = new Set(Object.keys(DEFAULT_GLOBAL_STATE));

function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
}

function isLegacyDefaultPool(pool) {
    if (!Array.isArray(pool) || pool.length === 0) return false;
    const norm = pool.map(x => String(x || '').trim().toLowerCase()).sort().join('|');
    return LEGACY_DEFAULT_POOLS.some(ref => ref.map(x => x.toLowerCase()).sort().join('|') === norm);
}

function normalizeDashboardStyle(style) {
    if (!style || typeof style !== 'string') return 'modern';
    if (['modern', 'parchment', 'ink', 'terminal', 'industrial', 'scifi', 'minimal'].includes(style)) return style;
    return 'modern';
}

export function getPersonaDataRecord(personaId) {
    const settings = getExtensionSettings();
    if (!settings.personaData || typeof settings.personaData !== 'object') {
        settings.personaData = {};
    }
    const id = personaId || userState.activePersona || settings.global?.activePersona || DEFAULT_GLOBAL_STATE.activePersona;
    if (!settings.personaData[id] || typeof settings.personaData[id] !== 'object') {
        settings.personaData[id] = cloneDeep(DEFAULT_PERSONA_STATE);
    } else {
        const rec = settings.personaData[id];
        // Migrate legacy dynamicContent -> dynamicPool
        if (rec.dynamicPool === undefined && rec.dynamicContent && typeof rec.dynamicContent === 'object') {
            rec.dynamicPool = {
                lastGenerated: Number(rec.dynamicContent.lastGenerated) || 0,
                items: Array.isArray(rec.dynamicContent.items) ? rec.dynamicContent.items : [],
            };
        }
        delete rec.dynamicContent;

        for (const [key, defaultVal] of Object.entries(DEFAULT_PERSONA_STATE)) {
            if (rec[key] === undefined) {
                rec[key] = typeof defaultVal === 'object' && defaultVal !== null
                    ? cloneDeep(defaultVal)
                    : defaultVal;
            }
        }
    }
    return settings.personaData[id];
}

export function validateState() {
    const settings = getExtensionSettings();
    const prevSchema = Number(settings.global?.schemaVersion || 1);

    if (!settings.global || typeof settings.global !== 'object') {
        settings.global = cloneDeep(DEFAULT_GLOBAL_STATE);
    } else {
        const g = settings.global;

        // v1.x -> v2.0.0 schema migrations (lossless)
        if (prevSchema < SCHEMA_VERSION) {
            // 1. dispatchMode -> commentSeatMode
            if (!g.commentSeatMode && g.dispatchMode) {
                if (g.dispatchMode === 'fixed') g.commentSeatMode = 'solo';
                else if (g.dispatchMode === 'follow_scene') g.commentSeatMode = 'follow_scene';
                else if (g.dispatchMode === 'random_pool') g.commentSeatMode = 'random_pool';
                else g.commentSeatMode = 'solo';
            }

            // 2. Clear legacy prefilled 5-persona randomPersonaPool
            if (isLegacyDefaultPool(g.randomPersonaPool)) {
                g.randomPersonaPool = [];
            }

            // 3. Migrate dynamicContent* -> dynamicPool*
            if (g.enableDynamicPool === undefined && g.dynamicContentEnabled !== undefined) {
                g.enableDynamicPool = Boolean(g.dynamicContentEnabled);
            }
            if (g.dynamicPoolInterval === undefined && g.dynamicContentInterval !== undefined) {
                g.dynamicPoolInterval = Math.max(10, Math.min(60, parseInt(g.dynamicContentInterval, 10) || 20));
            }
            if (g.dynamicPoolCount === undefined && g.dynamicContentCount !== undefined) {
                g.dynamicPoolCount = Math.max(1, Math.min(50, parseInt(g.dynamicContentCount, 10) || 6));
            }
            if (g.dynamicPoolTriggerChance === undefined && g.dynamicContentTriggerChance !== undefined) {
                g.dynamicPoolTriggerChance = Math.max(0, Math.min(100, parseInt(g.dynamicContentTriggerChance, 10) || 80));
            }

            g.schemaVersion = SCHEMA_VERSION;
        }

        // Clean removed legacy fields
        delete g.dispatchMode;
        delete g.dynamicContentEnabled;
        delete g.dynamicContentInterval;
        delete g.dynamicContentCount;
        delete g.dynamicContentTriggerChance;
        // Remove obsolete voice fields if present in v1 save
        for (const oldKey of Object.keys(g)) {
            if (oldKey === 'mu' + 'ted' || oldKey === 'tts' + 'Config') {
                delete g[oldKey];
            }
        }

        for (const [key, defaultVal] of Object.entries(DEFAULT_GLOBAL_STATE)) {
            if (g[key] === undefined) {
                g[key] = typeof defaultVal === 'object' && defaultVal !== null
                    ? cloneDeep(defaultVal)
                    : defaultVal;
            }
        }
    }

    const g = settings.global;
    if (!g.apiConfig || typeof g.apiConfig !== 'object') {
        g.apiConfig = { ...DEFAULT_API_CONFIG };
    } else {
        g.apiConfig = { ...DEFAULT_API_CONFIG, ...g.apiConfig };
    }
    // One-time seamless read-only API config inheritance from legacy sigea_world on initial migration only
    if (!g._legacyApiMigrated) {
        g._legacyApiMigrated = true;
        if (!String(g.apiConfig.apiKey || '').trim()) {
            const legacyGlobal = getSTContext()?.extensionSettings?.[LEGACY_SIGEA_SETTINGS_KEY]?.global;
            if (legacyGlobal?.apiConfig?.apiKey) {
                g.apiConfig = { ...DEFAULT_API_CONFIG, ...cloneDeep(legacyGlobal.apiConfig) };
            }
            if (!g.fastChannelApiConfig?.apiKey && legacyGlobal?.fastChannelApiConfig?.apiKey) {
                g.fastChannelApiConfig = { ...DEFAULT_FAST_CHANNEL_API_CONFIG, ...cloneDeep(legacyGlobal.fastChannelApiConfig) };
            }
            if ((!Array.isArray(g.apiPresets) || g.apiPresets.length === 0) && Array.isArray(legacyGlobal?.apiPresets) && legacyGlobal.apiPresets.length > 0) {
                g.apiPresets = cloneDeep(legacyGlobal.apiPresets);
            }
        }
    }

    if (!Array.isArray(g.apiPresets)) g.apiPresets = [];
    if (!Array.isArray(g.purifierPresets)) g.purifierPresets = [];
    if (!Array.isArray(g.exclusionTags)) g.exclusionTags = [...DEFAULT_EXCLUSION_TAGS];
    if (!Array.isArray(g.randomPersonaPool)) g.randomPersonaPool = [];
    if (!Array.isArray(g.squadPersonaIds)) g.squadPersonaIds = [];
    if (g.squadPersonaIds.length > 3) g.squadPersonaIds = g.squadPersonaIds.slice(0, 3);
    if (!Array.isArray(g.favoritePersonaIds)) g.favoritePersonaIds = [];
    if (!Array.isArray(g.recentPersonaIds)) g.recentPersonaIds = [];
    if (!Array.isArray(g.importedPersonas)) g.importedPersonas = [];
    if (!Array.isArray(g.customPersonas)) g.customPersonas = [];
    if (!Array.isArray(g.gachaInventory)) g.gachaInventory = [];

    if (!['solo', 'squad', 'follow_scene', 'random_pool'].includes(g.commentSeatMode)) {
        g.commentSeatMode = 'solo';
    }
    if (!['subtext', 'pure', 'lilith_full'].includes(g.bubbleStyleMode)) {
        g.bubbleStyleMode = 'subtext';
    }
    g.bubbleAvatarSize = normalizeBubbleAvatarSize(g.bubbleAvatarSize, 36);
    g.bubbleAvatarAutoScale = Boolean(g.bubbleAvatarAutoScale);
    g.bubbleAvatarSide = normalizeBubbleAvatarSide(g.bubbleAvatarSide, 'left');
    if (!BUBBLE_LAYOUT_IDS.has(g.bubbleLayout)) {
        g.bubbleLayout = 'layout_05';
    }
    if (!['auto', 'minimal', 'low', 'medium', 'high', 'xhigh', 'none'].includes(String(g.reasoningEffort || '').toLowerCase())) {
        g.reasoningEffort = 'medium';
    } else {
        g.reasoningEffort = String(g.reasoningEffort).toLowerCase();
    }
    if (!['auto', 'lilith_orig', 'narrative'].includes(g.toolboxStyleMode)) {
        g.toolboxStyleMode = 'auto';
    }
    g.feedAcuSummaryToAi = g.feedAcuSummaryToAi !== false;
    g.entityAiIncrementalMerge = Boolean(g.entityAiIncrementalMerge);
    g.entityAllowMainQuestTags = Boolean(g.entityAllowMainQuestTags);
    g.dashboardStyle = normalizeDashboardStyle(g.dashboardStyle);

    // v4.0.0 ~ v4.3.0 Fast Channel, Void Core Dock, B2-A/B2-B Busy Effects, Thought Fold, Option Styles, Cortex Piggyback & Bubble Controls
    g.enableProseColorizer = g.enableProseColorizer !== false;
    g.enableActionChoices = g.enableActionChoices !== false;
    g.enableThoughtFold = Boolean(g.enableThoughtFold);
    if (!['style_1', 'style_2', 'style_3', 'style_4'].includes(g.optionCardStyle)) {
        g.optionCardStyle = 'style_2';
    }
    if (!['b2_bar_reflect', 'b2_brain_reflect'].includes(g.voidCoreBusyEffect)) {
        g.voidCoreBusyEffect = 'b2_bar_reflect';
    }
    g.forceOverrideLegacyRenderer = Boolean(g.forceOverrideLegacyRenderer);
    if (!['api_with_prepass', 'api_only', 'local_only'].includes(g.colorizerMode)) {
        g.colorizerMode = 'api_with_prepass';
    }
    g.colorizerLocalPrepass = g.colorizerLocalPrepass !== false;
    if (!g.fastChannelApiConfig || typeof g.fastChannelApiConfig !== 'object') {
        g.fastChannelApiConfig = { ...DEFAULT_FAST_CHANNEL_API_CONFIG };
    } else {
        const mergedFc = { ...DEFAULT_FAST_CHANNEL_API_CONFIG, ...g.fastChannelApiConfig };
        mergedFc.apiType = mergedFc.apiType === 'native' ? 'native' : 'openai';
        mergedFc.baseUrl = String(mergedFc.baseUrl || '').trim();
        mergedFc.apiKey = String(mergedFc.apiKey || '').trim();
        mergedFc.model = String(mergedFc.model || '').trim();
        const t = Number(mergedFc.temperature);
        mergedFc.temperature = Number.isFinite(t) ? Math.max(0, Math.min(2, t)) : 0.25;
        g.fastChannelApiConfig = mergedFc;
    }
    if (g.fastChannelApiMode !== 'dedicated' && g.fastChannelApiMode !== 'preset') {
        g.fastChannelApiMode = g.fastChannelApiConfig.apiKey ? 'dedicated' : 'preset';
    }
    g.fastChannelPresetName = typeof g.fastChannelPresetName === 'string' ? g.fastChannelPresetName : '';
    if (!['none', 'minimal', 'low', 'medium', 'high', 'xhigh'].includes(String(g.fastChannelReasoningEffort || '').toLowerCase())) {
        g.fastChannelReasoningEffort = 'low';
    } else {
        g.fastChannelReasoningEffort = String(g.fastChannelReasoningEffort).toLowerCase();
    }
    g.fastChannelMaxTokens = Math.max(4096, Math.min(65536, parseInt(g.fastChannelMaxTokens, 10) || 63999));
    g.fastChannelExtraPrompt = typeof g.fastChannelExtraPrompt === 'string' ? g.fastChannelExtraPrompt : '';
    if (Array.isArray(g.optionSlots) && g.optionSlots.length > 20) {
        g.optionSlots = g.optionSlots.slice(0, 20);
    }
    g.optionDockLayout = g.optionDockLayout === 'horizontal' ? 'horizontal' : 'vertical';
    g.optionDockSendMode = g.optionDockSendMode === 'send' ? 'send' : 'fill';
    g.showVoidCoreDock = g.showVoidCoreDock !== false;
    g.enableTopStatusPopup = g.enableTopStatusPopup !== false;
    g.optionDockCollapsed = Boolean(g.optionDockCollapsed);
    g.voidCoreCollapsed = Boolean(g.voidCoreCollapsed);
    if (!['choices', 'colorizer', 'database', 'desire'].includes(g.voidCoreActiveTab)) {
        g.voidCoreActiveTab = 'choices';
    }
    g.voidCoreShowDbTabWhenEmpty = Boolean(g.voidCoreShowDbTabWhenEmpty);
    g.autoRetryOnRefusal = Boolean(g.autoRetryOnRefusal);
    g.enableApiErrorFuse = g.enableApiErrorFuse !== false;
    g.applyTheaterToLilith = Boolean(g.applyTheaterToLilith);
    // Always start with theater bar collapsed on page boot/refresh so #lilith-chat-history preserves full height
    g.theaterExpanded = false;
    g.panelChatScope = g.panelChatScope === 'chat' ? 'chat' : 'persona';
    g.cortexPiggybackOnComment = g.cortexPiggybackOnComment !== false;
    g.cortexApiPresetName = typeof g.cortexApiPresetName === 'string' ? g.cortexApiPresetName : '';
    if (!['bucket_auto', 'clear_rebuild', 'clear_only'].includes(g.cortexSwitchStrategy)) {
        g.cortexSwitchStrategy = 'bucket_auto';
    }
    g.cortexAutoRefillEnabled = Boolean(g.cortexAutoRefillEnabled);
    g.cortexBubbleCooldownSec = Math.max(30, Math.min(600, parseInt(g.cortexBubbleCooldownSec, 10) || 180));
    g.enableOrbStare = Boolean(g.enableOrbStare);
    g.enableIdleReminder = Boolean(g.enableIdleReminder);
    g.dynamicPoolInterval = Math.max(5, Math.min(60, parseInt(g.dynamicPoolInterval, 10) || 20));
    g.dynamicPoolCount = Math.max(1, Math.min(50, parseInt(g.dynamicPoolCount, 10) || 6));
    {
        const rawChance = Number(g.dynamicPoolTriggerChance);
        g.dynamicPoolTriggerChance = Number.isFinite(rawChance) ? Math.max(1, Math.min(100, Math.round(rawChance))) : 40;
    }
    if (!Array.isArray(g.regexPresets)) g.regexPresets = [];
    g.customCompanionRuleEnabled = g.customCompanionRuleEnabled !== false;
    g.customCompanionRuleText = typeof g.customCompanionRuleText === 'string' ? g.customCompanionRuleText : '';
    g.bubbleDismissOnClickSelf = g.bubbleDismissOnClickSelf !== false;
    g.bubbleDismissOnClickOutside = Boolean(g.bubbleDismissOnClickOutside);
    {
        const rawSec = g.bubbleAutoDismissSeconds;
        const parsedSec = (rawSec === '' || rawSec === null || rawSec === undefined) ? 8 : Number(rawSec);
        g.bubbleAutoDismissSeconds = Number.isFinite(parsedSec) ? Math.max(0, Math.min(120, Math.round(parsedSec))) : 8;
    }
    if (!g.colorizerPrefs || typeof g.colorizerPrefs !== 'object') {
        g.colorizerPrefs = { renderMode: 'stroke', syncBubbleColor: true, overrides: {} };
    } else {
        if (!['stroke', 'solid', 'gradient'].includes(g.colorizerPrefs.renderMode)) {
            g.colorizerPrefs.renderMode = 'stroke';
        }
        g.colorizerPrefs.syncBubbleColor = g.colorizerPrefs.syncBubbleColor !== false;
        if (!g.colorizerPrefs.overrides || typeof g.colorizerPrefs.overrides !== 'object') {
            g.colorizerPrefs.overrides = {};
        }
    }
    // v1.2.0 Universal Cross-Platform & Dual-Layer Plugin Profile fields
    g.activePluginProfile = typeof g.activePluginProfile === 'string' && g.activePluginProfile.trim()
        ? g.activePluginProfile.trim()
        : 'universal_default';
    g.profileBootstrapped = Boolean(g.profileBootstrapped);
    g.enableSigeaBuiltinPack = g.enableSigeaBuiltinPack !== false;
    if (!['auto', 'kunlun_content_hidden'].includes(g.containerCompatMode)) {
        g.containerCompatMode = 'auto';
    }
    if (!['standard', 'kunlun_handshake'].includes(g.subApiProtocol)) {
        g.subApiProtocol = g.kunlunJailbreakEnabled === false ? 'standard' : 'kunlun_handshake';
    }
    g.useTavernMainConnection = Boolean(g.useTavernMainConnection);
    if (!Array.isArray(g.savedPluginProfiles)) g.savedPluginProfiles = [];

    if (typeof desireStateNormalizer === 'function') {
        g.desireEngine = desireStateNormalizer(g.desireEngine);
    } else if (!g.desireEngine || typeof g.desireEngine !== 'object') {
        g.desireEngine = {
            boundWorldbookName: '',
            apiMode: 'none',
            uidStates: {},
            enabledSystems: {},
            contrastAxes: {},
            roleGuardrails: {},
            microQueue: {},
            uiState: {},
        };
    }
    g.schemaVersion = SCHEMA_VERSION;

    const currentP = g.activePersona || DEFAULT_GLOBAL_STATE.activePersona;
    const pData = getPersonaDataRecord(currentP);

    // Rebuild live userState object in place
    for (const k of Object.keys(userState)) {
        delete userState[k];
    }

    Object.assign(userState, pData);
    delete userState.chatHistory;
    delete userState.chatHistoryByChat;
    Object.assign(userState, g);

    // Sync live chat history array honoring panelChatScope ('persona' vs 'chat')
    syncPanelChatHistoryForCurrentScope();

    if (typeof userState.favorability !== 'number' || Number.isNaN(userState.favorability)) userState.favorability = 20;
    if (typeof userState.sanity !== 'number' || Number.isNaN(userState.sanity)) userState.sanity = 80;
    if (typeof userState.fatePoints !== 'number' || Number.isNaN(userState.fatePoints)) userState.fatePoints = 1000;

    return userState;
}

export function getCurrentStorageChatKey() {
    const ctx = getSTContext();
    const raw = ctx?.chatId || ctx?.chat_id || ctx?.characterId;
    const key = String(raw !== undefined && raw !== null ? raw : 'default').trim();
    return key || 'default';
}

export function syncPanelChatHistoryForCurrentScope() {
    const settings = getExtensionSettings();
    const currentP = userState.activePersona || settings.global?.activePersona || DEFAULT_GLOBAL_STATE.activePersona;
    const pData = getPersonaDataRecord(currentP);
    const scope = userState.panelChatScope === 'chat' ? 'chat' : 'persona';
    panelChatHistory.length = 0;
    if (scope === 'chat') {
        const ck = getCurrentStorageChatKey();
        const byChat = pData.chatHistoryByChat && typeof pData.chatHistoryByChat === 'object' ? pData.chatHistoryByChat : {};
        const arr = Array.isArray(byChat[ck]) ? byChat[ck] : [];
        panelChatHistory.push(...arr);
    } else if (Array.isArray(pData.chatHistory)) {
        panelChatHistory.push(...pData.chatHistory);
    }
    return panelChatHistory;
}

const CHAT_ISOLATED_DE_KEYS = new Set([
    'dossiers',
    'activeCharName',
    'pinnedOuterOutfit',
    'pinnedAccessories',
    'persistentItems',
    'paradoxSim',
    'microQueue',
    'pinnedFetishes',
    'chatHypnoState',
    'chatCrestState',
]);

export function saveState(updateUICallback) {
    const settings = getExtensionSettings();
    if (!settings.global) settings.global = cloneDeep(DEFAULT_GLOBAL_STATE);
    if (!settings.personaData) settings.personaData = {};

    const currentP = userState.activePersona || settings.global.activePersona || DEFAULT_GLOBAL_STATE.activePersona;
    if (!settings.personaData[currentP]) {
        settings.personaData[currentP] = cloneDeep(DEFAULT_PERSONA_STATE);
    }

    for (const key of Object.keys(userState)) {
        if (key === 'chatHistory' || key === 'chatHistoryByChat' || key === 'userName') continue;
        if (GLOBAL_KEYS.has(key)) {
            if (key === 'desireEngine' && userState.desireEngine && typeof userState.desireEngine === 'object') {
                const persistedDe = {};
                for (const [dk, dv] of Object.entries(userState.desireEngine)) {
                    if (CHAT_ISOLATED_DE_KEYS.has(dk)) continue;
                    persistedDe[dk] = dv;
                }
                settings.global.desireEngine = persistedDe;
            } else {
                settings.global[key] = userState[key];
            }
        } else {
            settings.personaData[currentP][key] = userState[key];
        }
    }

    saveExtensionSettings();
    if (typeof updateUICallback === 'function') {
        updateUICallback();
    }
}

export function saveChat() {
    const settings = getExtensionSettings();
    const currentP = userState.activePersona || settings.global?.activePersona || DEFAULT_GLOBAL_STATE.activePersona;

    if (panelChatHistory.length > 100) {
        panelChatHistory.splice(0, panelChatHistory.length - 100);
    }

    const pData = getPersonaDataRecord(currentP);
    if (userState.panelChatScope === 'chat') {
        const ck = getCurrentStorageChatKey();
        if (!pData.chatHistoryByChat || typeof pData.chatHistoryByChat !== 'object') {
            pData.chatHistoryByChat = {};
        }
        pData.chatHistoryByChat[ck] = [...panelChatHistory];
        // Prune oldest chat buckets beyond 20 to keep extensionSettings compact
        const keys = Object.keys(pData.chatHistoryByChat);
        if (keys.length > 20) {
            const ranked = keys.map(k => {
                const list = pData.chatHistoryByChat[k];
                const lastTs = Array.isArray(list) && list.length > 0 ? (Number(list[list.length - 1]?.ts) || 0) : 0;
                return { k, lastTs };
            }).sort((a, b) => b.lastTs - a.lastTs);
            for (const drop of ranked.slice(20)) {
                if (drop.k !== ck) delete pData.chatHistoryByChat[drop.k];
            }
        }
    } else {
        pData.chatHistory = [...panelChatHistory];
    }
    saveExtensionSettings();
}

export function switchPersonaState(newPersonaId) {
    if (!newPersonaId) return;
    const settings = getExtensionSettings();
    saveState();
    saveChat();

    if (!settings.global) settings.global = cloneDeep(DEFAULT_GLOBAL_STATE);
    settings.global.activePersona = newPersonaId;
    validateState();
    saveExtensionSettings();
}

export function updateFavor(delta, updateUICallback, personaId = null) {
    const n = parseInt(delta, 10) || 0;
    if (!n) return 0;
    if (personaId && personaId !== userState.activePersona) {
        const rec = getPersonaDataRecord(personaId);
        rec.favorability = Math.max(0, Math.min(100, (Number(rec.favorability) || 20) + n));
        saveExtensionSettings();
        return n;
    }
    userState.favorability = Math.max(0, Math.min(100, (Number(userState.favorability) || 20) + n));
    saveState(updateUICallback);
    return n;
}

export function updateSanity(delta, updateUICallback, personaId = null) {
    const n = parseInt(delta, 10) || 0;
    if (!n) return 0;
    if (personaId && personaId !== userState.activePersona) {
        const rec = getPersonaDataRecord(personaId);
        rec.sanity = Math.max(0, Math.min(100, (Number(rec.sanity) || 80) + n));
        saveExtensionSettings();
        return n;
    }
    userState.sanity = Math.max(0, Math.min(100, (Number(userState.sanity) || 80) + n));
    saveState(updateUICallback);
    return n;
}

// --- Dual-Slot Theater State & Cognitive Filter Helpers ---

export function getChatTheaterState() {
    const ctx = getSTContext();
    const meta = ctx?.chatMetadata?.[THEATER_META_KEY];
    if (meta && typeof meta === 'object' && typeof meta.worldState === 'string') {
        return {
            worldState: meta.worldState,
            hasChatOverride: true,
            updatedAt: meta.updatedAt || 0,
        };
    }
    return {
        worldState: String(userState.globalTheaterState || ''),
        hasChatOverride: false,
        updatedAt: 0,
    };
}

export function setChatTheaterState(worldStateText) {
    const text = String(worldStateText || '');
    const ctx = getSTContext();
    if (ctx) {
        if (!ctx.chatMetadata || typeof ctx.chatMetadata !== 'object') {
            ctx.chatMetadata = {};
        }
        ctx.chatMetadata[THEATER_META_KEY] = {
            worldState: text,
            updatedAt: Date.now(),
        };
        saveChatMetadataSafe();
    } else {
        userState.globalTheaterState = text;
        saveState();
    }
    return text;
}

export function setGlobalTheaterDefault(worldStateText) {
    userState.globalTheaterState = String(worldStateText || '');
    saveState();
}

export function getEffectiveTheaterContext(personaId = null) {
    const chatState = getChatTheaterState();
    const scope = userState.perspectiveScope === 'persona' ? 'persona' : 'global';
    let perspectiveFilter = '';
    if (scope === 'persona') {
        const rec = personaId && personaId !== userState.activePersona
            ? getPersonaDataRecord(personaId)
            : userState;
        perspectiveFilter = String(rec?.perspectiveNote || '').trim();
        if (!perspectiveFilter) {
            perspectiveFilter = String(userState.globalPerspectiveFilter || '').trim();
        }
    } else {
        perspectiveFilter = String(userState.globalPerspectiveFilter || '').trim();
    }

    return {
        worldState: String(chatState.worldState || '').trim(),
        hasChatOverride: chatState.hasChatOverride,
        perspectiveFilter,
        perspectiveScope: scope,
    };
}

export function setPerspectiveFilter(text, scopeOverride = null) {
    const scope = scopeOverride || userState.perspectiveScope || 'global';
    const val = String(text || '');
    if (scope === 'persona') {
        userState.perspectiveNote = val;
    } else {
        userState.globalPerspectiveFilter = val;
    }
    saveState();
}

export function recordRecentPersona(personaId) {
    if (!personaId) return;
    const list = Array.isArray(userState.recentPersonaIds) ? userState.recentPersonaIds : [];
    const next = [personaId, ...list.filter(id => id !== personaId)].slice(0, 12);
    userState.recentPersonaIds = next;
    saveState();
}

// ==================== v1.2.0 Full Plugin Profiles (Layer 2 Preset System) ====================

const PROFILE_EXCLUDE_KEYS = new Set([
    'apiConfig',
    'fastChannelApiConfig',
    'apiPresets',
    'savedPluginProfiles',
    'profileBootstrapped',
    'activePluginProfile',
    'fatePoints',
    'gachaInventory',
    'importedPersonas',
    'customPersonas',
    'desireEngine',
    'chatHistory',
    'userName',
    '_legacyApiMigrated',
]);

export function getAllPluginProfiles() {
    const customs = Array.isArray(userState.savedPluginProfiles) ? userState.savedPluginProfiles : [];
    return [...BUILTIN_PLUGIN_PROFILES, ...customs];
}

export function applyPluginProfile(profileId, { preserveApiSecrets = true, applyDesireReset = true } = {}) {
    const all = getAllPluginProfiles();
    const target = all.find(p => p && p.id === profileId);
    if (!target) {
        return { ok: false, error: `未找到全体预设 ${profileId}` };
    }

    const savedApiConfig = preserveApiSecrets ? cloneDeep(userState.apiConfig || DEFAULT_API_CONFIG) : null;
    const savedFcApiConfig = preserveApiSecrets ? cloneDeep(userState.fastChannelApiConfig || DEFAULT_FAST_CHANNEL_API_CONFIG) : null;
    const savedApiPresets = preserveApiSecrets ? cloneDeep(userState.apiPresets || []) : null;
    const savedDedApi = (preserveApiSecrets && userState.desireEngine?.dedicatedApi)
        ? cloneDeep(userState.desireEngine.dedicatedApi)
        : null;

    const patch = target.patch && typeof target.patch === 'object' ? target.patch : {};
    const targetPersona = patch.activePersona || null;

    for (const [k, v] of Object.entries(patch)) {
        if (preserveApiSecrets && (k === 'apiConfig' || k === 'fastChannelApiConfig' || k === 'apiPresets')) continue;
        if (k === 'activePersona') continue;
        userState[k] = typeof v === 'object' && v !== null ? cloneDeep(v) : v;
    }

    // Reset favorites initialization flag when toggling Sigea pack so defaults adapt cleanly if user hasn't customized
    if (patch.enableSigeaBuiltinPack === false && Array.isArray(userState.favoritePersonaIds)) {
        userState.favoritePersonaIds = userState.favoritePersonaIds.filter(id => !String(id).startsWith('sigea_'));
    }

    userState.activePluginProfile = target.id;
    userState.profileBootstrapped = true;

    if (preserveApiSecrets) {
        if (savedApiConfig) userState.apiConfig = savedApiConfig;
        if (savedFcApiConfig) userState.fastChannelApiConfig = savedFcApiConfig;
        if (savedApiPresets) userState.apiPresets = savedApiPresets;
    }

    saveState();

    if (targetPersona && targetPersona !== userState.activePersona) {
        switchPersonaState(targetPersona);
    } else {
        validateState();
    }

    if (userState.desireEngine && typeof userState.desireEngine === 'object') {
        if (target.desirePresetId && applyDesireReset && typeof desirePresetApplier === 'function') {
            desirePresetApplier(target.desirePresetId);
        } else if (target.desireSnapshot && typeof desirePresetApplier === 'function') {
            desirePresetApplier(target.desireSnapshot);
        }
        if (target.desireApiMode) {
            userState.desireEngine.apiMode = target.desireApiMode;
        }
        if (savedDedApi) {
            userState.desireEngine.dedicatedApi = savedDedApi;
        }
    }

    saveState();
    return { ok: true, profileId: target.id, name: target.name };
}

/**
 * One-time startup profile bootstrap:
 * - Migrated legacy sigea_world users or existing Sigea/Kunlun saves keep their exact settings untouched (operator_sigea_kunlun).
 * - Brand-new installations on standard SillyTavern / Luker default cleanly to universal_default.
 */
export function bootstrapInitialPluginProfile() {
    const settings = getExtensionSettings();
    if (userState.profileBootstrapped === true) {
        return { bootstrapped: false, profileId: userState.activePluginProfile };
    }
    const isLegacyMigrated = Boolean(settings._migratedFromLegacySigea);
    const hasExistingSigeaSignals = Boolean(
        isLegacyMigrated ||
        String(userState.activePersona || '').startsWith('sigea_') ||
        String(userState.apiConfig?.apiKey || '').trim() ||
        (Array.isArray(userState.apiPresets) && userState.apiPresets.length > 0)
    );
    if (hasExistingSigeaSignals) {
        userState.activePluginProfile = 'operator_sigea_kunlun';
        userState.profileBootstrapped = true;
        saveState();
        return { bootstrapped: true, profileId: 'operator_sigea_kunlun', preservedLegacy: true };
    }
    applyPluginProfile('universal_default', { preserveApiSecrets: true, applyDesireReset: true });
    return { bootstrapped: true, profileId: 'universal_default', preservedLegacy: false };
}

export function saveCustomPluginProfile(rawName) {
    const name = String(rawName || '').replace(/[\uFF01\u0021]/g, '').trim();
    if (!name) return { ok: false, error: '请输入全体预设名称' };

    const patch = {};
    for (const key of GLOBAL_KEYS) {
        if (PROFILE_EXCLUDE_KEYS.has(key)) continue;
        if (userState[key] !== undefined) {
            patch[key] = typeof userState[key] === 'object' && userState[key] !== null
                ? cloneDeep(userState[key])
                : userState[key];
        }
    }
    const de = userState.desireEngine || {};
    const desireSnapshot = {
        uidStates: cloneDeep(de.uidStates || {}),
        enabledSystems: cloneDeep(de.enabledSystems || {}),
        paradoxSim: cloneDeep(de.paradoxSim || {}),
        contrastAxes: cloneDeep(de.contrastAxes || {}),
        flirt643State: cloneDeep(de.flirt643State || {}),
        corruptionState: cloneDeep(de.corruptionState || {}),
        persistentItems: cloneDeep(de.persistentItems || []),
        targetScope: de.targetScope || 'all',
        promptAnchorMode: de.promptAnchorMode || 'chat_tail',
    };

    const id = `custom_profile_${Date.now().toString(36)}`;
    const record = {
        id,
        name,
        builtin: false,
        desc: `保存于 ${new Date().toLocaleDateString()}`,
        desireApiMode: de.apiMode || 'fast_channel',
        patch,
        desireSnapshot,
        savedAt: Date.now(),
    };
    const list = Array.isArray(userState.savedPluginProfiles) ? [...userState.savedPluginProfiles] : [];
    const existingIdx = list.findIndex(p => p && p.name === name);
    if (existingIdx >= 0) {
        record.id = list[existingIdx].id;
        list[existingIdx] = record;
    } else {
        list.push(record);
    }
    userState.savedPluginProfiles = list.slice(-24);
    userState.activePluginProfile = record.id;
    saveState();
    return { ok: true, profile: record };
}

export function deleteCustomPluginProfile(profileId) {
    if (!profileId || BUILTIN_PLUGIN_PROFILES.some(p => p.id === profileId)) {
        return { ok: false, error: '内置全体预设不可删除' };
    }
    const list = Array.isArray(userState.savedPluginProfiles) ? userState.savedPluginProfiles : [];
    const next = list.filter(p => p && p.id !== profileId);
    if (next.length === list.length) return { ok: false, error: '未找到指定预设' };
    userState.savedPluginProfiles = next;
    if (userState.activePluginProfile === profileId) {
        userState.activePluginProfile = 'universal_default';
    }
    saveState();
    return { ok: true };
}

export function exportPluginProfileJson(profileId = '') {
    const id = profileId || userState.activePluginProfile || 'universal_default';
    const found = getAllPluginProfiles().find(p => p && p.id === id);
    if (found) {
        return JSON.stringify({
            schema: 'vanessa_desire_plugin_profile_v1',
            name: found.name,
            desc: found.desc || '',
            desireApiMode: found.desireApiMode || userState.desireEngine?.apiMode || 'fast_channel',
            patch: found.patch || {},
            desireSnapshot: found.desireSnapshot || null,
        }, null, 2);
    }
    const tmp = saveCustomPluginProfile('导出快照');
    return JSON.stringify(tmp.profile || {}, null, 2);
}

export function importPluginProfileJson(jsonStr, { applyImmediately = true } = {}) {
    try {
        const parsed = JSON.parse(String(jsonStr || '').trim());
        if (!parsed || typeof parsed !== 'object' || !parsed.patch || typeof parsed.patch !== 'object') {
            return { ok: false, error: '预设 JSON 格式无效，缺少 patch 字段' };
        }
        const safePatch = {};
        for (const [k, v] of Object.entries(parsed.patch)) {
            if (!GLOBAL_KEYS.has(k) || PROFILE_EXCLUDE_KEYS.has(k)) continue;
            safePatch[k] = v;
        }
        const name = String(parsed.name || `导入预设 ${new Date().toLocaleDateString()}`).replace(/[\uFF01\u0021]/g, '').trim();
        const record = {
            id: `imported_profile_${Date.now().toString(36)}`,
            name,
            builtin: false,
            desc: String(parsed.desc || '由 JSON 导入的全体预设').replace(/[\uFF01\u0021]/g, '').trim(),
            desireApiMode: parsed.desireApiMode || 'fast_channel',
            patch: safePatch,
            desireSnapshot: parsed.desireSnapshot && typeof parsed.desireSnapshot === 'object' ? parsed.desireSnapshot : null,
            savedAt: Date.now(),
        };
        const list = Array.isArray(userState.savedPluginProfiles) ? [...userState.savedPluginProfiles] : [];
        list.push(record);
        userState.savedPluginProfiles = list.slice(-24);
        saveState();
        if (applyImmediately) {
            applyPluginProfile(record.id, { preserveApiSecrets: true, applyDesireReset: false });
        }
        return { ok: true, profile: record };
    } catch (err) {
        return { ok: false, error: `解析预设 JSON 失败：${err?.message || '格式错误'}` };
    }
}
