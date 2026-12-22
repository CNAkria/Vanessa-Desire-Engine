// modules/config.js — Vanessa Desire Engine v1.1.0 core constants, defaults & isolated namespaces

import { V9_DEFAULT_ENABLED_UIDS, OUTLET_TREE } from './v10_registry_data.js';

export const EXTENSION_NAME = 'Vanessa-Desire-Engine';
export const DISPLAY_NAME = '🦋 梵妮莎的欲望引擎';
export const EXTENSION_VERSION = '1.1.0';
export const SCHEMA_VERSION = 1;

// Strict isolated storage, prompt, DOM & IndexedDB keys (zero collision with Sigea-world)
export const SETTINGS_KEY = 'vanessa_desire_engine';
export const CHAT_META_KEY = 'vanessa_desire_state';
export const WARDROBE_DB_NAME = 'vanessa_desire_wardrobe_db';
export const WARDROBE_STORE_NAME = 'wardrobe_outfits';

export const PROMPT_KEYS = Object.freeze({
    CTRL: 'vde_ctrl_prompt',
    DIRECTOR: 'vde_director_prompt',
    WARDROBE: 'vde_wardrobe_prompt',
});

export const INIT_GUARD_KEY = '__VANESSA_DESIRE_ENGINE_INITIALIZED__';
export const GLOBAL_HANDLE_KEY = 'VanessaDesireEngine';

export const V10_WORLDBOOK_CANDIDATES = [
    'NSFW世界书_终极五骨架重构版_v10',
    '色情指导世界书_通用全量版_v10',
];

export const RUNTIME_MODE_META = Object.freeze({
    worldbook: {
        id: 'worldbook',
        label: '纯世界书',
        desc: '零额外 API 请求，直接同步 V10 世界书开关或注入精简兜底指令',
    },
    api_director: {
        id: 'api_director',
        label: 'API导演',
        desc: '副 API 战前节奏判定与战后零污染状态栏增量提取',
    },
    vanessa: {
        id: 'vanessa',
        label: '梵妮莎联动',
        desc: '开启副 API 导演能力并激活帷幕外欢愉女神戏外共谋与楼层低语',
    },
});

export const QUICK_MODULES_META = [
    { id: 'statusbar', icon: '📊', label: '档案', title: '欲望档案与多面状态栏' },
    { id: 'micro', icon: '🎛', label: '微操', title: '床笫与修罗场实时微操台' },
    { id: 'wardrobe', icon: '👗', label: '衣柜', title: '独立穿搭与内衣衣柜' },
    { id: 'terminal', icon: '🎲', label: '道具', title: 'X15 暗网道具与体位灵感终端' },
    { id: 'curtain', icon: '👁', label: '帷幕', title: '梵妮莎帷幕低语与平行世界侧窗' },
];

export const MAIN_TABS_META = [
    { id: 'tab1', code: '①', label: '主体引导' },
    { id: 'tab2', code: '②', label: '风格与镜头' },
    { id: 'tab3', code: '③', label: '系统与词库' },
    { id: 'tab4', code: '④', label: '深渊封印' },
];

export const RED_LOCK_UIDS = Object.freeze([4948, 4074, 4951]);

export const VANESSA_ICON_DATA_URI =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
            '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#2b1236"/><stop offset="100%" stop-color="#0f111a"/>' +
            '</linearGradient></defs>' +
            '<rect width="64" height="64" rx="16" fill="url(#g)" stroke="#d946ef" stroke-width="2"/>' +
            '<path d="M32 32 C22 14, 8 18, 12 31 C15 39, 25 36, 32 34 C39 36, 49 39, 52 31 C56 18, 42 14, 32 32 Z" fill="#d946ef" fill-opacity="0.82"/>' +
            '<path d="M32 34 C24 38, 14 48, 22 52 C27 54, 31 44, 32 38 C33 44, 37 54, 42 52 C50 48, 40 38, 32 34 Z" fill="#a855f7" fill-opacity="0.72"/>' +
            '<circle cx="32" cy="24" r="2.6" fill="#f5d0fe"/>' +
        '</svg>'
    );

