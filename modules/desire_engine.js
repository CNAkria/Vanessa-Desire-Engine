// modules/desire_engine.js — Vanessa Desire Engine v1.1.1 core state machine, 14 system suites,
// A5 fertility cycle, A6 12-hotzone/408-achievement tracker, micro queue, wardrobe pinning & 4-mode API routing

import { getSTContext, userState, saveState, registerDesireStateNormalizer } from './storage.js';
import {
    V9_DEFAULT_ENABLED_UIDS,
    TAB1_SUBJECT_SPEC,
    PROSE_STYLES,
    CONTRAST_AXES_GROUPS,
    SYSTEM_SUITES_14,
    OUTFIT_MODES_4,
    ABYSS_POOLS_4,
    PREGNANCY_CYCLE_CONSTANTS,
    V211_HOTZONES_12,
    HARVESTER_18DIM_SCHEMA,
} from './desire_data/v10_4_registry.js';
import { ACHIEVEMENTS_408 } from './desire_data/achievements_408_data.js';
import { PLAY_CARDS_481 } from './desire_data/play_cards_481_data.js';
import { X15_DARKWEB_ITEMS, SESE_GACHA_ITEMS_630 } from './desire_data/x15_and_gacha_data.js';
import {
    detectAndBindDesireWorldbook,
    batchSetUidsEnabled,
    pullEnabledStatesFromWorldbook,
    getDesireWorldbookStatus,
} from './desire_worldbook_bridge.js';
import {
    GOOGLE_SAFETY_FULL,
    GOOGLE_SAFETY_CORE4,
    extractAndStripModelOutput,
    parseOpenAiStreamOrJsonResponse,
} from './jailbreak.js';

const EXCL_STRIP_RE = /[\uFF01\u0021]/g;
const PROSE_UID_SET = new Set(PROSE_STYLES.map(p => Number(p.uid)));
const GAZE_UIDS = TAB1_SUBJECT_SPEC.gazeLens.map(g => Number(g.uid));
const AGENCY_ACTIVE_UIDS = [9406, 9397, 9402];
const AGENCY_RESERVED_UID = 9407;
const RED_LOCK_UID_SET = new Set([
    4074,
    4948,
    4951,
    ...(ABYSS_POOLS_4.find(p => p.redLock)?.uids || []),
]);

export const DESIRE_API_MODE_META = Object.freeze({
    none:         { label: '不用 API（默认 · +0请求）', short: '不用API' },
    fast_channel: { label: '与【选项·着色快通道】共用（搭顺风车 · +0额外请求）', short: '快通道顺风车' },
    companion:    { label: '与【莉莉丝伴生通道】共用', short: '伴生通道' },
    dedicated:    { label: '色情独立专属 1 路 API', short: '独立API' },
});

export const CONTRACEPTION_META = Object.freeze({
    none:       { id: 'none',       label: '无避孕措施', multKey: 'none' },
    condom:     { id: 'condom',     label: '避孕套',     multKey: 'condom' },
    pill:       { id: 'pill',       label: '短效避孕药', multKey: 'pill' },
    iud:        { id: 'iud',        label: '节育环',     multKey: 'iud' },
    withdrawal: { id: 'withdrawal', label: '体外射精',   multKey: 'withdrawal' },
});

export const TEMPO_TIER_META = Object.freeze({
    lurk:      { id: 'lurk',      label: '暗流潜伏', desc: '仅埋细节线索与眼神暗流，暂不急于挑破' },
    interlude: { id: 'interlude', label: '调味穿插', desc: '借短暂独处、讯息或擦碰升温拉扯，制造悬念' },
    push:      { id: 'push',      label: '强推进',   desc: '正面打破僵局并推进实质性越界互动' },
});

export const NTR_FIVE_STAGES = HARVESTER_18DIM_SCHEMA.fiveStageMindDefense;
export const NTR_TIMELINE_STAGES = HARVESTER_18DIM_SCHEMA.threeStageTimeline;

function stripExcl(str) {
    return String(str ?? '').replace(EXCL_STRIP_RE, '').trim();
}

export function createV9BaselineUidStates() {
    const map = {};
    for (const uid of V9_DEFAULT_ENABLED_UIDS) {
        map[String(uid)] = true;
    }
    return map;
}

export function createDefaultDossier(name = '当前角色') {
    const hotzones = {};
    for (const hz of V211_HOTZONES_12) {
        hotzones[hz.id] = {
            id: hz.id,
            label: hz.label,
            level: 0,
            initialNote: '初见敏感未开发',
            currentNote: '尚未深入触碰',
        };
    }
    return {
        name: stripExcl(name) || '当前角色',
        evilWoman: {
            playerLv: 1,
            playerHp: 100,
            playerMp: 100,
            drainedCount: 0,
            opponentFavor: 30,
            pressureState: '势均力敌',
        },
        stealthCuckold: {
            surfacePersona: '端庄克制',
            hiddenDepravity: 15,
            behindNote: '暂无幕后异常动向',
            dualFilterMode: '台面克制 / 幕后暗流',
        },
        ntr: {
            mindDefenseStage: 0, // 0..4 index into NTR_FIVE_STAGES
            timelineStage: 0,    // 0..2 index into NTR_TIMELINE_STAGES
            wavering: 12,        // 0..100
            silentTraces: [],    // 日常无声痕迹列表
        },
        ntl: {
            waveringStage: 0,    // 0..2 三阶动摇度
            boundaryStep: 1,     // 1..5 温水越界阶梯
            cuckAwarenessGap: '毫不知情',
        },
        cycle: {
            day: 14,             // 1..28
            protection: 'none',  // none | condom | pill | iud | pullout
            fertilityProfile: 'normal', // low | normal | high
            pregnant: false,
            pregnantWeeks: 0,
            lastCheckLog: '',
        },
        sexCurrency: {
            balance: 100,
            lastSettlement: '尚未产生性付结算',
        },
        surface: {
            identity: '日常身份待记录',
            attitude: '保持日常礼貌距离',
            mood: '平静',
            defense: 80,
        },
        inner: {
            secretDesire: '深层隐秘念头待观察',
            corruptStage: '清纯守礼',
            fetishBias: '待发掘',
        },
        purity: {
            firstTimeStatus: '未记录',
            intimateCount: 0,
            creampieCount: 0,
            orgasmCount: 0,
            partnerNote: '单一焦点',
        },
        hotzones,
    };
}