export const DEFAULT_API_CONFIG = {
    mode: 'st_quiet', // 'st_quiet' | 'openai'
    baseUrl: '',
    apiKey: '',
    model: '',
    temperature: 0.4,
    maxTokens: 2048,
};

export function createV9BaselineUidStates() {
    const map = {};
    const onSet = new Set(V9_DEFAULT_ENABLED_UIDS);
    // Explicitly align Tab1..Tab4 and Outlet Tree defaults to V9 baseline
    const allExplicitFalse = [
        2, 3, 4074, 4110, 4489, 4507, 4679, 4881, 4882, 4883,
        4949, 4950, 4951, 4957, 4958, 4959, 4961,
        5382, 5383, 5384, 5385, 5386, 5387, 5388, 5389, 5390,
        9397, 9398, 9399, 9401, 9402, 9403,
        9404, 9405, 9406, 9407, 9408, 9409, 9410, 9411, 9412,
        9413, 9414, 9415, 9416, 9417, 9418, 9419, 9420, 9421,
        9422, 9423, 9424, 9425, 9426, 9427, 9428, 9429, 9430,
        9431, 9432, 9433, 9434, 9435, 9436, 9437, 9438,
    ];
    for (const u of allExplicitFalse) {
        map[u] = false;
    }
    for (const l1 of OUTLET_TREE) {
        map[l1.uid] = Boolean(l1.defaultEnabled);
        for (const l2 of l1.l2) {
            // Respect L2 own default while keeping red-lock / off-by-default items OFF
            if (l2.uid === 4948 || l2.uid === 4951) {
                map[l2.uid] = false;
            } else {
                map[l2.uid] = Boolean(l2.defaultEnabled);
            }
        }
    }
    // Red-lock paired mode & entry strictly OFF by default
    map[4074] = false;
    map[4948] = false;
    map[4951] = false;
    // Core V9 baseline always ON
    map[0] = true;
    map[9400] = true;
    // Keep non-redlock registry defaults in sync
    for (const u of onSet) {
        if (u !== 4948 && u !== 4074 && u !== 4951 && map[u] === undefined) {
            map[u] = true;
        }
    }
    return map;
}

export const DEFAULT_SYSTEM_PARAMS = {
    evilWoman: {
        goldDrainEnhance: false,
    },
    stealthSex: {
        track: 'adaptive', // 'adaptive' | 'blindspot' | 'commonsense' | 'timestop'
    },
    ntr: {
        branch: 'reversible', // 'reversible' (9435) | 'inevitable' (9436)
        tempo: 'smart_3tier', // 'smart_3tier' | 'lurk' | 'interlude' | 'push'
        targetRole: '',
        rivalRole: '',
    },
    ntl: {
        driver: 'adaptive', // 'adaptive' | 'hormone' | 'neglect'
        stageLock: 'natural', // 'natural' | 'stage1' | 'stage2' | 'stage3'
        cuckPresentBonus: false,
        targetRole: '',
    },
    peachDice: {
        probability: 25, // 10..100
        ceiling: 'tease_only', // 'tease_only' | 'allow_sex'
        enableTaskPool: true,
    },
    abyss: {
        sinophileWorship: false,
    },
};

export const DEFAULT_SETTINGS = {
    schemaVersion: SCHEMA_VERSION,
    enabled: true,
    showDesireDock: true,
    runtimeMode: 'worldbook', // 'worldbook' | 'api_director' | 'vanessa'
    boundWorldbookName: '', // '' = auto detect V10 book
    proseDualMode: false, // false = single mutex, true = up to 2 prose styles
    flirtDualMode: true,
    apiConfig: { ...DEFAULT_API_CONFIG },
    quickModuleIcons: {
        statusbar: true,
        micro: true,
        wardrobe: true,
        terminal: true,
        curtain: true,
    },
    uidStates: createV9BaselineUidStates(),
    contrastAxes: {}, // { ax_01: 0..3, ... }
    systemParams: JSON.parse(JSON.stringify(DEFAULT_SYSTEM_PARAMS)),
    vanessaWhisperProb: 65,
    parallelWorldInMain: false,
    syncCycleToPrompt: false,
    dockCollapsed: true,
    activeMainTab: 'tab1',
    activeQuickModule: '',
    activeSubRail: {
        tab1: 'gaze',
        tab2: 'prose',
        tab3: 'systems',
        tab4: 'futa',
    },
};