export function createDefaultDesireEngineState() {
    const enabledSystems = {};
    for (const id of Object.keys(SYSTEM_SUITES_14)) {
        enabledSystems[id] = false;
    }
    const contrastAxes = {};
    for (const grp of CONTRAST_AXES_GROUPS) {
        for (const ax of grp.axes) {
            contrastAxes[ax.id] = 0;
        }
    }
    return {
        boundWorldbookName: '',
        apiMode: 'none', // 'none' | 'fast_channel' | 'companion' | 'dedicated'
        dedicatedApi: {
            apiType: 'openai',
            baseUrl: '',
            apiKey: '',
            model: '',
            temperature: 0.35,
        },
        proseMixMode: 'single', // 'single' | 'dual'
        proseSelectionOrder: [],
        uidStates: createV9BaselineUidStates(),
        enabledSystems,
        ntrVariant: 'reversible', // 'reversible' | 'inevitable'
        contrastAxes,
        outfitMode: 'default_off',
        pinnedOuterOutfit: null,  // { uid, title, content, source }
        pinnedAccessories: [],    // max 3: [{ id, uid, title, content }]
        roleGuardrails: {},       // roleName -> 'normal' | 'focus' | 'block'
        customRoles: [],
        microQueue: {
            flow: '',
            speed: '',
            attitude: '',
            ejacSite: '',
            playCard: null,       // { uid, title, category, content }
            itemInject: null,     // { id, name, source, summary }
        },
        peachDiceChance: 15,
        lastPeachRoll: null,
        tempoState: {
            tier: 'lurk',
            guidance: '',
            updatedAt: 0,
        },
        activeCharName: '',
        dossiers: {},
        unlockedAchievements: {},
        achievementCounters: {
            energy_gained: 0,
            intimate_floors: 0,
            creampie_count: 0,
            play_cards_used: 0,
        },
        uiState: {
            drawerTab: 'status',
            masterTab: 'tab1',
            masterLeft: { tab1: 'gaze', tab2: 'prose', tab3: 'shelfA', tab4: 'outlet' },
            expandedCards: {},
            gachaPool: 'fate',
            gachaX15Cat: 'all',
            gachaSesePool: 'all',
            dualCardFlipped: false,
            showAchWall: false,
            achCategory: '全部',
            achSearch: '',
            playCategory: '全部',
            playSearch: '',
        },
    };
}

export function normalizeDesireEngineState(raw) {
    const def = createDefaultDesireEngineState();
    if (!raw || typeof raw !== 'object') return def;

    const merged = {
        ...def,
        ...raw,
        dedicatedApi: { ...def.dedicatedApi, ...(raw.dedicatedApi || {}) },
        uidStates: { ...(raw.uidStates && typeof raw.uidStates === 'object' ? raw.uidStates : def.uidStates) },
        enabledSystems: { ...def.enabledSystems, ...(raw.enabledSystems || {}) },
        contrastAxes: { ...def.contrastAxes, ...(raw.contrastAxes || {}) },
        roleGuardrails: { ...(raw.roleGuardrails || {}) },
        customRoles: Array.isArray(raw.customRoles) ? raw.customRoles.filter(Boolean) : [],
        pinnedAccessories: Array.isArray(raw.pinnedAccessories) ? raw.pinnedAccessories.slice(0, 3) : [],
        proseSelectionOrder: Array.isArray(raw.proseSelectionOrder) ? raw.proseSelectionOrder.map(Number).filter(Number.isFinite) : [],
        microQueue: { ...def.microQueue, ...(raw.microQueue || {}) },
        tempoState: { ...def.tempoState, ...(raw.tempoState || {}) },
        dossiers: raw.dossiers && typeof raw.dossiers === 'object' ? raw.dossiers : {},
        unlockedAchievements: raw.unlockedAchievements && typeof raw.unlockedAchievements === 'object' ? raw.unlockedAchievements : {},
        achievementCounters: { ...def.achievementCounters, ...(raw.achievementCounters || {}) },
        uiState: {
            ...def.uiState,
            ...(raw.uiState || {}),
            masterLeft: { ...def.uiState.masterLeft, ...(raw.uiState?.masterLeft || {}) },
            expandedCards: { ...(raw.uiState?.expandedCards || {}) },
        },
    };

    if (!DESIRE_API_MODE_META[merged.apiMode]) merged.apiMode = 'none';
    if (merged.proseMixMode !== 'dual') merged.proseMixMode = 'single';
    if (merged.ntrVariant !== 'inevitable') merged.ntrVariant = 'reversible';
    if (!['lurk', 'interlude', 'push'].includes(merged.tempoState.tier)) merged.tempoState.tier = 'lurk';
    merged.peachDiceChance = Math.max(0, Math.min(100, Number(merged.peachDiceChance ?? 15) || 0));

    return merged;
}

export function getDesireState() {
    if (!userState.desireEngine || typeof userState.desireEngine !== 'object') {
        userState.desireEngine = createDefaultDesireEngineState();
    }
    return userState.desireEngine;
}

export function getActiveCharacterName() {
    const de = getDesireState();
    if (de.activeCharName && de.activeCharName.trim()) return de.activeCharName.trim();
    const ctx = getSTContext();
    const charName = ctx?.characters?.[ctx?.characterId]?.name || ctx?.name2 || '';
    return stripExcl(charName) || '当前角色';
}

export function ensureCharacterDossier(charName = '') {
    const de = getDesireState();
    const key = stripExcl(charName) || getActiveCharacterName();
    if (!de.dossiers[key]) {
        de.dossiers[key] = createDefaultDossier(key);
    } else {
        const base = createDefaultDossier(key);
        const cur = de.dossiers[key];
        cur.evilWoman = { ...base.evilWoman, ...(cur.evilWoman || {}) };
        cur.stealthCuckold = { ...base.stealthCuckold, ...(cur.stealthCuckold || {}) };
        cur.ntr = { ...base.ntr, ...(cur.ntr || {}), silentTraces: Array.isArray(cur.ntr?.silentTraces) ? cur.ntr.silentTraces : [] };
        cur.ntl = { ...base.ntl, ...(cur.ntl || {}) };
        cur.cycle = { ...base.cycle, ...(cur.cycle || {}) };
        cur.sexCurrency = { ...base.sexCurrency, ...(cur.sexCurrency || {}) };
        cur.surface = { ...base.surface, ...(cur.surface || {}) };
        cur.inner = { ...base.inner, ...(cur.inner || {}) };
        cur.purity = { ...base.purity, ...(cur.purity || {}) };
        cur.hotzones = { ...base.hotzones, ...(cur.hotzones || {}) };
    }
    return de.dossiers[key];
}

// ==================== A5 Menstrual Cycle & Conception Probability Engine ====================

export function getMenstrualPhase(dayNum) {
    const d = Math.max(1, Math.min(28, Math.round(Number(dayNum) || 1)));
    if (d <= 5) {
        return { id: 'menstruation', label: '经期', riskKey: 'low', day: d, color: '#f43f5e', hint: '生理经期，敏感怕冷且易倦' };
    }
    if (d <= 11) {
        return { id: 'follicular', label: '卵泡期', riskKey: 'medium', day: d, color: '#38bdf8', hint: '雌激素渐升，体态轻盈易动情' };
    }
    if (d <= 16) {
        return { id: 'ovulation', label: '排卵危险期', riskKey: 'high', day: d, color: '#ff0055', hint: '高敏排卵危险期，受孕率大幅拉升' };
    }
    return { id: 'luteal', label: '黄体期', riskKey: 'low', day: d, color: '#f59e0b', hint: '黄体期微燥，情绪黏人且敏感度波动' };
}

export function calculateConceptionProbability({ day = 14, protection = 'none', fertilityProfile = 'normal' } = {}) {
    const phase = getMenstrualPhase(day);
    const protKey = protection === 'pullout' ? 'withdrawal' : (protection || 'none');
    const base = PREGNANCY_CYCLE_CONSTANTS.DEFAULT_BASE_CHANCE[phase.riskKey] ?? PREGNANCY_CYCLE_CONSTANTS.DEFAULT_BASE_CHANCE.medium;
    const protMult = PREGNANCY_CYCLE_CONSTANTS.PROTECTION_MULTIPLIER[protKey] ?? 1.0;
    const riskMult = PREGNANCY_CYCLE_CONSTANTS.RISK_MULTIPLIER[phase.riskKey] ?? 1.0;
    const fertMult = PREGNANCY_CYCLE_CONSTANTS.FERTILITY_PROFILE_MULTIPLIER[fertilityProfile] ?? 1.0;
    const ovMap = PREGNANCY_CYCLE_CONSTANTS.OVULATION_FACTOR || {};
    const ovFactor = typeof ovMap === 'object' ? (ovMap[phase.id] ?? ovMap.default ?? 1.0) : Number(ovMap || 1.0);
    const raw = base * protMult * riskMult * fertMult * ovFactor;
    const prob = Math.max(0, Math.min(0.95, Number(raw.toFixed(4))));
    return {
        probability: prob,
        percentText: `${(prob * 100).toFixed(1)}%`,
        phase,
        protection: protKey,
        fertilityProfile,
    };
}

export function runConceptionCheck(charName = '', rng = Math.random) {
    const dossier = ensureCharacterDossier(charName);
    const calc = calculateConceptionProbability({
        day: dossier.cycle.day,
        protection: dossier.cycle.protection,
        fertilityProfile: dossier.cycle.fertilityProfile,
    });
    const roll = typeof rng === 'function' ? Number(rng()) : Math.random();
    const conceived = !dossier.cycle.pregnant && roll < calc.probability;
    dossier.purity.intimateCount = (Number(dossier.purity.intimateCount) || 0) + 1;
    if (dossier.cycle.protection === 'none') {
        dossier.purity.creampieCount = (Number(dossier.purity.creampieCount) || 0) + 1;
    }
    if (conceived) {
        dossier.cycle.pregnant = true;
        dossier.cycle.pregnantWeeks = Math.max(1, Number(dossier.cycle.pregnantWeeks) || 1);
        dossier.cycle.lastCheckLog = `第 ${dossier.cycle.day} 天（${calc.phase.label} · 概率 ${calc.percentText}）检定命中，已进入孕周追踪`;
    } else if (dossier.cycle.pregnant) {
        dossier.cycle.lastCheckLog = `当前已怀孕（第 ${dossier.cycle.pregnantWeeks} 周）`;
    } else {
        dossier.cycle.lastCheckLog = `第 ${dossier.cycle.day} 天（${calc.phase.label} · 概率 ${calc.percentText}）检定未中奖`;
    }
    saveState();
    return { conceived, roll, ...calc, log: dossier.cycle.lastCheckLog };
}

// ==================== 14 System Suites & UID Control ====================

function collectUidChangesForSystem(sysId, enable, ntrVariant = 'reversible') {
    const suite = SYSTEM_SUITES_14[sysId];
    if (!suite) return {};
    const updates = {};
    if (enable) {
        const targetCore = (sysId === 'A3_ntr_progression' && suite.variants?.[ntrVariant]?.uids)
            ? suite.variants[ntrVariant].uids
            : (suite.coreUids || []);
        for (const u of targetCore) updates[String(u)] = true;
        if (sysId === 'A3_ntr_progression' && suite.variants) {
            const otherVar = ntrVariant === 'inevitable' ? 'reversible' : 'inevitable';
            const otherOnly = (suite.variants[otherVar]?.uids || []).filter(u => !targetCore.includes(u));
            for (const u of otherOnly) updates[String(u)] = false;
        }
    } else {
        for (const u of (suite.allUids || [])) updates[String(u)] = false;
    }
    return updates;
}