export function createDefaultCharacterDossier(name = '当前角色') {
    const bodyParts = [
        '唇舌口部', '脖颈耳廓', '胸部乳尖', '腰腹耻丘',
        '阴蒂敏感带', '小穴内壁', '宫颈深处', '臀部肉浪',
        '后庭括约肌', '大腿绝对领域', '小腿脚踝', '足弓脚趾',
    ];
    const partsMap = {};
    for (const part of bodyParts) {
        partsMap[part] = {
            level: 0,
            initial: '未开发，保持初见态敏感阈值',
            current: '尚未留下明显开发痕迹',
        };
    }
    return {
        name,
        surface: {
            title: '公开身份待记录',
            outfitImpression: '沿用当前着装印象',
            attitudeToUser: '保持表面礼貌与距离感',
            sanityDefense: 85,
        },
        inner: {
            corruptionStage: '阶段 0 · 理智防线完整',
            coreFetish: '尚未彻底显露',
            bodyMarks: '无淫纹或穿孔改造记录',
            leverage: '暂无被握把柄',
            secretDesire: '克制在表面之下',
        },
        purity: {
            virginity: '处女/未破身',
            firstTimeContext: '尚未发生',
            shameIndex: 80,
            openness: 15,
            orientation: '异性恋（默认）',
            sexCount: 0,
            partnerCount: 0,
            mainPartners: '',
            favoritePose: '暂无',
            frequentPlace: '暂无',
        },
        bodyParts: partsMap,
        cycle: {
            day: 8, // 1..28
            constitution: 'standard', // 'low' | 'standard' | 'high'
            pregnant: false,
            pregnantWeeks: 0,
            lastRate: 0,
            records: [],
        },
    };
}

export function createDefaultChatState() {
    return {
        roleTags: {}, // { [roleName]: 'normal' | 'focus' | 'block' }
        customRoles: [],
        characters: {}, // { [charName]: dossier }
        activeDossierChar: '',
        calendarEvents: [], // [{ id, dateLabel, place, partner, summary, status: 'done' | 'planned' }]
        unlockedAchievements: [], // [achId]
        customAchievements: [],
        parallelWorldLogs: [], // [{ id, ts, content, floorId }]
        vanessaChat: [], // [{ role: 'user' | 'assistant', text, chips, ts }]
        vanessaWhispers: {}, // { [floorId]: { text, ts } }
        lastTempoState: {
            tier: 'lurk', // 'lurk' | 'interlude' | 'push'
            guidance: '',
            updatedAt: 0,
        },
        lastPeachRoll: null,
        microState: {
            locked: false,
            sceneAction: '',
            direction: '',
            speed: '',
            depth: '',
            climax: '',
            attitude: '',
            venue: '',
            mirrorView: false,
            furnitureUse: false,
            aftercare: '',
            queuedItems: [],
            queuedPoses: [],
            customNote: '',
        },
        wardrobe: {
            lockInject: false,
            target: 'character', // 'character' | 'user'
            selectedChar: '',
            slots: {
                character: {
                    outer: '',
                    lingerie: '',
                    hosiery: '',
                    condition: '穿戴整齐完好',
                },
                user: {
                    outer: '',
                    lingerie: '',
                    hosiery: '',
                    condition: '穿戴整齐完好',
                },
            },
        },
    };
}

export function computeBaseUrl() {
    try {
        const url = new URL('..', import.meta.url).href;
        return url.endsWith('/') ? url : `${url}/`;
    } catch {
        return './';
    }
}

export const EXT_BASE_URL = computeBaseUrl();