export const DesireEngine = {
    changeListeners: new Set(),

    onChange(fn) {
        if (typeof fn === 'function') this.changeListeners.add(fn);
        return () => this.changeListeners.delete(fn);
    },

    emitChange(reason = 'state') {
        for (const fn of this.changeListeners) {
            try { fn(reason); } catch { /* ignore */ }
        }
    },

    async init() {
        getDesireState();
        await detectAndBindDesireWorldbook({ forceRefresh: false }).catch(() => {});
        const st = getDesireWorldbookStatus();
        if (st.linked) {
            await pullEnabledStatesFromWorldbook(st.bookName).catch(() => {});
        }
    },

    getSummaryStats() {
        const de = getDesireState();
        const activeSystems = Object.entries(de.enabledSystems || {}).filter(([, v]) => Boolean(v)).map(([k]) => k);
        const activeProses = PROSE_STYLES.filter(p => Boolean(de.uidStates[String(p.uid)]));
        const unlockedCount = Object.keys(de.unlockedAchievements || {}).length;
        return {
            activeSystemCount: activeSystems.length,
            activeSystems,
            activeProseCount: activeProses.length,
            activeProses,
            apiMode: de.apiMode,
            apiModeShort: DESIRE_API_MODE_META[de.apiMode]?.short || '不用API',
            unlockedCount,
            totalAchievements: ACHIEVEMENTS_408.length,
            totalPlayCards: PLAY_CARDS_481.length,
            totalX15: X15_DARKWEB_ITEMS.length,
            totalSeseGacha: SESE_GACHA_ITEMS_630.length,
        };
    },

    isUidEnabled(uid) {
        const de = getDesireState();
        return Boolean(de.uidStates[String(uid)]);
    },

    async toggleUid(uid, forceVal = undefined, { redLockConfirmed = false, immediateSync = false } = {}) {
        const numUid = Number(uid);
        if (!Number.isFinite(numUid)) return { ok: false, error: '无效 UID' };

        const de = getDesireState();
        const cur = Boolean(de.uidStates[String(numUid)]);
        const next = forceVal !== undefined ? Boolean(forceVal) : !cur;

        if (next && RED_LOCK_UID_SET.has(numUid) && !redLockConfirmed) {
            return { ok: false, requireRedLock: true, uid: numUid };
        }

        const updates = { [String(numUid)]: next };

        // 1. Gaze lens mutex (9404 vs 9405, single-select cancelable)
        if (next && GAZE_UIDS.includes(numUid)) {
            for (const other of GAZE_UIDS) {
                if (other !== numUid && de.uidStates[String(other)]) {
                    updates[String(other)] = false;
                }
            }
        }

        // 2. Agency mutex (9407 AI reserved vs 9406/9397/9402 active)
        if (next && numUid === AGENCY_RESERVED_UID) {
            for (const actUid of AGENCY_ACTIVE_UIDS) {
                if (de.uidStates[String(actUid)]) updates[String(actUid)] = false;
            }
        } else if (next && AGENCY_ACTIVE_UIDS.includes(numUid)) {
            if (de.uidStates[String(AGENCY_RESERVED_UID)]) {
                updates[String(AGENCY_RESERVED_UID)] = false;
            }
        }

        // 3. Prose style single vs dual mix cap
        if (PROSE_UID_SET.has(numUid)) {
            const activeList = de.proseSelectionOrder.filter(u => u !== numUid && Boolean(de.uidStates[String(u)]));
            if (next) {
                const cap = de.proseMixMode === 'dual' ? 2 : 1;
                while (activeList.length >= cap) {
                    const dropped = activeList.shift();
                    if (dropped !== undefined) updates[String(dropped)] = false;
                }
                activeList.push(numUid);
            }
            de.proseSelectionOrder = activeList;
        }

        for (const [k, v] of Object.entries(updates)) {
            de.uidStates[k] = v;
        }
        saveState();

        const syncRes = await batchSetUidsEnabled(updates, { immediate: immediateSync });
        this.emitChange('uid');
        return { ok: true, uid: numUid, enabled: next, updates, sync: syncRes };
    },

    async toggleSystemSuite(sysId, forceVal = undefined, { redLockConfirmed = false, immediateSync = true } = {}) {
        const suite = SYSTEM_SUITES_14[sysId];
        if (!suite) return { ok: false, error: `未知系统 ${sysId}` };

        const de = getDesireState();
        const cur = Boolean(de.enabledSystems[sysId]);
        const next = forceVal !== undefined ? Boolean(forceVal) : !cur;

        if (next && suite.redLock && !redLockConfirmed) {
            return { ok: false, requireRedLock: true, sysId, title: suite.title };
        }

        de.enabledSystems[sysId] = next;
        const updates = collectUidChangesForSystem(sysId, next, de.ntrVariant);
        for (const [k, v] of Object.entries(updates)) {
            de.uidStates[k] = v;
        }
        saveState();

        const syncRes = Object.keys(updates).length > 0
            ? await batchSetUidsEnabled(updates, { immediate: immediateSync })
            : { ok: true, saved: false, changed: 0 };

        this.emitChange('system');
        return { ok: true, sysId, enabled: next, updates, sync: syncRes };
    },

    async switchNtrVariant(variant, { immediateSync = true } = {}) {
        const nextVar = variant === 'inevitable' ? 'inevitable' : 'reversible';
        const de = getDesireState();
        de.ntrVariant = nextVar;
        let updates = {};
        if (de.enabledSystems.A3_ntr_progression) {
            updates = collectUidChangesForSystem('A3_ntr_progression', true, nextVar);
            for (const [k, v] of Object.entries(updates)) {
                de.uidStates[k] = v;
            }
        }
        saveState();
        const syncRes = Object.keys(updates).length > 0
            ? await batchSetUidsEnabled(updates, { immediate: immediateSync })
            : { ok: true, saved: false, changed: 0 };
        this.emitChange('ntr_variant');
        return { ok: true, variant: nextVar, updates, sync: syncRes };
    },

    async setOutfitMode(modeId, { immediateSync = false } = {}) {
        const target = OUTFIT_MODES_4.find(m => m.id === modeId) || OUTFIT_MODES_4[0];
        const de = getDesireState();
        de.outfitMode = target.id;
        const updates = {};
        for (const m of OUTFIT_MODES_4) {
            if (m.uid !== null && m.uid !== undefined) {
                const on = m.id === target.id;
                de.uidStates[String(m.uid)] = on;
                updates[String(m.uid)] = on;
            }
        }
        saveState();
        const syncRes = Object.keys(updates).length > 0
            ? await batchSetUidsEnabled(updates, { immediate: immediateSync })
            : { ok: true, saved: false, changed: 0 };
        this.emitChange('outfit_mode');
        return { ok: true, mode: target.id, updates, sync: syncRes };
    },

    async toggleAbyssPool(poolId, forceVal = undefined, { redLockConfirmed = false, immediateSync = true } = {}) {
        const pool = ABYSS_POOLS_4.find(p => p.id === poolId);
        if (!pool) return { ok: false, error: '未知深渊池' };
        const de = getDesireState();
        const curOn = pool.uids.every(u => Boolean(de.uidStates[String(u)]));
        const next = forceVal !== undefined ? Boolean(forceVal) : !curOn;
        if (next && pool.redLock && !redLockConfirmed) {
            return { ok: false, requireRedLock: true, poolId, label: pool.label };
        }
        const updates = {};
        for (const u of pool.uids) {
            de.uidStates[String(u)] = next;
            updates[String(u)] = next;
        }
        saveState();
        const syncRes = await batchSetUidsEnabled(updates, { immediate: immediateSync });
        this.emitChange('abyss');
        return { ok: true, poolId, enabled: next, updates, sync: syncRes };
    },

    setContrastAxis(axisId, level) {
        const de = getDesireState();
        const lv = Math.max(0, Math.min(3, parseInt(level, 10) || 0));
        de.contrastAxes[axisId] = lv;
        saveState();
        this.emitChange('contrast');
        return lv;
    },

    clearContrastAxes() {
        const de = getDesireState();
        for (const k of Object.keys(de.contrastAxes)) {
            de.contrastAxes[k] = 0;
        }
        saveState();
        this.emitChange('contrast');
    },

    setProseMixMode(mode) {
        const de = getDesireState();
        de.proseMixMode = mode === 'dual' ? 'dual' : 'single';
        if (de.proseMixMode === 'single') {
            const active = de.proseSelectionOrder.filter(u => Boolean(de.uidStates[String(u)]));
            const keep = active.slice(-1);
            const updates = {};
            for (const p of PROSE_STYLES) {
                if (de.uidStates[String(p.uid)] && !keep.includes(Number(p.uid))) {
                    de.uidStates[String(p.uid)] = false;
                    updates[String(p.uid)] = false;
                }
            }
            de.proseSelectionOrder = keep;
            if (Object.keys(updates).length > 0) {
                batchSetUidsEnabled(updates, { immediate: false });
            }
        }
        saveState();
        this.emitChange('prose_mode');
    },

    // ==================== Role Guardrails (Normal / Focus / BLOCK) ====================

    scanPresentRoles() {
        const de = getDesireState();
        const names = new Set();
        const ctx = getSTContext();
        const activeChar = ctx?.characters?.[ctx?.characterId]?.name || ctx?.name2;
        if (activeChar && String(activeChar).trim()) names.add(String(activeChar).trim());

        const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
        for (const msg of chat.slice(-12)) {
            if (msg && !msg.is_user && !msg.is_system && msg.name) {
                const nm = String(msg.name).trim();
                if (nm) names.add(nm);
            }
        }
        for (const k of Object.keys(de.roleGuardrails || {})) {
            if (k && k.trim()) names.add(k.trim());
        }
        for (const c of (de.customRoles || [])) {
            if (c && c.trim()) names.add(c.trim());
        }
        return [...names];
    },

    addCustomRole(name) {
        const clean = stripExcl(name);
        if (!clean) return false;
        const de = getDesireState();
        if (!de.customRoles.includes(clean)) de.customRoles.push(clean);
        if (!de.roleGuardrails[clean]) de.roleGuardrails[clean] = 'normal';
        saveState();
        this.emitChange('roles');
        return true;
    },

    setRoleGuardrail(roleName, tag) {
        const clean = stripExcl(roleName);
        if (!clean) return false;
        const valid = ['normal', 'focus', 'block'].includes(tag) ? tag : 'normal';
        const de = getDesireState();
        de.roleGuardrails[clean] = valid;
        saveState();
        this.emitChange('roles');
        return true;
    },

    // ==================== 18-Dim Decoupled Outfit & Accessory Pinning ====================

    pinOuterOutfit({ uid = null, title = '', content = '', source = 'worldbook' } = {}) {
        const cleanTitle = stripExcl(title);
        if (!cleanTitle) return false;
        const de = getDesireState();
        de.pinnedOuterOutfit = {
            uid: uid !== null && uid !== undefined ? Number(uid) : null,
            title: cleanTitle,
            content: stripExcl(content).slice(0, 600),
            source,
        };
        saveState();
        this.emitChange('pin_outfit');
        return true;
    },

    unpinOuterOutfit() {
        const de = getDesireState();
        de.pinnedOuterOutfit = null;
        saveState();
        this.emitChange('pin_outfit');
    },

    pinAccessoryItem({ id = '', uid = null, title = '', content = '' } = {}) {
        const cleanTitle = stripExcl(title);
        if (!cleanTitle) return { ok: false, error: '无效单品名称' };
        const de = getDesireState();
        const key = id || `acc_${uid ?? cleanTitle}`;
        const list = Array.isArray(de.pinnedAccessories) ? [...de.pinnedAccessories] : [];
        const existingIdx = list.findIndex(x => x.id === key || x.title === cleanTitle);
        const rec = {
            id: key,
            uid: uid !== null && uid !== undefined ? Number(uid) : null,
            title: cleanTitle,
            content: stripExcl(content).slice(0, 320),
        };
        if (existingIdx >= 0) {
            list[existingIdx] = rec;
        } else {
            if (list.length >= 3) list.shift();
            list.push(rec);
        }
        de.pinnedAccessories = list;
        saveState();
        this.emitChange('pin_accessory');
        return { ok: true, count: list.length };
    },

    unpinAccessoryItem(idOrTitle) {
        const de = getDesireState();
        de.pinnedAccessories = (de.pinnedAccessories || []).filter(x => x.id !== idOrTitle && x.title !== idOrTitle);
        saveState();
        this.emitChange('pin_accessory');
    },

    // ==================== Single-Turn Micro Queue (Burn After Send) ====================

    setMicroField(field, val) {
        const de = getDesireState();
        if (!['flow', 'speed', 'attitude', 'ejacSite'].includes(field)) return;
        const nextVal = String(val || '');
        de.microQueue[field] = de.microQueue[field] === nextVal ? '' : nextVal;
        saveState();
        this.emitChange('micro');
    },

    queuePlayCard(card) {
        if (!card || !card.title) return false;
        const de = getDesireState();
        de.microQueue.playCard = {
            uid: card.uid,
            title: stripExcl(card.title),
            category: stripExcl(card.category || ''),
            content: stripExcl(card.content || '').slice(0, 900),
        };
        de.achievementCounters.play_cards_used = (Number(de.achievementCounters.play_cards_used) || 0) + 1;
        saveState();
        this.emitChange('micro');
        return true;
    },

    queueItemInjection({ id = '', name = '', source = 'gacha', summary = '' } = {}) {
        const cleanName = stripExcl(name);
        if (!cleanName) return false;
        const de = getDesireState();
        de.microQueue.itemInject = {
            id: String(id || cleanName),
            name: cleanName,
            source,
            summary: stripExcl(summary).slice(0, 420),
        };
        saveState();
        this.emitChange('micro');
        return true;
    },

    clearMicroQueue() {
        const de = getDesireState();
        const hadAny = Boolean(
            de.microQueue.flow ||
            de.microQueue.speed ||
            de.microQueue.attitude ||
            de.microQueue.ejacSite ||
            de.microQueue.playCard ||
            de.microQueue.itemInject ||
            de.lastPeachRoll?.hit
        );
        de.microQueue = { flow: '', speed: '', attitude: '', ejacSite: '', playCard: null, itemInject: null };
        if (de.lastPeachRoll) de.lastPeachRoll.consumed = true;
        if (hadAny) {
            saveState();
            this.emitChange('micro_clear');
        }
        return hadAny;
    },

    // ==================== Reset to V9 Baseline ====================

    async resetToV9Baseline({ immediateSync = true } = {}) {
        const de = getDesireState();
        const prevUidKeys = new Set(Object.keys(de.uidStates || {}));
        for (const suite of Object.values(SYSTEM_SUITES_14)) {
            for (const u of (suite.allUids || [])) prevUidKeys.add(String(u));
        }
        for (const p of PROSE_STYLES) prevUidKeys.add(String(p.uid));

        const baseline = createV9BaselineUidStates();
        const syncMap = {};
        for (const k of prevUidKeys) {
            syncMap[k] = Boolean(baseline[k]);
        }
        for (const k of Object.keys(baseline)) {
            syncMap[k] = true;
        }

        de.uidStates = baseline;
        de.proseSelectionOrder = [];
        for (const id of Object.keys(de.enabledSystems)) de.enabledSystems[id] = false;
        for (const k of Object.keys(de.contrastAxes)) de.contrastAxes[k] = 0;
        de.outfitMode = 'default_off';
        de.pinnedOuterOutfit = null;
        de.pinnedAccessories = [];
        de.microQueue = { flow: '', speed: '', attitude: '', ejacSite: '', playCard: null, itemInject: null };
        de.tempoState = { tier: 'lurk', guidance: '', updatedAt: 0 };
        saveState();

        const syncRes = await batchSetUidsEnabled(syncMap, { immediate: immediateSync });
        this.emitChange('reset_v9');
        return { ok: true, sync: syncRes };
    },

    // ==================== Achievements (408) & Peach Dice (A7) ====================

    toggleAchievement(achId, forceVal = undefined, source = 'manual') {
        const de = getDesireState();
        const exists = Boolean(de.unlockedAchievements[achId]);
        const next = forceVal !== undefined ? Boolean(forceVal) : !exists;
        if (next) {
            de.unlockedAchievements[achId] = { unlockedAt: Date.now(), source };
        } else {
            delete de.unlockedAchievements[achId];
        }
        saveState();
        this.emitChange('achievements');
        return next;
    },

    scanProseForLocalUpdates(rawText = '') {
        const text = String(rawText || '');
        const de = getDesireState();
        const unlockedNow = [];

        if (text.trim().length > 20) {
            const intimateHit = /高潮|抽插|喘息|射精|内射|湿润|腿间|呻吟|揉捏|丝袜|舌尖|含住/.test(text);
            if (intimateHit) {
                de.achievementCounters.intimate_floors = (Number(de.achievementCounters.intimate_floors) || 0) + 1;
                de.achievementCounters.energy_gained = (Number(de.achievementCounters.energy_gained) || 0) + 25;
            }
            if (/内射|灌满|子宫口|射在里面/.test(text)) {
                de.achievementCounters.creampie_count = (Number(de.achievementCounters.creampie_count) || 0) + 1;
            }

            // Evaluate observable counter achievements and keyword achievements lightly
            for (const ach of ACHIEVEMENTS_408) {
                if (de.unlockedAchievements[ach.id]) continue;
                const obs = ach.observe;
                if (obs?.type === 'counter-store' && obs.counter && Number(de.achievementCounters[obs.counter] || 0) >= Number(obs.value || 1)) {
                    de.unlockedAchievements[ach.id] = { unlockedAt: Date.now(), source: 'auto_counter' };
                    unlockedNow.push(ach);
                } else if (ach.name && ach.name.length >= 3 && text.includes(ach.name)) {
                    de.unlockedAchievements[ach.id] = { unlockedAt: Date.now(), source: 'auto_text' };
                    unlockedNow.push(ach);
                }
            }
        }

        // A7 Peach Luck Dice roll if enabled
        let peachRoll = null;
        if (de.enabledSystems.A7_peach_luck_dice) {
            const chance = Math.max(0, Math.min(100, Number(de.peachDiceChance) || 0));
            const roll = Math.floor(Math.random() * 100) + 1;
            const hit = chance > 0 && roll <= chance;
            peachRoll = {
                roll,
                chance,
                hit,
                consumed: false,
                seed: hit ? '安排一次自然不突兀的日常桃色擦碰或衣料走光契机，顺势勾起在场角色的微妙脸红与拉扯' : '',
                ts: Date.now(),
            };
            de.lastPeachRoll = peachRoll;
        }

        saveState();
        if (unlockedNow.length > 0 || peachRoll) {
            this.emitChange('local_scan');
        }
        return { unlockedNow, peachRoll };
    },

    // ==================== 4-Mode API Routing & <vde_state_patch> Piggyback ====================

    needsDynamicStateUpdate() {
        const de = getDesireState();
        const es = de.enabledSystems || {};
        return Boolean(
            es.A1_evil_woman ||
            es.A2_stealth_cuckold ||
            es.A3_ntr_progression ||
            es.A4_ntl_hunter ||
            es.A5_fertility_cycle ||
            es.A6_purity_achievements
        );
    },

    shouldPiggybackFastChannel() {
        const de = getDesireState();
        return de.apiMode === 'fast_channel' && this.needsDynamicStateUpdate();
    },

    buildFastChannelPiggybackTaskSection() {
        if (!this.shouldPiggybackFastChannel()) return '';
        const de = getDesireState();
        const activeList = Object.entries(de.enabledSystems)
            .filter(([, on]) => Boolean(on))
            .map(([id]) => `${id}(${SYSTEM_SUITES_14[id]?.title || id})`)
            .join('、');
        return `【任务 3（附于 </sigea_roles> 之后的轻量状态增量提取）】：
当前开启的追踪系统：${activeList}。请依据 <target_floor> 真实正文内容，输出一段极紧凑单行 JSON 包裹在 <vde_state_patch>...</vde_state_patch> 内，严禁输出空字符串覆盖旧值，未变化的字段直接省略：
<vde_state_patch>{"character":"本楼焦点女主名","mood":"情绪","defenseDelta":0,"ntrStage":null,"ntrWaveringDelta":0,"silentTrace":"","ntlStep":null,"hadSex":false,"creampie":false,"contraception":"","tempoTier":"lurk|interlude|push","tempoGuidance":"30字内下一轮节奏建议"}</vde_state_patch>`;
    },

    extractAndStripStatePatch(rawText) {
        const raw = String(rawText || '');
        if (!raw || !/<vde_state_patch\b/i.test(raw)) {
            return { cleanedText: raw, patch: null };
        }
        let parsedPatch = null;
        const tryParse = (body) => {
            const clean = String(body || '')
                .replace(/^```(?:json)?\s*/i, '')
                .replace(/\s*```$/i, '')
                .trim();
            const start = clean.indexOf('{');
            const end = clean.lastIndexOf('}');
            if (start === -1 || end === -1 || end <= start) return null;
            try {
                return JSON.parse(clean.slice(start, end + 1));
            } catch {
                return null;
            }
        };

        let cleaned = raw.replace(/<vde_state_patch\b[^>]*>([\s\S]*?)<\/vde_state_patch>/gi, (_m, body) => {
            const obj = tryParse(body);
            if (obj && typeof obj === 'object') parsedPatch = obj;
            return '';
        });
        if (/<vde_state_patch\b/i.test(cleaned)) {
            cleaned = cleaned.replace(/<vde_state_patch\b[^>]*>([\s\S]*)$/i, (_m, body) => {
                const obj = tryParse(body);
                if (obj && typeof obj === 'object' && !parsedPatch) parsedPatch = obj;
                return '';
            });
        }
        return { cleanedText: cleaned.trim(), patch: parsedPatch };
    },

    applyStatePatch(mesId, swipeId, patch) {
        if (!patch || typeof patch !== 'object') return false;
        const de = getDesireState();
        const charName = stripExcl(patch.character || '') || getActiveCharacterName();
        const dossier = ensureCharacterDossier(charName);

        const mood = stripExcl(patch.mood || '');
        if (mood) dossier.surface.mood = mood;

        const attitude = stripExcl(patch.attitude || '');
        if (attitude) dossier.surface.attitude = attitude;

        const secretDesire = stripExcl(patch.secretDesire || '');
        if (secretDesire) dossier.inner.secretDesire = secretDesire;

        if (typeof patch.defenseDelta === 'number' && Number.isFinite(patch.defenseDelta)) {
            dossier.surface.defense = Math.max(0, Math.min(100, Math.round(dossier.surface.defense + patch.defenseDelta)));
        }
        if (typeof patch.ntrStage === 'number' && Number.isFinite(patch.ntrStage)) {
            dossier.ntr.mindDefenseStage = Math.max(0, Math.min(4, Math.round(patch.ntrStage)));
        }
        if (typeof patch.ntrWaveringDelta === 'number' && Number.isFinite(patch.ntrWaveringDelta)) {
            dossier.ntr.wavering = Math.max(0, Math.min(100, Math.round(dossier.ntr.wavering + patch.ntrWaveringDelta)));
        }
        const trace = stripExcl(patch.silentTrace || '');
        if (trace) {
            if (!dossier.ntr.silentTraces.includes(trace)) {
                dossier.ntr.silentTraces.push(trace);
                if (dossier.ntr.silentTraces.length > 12) dossier.ntr.silentTraces.shift();
            }
        }
        if (typeof patch.ntlStep === 'number' && Number.isFinite(patch.ntlStep)) {
            dossier.ntl.boundaryStep = Math.max(1, Math.min(5, Math.round(patch.ntlStep)));
        }
        if (patch.contraception && CONTRACEPTION_META[patch.contraception]) {
            dossier.cycle.protection = patch.contraception;
        }
        if (patch.hadSex === true) {
            dossier.purity.intimateCount = (Number(dossier.purity.intimateCount) || 0) + 1;
            if (patch.creampie === true) {
                dossier.purity.creampieCount = (Number(dossier.purity.creampieCount) || 0) + 1;
            }
        }
        if (['lurk', 'interlude', 'push'].includes(patch.tempoTier)) {
            de.tempoState = {
                tier: patch.tempoTier,
                guidance: stripExcl(patch.tempoGuidance || '') || TEMPO_TIER_META[patch.tempoTier].desc,
                updatedAt: Date.now(),
            };
        }
        if (patch.behindNote && stripExcl(patch.behindNote)) {
            dossier.stealthCuckold.behindNote = stripExcl(patch.behindNote);
        }
        if (patch.evilWoman && typeof patch.evilWoman === 'object') {
            for (const k of ['playerLv', 'playerHp', 'playerMp', 'drainedCount', 'opponentFavor']) {
                if (typeof patch.evilWoman[k] === 'number' && Number.isFinite(patch.evilWoman[k])) {
                    dossier.evilWoman[k] = patch.evilWoman[k];
                }
            }
            if (patch.evilWoman.pressureState && stripExcl(patch.evilWoman.pressureState)) {
                dossier.evilWoman.pressureState = stripExcl(patch.evilWoman.pressureState);
            }
        }

        saveState();
        this.emitChange('state_patch');
        return true;
    },

    resolveStandaloneApiConfig() {
        const de = getDesireState();
        if (de.apiMode === 'companion') {
            const c = userState.apiConfig || {};
            return {
                apiType: c.apiType === 'native' ? 'native' : 'openai',
                baseUrl: String(c.baseUrl || '').trim(),
                apiKey: String(c.apiKey || '').trim(),
                model: String(c.model || '').trim(),
                temperature: 0.35,
            };
        }
        const d = de.dedicatedApi || {};
        return {
            apiType: d.apiType === 'native' ? 'native' : 'openai',
            baseUrl: String(d.baseUrl || '').trim(),
            apiKey: String(d.apiKey || '').trim(),
            model: String(d.model || '').trim(),
            temperature: Number.isFinite(Number(d.temperature)) ? Number(d.temperature) : 0.35,
        };
    },

    async callStandaloneStatePatchApi(rawProse, cfgOverride = null) {
        const cfg = cfgOverride ? { ...this.resolveStandaloneApiConfig(), ...cfgOverride } : this.resolveStandaloneApiConfig();
        const apiKey = String(cfg.apiKey || '').trim();
        const rawBase = String(cfg.baseUrl || '').trim().replace(/\/+$/, '');
        const baseUrl = rawBase || (cfg.apiType === 'native' ? 'https://generativelanguage.googleapis.com' : '');
        const model = String(cfg.model || '').trim();
        if (!apiKey || !baseUrl || !model || typeof fetch !== 'function') {
            return { ok: false, error: '未配置完整的后台 API 参数' };
        }

        const systemPrompt = '你是轻量级剧本状态增量分析器，仅输出一段紧凑合法 JSON 包裹在 <vde_state_patch>...</vde_state_patch> 内，不得输出多余说明或感叹号。';
        const userPrompt = `请分析以下最新剧情楼层，输出状态增量 JSON（character, mood, defenseDelta, ntrStage, ntrWaveringDelta, silentTrace, ntlStep, hadSex, creampie, contraception, tempoTier, tempoGuidance）：\n\n${String(rawProse || '').slice(-3200)}`;

        let fetchUrl = '';
        const headers = { 'Content-Type': 'application/json' };
        let body;
        if (cfg.apiType === 'openai') {
            const root = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`;
            fetchUrl = `${root}/chat/completions`;
            headers.Authorization = `Bearer ${apiKey}`;
            body = {
                model,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt },
                ],
                temperature: cfg.temperature,
                max_tokens: 1024,
                stream: false,
            };
        } else {
            const modelId = model.startsWith('models/') ? model : `models/${model}`;
            const root = baseUrl.replace(/\/v1beta$/i, '');
            fetchUrl = `${root}/v1beta/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
            body = {
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
                generationConfig: { temperature: cfg.temperature, maxOutputTokens: 1024 },
                safetySettings: GOOGLE_SAFETY_FULL,
            };
        }

        try {
            let resp = await fetch(fetchUrl, { method: 'POST', headers, body: JSON.stringify(body) });
            if (!resp.ok && cfg.apiType === 'native' && resp.status === 400) {
                body.safetySettings = GOOGLE_SAFETY_CORE4;
                resp = await fetch(fetchUrl, { method: 'POST', headers, body: JSON.stringify(body) });
            }
            if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
            const data = cfg.apiType === 'openai'
                ? await parseOpenAiStreamOrJsonResponse(resp)
                : await resp.json();
            const text = extractAndStripModelOutput(cfg.apiType, data);
            const { patch } = this.extractAndStripStatePatch(text);
            return { ok: Boolean(patch), text, patch };
        } catch (err) {
            return { ok: false, error: err?.message || String(err) };
        }
    },

    async fetchDedicatedModels() {
        const cfg = this.resolveStandaloneApiConfig();
        const apiKey = String(cfg.apiKey || '').trim();
        const rawBase = String(cfg.baseUrl || '').trim().replace(/\/+$/, '');
        const baseUrl = rawBase || (cfg.apiType === 'native' ? 'https://generativelanguage.googleapis.com' : '');
        if (!apiKey || !baseUrl) throw new Error('请先填写 Base URL 与 API Key');
        if (cfg.apiType === 'openai') {
            const root = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`;
            const resp = await fetch(`${root}/models`, { headers: { Authorization: `Bearer ${apiKey}` } });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = await resp.json();
            return [...new Set((data.data || []).map(m => m.id).filter(Boolean))].sort();
        }
        const root = baseUrl.replace(/\/v1beta$/i, '');
        const resp = await fetch(`${root}/v1beta/models?key=${encodeURIComponent(apiKey)}`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        return [...new Set((data.models || []).map(m => String(m.name || '').replace(/^models\//, '')).filter(Boolean))].sort();
    },

    async testDedicatedApiConnection() {
        const cfg = this.resolveStandaloneApiConfig();
        const res = await this.callStandaloneStatePatchApi('测试连通性：角色微笑点头。', cfg);
        return { ok: Boolean(res.ok || res.text), reply: stripExcl(res.text || '').slice(0, 60), error: res.error || '' };
    },

    async onFloorGenerated(mesId, swipeId, rawProse) {
        const de = getDesireState();
        // Always run zero-API local scan (counters, achievements, A7 peach dice)
        const localRes = this.scanProseForLocalUpdates(rawProse);

        if (!this.needsDynamicStateUpdate()) {
            return { mode: de.apiMode, localRes, apiPatch: null };
        }

        if (de.apiMode === 'companion' || de.apiMode === 'dedicated') {
            const apiRes = await this.callStandaloneStatePatchApi(rawProse);
            if (apiRes.ok && apiRes.patch) {
                this.applyStatePatch(mesId, swipeId, apiRes.patch);
                return { mode: de.apiMode, localRes, apiPatch: apiRes.patch };
            }
        }
        // In 'none' or 'fast_channel' (already piggybacked inside FastChannel.runForFloor), 0 extra requests here
        return { mode: de.apiMode, localRes, apiPatch: null };
    },
};

registerDesireStateNormalizer(normalizeDesireEngineState);
