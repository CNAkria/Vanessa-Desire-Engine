// modules/desire_workspace_ui.js — Unified Isomorphic Vanessa Desire Engine v1.4.5 Workspace Renderer
// Shared 7-tab order between floating panel (#page-desire, hostMode='panel') and bottom dock (hostMode='dock'),
// plus standalone primary pages #page-fetish, #page-achievements and #page-worldbook.

import { userState, saveState, getSTContext } from './storage.js';
import {
    TAB1_SUBJECT_SPEC,
    PROSE_STYLE_FOLDERS,
    PROSE_STYLES,
    PERSONA_VOICES,
    FLIRT_TONES,
    CONTRAST_AXES_GROUPS,
    BODY_CLOSEUPS,
    VOICE_AND_SYMBOL_FX,
    SYSTEM_SUITES_14,
    OUTFIT_MODES_4,
    OUTLET_TREE_11X50,
    ABYSS_POOLS_4,
    V10_4_UID_LABELS,
    V10_4_META,
    MICRO_DIRECTOR_CONTROLS,
    FLIRT_643_ROUTER_SPEC,
} from './desire_data/v10_4_registry.js';
import { VDE_FULL_QUICK_REPLIES } from './desire_data/quick_replies_full_data.js';
import { ACHIEVEMENTS_408, ACHIEVEMENT_CATEGORIES } from './desire_data/achievements_408_data.js';
import { PLAY_CARDS_481, PLAY_CARD_CATEGORIES } from './desire_data/play_cards_481_data.js';
import { OUTFIT_MANAGER_575, X15_DARKWEB_ITEMS, X15_CATEGORIES } from './desire_data/x15_and_gacha_data.js';
import {
    DesireEngine,
    DESIRE_API_MODE_META,
    CONTRACEPTION_META,
    TEMPO_TIER_META,
    NTR_FIVE_STAGES,
    NTR_TIMELINE_STAGES,
    getDesireState,
    ensureCharacterDossier,
    getAnatomyTemplate,
    setCharacterAnatomyType,
    doesCharacterSupportPregnancy,
    getChatStatCounters,
    bumpChatStatCounter,
    resetCurrentChatStats,
    getHotzoneStageInfo,
    calculateConceptionProbability,
    runConceptionCheck,
} from './desire_engine.js';
import {
    getDesireWorldbookStatus,
    inspectHostWorldInfoEngine,
    calibrateHostWorldInfoEngine,
    readEntryByUid,
    updateEntryByUid,
    listDesireWorldbookEntries,
} from './desire_worldbook_bridge.js';
import { syncDesirePrompts } from './desire_prompt_composer.js';
import {
    queryLocalLexiconEntries,
    isFastIndexReady,
    ensureLocalScannerFullyReady,
    getLocalEntryContentSync,
} from './desire_local_scanner.js';
import {
    ensureFetishEncyclopediaLoaded,
    isFetishEncyclopediaReady,
    getFetishSummaryStats,
    getFetishVolumes,
    queryFetishEntries,
    getFetishEntryByUid,
    getLastFetishScanHits,
} from './desire_fetish_engine.js';

// Unified 7 two-char sub-tabs in identical order across floating panel and bottom dock
export const VDE_ENGINE_TABS = Object.freeze([
    { id: 'control',    label: '总控', hasLeftRail: true  },
    { id: 'style',      label: '风格', hasLeftRail: true  },
    { id: 'systems',    label: '系统', hasLeftRail: false },
    { id: 'simulation', label: '模拟', hasLeftRail: false },
    { id: 'status',     label: '状态', hasLeftRail: false },
    { id: 'darkweb',    label: '暗网', hasLeftRail: false },
    { id: 'quick',      label: '快捷', hasLeftRail: false },
]);

export const VDE_DOCK_TABS = Object.freeze(
    VDE_ENGINE_TABS.map(({ id, label }) => ({ id, label }))
);

const LEFT_RAIL_MAP = Object.freeze({
    control: [
        { id: 'preset',   label: '预设性向' },
        { id: 'power',    label: '权力主动' },
        { id: 'guard',    label: '护栏红锁' },
        { id: 'advanced', label: '高级设置' },
    ],
    style: [
        { id: 'prose',    label: `文风${PROSE_STYLES.length}` },
        { id: 'voice',    label: '语态聊骚' },
        { id: 'contrast', label: '反差17轴' },
        { id: 'sensory',  label: '感官增强' },
        { id: 'outfit',   label: '穿搭调度' },
    ],
});

// Female default SVG coordinates (male / futa read directly from getAnatomyTemplate)
export const HOTZONE_SVG_COORDS = Object.freeze({
    earNeck:    { x: 69, y: 24, short: '耳廓后颈' },
    oral:       { x: 60, y: 29, short: '唇舌口腔' },
    clavicle:   { x: 49, y: 47, short: '锁骨肩颈' },
    chest:      { x: 50, y: 66, short: '双乳乳尖' },
    armHand:    { x: 27, y: 92, short: '手腕指尖' },
    waistBelly: { x: 60, y: 86, short: '腰窝小腹' },
    womb:       { x: 60, y: 103, short: '宫颈深处' },
    hips:       { x: 40, y: 114, short: '臀瓣股沟' },
    clit:       { x: 55, y: 116, short: '阴蒂敏感核' },
    vagina:     { x: 60, y: 122, short: '前穴甬道' },
    anal:       { x: 74, y: 116, short: '后庭菊穴' },
    thighFoot:  { x: 48, y: 168, short: '大腿足趾' },
});

export const PLAY_CARDS_JUNK_RE = /^---体位[起止]---|^物品使用ON--/;

export function getFilteredCoupleRoleplays() {
    return PLAY_CARDS_481.filter(c => c && !PLAY_CARDS_JUNK_RE.test(String(c.title || '')) && /Play|扮演/i.test(String(c.title || '')));
}

export function getFilteredPositionCards() {
    return PLAY_CARDS_481.filter(c => c && !PLAY_CARDS_JUNK_RE.test(String(c.title || '')) && !/Play|扮演/i.test(String(c.title || '')));
}

export function buildCoupleRoleplayPrompt(card) {
    const title = String(card?.title || '情趣扮演').trim();
    const detail = String(card?.content || '').replace(/[\uFF01\u0021]/g, '').trim().slice(0, 180);
    return `（在不改变双方原有真实身份与性格记忆的前提下，由 {{user}} 引导开启一场恋人情趣扮演【${title}】，重点刻画代入扮演时的羞耻或反差${detail ? `；玩法要点：${detail}` : ''}）`;
}

const QUICK_ACCESSORY_PRESETS = Object.freeze([
    { id: 'acc_preset_black_silk', title: '15D 超薄黑丝连裤袜', content: '哑光油亮薄黑丝贴合腿部曲线，脚尖微透肤色' },
    { id: 'acc_preset_glasses',    title: '细框金属眼镜',       content: '轻架鼻梁，俯视或潮红起雾时凸显克制反差' },
    { id: 'acc_preset_gloves',     title: '过肘蕾丝长手套',     content: '轻薄半透蕾丝包裹前臂与手背，保留半穿脱张力' },
    { id: 'acc_preset_collar',     title: '细皮银扣项圈',       content: '贴合纤细颈部，微收领口留出隐约暗红勒痕' },
]);

const QUICK_CAT_RAIL = Object.freeze([
    { id: 'hypno_crest', icon: '🌀', label: '催眠淫纹' },
    { id: 'weirdprops',  icon: '🔮', label: `奇葩秘器 (${(VDE_FULL_QUICK_REPLIES.weirdPropGroups || []).length}类)` },
    { id: 'toys',        icon: '🧸', label: `玩具道具 (${(VDE_FULL_QUICK_REPLIES.toyGroups || []).length}类)` },
    { id: 'push',        icon: '🔥', label: '推进调度' },
    { id: 'foreplay',    icon: '💋', label: '亲密前戏' },
    { id: 'poses',       icon: '🧘', label: '体位变速' },
    { id: 'femlead',     icon: '👩‍❤️‍👨', label: '女方主动' },
    { id: 'climax',      icon: '💦', label: '射精事后' },
    { id: 'undress',     icon: '👗', label: '脱衣神态' },
    { id: 'extreme',     icon: '⛓️', label: `极限调教 (${(VDE_FULL_QUICK_REPLIES.extremeGroups || []).length}类)` },
    { id: 'theaters',    icon: '🎬', label: '番外剧场' },
    { id: 'v7scenes',    icon: '📖', label: `剧情片段 (${VDE_FULL_QUICK_REPLIES.v7SceneMeta?.totalScenes || 634}幕)` },
    { id: 'v7vault',     icon: '📚', label: `调教题库 (${(VDE_FULL_QUICK_REPLIES.v7TuningVolumes || []).length}章)` },
    { id: 'bl',          icon: '👬', label: '男同BL', requireUid: 4947 },
    { id: 'builder',     icon: '🧩', label: '五步组装' },
]);

export function getVisibleQuickCatRail() {
    return QUICK_CAT_RAIL.filter(c => !c.requireUid || DesireEngine.isUidEnabled(c.requireUid));
}

const QUICK_CAT_BADGE = Object.freeze({
    push: '调度',
    foreplay: '前戏',
    poses: '体位',
    femlead: '女主导',
    climax: '事后',
    undress: '神态',
    theaters: '剧场',
    bl: '男同',
});

// ==================== Lazy Gzip Loader for 634-Scene Story Library (assets/vde_qr_scenes.json.gz) ====================

let qrScenesCache = null;
let qrScenesPromise = null;
const QR_SCENES_FALLBACK_URL = '/scripts/extensions/third-party/Vanessa-Desire-Engine/assets/vde_qr_scenes.json.gz';

async function gunzipQrScenesBytes(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.length >= 2 && !(u8[0] === 0x1f && u8[1] === 0x8b)) {
        return JSON.parse(new TextDecoder('utf-8').decode(u8));
    }
    if (typeof DecompressionStream === 'function') {
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([u8]).stream().pipeThrough(ds);
        const txt = await new Response(stream).text();
        return JSON.parse(txt);
    }
    const zlib = await import('node:zlib');
    return JSON.parse(zlib.gunzipSync(Buffer.from(u8)).toString('utf8'));
}

export async function ensureQrScenesLoaded({ force = false } = {}) {
    if (qrScenesCache && !force) return qrScenesCache;
    if (qrScenesPromise && !force) return qrScenesPromise;
    qrScenesPromise = (async () => {
        let href = `${QR_SCENES_FALLBACK_URL}?v=1.4.6`;
        try {
            if (import.meta && import.meta.url) {
                const u = new URL('../assets/vde_qr_scenes.json.gz', import.meta.url);
                u.searchParams.set('v', '1.4.6');
                href = u.href;
            }
        } catch { /* fallback */ }
        if (typeof fetch === 'function') {
            try {
                const resp = await fetch(href);
                if (resp && resp.ok) {
                    const arr = new Uint8Array(await resp.arrayBuffer());
                    const parsed = await gunzipQrScenesBytes(arr);
                    if (parsed && Array.isArray(parsed.books)) {
                        qrScenesCache = parsed;
                        return qrScenesCache;
                    }
                }
            } catch { /* fallback to fs */ }
        }
        try {
            const fs = await import('node:fs');
            const path = await import('node:path');
            const { fileURLToPath } = await import('node:url');
            const here = path.dirname(fileURLToPath(import.meta.url));
            const diskPath = path.resolve(here, '../assets/vde_qr_scenes.json.gz');
            if (fs.existsSync(diskPath)) {
                const parsed = await gunzipQrScenesBytes(fs.readFileSync(diskPath));
                if (parsed && Array.isArray(parsed.books)) {
                    qrScenesCache = parsed;
                    return qrScenesCache;
                }
            }
        } catch { /* browser env */ }
        return null;
    })();
    try {
        return await qrScenesPromise;
    } finally {
        qrScenesPromise = null;
    }
}

export function isQrScenesReady() {
    return Boolean(qrScenesCache && Array.isArray(qrScenesCache.books));
}

export function queryQrScenes({ keyword = '', book = '', page = 1, pageSize = 24 } = {}) {
    if (!isQrScenesReady()) {
        return { ready: false, totalScenes: 634, bookCount: 24, books: [], totalMatched: 0, page: 1, totalPages: 1, items: [] };
    }
    const kw = String(keyword || '').trim().toLowerCase();
    const bookFilter = String(book || '').trim();
    const matched = [];
    for (let bIdx = 0; bIdx < qrScenesCache.books.length; bIdx++) {
        const b = qrScenesCache.books[bIdx];
        if (bookFilter && b.book !== bookFilter) continue;
        const scenes = Array.isArray(b.scenes) ? b.scenes : [];
        for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
            const sc = scenes[sIdx];
            if (kw) {
                const hit = String(sc.title || '').toLowerCase().includes(kw)
                    || String(b.book || '').toLowerCase().includes(kw)
                    || String(sc.prompt || '').toLowerCase().includes(kw);
                if (!hit) continue;
            }
            matched.push({
                bIdx,
                sIdx,
                book: b.book,
                title: sc.title,
                prompt: sc.prompt,
                preview: String(sc.prompt || '').replace(/\s+/g, ' ').slice(0, 96),
            });
        }
    }
    const safeSize = Math.max(8, Math.min(60, Number(pageSize) || 24));
    const totalPages = Math.max(1, Math.ceil(matched.length / safeSize));
    const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
    const start = (safePage - 1) * safeSize;
    return {
        ready: true,
        totalScenes: Number(qrScenesCache.totalScenes) || matched.length,
        bookCount: qrScenesCache.books.length,
        books: qrScenesCache.books.map((b, idx) => ({ idx, book: b.book, count: Number(b.count) || (b.scenes || []).length })),
        totalMatched: matched.length,
        page: safePage,
        totalPages,
        items: matched.slice(start, start + safeSize),
    };
}

const BUILDER_OPTIONS = Object.freeze({
    who:    ['贴近对方身侧', '从背后环住对方', '俯身压近对方', '将对方揽进怀里', '在镜前托住对方'],
    where:  ['耳廓与后颈', '锁骨与肩颈', '胸前敏感处', '腰窝与小腹', '大腿内侧与腿根', '私密敏感带', '臀弧与腿弯', '脚踝与足弓'],
    action: ['缓缓摩挲', '低头细吻', '隔衣拨弄', '轻掐轻揉', '缓慢深探', '临界悬停寸止', '加快律动深顶'],
    pace:   ['放慢节奏试探呼吸', '时轻时重打乱节奏', '不急不躁持续施压', '趁对方失神顺势加重'],
    line:   ['低声问对方还撑得住吗', '贴耳拆穿对方身体的诚实反应', '柔声安抚让对方放松靠过来', '笑着要对方亲口说出想要什么'],
});

const EW_FOUR_FALLBACKS = Object.freeze([
    { key: 'fall',    icon: '🖤', label: '堕落', cls: 'is-fall',    fallback: '（放低防备顺从对手的压迫节奏，任由对方逐步试探底线并接管局势）' },
    { key: 'give',    icon: '💙', label: '白给', cls: 'is-give',    fallback: '（放弃无谓僵持，主动交出主导权并靠近承受对方的索取与压制）' },
    { key: 'worship', icon: '💗', label: '崇拜', cls: 'is-worship', fallback: '（直视对方居高临下的眼神，低声流露倾慕与折服，试探性贴近示好）' },
    { key: 'explore', icon: '🔪', label: '探索', cls: 'is-explore', fallback: '（冷静环顾四周环境与对手神态破绽，寻找脱身契机、线索或可用道具）' },
]);

const STEALTH_SCENE_LAMPS = Object.freeze([
    { id: 'phone_call', label: '通话偷情', prompt: '（趁着她正在接听熟人通话、极力维持平静嗓音的间隙，从背后无声贴近并轻触敏感处试探她的忍耐）' },
    { id: 'door_edge',  label: '隔门擦枪', prompt: '（门外仍有脚步与交谈声隐约传来，将她抵在门板内侧压低动作，仅借呼吸与体温逼近临界）' },
    { id: 'under_desk', label: '桌下盲区', prompt: '（桌面以上维持正经交谈神色，借着桌布与视线死角在桌下不动声色地探向她的腿弯与腰侧）' },
    { id: 'hide_trace', label: '事后藏痕', prompt: '（在旁人即将折返的前一刻匆忙替她拢好凌乱衣领与发丝，只留微红耳尖与尚未平复的呼吸）' },
]);

const CORRUPTION_QUADRANTS = Object.freeze([
    { rank: 'upper', intimacy: 'distant', label: '上位 × 疏离' },
    { rank: 'upper', intimacy: 'close',   label: '上位 × 亲近' },
    { rank: 'equal', intimacy: 'distant', label: '平级 × 疏离' },
    { rank: 'equal', intimacy: 'close',   label: '平级 × 亲近' },
    { rank: 'lower', intimacy: 'distant', label: '下位 × 疏离' },
    { rank: 'lower', intimacy: 'close',   label: '下位 × 亲近' },
]);

const KNOWLEDGE_MASTER_GATES = Object.freeze([
    { uid: 4903, label: '足控与鞋袜知识总闸', desc: '放行足部形色、鞋袜气味与足穴玩法词条库', redLock: false },
    { uid: 4908, label: '跨国多妈·媚黑与异种总闸', desc: '受二级红锁保护，放行扶她伪娘、跨国多妈、媚黑与异种词池', redLock: true },
    { uid: 4909, label: '人体改造·超凡与猎奇总闸', desc: '受二级红锁保护，放行人体改造、奇幻机关与秀色猎奇词池', redLock: true },
    { uid: 4948, label: '秀色与猎奇血腥总闸', desc: '受二级红锁保护，开启秀色女畜模拟时自动联动代开', redLock: true },
    { uid: 4951, label: '极端肉体改造总闸', desc: '受二级红锁保护，开启极端改造模拟时自动联动代开', redLock: true },
]);

const EMOJI_SUB_UIDS = [4952, 4953, 4954];
const CONTRAST_LVL_NAMES = ['关', '轻', '明', '极'];
const ACCESSORY_HINT_RE = /手套|袖套|眼镜|眼罩|头纱|发箍|丝袜|连裤袜|过膝袜|鞋|靴|高跟|项圈|口球|腿环|脚链|足|配饰/;

function esc(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function formatShortRoleLabel(rawName) {
    const orig = String(rawName ?? '').trim();
    if (!orig) return '当前出场角色';
    let s = orig
        .replace(/^(?:\s*(?:\[[^\]]{1,24}\]|【[^】]{1,24}】|\([^)]{1,16}\)))+\s*/g, '')
        .replace(/^[\s\-—–·•:：|]+/, '')
        .trim();
    if (!s) s = orig;
    const hasWordChar = /[\u4e00-\u9fffA-Za-z0-9]/.test(s);
    const chars = Array.from(s);
    if (!hasWordChar) {
        return chars.length > 6 ? `${chars.slice(0, 6).join('')}…` : s;
    }
    if (chars.length > 12) {
        return `${chars.slice(0, 12).join('')}…`;
    }
    return s;
}

export function mapLegacyDesireTab(rawTab) {
    const t = String(rawTab || '').trim();
    if (!t) return null;
    const legacy = {
        tab1: 'control',
        tab2: 'style',
        tab3: 'systems',
        tab4: 'worldbook',
        worldbook: 'worldbook',
        fetish: 'fetish',
        achievements: 'achievements',
        micro: 'quick',
        play: 'quick',
    };
    if (legacy[t]) return legacy[t];
    if (VDE_ENGINE_TABS.some(x => x.id === t)) return t;
    return null;
}

export function writeTextToChatInput(text, { sendMode = 'fill', writeMode = 'append' } = {}) {
    const clean = String(text || '').trim();
    if (!clean || typeof document === 'undefined') return false;
    const input = document.getElementById('send_textarea');
    if (!input) return false;
    const cur = String(input.value || '');
    const nextVal = (writeMode === 'append' && cur.trim())
        ? `${cur.replace(/\s+$/, '')}\n${clean}`
        : clean;
    try {
        const proto = typeof window !== 'undefined' ? window.HTMLTextAreaElement?.prototype : null;
        const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
        if (setter) setter.call(input, nextVal);
        else input.value = nextVal;
    } catch {
        input.value = nextVal;
    }
    try {
        if (typeof Event === 'function') {
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    } catch { /* ignore in minimal mocks */ }
    try { input.focus?.(); } catch { /* ignore */ }
    if (sendMode === 'send') {
        document.getElementById('send_but')?.click?.();
    }
    return true;
}

function isOutfitOrAccessoryEntry(entry) {
    if (!entry) return { isOutfit: false, isAccessory: false };
    const title = String(entry.comment || '');
    const keys = [...(entry.key || []), ...(entry.keysecondary || [])].join(' ');
    const isL1_2 = keys.includes('⟦L1_2⟧') || keys.includes('⟦L2_2_');
    const isL1_3 = keys.includes('⟦L1_3⟧') || keys.includes('⟦L2_3_');
    const hitAcc = isL1_3 || ACCESSORY_HINT_RE.test(title);
    const hitOut = isL1_2 || /服装|穿搭|制服|裙|衣|旗袍|女仆|水手|泳装|睡衣|外穿|着装/.test(title);
    return { isOutfit: hitOut || hitAcc, isAccessory: hitAcc || hitOut };
}

const localUi = {
    proseQuery: '',
    outfit575Open: false,
    outfit575Query: '',
    wbQuery: '',
    wbL2Token: '',
    wbL2Label: '',
    wbSuiteId: '',
    wbPage: 1,
    wbListResult: null,
    editorOpen: false,
    editorEntry: null,
    editorOffline: false,
    editorStatus: '',
    redLockPrompt: null,
    expandedSuites: {},
    expandedL1: {},
    apiTestStatus: '',
    apiModelList: [],
    previewPlayCardUid: null,
    addingCharOpen: false,
    desirePresetDraftName: '',
    dwForgeName: '',
    dwForgeTarget: '',
    dwForgeEffect: '',
    qrSceneBook: '',
    qrSceneQuery: '',
    qrScenePage: 1,
    v7Page: 1,
    hypnoTargetDraft: '',
    hypnoOrderDraft: '',
    hypnoRuleDraft: '',
    crestTargetDraft: '',
    renderRev: 0,
};

// ==================== Pure Switch Row (Strictly NO 原文 button) ====================

function renderSwitchRow(uid, title, desc = '', { redLock = false } = {}) {
    const on = DesireEngine.isUidEnabled(uid);
    return `
        <div class="vde-uid-row${on ? ' is-on' : ''}${redLock ? ' is-redlock' : ''}">
            <div class="vde-uid-main">
                <div class="vde-uid-title">${esc(title)} <span class="vde-uid-num">#${uid}</span>${redLock ? ' <span class="vde-badge-sm is-red">红锁</span>' : ''}</div>
                ${desc ? `<div class="vde-uid-desc">${esc(desc)}</div>` : ''}
            </div>
            <div class="vde-uid-ops">
                <button type="button" class="vde-switch${on ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${uid}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${esc(title)}"></button>
            </div>
        </div>
    `;
}

function renderConflictBanner() {
    const conflicts = DesireEngine.detectActiveConflicts();
    if (!conflicts || conflicts.length === 0) return '';
    return `
        <div class="vde-conflict-banner">
            <div class="vde-conflict-head">组合互斥提醒 (${conflicts.length})</div>
            ${conflicts.map(c => `<div class="vde-conflict-item is-${c.level}">${esc(c.text)}</div>`).join('')}
        </div>
    `;
}

// ==================== Sub-Tab 1: 总控 (control) ====================

function renderControlSection(de, sectionId) {
    if (sectionId === 'preset') {
        const allPresets = DesireEngine.getAllDesirePresets();
        const customPresets = allPresets.filter(p => !p.builtin);
        const activePreset = allPresets.find(p => p.id === de.activeDesirePresetId) || allPresets[0];
        const masterOn = de.engineMasterEnabled !== false;
        const aiProactiveOn = DesireEngine.isAiProactiveEnabled();
        const engineMode = de.worldbookEngineMode === 'native_worldbook' ? 'native_worldbook' : 'local_fast';
        const drawMode = de.localDrawMode === 'v9_stable_1' ? 'v9_stable_1' : '4c_inspire_3';
        const maxEnt = Number(de.localMaxTurnEntries) || 14;
        const scanDepth = Number(de.localScanDepth) || 2;
        const fastStats = DesireEngine.getFastIndexStats?.() || { ready: false, totalEntries: 22769 };
        const scanRep = DesireEngine.getLocalScanReport?.() || null;
        const wiHealth = inspectHostWorldInfoEngine();
        const maleOn = DesireEngine.isUidEnabled(9404);
        const femaleOn = DesireEngine.isUidEnabled(9405);

        const hitReportHtml = scanRep ? `
            <div class="vde-hit-report-box" style="margin-top:8px; padding:8px; border-radius:8px; background:rgba(15,23,42,0.55); border:1px solid rgba(56,189,248,0.22); font-size:11px; line-height:1.5;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
                    <strong style="color:#7dd3fc;">📋 本轮命中明细（${esc(String(scanRep.elapsedMs))}ms · 共 ${scanRep.constantCount + scanRep.selectedCount} 条 · ${scanRep.totalChars} 字）</strong>
                    <span class="vde-badge-sm">${scanRep.drawMode === '4c_inspire_3' ? '4C 三选灵感' : 'V9 纯稳态'}</span>
                </div>
                ${scanRep.anchorSummary ? `<div style="opacity:0.8; margin-bottom:4px;">落位：${esc(scanRep.anchorSummary)}</div>` : ''}
                ${scanRep.constantItems?.length ? `<div style="margin-bottom:3px;"><span style="color:#fbbf24;">常驻底盘：</span>${scanRep.constantItems.map(c => `#${c.uid} ${esc(c.comment)}`).join('、')}</div>` : ''}
                ${scanRep.mutexPicks?.length ? `<div style="margin-bottom:3px;"><span style="color:#f472b6;">互斥池（每池 1 条）：</span>${scanRep.mutexPicks.map(p => `[${esc(p.groupLabel)}] #${p.uid} ${esc(p.comment)}`).join('；')}</div>` : ''}
                ${scanRep.inspirePicks?.length ? `<div style="margin-bottom:3px;"><span style="color:#34d399;">灵感玩法池（候选自选）：</span>${scanRep.inspirePicks.map(g => `[${esc(g.groupLabel)} · 抽${g.picked.length}/${g.poolSize}] ${g.picked.map(x => `#${x.uid} ${esc(x.comment)}`).join(' / ')}`).join('；')}</div>` : ''}
                ${scanRep.fetishHits?.length ? `<div><span style="color:#fde047;">性癖百科（1:1 非随机 · ${scanRep.fetishHits.length} 条）：</span>${scanRep.fetishHits.map(f => `[${esc(f.vol)}卷${f.pinned ? '·常驻' : ''}] ${esc(f.title)}`).join('、')}</div>` : ''}
            </div>
        ` : `<div class="vde-hint-line" style="margin-top:6px;">发送任意一条消息后，此处实时显示本轮毫秒级扫描耗时、各池抽中词条、性癖百科命中与昆仑缝合位落点</div>`;

        return `
            <div class="vde-sec-card vde-master-hero-card${masterOn ? ' is-on' : ' is-off'}">
                <div class="vde-master-hero-row">
                    <div class="vde-master-hero-info">
                        <div class="vde-master-hero-title">🦋 启用欲望引擎</div>
                        <div class="vde-master-hero-sub">${masterOn
                            ? '已激活：本地极速词库 + 3,074 性癖百科 + 实时状态就绪'
                            : '已完全停用：零提示词注入 · 零后台扫描 · 零成就弹窗'}</div>
                    </div>
                    <button type="button" class="vde-switch vde-switch-lg${masterOn ? ' is-on' : ''}" data-vde-act="toggle-master" aria-pressed="${masterOn ? 'true' : 'false'}" aria-label="启用欲望引擎"></button>
                </div>
            </div>

            <div class="vde-sec-card vde-preset-hero-card">
                <div class="vde-sec-head">
                    <span>欲望系统预设（第 1 层）</span>
                    <span class="vde-badge-sm is-accent">${esc(activePreset?.name || 'V9 默认预设')}</span>
                </div>
                <div class="vde-inline-form">
                    <button type="button" class="vde-btn-primary" data-vde-act="apply-desire-preset" data-val="v9_default" style="flex:1;">🌟 恢复 V9 默认预设</button>
                </div>
                <div class="vde-inline-form">
                    <select class="vde-input-sm vde-desire-preset-sel" style="flex:1; min-width:0;">
                        <option value="v9_default"${de.activeDesirePresetId === 'v9_default' ? ' selected' : ''}>🌟 V9 默认预设（55 项纯净基准）</option>
                        ${customPresets.map(p => `<option value="${esc(p.id)}"${de.activeDesirePresetId === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}
                    </select>
                    <button type="button" class="vde-btn-xs" data-vde-act="load-selected-desire-preset">切换</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="del-selected-desire-preset">删</button>
                </div>
                <div class="vde-inline-form">
                    <input type="text" class="vde-input-sm vde-desire-preset-name-inp" value="${esc(localUi.desirePresetDraftName)}" placeholder="保存当前欲望系统配置为新预设…" style="flex:1; min-width:0;" />
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="save-desire-preset">保存预设</button>
                </div>
                <div class="vde-uid-row${aiProactiveOn ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">🔥 AI 主动推进（打破日常矜持主动发车）</div>
                        <div class="vde-uid-desc">默认关闭（完全交给主预设的防发情与触发阈值）；开启后在昆仑缝合位精准放行角色主动撩拨推进（UID #9397）</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${aiProactiveOn ? ' is-on' : ''}" data-vde-act="toggle-ai-proactive" aria-pressed="${aiProactiveOn ? 'true' : 'false'}" aria-label="AI 主动推进"></button>
                    </div>
                </div>
            </div>

            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>⚡ 词库驱动引擎与分层抽签（0 API）</span>
                    <span class="vde-badge-sm is-cyan">${engineMode === 'local_fast' ? (fastStats.ready ? '极速索引就绪' : '索引加载中') : '原生世界书'}</span>
                </div>
                <div class="vde-seg-group">
                    <button type="button" class="vde-seg-btn${engineMode === 'local_fast' ? ' is-on' : ''}" data-vde-act="set-wb-engine-mode" data-val="local_fast">⚡ 插件极速自扫 (默认)</button>
                    <button type="button" class="vde-seg-btn${engineMode === 'native_worldbook' ? ' is-on' : ''}" data-vde-act="set-wb-engine-mode" data-val="native_worldbook">📚 酒馆原生世界书</button>
                </div>
                <div class="vde-hint-line">${engineMode === 'local_fast'
                    ? '自动卸下 70MB 原生大书告别手机卡顿；内存毫秒级自扫 22,769 条并自动正向兼容角色卡世界书，精准插在聊天 @D2 与昆仑缝合锚点前'
                    : '兼容模式：由酒馆原生世界书引擎全量扫描 70MB 内置大书（支持在酒馆原生世界书列表查看）'}</div>

                ${engineMode === 'local_fast' ? `
                    <div class="vde-sub-lbl" style="margin-top:8px;">分层抽签发散档位</div>
                    <div class="vde-seg-group">
                        <button type="button" class="vde-seg-btn${drawMode === '4c_inspire_3' ? ' is-on' : ''}" data-vde-act="set-local-draw-mode" data-val="4c_inspire_3">🎯 4C 灵感三选（互斥1 · 玩法抽3择优）</button>
                        <button type="button" class="vde-seg-btn${drawMode === 'v9_stable_1' ? ' is-on' : ''}" data-vde-act="set-local-draw-mode" data-val="v9_stable_1">🛡️ V9 纯稳态（全池每池 1 条）</button>
                    </div>
                    <div class="vde-inline-form" style="margin-top:6px; flex-wrap:wrap; gap:6px; align-items:center;">
                        <span style="font-size:11px; opacity:0.85;">单轮条数上限：</span>
                        ${[8, 10, 12, 14, 18].map(n => `<button type="button" class="vde-mini-chip${maxEnt === n ? ' is-on' : ''}" data-vde-act="set-local-max-entries" data-val="${n}">${n} 条</button>`).join('')}
                        <span style="font-size:11px; opacity:0.85; margin-left:6px;">扫楼深度：</span>
                        ${[1, 2, 3, 4].map(d => `<button type="button" class="vde-mini-chip${scanDepth === d ? ' is-on' : ''}" data-vde-act="set-local-scan-depth" data-val="${d}">${d} 楼</button>`).join('')}
                    </div>
                    ${hitReportHtml}
                ` : ''}

                <div class="vde-inline-form" style="margin-top:8px;">
                    <button type="button" class="vde-btn-xs" data-vde-act="export-clean-wb" style="flex:1;">📤 导出净化版标准酒馆世界书 (.json)</button>
                </div>
            </div>

            ${wiHealth.needsCalibration && engineMode === 'native_worldbook' ? `
                <div class="vde-sec-card vde-wi-warn-card">
                    <div class="vde-sec-head">
                        <span>宿主世界书递归体检提醒</span>
                        <span class="vde-badge-sm is-gold">建议校准</span>
                    </div>
                    <div class="vde-hint-line">${esc(wiHealth.warnings.join('；'))}</div>
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="calibrate-host-wi">一键开启宿主递归扫描</button>
                </div>
            ` : ''}

            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>性向与互动基调</span>
                    <span class="vde-badge-sm">${maleOn ? '男性向' : femaleOn ? '女性向' : '0 注入'}</span>
                </div>
                <div class="vde-orient-pair" role="group" aria-label="性向切换">
                    <button type="button" class="vde-orient-pill${maleOn ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="9404" aria-pressed="${maleOn ? 'true' : 'false'}">男性向</button>
                    <button type="button" class="vde-orient-pill${femaleOn ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="9405" aria-pressed="${femaleOn ? 'true' : 'false'}">女性向</button>
                </div>
                <div class="vde-hint-line">仅提供互斥两项；再次点击已点亮项即可熄灭，双灭状态下保持零性向偏置注入</div>
                <div class="vde-uid-row${de.postCumLock ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">射后防跳时段收场锁</div>
                        <div class="vde-uid-desc">高潮或泄身后保留呼吸交错与贴靠余温，禁止擅自跳时段结束</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${de.postCumLock ? ' is-on' : ''}" data-vde-act="toggle-post-cum-lock" aria-pressed="${de.postCumLock ? 'true' : 'false'}" aria-label="射后防跳时段收场锁"></button>
                    </div>
                </div>
            </div>
        `;
    }

    if (sectionId === 'power') {
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>权力位阶（按需叠加，再点取消）</span></div>
                ${TAB1_SUBJECT_SPEC.powerStructure.map(it => renderSwitchRow(it.uid, it.label, it.desc)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>角色主动性（与 AI 矜持慢热自动互斥）</span></div>
                ${TAB1_SUBJECT_SPEC.agency.map(it => renderSwitchRow(it.uid, it.label, it.desc)).join('')}
            </div>
        `;
    }

    if (sectionId === 'guard') {
        const roles = DesireEngine.scanPresentRoles();
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>角色保护 · 禁涩保护与焦点名单</span></div>
                <div class="vde-inline-form">
                    <input type="text" class="vde-input-sm vde-add-role-inp" placeholder="输入在场角色名添加保护或焦点…" style="flex:1; min-width:0;" />
                    <button type="button" class="vde-btn-xs" data-vde-act="add-guard-role">添加</button>
                </div>
                <div class="vde-role-list">
                    ${roles.length === 0 ? '<div class="vde-empty-box">暂无检测到的在场角色，可手动添加人名</div>' : roles.map(nm => {
                        const tag = de.roleGuardrails[nm] || 'normal';
                        return `
                            <div class="vde-role-row">
                                <span class="vde-role-nm">${esc(formatShortRoleLabel(nm))}</span>
                                <div class="vde-seg-group">
                                    <button type="button" class="vde-seg-btn${tag === 'normal' ? ' is-on' : ''}" data-vde-act="set-role-guard" data-role="${esc(nm)}" data-val="normal">正常</button>
                                    <button type="button" class="vde-seg-btn${tag === 'focus' ? ' is-on is-focus' : ''}" data-vde-act="set-role-guard" data-role="${esc(nm)}" data-val="focus">焦点</button>
                                    <button type="button" class="vde-seg-btn${tag === 'block' ? ' is-on is-block' : ''}" data-vde-act="set-role-guard" data-role="${esc(nm)}" data-val="block">BLOCK</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>叙事护栏 5 项</span></div>
                ${TAB1_SUBJECT_SPEC.guardrails.map(it => renderSwitchRow(it.uid, it.label, it.desc)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>题材安全与知识总闸（知识常驻主库 · 红锁按需放行）</span></div>
                ${KNOWLEDGE_MASTER_GATES.map(g => renderSwitchRow(g.uid, g.label, g.desc, { redLock: g.redLock })).join('')}
                <div class="vde-sub-lbl">深渊特癖分池开关 (4 池)</div>
                ${ABYSS_POOLS_4.map(pool => {
                    const on = pool.uids.every(u => DesireEngine.isUidEnabled(u));
                    return `
                        <div class="vde-uid-row${on ? ' is-on' : ''}${pool.redLock ? ' is-redlock' : ''}">
                            <div class="vde-uid-main">
                                <div class="vde-uid-title">${esc(pool.label)} ${pool.redLock ? '<span class="vde-badge-sm is-red">红锁</span>' : ''}</div>
                                <div class="vde-uid-desc">关联词条：${pool.uids.map(u => `#${u}`).join('、')}</div>
                            </div>
                            <div class="vde-uid-ops">
                                <button type="button" class="vde-switch${on ? ' is-on' : ''}" data-vde-act="toggle-abyss" data-pool="${pool.id}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${esc(pool.label)}"></button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    // advanced
    const apiModeHtml = Object.entries(DESIRE_API_MODE_META).map(([modeId, meta]) => `
        <button type="button" class="vde-seg-btn${de.apiMode === modeId ? ' is-on' : ''}" data-vde-act="set-api-mode" data-val="${modeId}" title="${esc(meta.label)}">${esc(meta.short)}</button>
    `).join('');

    const dedicatedBox = de.apiMode === 'dedicated' ? `
        <div class="vde-ded-api-box">
            <div class="vde-ded-row">
                <select class="vde-input-sm" data-vde-field="dedicatedApi.apiType" style="width:96px;">
                    <option value="openai"${de.dedicatedApi.apiType !== 'native' ? ' selected' : ''}>OpenAI</option>
                    <option value="native"${de.dedicatedApi.apiType === 'native' ? ' selected' : ''}>Gemini原生</option>
                </select>
                <input type="text" class="vde-input-sm" data-vde-field="dedicatedApi.baseUrl" value="${esc(de.dedicatedApi.baseUrl)}" placeholder="Base URL (https://.../v1)" style="flex:1; min-width:0;" />
            </div>
            <div class="vde-ded-row">
                <input type="password" class="vde-input-sm" data-vde-field="dedicatedApi.apiKey" value="${esc(de.dedicatedApi.apiKey)}" placeholder="API Key" style="flex:1; min-width:0;" />
                <input type="text" class="vde-input-sm" data-vde-field="dedicatedApi.model" value="${esc(de.dedicatedApi.model)}" placeholder="模型名" style="flex:1; min-width:0;" />
            </div>
            <div class="vde-chip-row">
                <button type="button" class="vde-btn-xs" data-vde-act="ded-fetch-models">拉取模型</button>
                <button type="button" class="vde-btn-xs" data-vde-act="ded-test-api">测试连接</button>
            </div>
            ${localUi.apiModelList.length > 0 ? `
                <select class="vde-input-sm" data-vde-act-change="ded-pick-model" style="width:100%;">
                    <option value="">选择已拉取模型 (${localUi.apiModelList.length})</option>
                    ${localUi.apiModelList.map(m => `<option value="${esc(m)}"${de.dedicatedApi.model === m ? ' selected' : ''}>${esc(m)}</option>`).join('')}
                </select>
            ` : ''}
            ${localUi.apiTestStatus ? `<div class="vde-hint-line">${esc(localUi.apiTestStatus)}</div>` : ''}
        </div>
    ` : '';

    return `
        <div class="vde-sec-card">
            <div class="vde-sec-head">
                <span>状态同步 API 路由</span>
                <span class="vde-badge-sm is-cyan">${esc(DESIRE_API_MODE_META[de.apiMode]?.short || '不用API')}</span>
            </div>
            <div class="vde-seg-group vde-seg-wrap">${apiModeHtml}</div>
            <div class="vde-hint-line">${esc(DESIRE_API_MODE_META[de.apiMode]?.label || '')}</div>
            ${dedicatedBox}
        </div>
        <div class="vde-sec-card">
            <div class="vde-sec-head">
                <span>提示词挂载槽位</span>
                <span class="vde-badge-sm">${de.promptAnchorMode === 'post_history' ? '后置高优锚点' : '聊天末端锚点'}</span>
            </div>
            <div class="vde-seg-group">
                <button type="button" class="vde-seg-btn${de.promptAnchorMode !== 'post_history' ? ' is-on' : ''}" data-vde-act="set-anchor-mode" data-val="chat_tail">聊天末端锚点</button>
                <button type="button" class="vde-seg-btn${de.promptAnchorMode === 'post_history' ? ' is-on' : ''}" data-vde-act="set-anchor-mode" data-val="post_history">后置高优锚点</button>
            </div>
            <div class="vde-hint-line">若外部预设的后置指令较强，可切换至后置高权重槽位确保指令压住底盘</div>
        </div>
        <div class="vde-sec-card">
            <div class="vde-sec-head"><span>RP 思维链辅助与视角立场</span></div>
            ${TAB1_SUBJECT_SPEC.rpCotEngines.map(it => renderSwitchRow(it.uid, it.label)).join('')}
            ${TAB1_SUBJECT_SPEC.povHelpers.map(it => renderSwitchRow(it.uid, it.label)).join('')}
        </div>
    `;
}

// ==================== Sub-Tab 2: 风格 (style) ====================

function renderFlirt643Console(de) {
    const spec = FLIRT_643_ROUTER_SPEC || {};
    const st = de.flirt643State || {};
    const styles = spec.styles || [];
    const intensities = spec.intensities || [];
    const heats = spec.talkHeat || [];
    const modes = spec.modes || [];
    const activeMode = modes.find(m => m.id === st.modeId) || modes[0] || { id: '', title: '', details: [] };
    const presets = spec.corpusPresets || [];
    const qModes = spec.quoteModes || [];
    const qBanks = spec.quoteBanks || [];
    const c2On = Boolean(de.enabledSystems?.C2_flirt_643_router);

    return `
        <div class="vde-sec-card${c2On ? ' is-on' : ''}">
            <div class="vde-sec-head">
                <span>C2 双人情话与脏话聊骚增强库（直推生效）</span>
                <button type="button" class="vde-switch${c2On ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="C2_flirt_643_router" aria-pressed="${c2On ? 'true' : 'false'}" aria-label="双人情话与脏话聊骚增强库"></button>
            </div>
            <div class="vde-hint-line">开启后通过后端映射表直推词条细则生效，在任意标准 ST 或 Luker 上无需二次递归即可直接生效</div>
            ${c2On ? `
                <div class="vde-flirt-box">
                    <div class="vde-micro-lbl">8 调性风格 (${esc(st.style || '甜撩')})</div>
                    <div class="vde-chip-row">
                        ${styles.map(s => `<button type="button" class="vde-mini-chip${st.style === s ? ' is-on' : ''}" data-vde-act="flirt-set" data-field="style" data-val="${esc(s)}">${esc(s)}</button>`).join('')}
                    </div>
                    <div class="vde-flirt-row2">
                        <div>
                            <div class="vde-micro-lbl">4 档强度</div>
                            <div class="vde-chip-row">
                                ${intensities.map(x => `<button type="button" class="vde-mini-chip${st.intensity === x ? ' is-on' : ''}" data-vde-act="flirt-set" data-field="intensity" data-val="${esc(x)}">${esc(x)}</button>`).join('')}
                            </div>
                        </div>
                        <div>
                            <div class="vde-micro-lbl">4 档语感热度</div>
                            <div class="vde-chip-row">
                                ${heats.map(x => `<button type="button" class="vde-mini-chip${st.talkHeat === x ? ' is-on' : ''}" data-vde-act="flirt-set" data-field="talkHeat" data-val="${esc(x)}">${esc(x)}</button>`).join('')}
                            </div>
                        </div>
                    </div>
                    <div class="vde-micro-lbl">16 类任务包（当前：${esc(activeMode.title)}）</div>
                    <div class="vde-flirt-modes-rail">
                        ${modes.map(m => `<button type="button" class="vde-mini-chip${activeMode.id === m.id ? ' is-on' : ''}" data-vde-act="flirt-mode" data-val="${esc(m.id)}">${esc(m.title)}</button>`).join('')}
                    </div>
                    <div class="vde-flirt-details-box">
                        <div class="vde-chip-row">
                            ${(activeMode.details || []).slice(0, 12).map((d, idx) => {
                                const on = st.detailTag === d.tag;
                                return `<button type="button" class="vde-mini-chip${on ? ' is-on' : ''}" data-vde-act="flirt-detail" data-mode="${esc(activeMode.id)}" data-idx="${idx}" title="${esc(d.prompt)}">${esc(d.label)}</button>`;
                            }).join('')}
                        </div>
                        ${st.detailTag ? `
                            <div class="vde-flirt-active-detail">
                                <span><b>[${esc(st.detailTag)}]</b> ${esc(st.detailPrompt || '')}</span>
                                <button type="button" class="vde-btn-xs is-accent" data-vde-act="flirt-fill-detail">填入引子</button>
                            </div>
                        ` : ''}
                    </div>
                    <div class="vde-micro-lbl">语料预设与金句库</div>
                    <div class="vde-chip-row">
                        ${presets.map(p => `<button type="button" class="vde-mini-chip${st.corpusToken === p.token ? ' is-on' : ''}" data-vde-act="flirt-set" data-field="corpusToken" data-val="${esc(p.token)}" title="${esc(p.desc)}">${esc(p.label)}</button>`).join('')}
                    </div>
                    <div class="vde-flirt-quote-row">
                        <div class="vde-seg-group">
                            ${qModes.map(qm => `<button type="button" class="vde-seg-btn${(st.quoteMode || 'OFF') === qm.id ? ' is-on' : ''}" data-vde-act="flirt-set" data-field="quoteMode" data-val="${esc(qm.id)}">${esc(qm.label)}</button>`).join('')}
                        </div>
                        ${st.quoteMode && st.quoteMode !== 'OFF' ? `
                            <select class="vde-input-sm" data-vde-act-change="flirt-quote-bank" style="flex:1; min-width:110px;">
                                ${qBanks.map(qb => `<option value="${esc(qb.token)}"${st.quoteBankToken === qb.token ? ' selected' : ''}>${esc(qb.label)}</option>`).join('')}
                            </select>
                        ` : ''}
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

function renderStyleSection(de, sectionId) {
    if (sectionId === 'prose') {
        const q = String(localUi.proseQuery || '').trim().toLowerCase();
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>导演文风底色库 (${PROSE_STYLES.length} 款 · ${PROSE_STYLE_FOLDERS.length} 分类夹)</span>
                    <div class="vde-seg-group">
                        <button type="button" class="vde-seg-btn${de.proseMixMode === 'single' ? ' is-on' : ''}" data-vde-act="set-prose-mix" data-val="single">单选</button>
                        <button type="button" class="vde-seg-btn${de.proseMixMode === 'dual' ? ' is-on' : ''}" data-vde-act="set-prose-mix" data-val="dual">双混搭(2)</button>
                    </div>
                </div>
                <input type="search" class="vde-input-sm" data-vde-search="prose" value="${esc(localUi.proseQuery)}" placeholder="搜 ${PROSE_STYLES.length} 款导演文风名称或 UID…" style="width:100%;" />
                ${PROSE_STYLE_FOLDERS.map(folder => {
                    const list = PROSE_STYLES.filter(p => p.folder === folder.id && (!q || p.label.toLowerCase().includes(q) || String(p.uid).includes(q)));
                    if (q && list.length === 0) return '';
                    const onCnt = list.filter(p => DesireEngine.isUidEnabled(p.uid)).length;
                    const openAttr = (q || onCnt > 0 || folder.id === 'folder_a_slowburn') ? ' open' : '';
                    return `
                        <details class="vde-folder"${openAttr}>
                            <summary class="vde-folder-sum"><span>${esc(folder.label)} (${list.length})</span><span class="vde-badge-sm">${onCnt > 0 ? `已开 ${onCnt}` : '▾'}</span></summary>
                            <div class="vde-folder-body">
                                ${list.map(p => renderSwitchRow(p.uid, p.label, p.orientalOnly ? '东方语境特化' : '')).join('')}
                            </div>
                        </details>
                    `;
                }).join('')}
            </div>
        `;
    }

    if (sectionId === 'voice') {
        return `
            ${renderFlirt643Console(de)}
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>12 款人设语态 (#8..#19)</span></div>
                ${PERSONA_VOICES.map(v => renderSwitchRow(v.uid, v.label)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>8 档情话调性</span></div>
                ${FLIRT_TONES.map(t => renderSwitchRow(t.uid, t.label, t.desc)).join('')}
            </div>
        `;
    }

    if (sectionId === 'contrast') {
        const activeAx = Object.values(de.contrastAxes || {}).filter(v => Number(v) > 0).length;
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>17 组表里反差轴（已开 ${activeAx}/17）</span>
                    <button type="button" class="vde-btn-xs" data-vde-act="clear-contrast">一键归零</button>
                </div>
                ${CONTRAST_AXES_GROUPS.map((grp, idx) => `
                    <details class="vde-folder"${idx === 0 ? ' open' : ''}>
                        <summary class="vde-folder-sum"><span>${esc(grp.label)} (${grp.axes.length})</span><span>▾</span></summary>
                        <div class="vde-folder-body">
                            ${grp.axes.map(ax => {
                                const lv = Number(de.contrastAxes?.[ax.id] || 0);
                                return `
                                    <div class="vde-axis-row">
                                        <div class="vde-axis-lbl"><b>${esc(ax.label)}</b> <span>${esc(ax.low)} ⇄ ${esc(ax.high)}</span></div>
                                        <div class="vde-seg-group">
                                            ${[0, 1, 2, 3].map(n => `
                                                <button type="button" class="vde-seg-btn${lv === n ? ' is-on' : ''}" data-vde-act="set-contrast" data-axis="${ax.id}" data-val="${n}">${CONTRAST_LVL_NAMES[n]}</button>
                                            `).join('')}
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </details>
                `).join('')}
            </div>
        `;
    }

    if (sectionId === 'sensory') {
        const sensorySuites = Object.values(SYSTEM_SUITES_14).filter(s => s.tabCategory === 'style' && s.id !== 'C2_flirt_643_router');
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>感官细节增强包 (${sensorySuites.length} 套)</span>
                    <span class="vde-badge-sm">智能联动知识闸门</span>
                </div>
                <div class="vde-suite-list">
                    ${sensorySuites.map(s => {
                        const isOn = Boolean(de.enabledSystems?.[s.id]);
                        const gateHint = Array.isArray(s.linkedGateUids) && s.linkedGateUids.length > 0
                            ? `开启自动代开总闸 ${s.linkedGateUids.map(u => `#${u}`).join('、')}`
                            : '';
                        return `
                            <div class="vde-suite-card${isOn ? ' is-on' : ''}">
                                <div class="vde-suite-head">
                                    <div class="vde-suite-title-wrap">
                                        <span class="vde-suite-title">${esc(s.title)}</span>
                                        <span class="vde-badge-sm">${esc(s.badge)}</span>
                                    </div>
                                    <button type="button" class="vde-switch${isOn ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="${s.id}" aria-pressed="${isOn ? 'true' : 'false'}" aria-label="${esc(s.title)}"></button>
                                </div>
                                <div class="vde-suite-desc">${esc(s.desc)}</div>
                                ${gateHint ? `<div class="vde-hint-line">${esc(gateHint)}</div>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>7 项身体微距特化与声线符号</span></div>
                ${BODY_CLOSEUPS.map(b => renderSwitchRow(b.uid, b.label, b.desc)).join('')}
                ${VOICE_AND_SYMBOL_FX.map(v => renderSwitchRow(v.uid, v.label)).join('')}
                <div class="vde-sub-lbl">Emoji 细分规则子项 (#4952..#4954)</div>
                ${EMOJI_SUB_UIDS.map(u => renderSwitchRow(u, V10_4_UID_LABELS[String(u)] || `Emoji 子项 #${u}`)).join('')}
            </div>
        `;
    }

    // outfit
    return renderOutfitDispatchBlock(de);
}

export function searchAllOutfitsAndAccessories(query = '', { limit = 40 } = {}) {
    const de = getDesireState();
    const q = String(query || '').trim().toLowerCase();
    const seen = new Set();
    const combined = [];

    // 1. Built-in V1.2 L1_2 (outfits) + L1_3 (stockings/shoes/gloves/glasses/fetish accessories)
    let v12Total = 0;
    if (isFastIndexReady()) {
        const v12Res = queryLocalLexiconEntries({
            keyword: q,
            l1Token: ['⟦L1_2⟧', '⟦L1_3⟧'],
            excludeRelay: true,
            uidStates: de.uidStates || {},
            localOverrides: de.localEntryOverrides || null,
            limit: 0,
        });
        for (const it of (v12Res.items || [])) {
            if (it.reqGateUid > 0 && !DesireEngine.isUidEnabled(it.reqGateUid)) continue;
            v12Total += 1;
            const title = String(it.comment || `词条 #${it.uid}`).trim();
            const normKey = title.toLowerCase();
            if (seen.has(normKey)) continue;
            seen.add(normKey);
            if (!limit || combined.length < limit) {
                combined.push({
                    src: 'v12',
                    id: String(it.uid),
                    uid: it.uid,
                    name: title,
                    badge: it.groupLabel || (it.group?.includes('acc') || it.group?.includes('sock') ? 'V1.2 单品' : 'V1.2 穿搭'),
                    description: String(it.contentPreview || '').replace(/\s+/g, ' ').slice(0, 96),
                });
            }
        }
    }

    // 2. Classic 575 Outfit Manager catalog (full backwards compatibility)
    const matched575 = q
        ? OUTFIT_MANAGER_575.filter(o =>
            String(o.name || '').toLowerCase().includes(q) ||
            String(o.category || '').toLowerCase().includes(q) ||
            String(o.style || '').toLowerCase().includes(q) ||
            String(o.description || '').toLowerCase().includes(q)
        )
        : OUTFIT_MANAGER_575;

    for (const o of matched575) {
        const normKey = String(o.name || '').trim().toLowerCase();
        if (seen.has(normKey)) continue;
        seen.add(normKey);
        if (!limit || combined.length < limit) {
            combined.push({
                src: 'outfit_575',
                id: String(o.id),
                uid: null,
                name: o.name,
                badge: o.category || o.style || '575 精选',
                description: String(o.description || '').slice(0, 96),
            });
        }
    }

    return {
        total: v12Total + matched575.length,
        v12Total,
        classicTotal: matched575.length,
        items: limit ? combined.slice(0, limit) : combined,
    };
}

function renderOutfitDispatchBlock(de) {
    const q = String(localUi.outfit575Query || '').trim();
    const res = localUi.outfit575Open ? searchAllOutfitsAndAccessories(q, { limit: 40 }) : null;
    const totalBadge = res
        ? `${res.total.toLocaleString('en-US')} 条`
        : (isFastIndexReady() ? '4,628+ 条 V1.2' : '575+ 条');

    return `
        <div class="vde-sec-card">
            <div class="vde-sec-head"><span>4 态换装模式</span></div>
            <div class="vde-mode-list">
                ${OUTFIT_MODES_4.map(m => `
                    <button type="button" class="vde-mode-item${de.outfitMode === m.id ? ' is-on' : ''}" data-vde-act="set-outfit-mode" data-val="${m.id}">
                        <span>${de.outfitMode === m.id ? '●' : '○'} ${esc(m.label)}</span>
                        ${m.uid !== null ? `<span class="vde-uid-num">#${m.uid}</span>` : ''}
                    </button>
                `).join('')}
            </div>
        </div>
        <div class="vde-sec-card">
            <div class="vde-sec-head"><span>外穿与局部恋物单品分离钉选槽（按聊天独立）</span></div>
            <div class="vde-pin-slot-line">
                <span class="vde-micro-lbl">外穿槽 (1)：</span>
                ${de.pinnedOuterOutfit
                    ? `<span class="vde-pin-tag">${esc(de.pinnedOuterOutfit.title)} <button type="button" data-vde-act="unpin-outer">✕</button></span>`
                    : '<span class="vde-hint-line">未钉选（可从下方直搜或独立「词库」页钉入）</span>'}
            </div>
            <div class="vde-pin-slot-line">
                <span class="vde-micro-lbl">局部单品槽 (${(de.pinnedAccessories || []).length}/3)：</span>
                ${(de.pinnedAccessories || []).length > 0
                    ? `<div class="vde-pin-tags">${de.pinnedAccessories.map(a => `<span class="vde-pin-tag is-acc">${esc(a.title)} <button type="button" data-vde-act="unpin-acc" data-id="${esc(a.id)}">✕</button></span>`).join('')}</div>`
                    : '<span class="vde-hint-line">未叠挂</span>'}
            </div>
            <div class="vde-chip-row">
                ${QUICK_ACCESSORY_PRESETS.map(p => {
                    const active = (de.pinnedAccessories || []).some(a => a.id === p.id);
                    return `<button type="button" class="vde-mini-chip${active ? ' is-on' : ''}" data-vde-act="toggle-acc-preset" data-id="${p.id}">${active ? '✓ ' : '+ '}${esc(p.title)}</button>`;
                }).join('')}
            </div>
        </div>
        <div class="vde-sec-card">
            <div class="vde-sec-head">
                <span>穿搭与恋物单品全库速搜 <span class="vde-badge-sm">${esc(totalBadge)}</span></span>
                <button type="button" class="vde-btn-xs" data-vde-act="toggle-575">${localUi.outfit575Open ? '收起' : '展开搜衣'}</button>
            </div>
            ${localUi.outfit575Open ? `
                <input type="search" class="vde-input-sm" data-vde-search="outfit575" value="${esc(localUi.outfit575Query)}" placeholder="搜 V1.2 穿搭/丝袜/高跟/手套/眼镜/575 精选（如 旗袍/黑丝/女仆）…" style="width:100%;" />
                <div class="vde-outfit575-list">
                    ${res.items.length === 0 ? '<div class="vde-empty-box">未找到匹配的穿搭或单品，请更换关键词</div>' : res.items.map(o => `
                        <div class="vde-outfit575-row">
                            <div class="vde-uid-main">
                                <div class="vde-uid-title">${esc(o.name)} <span class="vde-badge-sm">${esc(o.badge)}</span></div>
                                <div class="vde-uid-desc">${esc(o.description)}</div>
                            </div>
                            <div class="vde-outfit-dual-ops">
                                <button type="button" class="vde-btn-xs is-accent" data-vde-act="pin-outfit-entry" data-src="${esc(o.src)}" data-id="${esc(o.id)}">钉外穿</button>
                                <button type="button" class="vde-btn-xs" data-vde-act="pin-acc-entry" data-src="${esc(o.src)}" data-id="${esc(o.id)}">叠挂单品</button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            ` : '<div class="vde-hint-line">展开直搜 V1.2 全量穿搭与恋物单品（含 575 精选），一键钉入外穿槽或叠挂局部单品槽</div>'}
        </div>
    `;
}

// ==================== Sub-Tab 3: 系统 (systems — Pure 10 Mechanics Suites) ====================

function renderEvilWomanSubConfig(s) {
    const weapons = Array.isArray(s.weapons) ? s.weapons : [];
    const facilities = Array.isArray(s.facilities) ? s.facilities : [];
    const identities = Array.isArray(s.identities) ? s.identities : [];
    const activeW = weapons.filter(w => DesireEngine.isUidEnabled(w.uid)).length;
    const activeF = facilities.filter(f => DesireEngine.isUidEnabled(f.uid)).length;
    const activeId = identities.find(x => DesireEngine.isUidEnabled(x.uid));

    return `
        <div class="vde-ew-config-stack">
            <div class="vde-chip-row" style="margin-bottom:4px;">
                <button type="button" class="vde-btn-xs is-accent" data-vde-act="apply-opt-pack" data-pack="vde_evil_woman_4color">⚔️ 一键应用恶女四色选项包</button>
            </div>
            <details class="vde-folder">
                <summary class="vde-folder-sum"><span>① 恶女专属武装（5 选开）</span><span class="vde-badge-sm">${activeW}/${weapons.length}</span></summary>
                <div class="vde-folder-body">
                    ${weapons.map(w => renderSwitchRow(w.uid, w.label, '专武法则词条')).join('')}
                </div>
            </details>
            <details class="vde-folder">
                <summary class="vde-folder-sum"><span>② 黑市商店与锻造工坊设施（可选）</span><span class="vde-badge-sm">${activeF}/${facilities.length}</span></summary>
                <div class="vde-folder-body">
                    ${facilities.map(f => renderSwitchRow(f.uid, f.label, f.core ? '核心城镇设施' : '可选扩展地点')).join('')}
                </div>
            </details>
            <details class="vde-folder">
                <summary class="vde-folder-sum"><span>③ 空白卡开局主角身份（7 项单选互斥）</span><span class="vde-badge-sm">${activeId ? esc(activeId.label) : '全关'}</span></summary>
                <div class="vde-folder-body">
                    <div class="vde-hint-line">常规有主控设定的角色卡保持全关即可，仅在空白开局卡中单选一项</div>
                    <div class="vde-ew-id-grid">
                        ${identities.map(idItem => {
                            const on = DesireEngine.isUidEnabled(idItem.uid);
                            return `
                                <button type="button" class="vde-ew-id-card${on ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${idItem.uid}" title="${esc(idItem.fullLabel || idItem.label)}">
                                    <span class="vde-ew-id-name">${on ? '◆ ' : '◇ '}${esc(idItem.label)}</span>
                                    <span class="vde-uid-num">#${idItem.uid}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            </details>
        </div>
    `;
}

function renderSystemsTab(de) {
    const suites = Object.values(SYSTEM_SUITES_14).filter(s => s.tabCategory === 'systems');
    const dossier = ensureCharacterDossier();
    const isFocused = de.targetScope === 'focused';
    const focusName = de.focusedCharacter || dossier.name;

    return `
        <div class="vde-systems-page">
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>系统作用目标与联动策略</span>
                    <span class="vde-badge-sm is-accent">${isFocused ? `锁定：${esc(formatShortRoleLabel(focusName))}` : '全场通用'}</span>
                </div>
                <div class="vde-seg-group">
                    <button type="button" class="vde-seg-btn${!isFocused ? ' is-on' : ''}" data-vde-act="set-target-scope" data-val="all">全场通用</button>
                    <button type="button" class="vde-seg-btn${isFocused ? ' is-on' : ''}" data-vde-act="set-target-scope" data-val="focused">仅锁定焦点角色 (${esc(formatShortRoleLabel(focusName))})</button>
                </div>
                <div class="vde-uid-row${de.autoSyncSystemOptionPack !== false ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">开启系统时自动切换配套行动选项包</div>
                        <div class="vde-uid-desc">例如开启恶女自动切四色博弈包、开启隐奸自动切苦主限知试探包</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${de.autoSyncSystemOptionPack !== false ? ' is-on' : ''}" data-vde-act="toggle-auto-opt-pack" aria-pressed="${de.autoSyncSystemOptionPack !== false ? 'true' : 'false'}" aria-label="自动切换配套行动选项包"></button>
                    </div>
                </div>
            </div>

            ${renderConflictBanner()}

            <div class="vde-suite-list vde-grid-responsive">
                ${suites.map(s => {
                    const isOn = Boolean(de.enabledSystems?.[s.id]);
                    const hasEntries = Array.isArray(s.entries) && s.entries.length > 0;
                    const expanded = Boolean(localUi.expandedSuites[s.id]);
                    const activeSubCount = hasEntries ? s.entries.filter(e => DesireEngine.isUidEnabled(e.uid)).length : 0;
                    const shownSubEntries = hasEntries && expanded ? s.entries.slice(0, 80) : [];

                    return `
                        <div class="vde-suite-card${isOn ? ' is-on' : ''}">
                            <div class="vde-suite-head">
                                <div class="vde-suite-title-wrap">
                                    <span class="vde-suite-title">${esc(s.title)}</span>
                                    <span class="vde-badge-sm">${esc(s.badge)}</span>
                                    ${s.statusbar ? '<span class="vde-badge-sm is-cyan">状态卡</span>' : ''}
                                </div>
                                <button type="button" class="vde-switch${isOn ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="${s.id}" aria-pressed="${isOn ? 'true' : 'false'}" aria-label="${esc(s.title)}"></button>
                            </div>
                            <div class="vde-suite-desc">${esc(s.desc)}</div>

                            ${s.id === 'A3_ntr_progression' ? `
                                <div class="vde-ntr-var-row">
                                    <span>版本：</span>
                                    <button type="button" class="vde-seg-btn${de.ntrVariant === 'reversible' ? ' is-on' : ''}" data-vde-act="set-ntr-var" data-val="reversible">普通可逆版</button>
                                    <button type="button" class="vde-seg-btn${de.ntrVariant === 'inevitable' ? ' is-on' : ''}" data-vde-act="set-ntr-var" data-val="inevitable">宿命必然版</button>
                                </div>
                            ` : ''}

                            ${s.id === 'A2_stealth_cuckold' ? `
                                <div class="vde-chip-row">
                                    <button type="button" class="vde-btn-xs" data-vde-act="apply-opt-pack" data-pack="vde_stealth_cuckold_probe">🕵️ 应用苦主限知选项包</button>
                                </div>
                            ` : ''}

                            ${s.id === 'A4_ntl_hunter' ? `
                                <div class="vde-chip-row">
                                    <button type="button" class="vde-btn-xs" data-vde-act="apply-opt-pack" data-pack="vde_ntl_hunter_pack">🐂 应用黄毛 NTL 选项包</button>
                                    <button type="button" class="vde-btn-xs" data-vde-act="toggle-a4-v30">切换 V30 夫妻扩展</button>
                                </div>
                            ` : ''}

                            ${s.id === 'A1_evil_woman' ? `
                                <button type="button" class="vde-suite-expand-btn" data-vde-act="toggle-suite-expand" data-sys="${s.id}">
                                    ${expanded ? '▴ 收起' : '▾ 展开'}恶女武装 · 城镇设施 · 空白卡身份配置
                                </button>
                                ${expanded ? renderEvilWomanSubConfig(s) : ''}
                            ` : hasEntries ? `
                                <button type="button" class="vde-suite-expand-btn" data-vde-act="toggle-suite-expand" data-sys="${s.id}">
                                    ${expanded ? '▴ 收起' : '▾ 展开'}分立子条目 (${activeSubCount}/${s.entries.length} 已开)
                                </button>
                                ${expanded ? `
                                    <div class="vde-suite-sublist">
                                        ${shownSubEntries.map(e => renderSwitchRow(e.uid, e.label, e.core ? '系统核心条目' : '可选扩展子开关')).join('')}
                                        ${s.entries.length > shownSubEntries.length ? `<div class="vde-hint-line">该套件共 ${s.entries.length} 条词条，完整分卷可前往一级「词库」页查阅</div>` : ''}
                                    </div>
                                ` : ''}
                            ` : '<div class="vde-hint-line">原生追踪系统，开启后前往「状态」栏查看实时面板</div>'}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

// ==================== Sub-Tab 4: 模拟 (simulation — Paradox Simulation + 10 Worldview Suites) ====================

function renderSimulationTab(de) {
    const simSuites = Object.values(SYSTEM_SUITES_14).filter(s => s.tabCategory === 'simulation');
    const pSim = de.paradoxSim || { enabled: false, mode: 'common_sense_override', pendingDismissNotice: false };
    const activeSimCount = simSuites.filter(s => Boolean(de.enabledSystems?.[s.id])).length;

    return `
        <div class="vde-simulation-page">
            <div class="vde-sec-card vde-paradox-card${pSim.enabled ? ' is-on' : ''}">
                <div class="vde-sec-head">
                    <span>梵妮莎的悖论模拟（高维世界观覆写）</span>
                    <button type="button" class="vde-switch${pSim.enabled ? ' is-on' : ''}" data-vde-act="toggle-paradox-sim" aria-pressed="${pSim.enabled ? 'true' : 'false'}" aria-label="启用悖论模拟"></button>
                </div>
                <div class="vde-hint-line">高维覆写仅在场外幕后生效，严禁系统神明乱入正文抢戏；当前已开 ${activeSimCount} 套架空法则</div>
                <div class="vde-paradox-modes">
                    <button type="button" class="vde-mode-pill-card${pSim.mode !== 'lucid_anomaly_cage' ? ' is-on' : ''}" data-vde-act="set-paradox-mode" data-val="common_sense_override">
                        <b>常识无缝篡改</b>
                        <span>角色视新法则为天经地义，100% 保留原有性格傲气与关系记忆</span>
                    </button>
                    <button type="button" class="vde-mode-pill-card${pSim.mode === 'lucid_anomaly_cage' ? ' is-on' : ''}" data-vde-act="set-paradox-mode" data-val="lucid_anomaly_cage">
                        <b>清醒规则囚笼</b>
                        <span>角色保留原正常三观与羞耻感，受制于不可抗物理或社会新铁律</span>
                    </button>
                </div>
                <div class="vde-chip-row" style="margin-top:6px;">
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="paradox-branch">🥂 斟满新杯（分叉新存档试玩）</button>
                    <button type="button" class="vde-btn-xs vde-btn-warn" data-vde-act="paradox-dismiss">🌙 酒醒散场（关闭模拟并抹平幻境记忆）</button>
                </div>
                ${pSim.pendingDismissNotice ? '<div class="vde-hint-line is-gold">已挂载一次性的幻境回退收束令，将在下一轮发送后自动焚毁归零</div>' : ''}
            </div>

            ${renderConflictBanner()}

            <div class="vde-suite-list">
                ${simSuites.map(s => {
                    const isOn = Boolean(de.enabledSystems?.[s.id]);
                    const hasEntries = Array.isArray(s.entries) && s.entries.length > 0;
                    const expanded = Boolean(localUi.expandedSuites[s.id]);
                    const activeSubCount = hasEntries ? s.entries.filter(e => DesireEngine.isUidEnabled(e.uid)).length : 0;
                    const gateHint = Array.isArray(s.linkedGateUids) && s.linkedGateUids.length > 0
                        ? `智能联动总闸：${s.linkedGateUids.map(u => `#${u}`).join('、')}（开启自动代开，关闭安全复原）`
                        : '';

                    // B5_worldviews_802c: directly display all 12 clear Chinese worldviews inline
                    if (s.id === 'B5_worldviews_802c' && hasEntries) {
                        return `
                            <div class="vde-suite-card${isOn || activeSubCount > 0 ? ' is-on' : ''}">
                                <div class="vde-suite-head">
                                    <div class="vde-suite-title-wrap">
                                        <span class="vde-suite-title">${esc(s.title)}</span>
                                        <span class="vde-badge-sm">${activeSubCount}/12 已点亮</span>
                                    </div>
                                    <button type="button" class="vde-switch${isOn ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="${s.id}" aria-pressed="${isOn ? 'true' : 'false'}" aria-label="${esc(s.title)}"></button>
                                </div>
                                <div class="vde-suite-desc">${esc(s.desc)}</div>
                                <div class="vde-worldview-12-grid">
                                    ${s.entries.map(e => {
                                        const onE = DesireEngine.isUidEnabled(e.uid);
                                        return `
                                            <button type="button" class="vde-wv-chip${onE ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${e.uid}" aria-pressed="${onE ? 'true' : 'false'}">
                                                <span>${onE ? '● ' : '○ '}${esc(e.label)}</span>
                                            </button>
                                        `;
                                    }).join('')}
                                </div>
                            </div>
                        `;
                    }

                    const shownSubEntries = hasEntries && expanded ? s.entries.slice(0, 60) : [];
                    return `
                        <div class="vde-suite-card${isOn ? ' is-on' : ''}${s.redLock ? ' is-redlock' : ''}">
                            <div class="vde-suite-head">
                                <div class="vde-suite-title-wrap">
                                    <span class="vde-suite-title">${esc(s.title)}</span>
                                    <span class="vde-badge-sm">${esc(s.badge)}</span>
                                    ${s.redLock ? '<span class="vde-badge-sm is-red">二级红锁</span>' : ''}
                                </div>
                                <button type="button" class="vde-switch${isOn ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="${s.id}" aria-pressed="${isOn ? 'true' : 'false'}" aria-label="${esc(s.title)}"></button>
                            </div>
                            <div class="vde-suite-desc">${esc(s.desc)}</div>
                            ${gateHint ? `<div class="vde-hint-line">${esc(gateHint)}</div>` : ''}
                            ${hasEntries ? `
                                <button type="button" class="vde-suite-expand-btn" data-vde-act="toggle-suite-expand" data-sys="${s.id}">
                                    ${expanded ? '▴ 收起' : '▾ 展开'}分立法则条目 (${activeSubCount}/${s.entries.length} 已开)
                                </button>
                                ${expanded ? `
                                    <div class="vde-suite-sublist">
                                        ${shownSubEntries.map(e => renderSwitchRow(e.uid, e.label, e.core ? '核心法则' : '可选扩展')).join('')}
                                    </div>
                                ` : ''}
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

// ==================== Sub-Tab 5: 状态 (status — Focus Dossier, Dynamic Anatomy SVG & On-Demand Status Cards) ====================

function renderAnatomySvgContour(anatomyType) {
    if (anatomyType === 'male') {
        return `
            <path d="M60 15 C67 15 71 21 71 28 C71 34 67 38 64 40 L65 44 C76 46 88 50 92 60 C95 72 95 88 94 102 C93 107 88 107 86 101 L83 72 L81 96 C80 108 82 120 80 134 L75 196 C75 201 66 201 65 195 L61 132 L59 132 L55 195 C54 201 45 201 45 196 L40 134 C38 120 40 108 39 96 L37 72 L34 101 C32 107 27 107 26 102 C25 88 25 72 28 60 C32 50 44 46 55 44 L56 40 C53 38 49 34 49 28 C49 21 53 15 60 15 Z"
                  fill="url(#vdeBodyGrad)" stroke="rgba(212, 163, 89, 0.56)" stroke-width="1.25" stroke-linejoin="round" />
        `;
    }
    return `
        <path d="M60 16 C66 16 70 21 70 28 C70 33 67 37 64 39 L65 43 C73 45 81 50 85 59 C89 69 91 84 91 96 C91 101 86 101 85 96 L81 70 C79 77 77 83 75 88 C74 92 75 97 79 104 C84 113 84 125 79 135 L73 196 C73 200 65 200 64 195 L61 134 L59 134 L56 195 C55 200 47 200 47 196 L41 135 C36 125 36 113 41 104 C45 97 46 92 45 88 C43 83 41 77 39 70 L35 96 C34 101 29 101 29 96 C29 84 31 69 35 59 C39 50 47 45 55 43 L56 39 C53 37 50 33 50 28 C50 21 54 16 60 16 Z"
              fill="url(#vdeBodyGrad)" stroke="rgba(236, 110, 154, 0.52)" stroke-width="1.25" stroke-linejoin="round" />
    `;
}

function renderHotzoneBodyCard(de, dossier) {
    const isOpen = de.uiState.hotzoneCardOpen !== false;
    const anatTpl = getAnatomyTemplate(dossier.anatomyType);
    const zones = anatTpl.zones;
    const activeHzId = zones.some(z => z.id === de.uiState.activeHotzone) ? de.uiState.activeHotzone : zones[0].id;
    const activeHzMeta = zones.find(z => z.id === activeHzId) || zones[0];
    const activeRec = dossier.hotzones?.[activeHzId] || { dev: 0, level: 0, initialNote: '', currentNote: '' };
    const stageInfo = getHotzoneStageInfo(activeRec.dev);
    const wear = dossier.wear || { stage: 'SFW', pos: '自然站姿', outer: '角色原装外穿', inner: '贴身内衣', legwear: '鞋袜未变更', acc: '常规配饰' };
    const avgDev = Math.round(
        zones.reduce((sum, h) => sum + (Number(dossier.hotzones?.[h.id]?.dev) || 0), 0) / Math.max(1, zones.length)
    );

    const svgNodes = zones.map(hz => {
        const rec = dossier.hotzones?.[hz.id] || { dev: 0, level: 0 };
        const isActive = hz.id === activeHzId;
        const dev = Number(rec.dev) || 0;
        const fill = dev >= 50 ? '#d94678' : (dev > 0 ? '#d4a359' : 'rgba(210, 200, 220, 0.72)');
        const stroke = isActive ? '#ffffff' : (dev >= 50 ? '#f9a8d4' : (dev > 0 ? '#fde68a' : 'rgba(148, 163, 184, 0.5)'));
        const ringHtml = isActive
            ? `<circle class="vde-hz-ring" cx="${hz.x}" cy="${hz.y}" r="8.2" fill="none" stroke="rgba(217, 70, 120, 0.48)" stroke-width="1.4" />
               <circle class="vde-hz-ring-inner" cx="${hz.x}" cy="${hz.y}" r="5.6" fill="none" stroke="#ec6e9a" stroke-width="1" />`
            : '';
        const analGuide = hz.id === 'anal'
            ? `<line x1="62" y1="122" x2="${hz.x - 4}" y2="${hz.y}" stroke="rgba(255,255,255,0.22)" stroke-dasharray="2 2" stroke-width="0.8" />`
            : '';
        return `
            <g class="vde-hz-svg-g${isActive ? ' is-active' : ''}${dev > 0 ? ' is-lit' : ''}" data-vde-act="select-hz" data-hz="${hz.id}">
                ${analGuide}
                ${ringHtml}
                <circle cx="${hz.x}" cy="${hz.y}" r="9.5" fill="transparent" data-vde-hz="${hz.id}" />
                <circle class="vde-hz-dot" cx="${hz.x}" cy="${hz.y}" r="${isActive ? '4.1' : (dev > 0 ? '3.5' : '2.9')}" fill="${fill}" stroke="${stroke}" stroke-width="${isActive ? '1.2' : '0.8'}" data-vde-hz="${hz.id}">
                    <title>${esc(hz.label)} (${dev}%)</title>
                </circle>
            </g>
        `;
    }).join('');

    const shortDossierName = formatShortRoleLabel(dossier.name);
    return `
        <div class="vde-stat-card vde-hz-card${isOpen ? ' is-open' : ''}">
            <div class="vde-stat-card-head">
                <button type="button" class="vde-stat-card-toggle" data-vde-act="toggle-hz-card">
                    <span class="vde-stat-card-title">12 热区人体开发度档案（${esc(anatTpl.label)}）</span>
                    <span class="vde-stat-card-sum">${esc(shortDossierName)} · 均开发 ${avgDev}% ${isOpen ? '▴' : '▾'}</span>
                </button>
            </div>
            ${isOpen ? `
                <div class="vde-stat-card-body">
                    <div class="vde-wear-strip">
                        <span class="vde-wear-stg">${esc(wear.stage)}</span>
                        <span class="vde-wear-item"><b>外穿</b> ${esc(wear.outer)}</span>
                        <span class="vde-wear-item"><b>内衣</b> ${esc(wear.inner)}</span>
                        <span class="vde-wear-item"><b>鞋袜</b> ${esc(wear.legwear)}</span>
                        <span class="vde-wear-item"><b>饰品</b> ${esc(wear.acc)}</span>
                    </div>
                    <div class="vde-body-wrap">
                        <div class="vde-svg-stage">
                            <svg class="vde-body-svg" viewBox="0 0 120 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="12 热区躯体图">
                                <defs>
                                    <linearGradient id="vdeBodyGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stop-color="rgba(217, 70, 120, 0.24)" />
                                        <stop offset="50%" stop-color="rgba(212, 163, 89, 0.16)" />
                                        <stop offset="100%" stop-color="rgba(148, 163, 184, 0.12)" />
                                    </linearGradient>
                                </defs>
                                <line x1="60" y1="12" x2="60" y2="202" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3" stroke-width="0.9" />
                                ${renderAnatomySvgContour(anatTpl.id)}
                                ${svgNodes}
                            </svg>
                        </div>
                        <div class="vde-hz-right">
                            <div class="vde-hz-chip-grid">
                                ${zones.map(hz => {
                                    const rec = dossier.hotzones?.[hz.id] || { dev: 0, level: 0 };
                                    const isActive = hz.id === activeHzId;
                                    return `
                                        <button type="button" class="vde-hz-chip${isActive ? ' is-on' : ''}${rec.dev > 0 ? ' is-lit' : ''}" data-vde-act="select-hz" data-hz="${hz.id}">
                                            <span class="vde-hz-chip-lbl">${esc(hz.short)}</span>
                                            <span class="vde-hz-chip-lv">Lv.${rec.level || 0}</span>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    </div>
                    <div class="vde-hz-detail">
                        <div class="vde-hz-detail-head">
                            <span class="vde-hz-detail-title">${esc(shortDossierName)} · ${esc(activeHzMeta.label)}</span>
                            <span class="vde-hz-detail-badge">开发度 ${stageInfo.dev}% · Lv.${stageInfo.level} ${esc(stageInfo.stageName)}</span>
                        </div>
                        <div class="vde-hz-prog-track"><div class="vde-hz-prog-fill" style="width:${stageInfo.dev}%;"></div></div>
                        <div class="vde-hz-compare">
                            <div><span class="vde-hz-tag">初见基线</span> ${esc(activeRec.initialNote)}</div>
                            <div><span class="vde-hz-tag is-now">当前反应</span> ${esc(activeRec.currentNote)}</div>
                        </div>
                        <div class="vde-hz-actions">
                            <button type="button" class="vde-btn-xs is-accent" data-vde-act="hz-tease" data-hz="${activeHzId}">填入部位挑逗</button>
                            <button type="button" class="vde-btn-xs" data-vde-act="hz-dev-plus" data-hz="${activeHzId}">+15% 开发</button>
                            <button type="button" class="vde-btn-xs" data-vde-act="hz-dev-reset" data-hz="${activeHzId}">重置</button>
                        </div>
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

function renderEvilWomanCardBody(de, dossier) {
    const ew = dossier.evilWoman;
    const enemyDisplayName = (ew.enemyName && ew.enemyName !== '当前对手') ? ew.enemyName : (dossier.name || '敌方恶女');
    const pPct = Math.max(0, Math.min(100, Math.round((ew.playerHp / Math.max(1, ew.playerMaxHp || 100)) * 100)));
    const ePct = Math.max(0, Math.min(100, Math.round((ew.enemyHp / Math.max(1, ew.enemyMaxHp || 180)) * 100)));

    return `
        <div class="vde-ew-dual-grid">
            <div class="vde-ew-side is-player">
                <div class="vde-ew-side-head"><span>玩家状态</span><span class="vde-ew-lv">LV.${ew.playerLv}</span></div>
                <div class="vde-ew-hp-bar"><i style="width:${pPct}%;"></i></div>
                <div class="vde-ew-stat-line"><span>HP ${ew.playerHp}/${ew.playerMaxHp}</span><span>MP ${ew.playerMp}</span></div>
                <div class="vde-ew-tri">攻 ${ew.playerAtk} · 防 ${ew.playerDef} · 魔 ${ew.playerMag}</div>
                <div class="vde-ew-meta">BUFF：${esc((ew.playerBuffs || []).join('、') || '无')}</div>
                <div class="vde-ew-meta">背包：${esc((ew.playerBag || []).join('、') || '空')}</div>
                <div class="vde-ew-adj-row">
                    <button type="button" class="vde-mini-chip" data-vde-act="ew-stat" data-field="playerLv" data-delta="-1">LV-</button>
                    <button type="button" class="vde-mini-chip" data-vde-act="ew-stat" data-field="playerLv" data-delta="1">LV+</button>
                    <button type="button" class="vde-mini-chip" data-vde-act="ew-stat" data-field="playerHp" data-delta="-15">HP-</button>
                    <button type="button" class="vde-mini-chip" data-vde-act="ew-stat" data-field="playerHp" data-delta="15">HP+</button>
                </div>
            </div>
            <div class="vde-ew-side is-enemy">
                <div class="vde-ew-side-head"><span>${esc(formatShortRoleLabel(enemyDisplayName))}</span><span class="vde-ew-lv is-enemy">LV.${ew.enemyLv}</span></div>
                <div class="vde-ew-hp-bar is-enemy"><i style="width:${ePct}%;"></i></div>
                <div class="vde-ew-stat-line"><span>HP ${ew.enemyHp}/${ew.enemyMaxHp}</span><span>好感 ${ew.opponentFavor}</span></div>
                <div class="vde-ew-tri">攻 ${ew.enemyAtk} · 防 ${ew.enemyDef} · 魔 ${ew.enemyMag}</div>
                <div class="vde-ew-meta">BUFF：${esc((ew.enemyBuffs || []).join('、') || '无')}</div>
                <div class="vde-ew-meta">技能：${esc((ew.enemySkills || []).join('、') || '无')}</div>
                <div class="vde-ew-meta">道具：${esc((ew.enemyItems || []).join('、') || '无')} · 压榨 ${ew.drainedCount}次</div>
            </div>
        </div>
        <div class="vde-ew-four-grid">
            ${EW_FOUR_FALLBACKS.map(opt => {
                const parsedText = ew.fourOptions?.[opt.key] || '';
                return `
                    <button type="button" class="vde-ew-opt-btn ${opt.cls}" data-vde-act="ew-four-opt" data-opt="${opt.key}" title="${esc(parsedText || opt.fallback)}">
                        <span class="vde-ew-opt-head">${opt.icon} ${opt.label}</span>
                        <span class="vde-ew-opt-txt">${esc(parsedText ? parsedText.slice(0, 26) : '点击填入本路战术')}</span>
                    </button>
                `;
            }).join('')}
        </div>
    `;
}

function buildStatusCardsModel(de, dossier) {
    const es = de.enabledSystems || {};
    const cards = [];

    if (es.A1_evil_woman) {
        const ew = dossier.evilWoman;
        cards.push({
            id: 'card_a1',
            title: '恶女双边 RPG 战斗状态栏',
            summary: `LV.${ew.playerLv} HP ${ew.playerHp}/${ew.playerMaxHp} vs ${formatShortRoleLabel(ew.enemyName)} LV.${ew.enemyLv}`,
            bodyHtml: renderEvilWomanCardBody(de, dossier),
        });
    }
    if (es.A2_stealth_cuckold) {
        const sc = dossier.stealthCuckold;
        const revealed = Boolean(de.uiState.stealthBehindRevealed);
        cards.push({
            id: 'card_a2',
            title: '隐奸 v3 双轨监视器',
            summary: `第 ${sc.stage || 1}/7 阶 · 恶堕 ${sc.corruptGrade || 'A'} 级`,
            bodyHtml: `
                <div class="vde-sc-track-wrap">
                    <div class="vde-micro-lbl">隐奸进度轨 (1–7 阶)</div>
                    <div class="vde-sc-stages">
                        ${[1, 2, 3, 4, 5, 6, 7].map(n => `
                            <button type="button" class="vde-sc-stage-btn${Number(sc.stage || 1) === n ? ' is-on' : (n < Number(sc.stage || 1) ? ' is-pass' : '')}" data-vde-act="sc-stage" data-val="${n}">${n}阶</button>
                        `).join('')}
                    </div>
                </div>
                <div class="vde-sc-grade-row">
                    <span class="vde-micro-lbl">恶堕等级：</span>
                    <div class="vde-chip-row">
                        ${['A', 'B', 'C', 'D', 'E', 'F'].map(g => `
                            <button type="button" class="vde-mini-chip${(sc.corruptGrade || 'A') === g ? ' is-on' : ''}" data-vde-act="sc-grade" data-val="${g}">${g}级</button>
                        `).join('')}
                    </div>
                </div>
                <div class="vde-kv-grid">
                    <span>台面假面 <b>${esc(sc.surfacePersona)}</b></span>
                    <span>里层堕落 <b>${sc.hiddenDepravity}%</b></span>
                </div>
                <div class="vde-spoiler-box${revealed ? ' is-revealed' : ''}" data-vde-act="toggle-stealth-spoiler" role="button" tabindex="0">
                    <div class="vde-spoiler-head">
                        <span>幕后真实动向</span>
                        <span class="vde-badge-sm">${revealed ? '点击隐藏保持苦主沉浸' : '点击偷看幕后真相'}</span>
                    </div>
                    <div class="vde-spoiler-mask${revealed ? ' is-revealed' : ''}">
                        <div class="vde-spoiler-content">${esc(sc.behindNote)}</div>
                        ${!revealed ? '<div class="vde-spoiler-overlay-hint">防剧透毛玻璃遮罩 · 点击偷看幕后真相</div>' : ''}
                    </div>
                </div>
                <div class="vde-micro-lbl">隐秘修罗场场景灯（点击填入试探指令）</div>
                <div class="vde-chip-row">
                    ${STEALTH_SCENE_LAMPS.map(lp => `
                        <button type="button" class="vde-mini-chip${sc.activeSceneLamp === lp.id ? ' is-on' : ''}" data-vde-act="sc-lamp" data-val="${lp.id}">${esc(lp.label)}</button>
                    `).join('')}
                </div>
            `,
        });
    }
    if (es.A8_corruption_7stage) {
        const cs = de.corruptionState || { stage: 1, cogWeight: 65, bodyWeight: 35, rankAxis: 'upper', intimacyAxis: 'distant' };
        cards.push({
            id: 'card_a8',
            title: '渐进堕落调教阶段锁与六象限矩阵',
            summary: `第 ${cs.stage}/7 阶 · 认知 ${cs.cogWeight}% / 肉体 ${cs.bodyWeight}%`,
            bodyHtml: `
                <div class="vde-sc-track-wrap">
                    <div class="vde-micro-lbl">阶段锁刻度 (1–7 阶)</div>
                    <div class="vde-sc-stages">
                        ${[1, 2, 3, 4, 5, 6, 7].map(n => `
                            <button type="button" class="vde-sc-stage-btn${cs.stage === n ? ' is-on' : (n < cs.stage ? ' is-pass' : '')}" data-vde-act="corr-stage" data-val="${n}">${n}阶</button>
                        `).join('')}
                    </div>
                </div>
                <div class="vde-slider-row">
                    <span>认知改写 <b>${cs.cogWeight}%</b> ⇄ 肉体驯化 <b>${cs.bodyWeight}%</b></span>
                    <input type="range" min="0" max="100" step="5" value="${cs.cogWeight}" data-vde-range="corr-weight" style="width:100%;" />
                </div>
                <div class="vde-micro-lbl">六象限关系坐标（位阶 × 亲疏）</div>
                <div class="vde-corr-quad-grid">
                    ${CORRUPTION_QUADRANTS.map(q => {
                        const on = cs.rankAxis === q.rank && cs.intimacyAxis === q.intimacy;
                        return `<button type="button" class="vde-mini-chip${on ? ' is-on' : ''}" data-vde-act="corr-quad" data-rank="${q.rank}" data-int="${q.intimacy}">${esc(q.label)}</button>`;
                    }).join('')}
                </div>
            `,
        });
    }
    if (es.A3_ntr_progression) {
        const ntr = dossier.ntr;
        const stageName = NTR_FIVE_STAGES[ntr.mindDefenseStage] || NTR_FIVE_STAGES[0];
        const tlName = NTR_TIMELINE_STAGES[ntr.timelineStage] || NTR_TIMELINE_STAGES[0];
        const tempoMeta = TEMPO_TIER_META[de.tempoState?.tier || 'lurk'] || TEMPO_TIER_META.lurk;
        cards.push({
            id: 'card_a3',
            title: 'NTR 心防节奏棒监视卡',
            summary: `${stageName} · 动摇 ${ntr.wavering}% · ${tempoMeta.label}`,
            bodyHtml: `
                <div class="vde-stage-bar">
                    ${NTR_FIVE_STAGES.map((st, idx) => `<span class="vde-stage-dot${idx <= ntr.mindDefenseStage ? ' is-lit' : ''}">${idx + 1}.${esc(st.slice(0, 4))}</span>`).join('')}
                </div>
                <div class="vde-kv-grid">
                    <span>时间线刻度 <b>${esc(tlName)}</b></span>
                    <span>心理动摇度 <b>${ntr.wavering}%</b></span>
                </div>
                <div class="vde-tempo-row">
                    <span>节奏棒：</span>
                    <div class="vde-chip-row">
                        ${Object.values(TEMPO_TIER_META).map(tm => `
                            <button type="button" class="vde-mini-chip${de.tempoState?.tier === tm.id ? ' is-on' : ''}" data-vde-act="set-tempo" data-val="${tm.id}">${esc(tm.label)}</button>
                        `).join('')}
                    </div>
                </div>
                <div class="vde-note-line">日常无声痕迹：${ntr.silentTraces.length > 0 ? esc(ntr.silentTraces.slice(-3).join(' / ')) : '暂无异常痕迹'}</div>
            `,
        });
    }
    if (es.A4_ntl_hunter) {
        const ntl = dossier.ntl;
        const tempoMeta = TEMPO_TIER_META[de.tempoState?.tier || 'lurk'] || TEMPO_TIER_META.lurk;
        const v30Uids = SYSTEM_SUITES_14.A4_ntl_hunter?.v30Uids || [];
        const v30OnCnt = v30Uids.filter(u => DesireEngine.isUidEnabled(u)).length;
        const v30AllOn = v30Uids.length > 0 && v30OnCnt === v30Uids.length;
        cards.push({
            id: 'card_a4',
            title: 'NTL 温水阶梯与夫妻扩展卡',
            summary: `温水阶梯 ${ntl.boundaryStep}/5 · V30扩展 ${v30OnCnt}/${v30Uids.length}`,
            bodyHtml: `
                <div class="vde-kv-grid">
                    <span>三阶动摇 <b>第 ${ntl.waveringStage + 1} 阶</b></span>
                    <span>温水越界 <b>阶梯 ${ntl.boundaryStep}/5</b></span>
                    <span>苦主知情差 <b>${esc(ntl.cuckAwarenessGap)}</b></span>
                    <span>节奏棒 <b>${esc(tempoMeta.label)}</b></span>
                </div>
                <div class="vde-uid-row${v30AllOn ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">V30 绿帽夫妻扩展 7 条 <span class="vde-badge-sm">${v30OnCnt}/${v30Uids.length}</span></div>
                        <div class="vde-uid-desc">一键联控原版绿帽夫妻交互与心理阶梯扩展词条</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${v30AllOn ? ' is-on' : ''}" data-vde-act="toggle-a4-v30" aria-pressed="${v30AllOn ? 'true' : 'false'}"></button>
                    </div>
                </div>
                <div class="vde-tempo-row">
                    <span>切换节奏：</span>
                    <div class="vde-chip-row">
                        ${Object.values(TEMPO_TIER_META).map(tm => `
                            <button type="button" class="vde-mini-chip${de.tempoState?.tier === tm.id ? ' is-on' : ''}" data-vde-act="set-tempo" data-val="${tm.id}">${esc(tm.label)}</button>
                        `).join('')}
                    </div>
                </div>
            `,
        });
    }
    // A5 Pregnancy & Cycle Card: automatically hidden when character anatomy does NOT support pregnancy (e.g. male)
    if (es.A5_fertility_cycle && doesCharacterSupportPregnancy(dossier.name)) {
        const cyc = dossier.cycle;
        const calc = calculateConceptionProbability({ day: cyc.day, protection: cyc.protection, fertilityProfile: cyc.fertilityProfile });
        const pctWidth = Math.round((cyc.day / 28) * 100);
        cards.push({
            id: 'card_a5',
            title: 'A5 生理周期与受孕检定卡',
            summary: cyc.pregnant
                ? `已妊娠第 ${cyc.pregnantWeeks} 周`
                : `第 ${cyc.day}/28 天 (${calc.phase.label}) · ${calc.percentText}`,
            bodyHtml: `
                <div class="vde-cycle-bar-wrap">
                    <div class="vde-cycle-track"><div class="vde-cycle-fill" style="width:${pctWidth}%; background:${calc.phase.color};"></div></div>
                    <div class="vde-cycle-ops">
                        <span>第 <b>${cyc.day}</b>/28 天 · <b style="color:${calc.phase.color};">${esc(calc.phase.label)}</b></span>
                        <div class="vde-chip-row">
                            <button type="button" class="vde-mini-chip" data-vde-act="cycle-step" data-delta="-1">-1天</button>
                            <button type="button" class="vde-mini-chip" data-vde-act="cycle-step" data-delta="1">+1天</button>
                            <button type="button" class="vde-mini-chip" data-vde-act="cycle-day" data-day="14">排卵日</button>
                        </div>
                    </div>
                </div>
                <div class="vde-chip-row">
                    ${Object.values(CONTRACEPTION_META).map(cm => `
                        <button type="button" class="vde-mini-chip${cyc.protection === cm.id ? ' is-on' : ''}" data-vde-act="cycle-prot" data-val="${cm.id}">${esc(cm.label)}</button>
                    `).join('')}
                </div>
                <div class="vde-cycle-foot">
                    <span>单次受孕率：<b>${calc.percentText}</b>${cyc.pregnant ? ` · 孕第 ${cyc.pregnantWeeks} 周` : ''}</span>
                    <div class="vde-chip-row">
                        <button type="button" class="vde-mini-chip is-accent" data-vde-act="cycle-roll">单次受孕检定</button>
                        ${cyc.pregnant ? '<button type="button" class="vde-mini-chip" data-vde-act="cycle-week-plus">+1孕周</button><button type="button" class="vde-mini-chip" data-vde-act="cycle-reset-preg">重置</button>' : ''}
                    </div>
                </div>
                ${cyc.lastCheckLog ? `<div class="vde-note-line">${esc(cyc.lastCheckLog)}</div>` : ''}
            `,
        });
    }
    if (es.A7_peach_luck_dice || es.B1_sex_currency) {
        const lastRoll = de.lastPeachRoll;
        cards.push({
            id: 'card_a7_b1',
            title: '桃色暗骰与性付结算卡',
            summary: `${es.A7_peach_luck_dice ? `暗骰 ${de.peachDiceChance}%` : ''}${es.A7_peach_luck_dice && es.B1_sex_currency ? ' · ' : ''}${es.B1_sex_currency ? `性付余额 ${dossier.sexCurrency.balance}` : ''}`,
            bodyHtml: `
                ${es.A7_peach_luck_dice ? `
                    <div class="vde-slider-row">
                        <span>每轮桃色暗骰概率：<b>${de.peachDiceChance}%</b></span>
                        <input type="range" min="0" max="100" step="5" value="${de.peachDiceChance}" data-vde-range="peach" />
                    </div>
                    ${lastRoll ? `<div class="vde-note-line">最近检定：掷出 ${lastRoll.roll}/${lastRoll.chance}（${lastRoll.hit ? '命中触发桃色契机' : '未命中'}）</div>` : ''}
                ` : ''}
                ${es.B1_sex_currency ? `
                    <div class="vde-note-line">性付结算：当前余额 ${dossier.sexCurrency.balance} · ${esc(dossier.sexCurrency.lastSettlement)}</div>
                ` : ''}
            `,
        });
    }

    return cards;
}

function renderStatusTab(de) {
    const dossier = ensureCharacterDossier();
    const chars = DesireEngine.getDossierCharacterList();
    const anat = dossier.anatomyType || 'female';
    const cards = buildStatusCardsModel(de, dossier);
    const multi = cards.length >= 2;

    return `
        <div class="vde-status-page">
            <div class="vde-sec-card vde-dossier-bar-card">
                <div class="vde-sec-head">
                    <span>当前焦点角色档案</span>
                    <button type="button" class="vde-btn-xs" data-vde-act="jump-subtab" data-val="systems">前往系统栏管理</button>
                </div>
                <div class="vde-char-strip">
                    ${chars.map(nm => `
                        <button type="button" class="vde-char-pill${nm === dossier.name ? ' is-on' : ''}" data-vde-act="select-dossier-char" data-char="${esc(nm)}" title="${esc(nm)}">${esc(formatShortRoleLabel(nm))}</button>
                    `).join('')}
                    <button type="button" class="vde-char-pill is-add" data-vde-act="toggle-add-char">+ 新建角色</button>
                </div>
                ${localUi.addingCharOpen ? `
                    <div class="vde-inline-form">
                        <input type="text" class="vde-input-sm vde-add-char-inp" placeholder="输入新角色名…" style="flex:1; min-width:0;" />
                        <button type="button" class="vde-btn-xs is-accent" data-vde-act="confirm-add-char">确认添加</button>
                        <button type="button" class="vde-btn-xs" data-vde-act="toggle-add-char">取消</button>
                    </div>
                ` : ''}
                <div class="vde-anatomy-row">
                    <span class="vde-micro-lbl">躯体生理模板：</span>
                    <div class="vde-seg-group">
                        <button type="button" class="vde-seg-btn${anat === 'female' ? ' is-on' : ''}" data-vde-act="set-anatomy" data-val="female">女性躯体</button>
                        <button type="button" class="vde-seg-btn${anat === 'male' ? ' is-on' : ''}" data-vde-act="set-anatomy" data-val="male">男性躯体</button>
                        <button type="button" class="vde-seg-btn${anat === 'futa' ? ' is-on' : ''}" data-vde-act="set-anatomy" data-val="futa">双性躯体</button>
                    </div>
                </div>
            </div>

            ${cards.length > 0 ? `
                <div class="vde-status-stack">
                    ${cards.map((c, idx) => {
                        const stored = de.uiState.expandedCards?.[c.id];
                        const isExpanded = stored !== undefined ? Boolean(stored) : (idx === 0 || !multi);
                        return `
                            <div class="vde-stat-card${isExpanded ? ' is-open' : ''}">
                                <div class="vde-stat-card-head">
                                    <button type="button" class="vde-stat-card-toggle" data-vde-act="toggle-card" data-cid="${c.id}">
                                        <span class="vde-stat-card-title">${esc(c.title)}</span>
                                        <span class="vde-stat-card-sum">${isExpanded ? '▴' : `${esc(c.summary)} ▾`}</span>
                                    </button>
                                </div>
                                ${isExpanded ? `<div class="vde-stat-card-body">${c.bodyHtml}</div>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : '<div class="vde-hint-line" style="padding:2px 4px;">当前未开启带独立状态栏的系统，可前往「系统」栏按需启用</div>'}

            ${renderHotzoneBodyCard(de, dossier)}
        </div>
    `;
}

// ==================== Sub-Tab 6: 暗网 (darkweb — Persistent Slots, Shared Backpack, Forge & X15 173 Mall) ====================

function renderDarkwebTab(de) {
    const persistent = Array.isArray(de.persistentItems) ? de.persistentItems : [];
    const bag = Array.isArray(userState.gachaInventory) ? userState.gachaInventory : [];
    const b3On = Boolean(de.enabledSystems?.B3_darkweb_mall);
    const b7On = Boolean(de.enabledSystems?.B7_fetish_relics_34);
    const xCat = de.uiState.x15Cat || 'all';
    const xQ = String(de.uiState.x15Search || '').trim().toLowerCase();
    const filteredX15 = X15_DARKWEB_ITEMS.filter(it => {
        if (xCat !== 'all' && it.categoryId !== xCat) return false;
        if (xQ && !String(it.name).toLowerCase().includes(xQ) && !String(it.summary || '').toLowerCase().includes(xQ) && !String(it.code || '').toLowerCase().includes(xQ)) return false;
        return true;
    }).slice(0, 48);

    return `
        <div class="vde-darkweb-page">
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>已激活持续奇物 / 符咒槽（跨轮持续生效）</span>
                    <span class="vde-badge-sm is-accent">${persistent.length}/4 槽</span>
                </div>
                ${persistent.length === 0 ? '<div class="vde-hint-line">暂无常驻生效中的暗网奇物，可从下方背包、造物台或暗网奇物目录点「持续佩戴生效」</div>' : `
                    <div class="vde-persistent-list">
                        ${persistent.map(it => `
                            <div class="vde-persistent-row">
                                <div class="vde-uid-main">
                                    <div class="vde-uid-title">${esc(it.name)} <span class="vde-badge-sm is-gold">${esc(formatShortRoleLabel(it.target || '焦点角色'))}</span></div>
                                    <div class="vde-uid-desc">${esc(it.effect)}</div>
                                </div>
                                <button type="button" class="vde-btn-xs vde-btn-warn" data-vde-act="unequip-pitem" data-id="${esc(it.id)}">撕除</button>
                            </div>
                        `).join('')}
                    </div>
                `}
            </div>

            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>随身奇物背包（与一级「抽卡」共用）</span>
                    <span class="vde-badge-sm">${bag.length} 件</span>
                </div>
                ${bag.length === 0 ? '<div class="vde-hint-line">背包暂空，可去「抽卡」抽取奇物盲盒，或在下方造物台自定义符咒存入</div>' : `
                    <div class="vde-bag-list">
                        ${bag.slice(-12).reverse().map((item, idx) => {
                            const realIdx = bag.length - 1 - idx;
                            const nm = item?.name || String(item || '未知物品');
                            const desc = item?.summary || item?.desc || item?.power || '';
                            return `
                                <div class="vde-bag-row">
                                    <div class="vde-uid-main">
                                        <div class="vde-uid-title">${esc(nm)}</div>
                                        ${desc ? `<div class="vde-uid-desc">${esc(String(desc).slice(0, 72))}</div>` : ''}
                                    </div>
                                    <div class="vde-chip-row">
                                        <button type="button" class="vde-btn-xs" data-vde-act="bag-inject-turn" data-idx="${realIdx}">当轮投放</button>
                                        <button type="button" class="vde-btn-xs is-accent" data-vde-act="bag-equip-pitem" data-idx="${realIdx}">持续佩戴</button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            </div>

            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>暗网世界观载体与自定义符咒造物台</span></div>
                <div class="vde-uid-row${b3On ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">暗网黑市自适应终端 <span class="vde-badge-sm">自适应载体</span></div>
                        <div class="vde-uid-desc">自动适配西幻地下商会或现代加密终端渠道</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${b3On ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="B3_darkweb_mall" aria-pressed="${b3On ? 'true' : 'false'}" aria-label="暗网黑市自适应终端"></button>
                    </div>
                </div>
                <div class="vde-uid-row${b7On ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">奇幻催淫恋物饰品词库 <span class="vde-badge-sm">34条</span></div>
                        <div class="vde-uid-desc">解锁全套异常魔导穿戴物与催淫饰品规则</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${b7On ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="B7_fetish_relics_34" aria-pressed="${b7On ? 'true' : 'false'}" aria-label="奇幻催淫恋物饰品词库"></button>
                    </div>
                </div>
                <div class="vde-forge-box">
                    <div class="vde-micro-lbl">自定义奇物 / 符咒造物台</div>
                    <div class="vde-inline-form">
                        <input type="text" class="vde-input-sm vde-dw-forge-name" value="${esc(localUi.dwForgeName)}" placeholder="奇物/符咒名（如 隐身灵敏纹章）" style="flex:1; min-width:0;" />
                        <input type="text" class="vde-input-sm vde-dw-forge-target" value="${esc(localUi.dwForgeTarget)}" placeholder="作用对象（可选）" style="width:106px;" />
                    </div>
                    <input type="text" class="vde-input-sm vde-dw-forge-effect" value="${esc(localUi.dwForgeEffect)}" placeholder="描述该奇物的核心生效法则…" style="width:100%;" />
                    <div class="vde-chip-row">
                        <button type="button" class="vde-btn-xs" data-vde-act="dw-forge-bag">存入随身背包</button>
                        <button type="button" class="vde-btn-xs is-accent" data-vde-act="dw-forge-equip">造物并持续佩戴</button>
                    </div>
                </div>
            </div>

            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>暗网奇物目录 (8 类 ${X15_DARKWEB_ITEMS.length} 件)</span>
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="x15-random">随机抽 1 件投放</button>
                </div>
                <div class="vde-chip-row">
                    <button type="button" class="vde-mini-chip${xCat === 'all' ? ' is-on' : ''}" data-vde-act="x15-cat" data-val="all">全部 (${X15_DARKWEB_ITEMS.length})</button>
                    ${X15_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${xCat === c.id ? ' is-on' : ''}" data-vde-act="x15-cat" data-val="${esc(c.id)}">${esc(c.name)}</button>`).join('')}
                </div>
                <input type="search" class="vde-input-sm" data-vde-search="x15" value="${esc(de.uiState.x15Search || '')}" placeholder="搜 173 件暗网奇物名称、编号或规则…" style="width:100%;" />
                <div class="vde-play-list">
                    ${filteredX15.map(it => `
                        <div class="vde-play-row">
                            <div class="vde-uid-main">
                                <div class="vde-uid-title">#${esc(it.code)} ${esc(it.name)} <span class="vde-badge-sm">${esc(it.categoryName)}</span></div>
                                <div class="vde-uid-desc">${esc(it.summary || String(it.content || '').slice(0, 86))}</div>
                            </div>
                            <div class="vde-chip-row">
                                <button type="button" class="vde-btn-xs" data-vde-act="x15-inject" data-code="${esc(it.code)}">当轮具现使用</button>
                                <button type="button" class="vde-btn-xs is-accent" data-vde-act="x15-equip" data-code="${esc(it.code)}">持续佩戴生效</button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;
}

// ==================== Sub-Tab 7: 快捷 (quick — Pure Real-World Actions, Toys, 23 Roleplay, 454 Positions & Micro/Outfits; ZERO Darkweb) ====================

function composeBuilderPreview(b) {
    const parts = [b.who, b.where ? `对准其${b.where}` : '', b.action, b.pace, b.line ? `，并${b.line}` : ''].filter(Boolean);
    if (parts.length === 0) return '';
    return `（${parts.join('，').replace(/，，/g, '，')}）`;
}

function renderGroupCardsWithDrawer(groups, expandedId, groupKind) {
    return `
        <div class="vde-toy-grid">
            ${groups.map(g => {
                const isExp = expandedId === g.id;
                const variantsHtml = isExp ? `
                    <div class="vde-toy-drawer">
                        <div class="vde-toy-drawer-head">
                            <span>${esc(g.label)} · ${g.variants.length} 种细分用法</span>
                            <button type="button" class="vde-btn-xs" data-vde-act="toggle-toy-group" data-id="${esc(g.id)}">收起</button>
                        </div>
                        <div class="vde-toy-var-list">
                            ${g.variants.map((v, idx) => `
                                <div class="vde-toy-var-row">
                                    <button type="button" class="vde-toy-var-btn" data-vde-act="qr-group-variant" data-kind="${groupKind}" data-gid="${esc(g.id)}" data-idx="${idx}" title="${esc(v.prompt)}">
                                        <span>${esc(v.label)}</span>
                                    </button>
                                    <button type="button" class="vde-chain-add-btn" data-vde-act="qr-chain-add" data-kind="${groupKind}" data-gid="${esc(g.id)}" data-idx="${idx}" title="加入多步连招托盘">+链</button>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : '';
                return `
                    <div class="vde-toy-card${isExp ? ' is-open' : ''}">
                        <button type="button" class="vde-toy-main" data-vde-act="toggle-toy-group" data-id="${esc(g.id)}">
                            <span class="vde-toy-name">${esc(g.short || g.label)}</span>
                            <span class="vde-toy-cnt">${g.count || g.variants.length}种用法 ${isExp ? '▴' : '▾'}</span>
                        </button>
                        <button type="button" class="vde-toy-bolt" data-vde-act="qr-group-default" data-kind="${groupKind}" data-gid="${esc(g.id)}" title="${esc(g.defaultPrompt)}">⚡</button>
                    </div>
                    ${variantsHtml}
                `;
            }).join('')}
        </div>
    `;
}

function renderChainTray(de) {
    const chain = Array.isArray(de.uiState.qrChain) ? de.uiState.qrChain : [];
    if (chain.length === 0) return '';
    const joiner = de.uiState.qrChainJoiner === '然后' ? '然后' : '同时';
    return `
        <div class="vde-chain-tray">
            <div class="vde-chain-head">
                <span>连招托盘 (${chain.length} 步)</span>
                <div class="vde-seg-group">
                    <button type="button" class="vde-seg-btn${joiner === '同时' ? ' is-on' : ''}" data-vde-act="qr-chain-joiner" data-val="同时">同时</button>
                    <button type="button" class="vde-seg-btn${joiner === '然后' ? ' is-on' : ''}" data-vde-act="qr-chain-joiner" data-val="然后">然后</button>
                </div>
            </div>
            <div class="vde-chain-steps">
                ${chain.map((step, idx) => `
                    <span class="vde-pin-tag">${idx + 1}.${esc(step.label)} <button type="button" data-vde-act="qr-chain-rm" data-idx="${idx}">✕</button></span>
                `).join('')}
            </div>
            <div class="vde-chip-row">
                <button type="button" class="vde-btn-xs is-accent" data-vde-act="qr-chain-apply" data-send="fill">合并填入</button>
                <button type="button" class="vde-btn-xs" data-vde-act="qr-chain-apply" data-send="send">合并直发</button>
                <button type="button" class="vde-btn-xs" data-vde-act="qr-chain-clear">清空</button>
            </div>
        </div>
    `;
}

function renderHypnoCrestView(de) {
    const hc = VDE_FULL_QUICK_REPLIES.hypnoCrest || {};
    const hyp = hc.hypnotism || {};
    const cr = hc.lewdCrest || {};
    const hypnoSt = DesireEngine.getChatHypnoState();
    const crestSt = DesireEngine.getChatCrestState();
    const activeChar = de.activeCharName || getSTContext()?.name2 || '{{char}}';
    const hypnoTarget = localUi.hypnoTargetDraft || hypnoSt.target || activeChar;
    const crestTarget = localUi.crestTargetDraft || crestSt.target || activeChar;
    const rules = Array.isArray(hypnoSt.commonSenseRules) ? hypnoSt.commonSenseRules : [];
    const pleasure = Math.max(0, Math.round(Number(crestSt.pleasure) || 0));
    const pleasurePct = Math.max(0, Math.min(100, pleasure));
    const templates = Array.isArray(hyp.commonSenseTemplates) ? hyp.commonSenseTemplates : [];
    const bodyAct = (hyp.instantActions || []).find(a => a.id === 'body_control') || {};

    return `
        <div class="vde-hc-stack">
            <div class="vde-sec-card vde-hypno-card">
                <div class="vde-sec-head">
                    <span>🌀 经典催眠术 V2</span>
                    <span class="vde-badge-sm${(rules.length > 0 || hypnoSt.constrainedMode || hypnoSt.dollMode) ? ' is-accent' : ''}">${hypnoSt.dollMode ? '洋娃娃模式中' : hypnoSt.constrainedMode ? '禁锢模式中' : rules.length > 0 ? `常识改写 ${rules.length} 条` : '待命'}</span>
                </div>
                <div class="vde-inline-form">
                    <span class="vde-micro-lbl">目标：</span>
                    <input type="text" class="vde-input-sm vde-hypno-target" value="${esc(hypnoTarget)}" placeholder="默认当前女主（可改目标名）" style="flex:1; min-width:0;" />
                    <button type="button" class="vde-btn-xs" data-vde-act="hypno-reset">重置催眠</button>
                </div>
                <div class="vde-inline-form">
                    <input type="text" class="vde-input-sm vde-hypno-order" value="${esc(localUi.hypnoOrderDraft)}" placeholder="${esc(bodyAct.orderPlaceholder || '输入身体操纵命令…')}" style="flex:1; min-width:0;" />
                </div>
                <div class="vde-chip-row">
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="hypno-instant-body">🖐️ 身体操纵（瞬发）</button>
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="hypno-instant-climax">⚡ 强制高潮（瞬发）</button>
                </div>
                <div class="vde-micro-lbl" style="margin-top:6px;">常识篡改（跨轮持续 · 本聊天独立）</div>
                <div class="vde-inline-form">
                    <input type="text" class="vde-input-sm vde-hypno-rule-inp" value="${esc(localUi.hypnoRuleDraft)}" placeholder="新增一条持续生效的常识规则…" style="flex:1; min-width:0;" />
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="hypno-add-rule">添加</button>
                </div>
                <div class="vde-chip-row">
                    ${templates.map((tpl, idx) => `
                        <button type="button" class="vde-mini-chip" data-vde-act="hypno-add-tpl" data-idx="${idx}" title="${esc(tpl)}">+ ${esc(tpl.slice(0, 14))}</button>
                    `).join('')}
                </div>
                ${rules.length > 0 ? `
                    <div class="vde-hc-rule-list">
                        ${rules.map((r, idx) => `
                            <div class="vde-hc-rule-row">
                                <span>${idx + 1}. ${esc(r)}</span>
                                <button type="button" class="vde-btn-xs" data-vde-act="hypno-rm-rule" data-idx="${idx}">×</button>
                            </div>
                        `).join('')}
                    </div>
                ` : ''}
                <div class="vde-uid-row${hypnoSt.constrainedMode ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">🔒 禁锢模式（保留清醒意识 · 失去肢体自主权）</div>
                        <div class="vde-uid-desc">开启后跨轮持续注入，与洋娃娃模式自动互斥</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${hypnoSt.constrainedMode ? ' is-on' : ''}" data-vde-act="hypno-toggle-constrained" aria-pressed="${hypnoSt.constrainedMode ? 'true' : 'false'}"></button>
                    </div>
                </div>
                <div class="vde-uid-row${hypnoSt.dollMode ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">🎎 洋娃娃模式（丧失意识防备 · 关闭自动留余韵失忆）</div>
                        <div class="vde-uid-desc">关闭瞬间自动填入并挂入失忆留余韵解除指令</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${hypnoSt.dollMode ? ' is-on' : ''}" data-vde-act="hypno-toggle-doll" aria-pressed="${hypnoSt.dollMode ? 'true' : 'false'}"></button>
                    </div>
                </div>
            </div>

            <div class="vde-sec-card vde-crest-card">
                <div class="vde-sec-head">
                    <span>💜 快感引爆淫纹 V2</span>
                    <span class="vde-badge-sm${crestSt.active ? ' is-accent' : ''}">${crestSt.active ? `已烙印 · 蓄积 ${pleasure}` : '未烙印'}</span>
                </div>
                <div class="vde-hint-line">${esc(cr.intro || '烙印期间角色表面封锁快感并暗中蓄积（微弱幽光 +10 / 明亮紫光 +20），引爆时按蓄积阶位一次性爆发')}</div>
                <div class="vde-inline-form">
                    <span class="vde-micro-lbl">烙印对象：</span>
                    <input type="text" class="vde-input-sm vde-crest-target" value="${esc(crestTarget)}" placeholder="默认当前女主" style="flex:1; min-width:0;" />
                    ${crestSt.active ? '<button type="button" class="vde-btn-xs" data-vde-act="crest-reset">清除</button>' : ''}
                </div>
                <div class="vde-hz-prog-track"><div class="vde-hz-prog-fill" style="width:${pleasurePct}%;"></div></div>
                <div class="vde-chip-row" style="margin-top:4px;">
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="crest-imprint">💜 烙印快感引爆淫纹</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="crest-adjust" data-delta="15">+15 蓄积</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="crest-adjust" data-delta="30">+30 蓄积</button>
                    <button type="button" class="vde-btn-xs vde-btn-danger" data-vde-act="crest-detonate">💥 引爆淫纹 (${pleasure})</button>
                </div>
            </div>
        </div>
    `;
}

function renderV7ScenesView() {
    if (!isQrScenesReady()) {
        ensureQrScenesLoaded().then((ok) => {
            if (ok) DesireWorkspace.refreshAllMounted();
        }).catch(() => {});
        return `
            <div class="vde-empty-box vde-skeleton-box">正在加载 634 幕剧情片段库…</div>
        `;
    }
    const res = queryQrScenes({
        keyword: localUi.qrSceneQuery,
        book: localUi.qrSceneBook,
        page: localUi.qrScenePage,
        pageSize: 24,
    });
    return `
        <div class="vde-v7-box">
            <input type="search" class="vde-input-sm" data-vde-search="qr-scenes" value="${esc(localUi.qrSceneQuery)}" placeholder="搜 24 本书共 ${res.totalScenes} 幕剧情片段标题或正文…" style="width:100%;" />
            <div class="vde-fetish-vol-strip">
                <button type="button" class="vde-mini-chip${!localUi.qrSceneBook ? ' is-on' : ''}" data-vde-act="qr-scene-book" data-val="">全部 (${res.totalScenes})</button>
                ${res.books.map(b => `
                    <button type="button" class="vde-mini-chip${localUi.qrSceneBook === b.book ? ' is-on' : ''}" data-vde-act="qr-scene-book" data-val="${esc(b.book)}">${esc(b.book.slice(0, 14))} (${b.count})</button>
                `).join('')}
            </div>
            <div class="vde-wb-browser-head">
                <span>匹配 ${res.totalMatched} 幕 · 第 ${res.page}/${res.totalPages} 页</span>
                <div class="vde-seg-group">
                    <button type="button" class="vde-btn-xs" data-vde-act="qr-scene-page" data-page="${Math.max(1, res.page - 1)}"${res.page <= 1 ? ' disabled' : ''}>上页</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="qr-scene-page" data-page="${Math.min(res.totalPages, res.page + 1)}"${res.page >= res.totalPages ? ' disabled' : ''}>下页</button>
                </div>
            </div>
            <div class="vde-v7-list">
                ${res.items.length === 0 ? `
                    <div class="vde-empty-box">
                        <div>未匹配到剧情片段</div>
                        <button type="button" class="vde-btn-xs" data-vde-act="qr-scene-clear" style="margin-top:6px;">清空筛选</button>
                    </div>
                ` : res.items.map(sc => `
                    <div class="vde-scene-row">
                        <button type="button" class="vde-scene-main" data-vde-act="qr-scene-pick" data-bidx="${sc.bIdx}" data-sidx="${sc.sIdx}" title="${esc(sc.preview)}">
                            <div class="vde-uid-title">${esc(sc.title)} <span class="vde-badge-sm">${esc(sc.book.slice(0, 12))}</span></div>
                            <div class="vde-uid-desc">${esc(sc.preview)}</div>
                        </button>
                        <button type="button" class="vde-chain-add-btn" data-vde-act="qr-scene-chain" data-bidx="${sc.bIdx}" data-sidx="${sc.sIdx}" title="加入连招托盘">+链</button>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function renderQuickTab(de) {
    const mq = de.microQueue || {};
    const previewParts = [];
    if (mq.flow) previewParts.push(MICRO_DIRECTOR_CONTROLS.quickFlow.find(x => x.id === mq.flow)?.label || mq.flow);
    if (mq.speed) previewParts.push(MICRO_DIRECTOR_CONTROLS.speeds.find(x => x.id === mq.speed)?.label || mq.speed);
    if (mq.attitude) previewParts.push(MICRO_DIRECTOR_CONTROLS.attitudes.find(x => x.id === mq.attitude)?.label || mq.attitude);
    if (mq.ejacSite) previewParts.push(MICRO_DIRECTOR_CONTROLS.ejacSites.find(x => x.id === mq.ejacSite)?.label || mq.ejacSite);
    if (mq.playCard) previewParts.push(`扮演/体位:${mq.playCard.title}`);

    const sendMode = de.uiState.quickSendMode === 'send' ? 'send' : 'fill';
    const writeMode = de.uiState.quickWriteMode === 'overwrite' ? 'overwrite' : 'append';
    const qSec = ['reply', 'cards', 'micro'].includes(de.uiState.quickSection) ? de.uiState.quickSection : 'reply';
    const visibleRail = getVisibleQuickCatRail();
    const validCats = visibleRail.map(x => x.id);
    const qCat = validCats.includes(de.uiState.quickCat) ? de.uiState.quickCat : (validCats.includes('toys') ? 'toys' : validCats[0]);

    let bodyHtml = '';
    if (qSec === 'micro') {
        bodyHtml = `
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>本轮导演微操（发后即焚）</span>
                    ${previewParts.length > 0 ? '<button type="button" class="vde-btn-xs" data-vde-act="clear-micro">清空微操</button>' : '<span class="vde-badge-sm">待命</span>'}
                </div>
                <div class="vde-micro-preview">
                    <span>${previewParts.length > 0 ? esc(previewParts.join(' · ')) : '当前无待发微操，按自然剧情演进'}</span>
                </div>
                <div class="vde-micro-sec">
                    <div class="vde-micro-lbl">流向胶囊</div>
                    <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.quickFlow.map(x => `<button type="button" class="vde-mini-chip${mq.flow === x.id ? ' is-on' : ''}" data-vde-act="micro" data-field="flow" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
                </div>
                <div class="vde-micro-sec">
                    <div class="vde-micro-lbl">速度 5 档</div>
                    <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.speeds.map(x => `<button type="button" class="vde-mini-chip${mq.speed === x.id ? ' is-on' : ''}" data-vde-act="micro" data-field="speed" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
                </div>
                <div class="vde-micro-sec">
                    <div class="vde-micro-lbl">回应态度 7 档</div>
                    <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.attitudes.map(x => `<button type="button" class="vde-mini-chip${mq.attitude === x.id ? ' is-on' : ''}" data-vde-act="micro" data-field="attitude" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
                </div>
                <div class="vde-micro-sec">
                    <div class="vde-micro-lbl">射精落点 7 档</div>
                    <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.ejacSites.map(x => `<button type="button" class="vde-mini-chip${mq.ejacSite === x.id ? ' is-on' : ''}" data-vde-act="micro" data-field="ejacSite" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
                </div>
            </div>
            ${renderOutfitDispatchBlock(de)}
        `;
    } else if (qSec === 'cards') {
        const subMode = de.uiState.playSubMode === 'positions' ? 'positions' : 'roleplay';
        const roleplays = getFilteredCoupleRoleplays();
        const positions = getFilteredPositionCards();
        const pCat = de.uiState.playCategory || '全部';
        const pQ = String(de.uiState.playSearch || '').trim().toLowerCase();

        if (subMode === 'roleplay') {
            const list = roleplays.filter(c => !pQ || String(c.title).toLowerCase().includes(pQ) || String(c.content || '').toLowerCase().includes(pQ));
            bodyHtml = `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">
                        <span>情侣情趣角色扮演（${roleplays.length} 种 Play）</span>
                        <div class="vde-seg-group">
                            <button type="button" class="vde-seg-btn is-on" data-vde-act="play-submode" data-val="roleplay">情趣扮演(${roleplays.length})</button>
                            <button type="button" class="vde-seg-btn" data-vde-act="play-submode" data-val="positions">体位姿势(${positions.length})</button>
                        </div>
                    </div>
                    <div class="vde-hint-line">投放时自动包裹防篡改人设声明：保持双方原有真实身份与记忆，仅刻画恋人角色扮演的羞耻反差</div>
                    <input type="search" class="vde-input-sm" data-vde-search="play" value="${esc(de.uiState.playSearch || '')}" placeholder="搜 23 种情侣情趣扮演主题…" style="width:100%;" />
                    <div class="vde-play-list">
                        ${list.map(c => `
                            <div class="vde-play-row">
                                <div class="vde-uid-main">
                                    <div class="vde-uid-title">${esc(c.title)}</div>
                                    <div class="vde-uid-desc">${esc(String(c.content || '').slice(0, 74))}</div>
                                </div>
                                <div class="vde-chip-row">
                                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="queue-roleplay-card" data-uid="${c.uid}">挂载扮演</button>
                                    <button type="button" class="vde-btn-xs" data-vde-act="fill-roleplay-card" data-uid="${c.uid}">填入引子</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        } else {
            const list = positions.filter(c => {
                if (pCat !== '全部' && c.category !== pCat) return false;
                if (pQ && !String(c.title).toLowerCase().includes(pQ) && !String(c.content || '').toLowerCase().includes(pQ)) return false;
                return true;
            }).slice(0, 60);
            bodyHtml = `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">
                        <span>体位姿势点单（${positions.length} 式分类检索）</span>
                        <div class="vde-seg-group">
                            <button type="button" class="vde-seg-btn" data-vde-act="play-submode" data-val="roleplay">情趣扮演(${roleplays.length})</button>
                            <button type="button" class="vde-seg-btn is-on" data-vde-act="play-submode" data-val="positions">体位姿势(${positions.length})</button>
                        </div>
                    </div>
                    <div class="vde-chip-row">
                        <button type="button" class="vde-mini-chip${pCat === '全部' ? ' is-on' : ''}" data-vde-act="play-cat" data-val="全部">全部</button>
                        ${PLAY_CARD_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${pCat === c ? ' is-on' : ''}" data-vde-act="play-cat" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
                    </div>
                    <input type="search" class="vde-input-sm" data-vde-search="play" value="${esc(de.uiState.playSearch || '')}" placeholder="搜体位名称或动作描述…" style="width:100%;" />
                    <div class="vde-play-list">
                        ${list.map(c => `
                            <div class="vde-play-row">
                                <div class="vde-uid-main">
                                    <div class="vde-uid-title">${esc(c.title)} <span class="vde-badge-sm">${esc(c.category)}</span></div>
                                    <div class="vde-uid-desc">${esc(String(c.content || '').slice(0, 72))}</div>
                                </div>
                                <div class="vde-chip-row">
                                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="queue-play-card" data-uid="${c.uid}">挂载体位</button>
                                    <button type="button" class="vde-btn-xs" data-vde-act="fill-play-card" data-uid="${c.uid}">填入</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
    } else {
        let replyBody = '';
        if (qCat === 'hypno_crest') {
            replyBody = renderHypnoCrestView(de);
        } else if (qCat === 'weirdprops') {
            replyBody = renderGroupCardsWithDrawer(VDE_FULL_QUICK_REPLIES.weirdPropGroups || [], de.uiState.qrExpandedToy, 'weirdprops');
        } else if (qCat === 'toys') {
            replyBody = renderGroupCardsWithDrawer(VDE_FULL_QUICK_REPLIES.toyGroups || [], de.uiState.qrExpandedToy, 'toys');
        } else if (qCat === 'extreme') {
            replyBody = renderGroupCardsWithDrawer(VDE_FULL_QUICK_REPLIES.extremeGroups || [], de.uiState.qrExpandedToy, 'extreme');
        } else if (qCat === 'v7scenes') {
            replyBody = renderV7ScenesView();
        } else if (qCat === 'v7vault') {
            const v7q = String(de.uiState.v7Search || '').trim().toLowerCase();
            const allVols = VDE_FULL_QUICK_REPLIES.v7TuningVolumes || [];
            const totalItemsCount = allVols.reduce((acc, v) => acc + (v.items?.length || 0), 0);
            const vols = allVols
                .map((v, gIdx) => ({
                    ...v,
                    gIdx,
                    items: v7q ? (v.items || []).filter(x => String(x).toLowerCase().includes(v7q) || String(v.group).toLowerCase().includes(v7q)) : (v.items || []),
                }))
                .filter(v => v.items.length > 0);
            const pageSize = 24;
            const totalPages = Math.max(1, Math.ceil(vols.length / pageSize));
            const curPage = Math.max(1, Math.min(totalPages, Number(localUi.v7Page) || 1));
            const pageVols = vols.slice((curPage - 1) * pageSize, curPage * pageSize);
            replyBody = `
                <div class="vde-v7-box">
                    <input type="search" class="vde-input-sm" data-vde-search="v7" value="${esc(de.uiState.v7Search || '')}" placeholder="搜 ${allVols.length} 章共 ${totalItemsCount.toLocaleString('en-US')} 条调教题库关键词…" style="width:100%;" />
                    <div class="vde-wb-browser-head">
                        <span>共 ${vols.length} 章匹配 · 第 ${curPage}/${totalPages} 页</span>
                        <div class="vde-seg-group">
                            <button type="button" class="vde-btn-xs" data-vde-act="v7-page" data-page="${Math.max(1, curPage - 1)}"${curPage <= 1 ? ' disabled' : ''}>上页</button>
                            <button type="button" class="vde-btn-xs" data-vde-act="v7-page" data-page="${Math.min(totalPages, curPage + 1)}"${curPage >= totalPages ? ' disabled' : ''}>下页</button>
                        </div>
                    </div>
                    <div class="vde-v7-list">
                        ${pageVols.length === 0 ? '<div class="vde-empty-box">未匹配到调教题库条目</div>' : pageVols.map(v => {
                            const isOpen = Boolean(v7q) || de.uiState.v7ExpandedGroup === v.group;
                            return `
                                <div class="vde-v7-vol">
                                    <button type="button" class="vde-v7-head" data-vde-act="v7-toggle-vol" data-grp="${esc(v.group)}">
                                        <span>${isOpen ? '▾' : '▸'} ${esc(v.group)}</span>
                                        <span class="vde-badge-sm">${v.items.length}</span>
                                    </button>
                                    ${isOpen ? `
                                        <div class="vde-v7-items">
                                            ${v.items.map(itemStr => `
                                                <div class="vde-toy-var-row">
                                                    <button type="button" class="vde-toy-var-btn" data-vde-act="v7-pick" data-gidx="${v.gIdx}" data-val="${esc(itemStr)}">${esc(itemStr)}</button>
                                                    <button type="button" class="vde-chain-add-btn" data-vde-act="v7-chain-add" data-val="${esc(itemStr)}">+链</button>
                                                </div>
                                            `).join('')}
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else if (qCat === 'builder') {
            const b = de.uiState.builderStep || {};
            const preview = composeBuilderPreview(b);
            replyBody = `
                <div class="vde-builder-box">
                    <div class="vde-builder-preview">${preview ? esc(preview) : '点击下方 5 组标签自由拼装一句自然中文动作指令'}</div>
                    ${[
                        { key: 'who',    label: '1. 起手姿态', opts: BUILDER_OPTIONS.who },
                        { key: 'where',  label: '2. 触碰部位', opts: BUILDER_OPTIONS.where },
                        { key: 'action', label: '3. 核心手法', opts: BUILDER_OPTIONS.action },
                        { key: 'pace',   label: '4. 节奏张力', opts: BUILDER_OPTIONS.pace },
                        { key: 'line',   label: '5. 附加低语', opts: BUILDER_OPTIONS.line },
                    ].map(step => `
                        <div class="vde-micro-sec">
                            <div class="vde-micro-lbl">${step.label}</div>
                            <div class="vde-chip-row">
                                ${step.opts.map(opt => `
                                    <button type="button" class="vde-mini-chip${b[step.key] === opt ? ' is-on' : ''}" data-vde-act="builder-pick" data-step="${step.key}" data-val="${esc(opt)}">${esc(opt)}</button>
                                `).join('')}
                            </div>
                        </div>
                    `).join('')}
                    <div class="vde-chip-row" style="margin-top:4px;">
                        <button type="button" class="vde-btn-xs is-accent" data-vde-act="builder-apply" data-send="fill">填入输入框</button>
                        <button type="button" class="vde-btn-xs" data-vde-act="builder-apply" data-send="send">立即发送</button>
                        <button type="button" class="vde-btn-xs" data-vde-act="builder-clear">清空</button>
                    </div>
                </div>
            `;
        } else {
            const catObj = VDE_FULL_QUICK_REPLIES.categories?.[qCat] || VDE_FULL_QUICK_REPLIES.categories.push;
            const badgeText = QUICK_CAT_BADGE[qCat] || '快捷';
            replyBody = `
                <div class="vde-qr-grid">
                    ${(catObj.items || []).map((item, idx) => `
                        <div class="vde-qr-card">
                            <button type="button" class="vde-qr-main" data-vde-act="qr-cat-item" data-cat="${esc(qCat)}" data-idx="${idx}" title="${esc(item.prompt)}">
                                <span class="vde-qr-title">${esc(item.label)}</span>
                                <span class="vde-qr-tag">${esc(item.group || item.title || badgeText)}</span>
                            </button>
                            <button type="button" class="vde-chain-add-btn" data-vde-act="qr-chain-add-cat" data-cat="${esc(qCat)}" data-idx="${idx}" title="加入连招托盘">+链</button>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        bodyHtml = `
            <div class="vde-sec-card">
                <div class="vde-quick-mode-strip">
                    <div class="vde-seg-group">
                        <button type="button" class="vde-seg-btn${sendMode === 'fill' ? ' is-on' : ''}" data-vde-act="set-quick-send" data-val="fill">填入</button>
                        <button type="button" class="vde-seg-btn${sendMode === 'send' ? ' is-on' : ''}" data-vde-act="set-quick-send" data-val="send">直发</button>
                    </div>
                    <div class="vde-seg-group">
                        <button type="button" class="vde-seg-btn${writeMode === 'append' ? ' is-on' : ''}" data-vde-act="set-quick-write" data-val="append">追加</button>
                        <button type="button" class="vde-seg-btn${writeMode === 'overwrite' ? ' is-on' : ''}" data-vde-act="set-quick-write" data-val="overwrite">覆盖</button>
                    </div>
                    <span class="vde-mode-tip">点 +链 多步拼装</span>
                </div>
                <div class="vde-qr-cat-rail" role="tablist">
                    ${visibleRail.map(c => `
                        <button type="button" class="vde-qr-cat-pill${qCat === c.id ? ' is-on' : ''}" data-vde-act="set-quick-cat" data-val="${c.id}">${c.icon} ${esc(c.label)}</button>
                    `).join('')}
                </div>
                ${replyBody}
                ${renderChainTray(de)}
            </div>
        `;
    }

    return `
        <div class="vde-quick-page">
            <div class="vde-quick-seg-bar is-3" role="tablist">
                <button type="button" class="vde-seg-btn${qSec === 'reply' ? ' is-on' : ''}" data-vde-act="set-quick-sec" data-val="reply">动作与玩具键盘</button>
                <button type="button" class="vde-seg-btn${qSec === 'cards' ? ' is-on' : ''}" data-vde-act="set-quick-sec" data-val="cards">情趣扮演与体位</button>
                <button type="button" class="vde-seg-btn${qSec === 'micro' ? ' is-on' : ''}" data-vde-act="set-quick-sec" data-val="micro">微操与穿搭${previewParts.length > 0 ? `(${previewParts.length})` : ''}</button>
            </div>
            ${bodyHtml}
        </div>
    `;
}

// ==================== Standalone Primary Page: 性癖 (#page-fetish — 3,074 1:1 Deterministic Fetish Encyclopedia) ====================

export function renderStandaloneFetishHtml() {
    const de = getDesireState();
    const ui = de.uiState || {};
    const fsState = DesireEngine.getFetishState();
    const fetishEnabled = fsState.enabled !== false;
    const masterOn = de.engineMasterEnabled !== false;
    const pinnedList = DesireEngine.getPinnedFetishes();
    const pinnedUids = pinnedList.map(p => Number(p.uid));
    const lastHits = getLastFetishScanHits();
    const hitUids = lastHits.map(h => Number(h.uid));

    if (!isFetishEncyclopediaReady()) {
        ensureFetishEncyclopediaLoaded().then((ok) => {
            if (ok) DesireWorkspace.refreshAllMounted();
        }).catch(() => {});
        return `
            <div class="vde-standalone-scroll">
                <div class="vde-sec-card vde-skeleton-box">
                    <div class="vde-sec-head">
                        <span>性癖百科（3,074 条 · 1:1 非随机确定性）</span>
                        <span class="vde-badge-sm">加载中</span>
                    </div>
                    <div class="vde-hint-line">正在加载内置性癖百科…</div>
                </div>
                <div class="vde-inline-toast" aria-live="polite"></div>
            </div>
        `;
    }

    const activeVol = String(ui.fetishVol || 'ALL').toUpperCase();
    const activeFilter = ['all', 'pinned', 'hits'].includes(ui.fetishFilter) ? ui.fetishFilter : 'all';
    const activeQuery = String(ui.fetishQuery || '');
    const activePage = Math.max(1, Number(ui.fetishPage) || 1);
    const expandedUid = Number(ui.fetishExpandedUid) || 0;

    const res = queryFetishEntries({
        keyword: activeQuery,
        vol: activeFilter === 'all' ? activeVol : 'ALL',
        filterMode: activeFilter,
        pinnedUids,
        hitUids,
        de,
        page: activePage,
        pageSize: 30,
    });
    const vols = res.volumes || getFetishVolumes();
    const selectedVolMeta = activeFilter === 'all' && activeVol !== 'ALL'
        ? vols.find(v => v.code === activeVol)
        : null;
    const isProtectedVol = selectedVolMeta && ['O', 'W', 'X', 'Z'].includes(selectedVolMeta.code);
    const volOn = selectedVolMeta
        ? (Object.prototype.hasOwnProperty.call(fsState.volStates || {}, selectedVolMeta.code)
            ? Boolean(fsState.volStates[selectedVolMeta.code])
            : Boolean(selectedVolMeta.defaultOn))
        : false;

    return `
        <div class="vde-standalone-scroll">
            <div class="vde-sec-card vde-fetish-ctrl-card">
                <div class="vde-fetish-top-row">
                    <div class="vde-fetish-top-meta">
                        <div class="vde-fetish-top-title">性癖百科（1:1 非随机）</div>
                        <div class="vde-fetish-top-stats">已启用 ${res.enabledCount.toLocaleString('en-US')} / ${res.totalEntries.toLocaleString('en-US')} · 常驻 ${pinnedList.length}${!masterOn ? ' · 总开关已停用' : ''}</div>
                    </div>
                    <button type="button" class="vde-switch${fetishEnabled ? ' is-on' : ''}" data-vde-act="fetish-toggle-enabled" aria-pressed="${fetishEnabled ? 'true' : 'false'}" aria-label="启用性癖百科"></button>
                </div>
                <input type="search" class="vde-input-sm" data-vde-search="fetish" value="${esc(activeQuery)}" placeholder="搜 3,074 条性癖名 / 触发词 / 正文…" style="width:100%;" />
                <div class="vde-chip-row">
                    <button type="button" class="vde-btn-xs" data-vde-act="fetish-preset" data-val="default22">常规22卷默认开</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="fetish-preset" data-val="all26">全开26卷</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="fetish-preset" data-val="off">全关</button>
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="fetish-export-wb">导出世界书</button>
                </div>
            </div>

            ${pinnedList.length > 0 ? `
                <div class="vde-fetish-pin-bar">
                    <span class="vde-fetish-pin-lbl">📌 本局常驻 (${pinnedList.length})</span>
                    <div class="vde-fetish-pin-chips">
                        ${pinnedList.map(p => `
                            <span class="vde-fetish-pin-pill">
                                <span>${esc(p.title)}</span>
                                <button type="button" data-vde-act="fetish-unpin" data-uid="${p.uid}" aria-label="取消常驻">×</button>
                            </span>
                        `).join('')}
                    </div>
                </div>
            ` : ''}

            <div class="vde-fetish-vol-strip" role="tablist">
                <button type="button" class="vde-mini-chip${activeFilter === 'all' && activeVol === 'ALL' ? ' is-on' : ''}" data-vde-act="fetish-filter" data-val="all">全部 (${res.totalEntries})</button>
                <button type="button" class="vde-mini-chip${activeFilter === 'pinned' ? ' is-on' : ''}" data-vde-act="fetish-filter" data-val="pinned">已钉常驻 (${pinnedList.length})</button>
                <button type="button" class="vde-mini-chip${activeFilter === 'hits' ? ' is-on' : ''}" data-vde-act="fetish-filter" data-val="hits">本轮命中 (${hitUids.length})</button>
                ${vols.map(v => `
                    <button type="button" class="vde-mini-chip${activeFilter === 'all' && activeVol === v.code ? ' is-on' : ''}${['O', 'W', 'X', 'Z'].includes(v.code) ? ' is-guard' : ''}" data-vde-act="fetish-vol" data-val="${esc(v.code)}">${esc(v.code)} ${esc(v.name)}(${v.count})</button>
                `).join('')}
            </div>

            ${selectedVolMeta ? `
                <div class="vde-sec-card vde-fetish-vol-banner">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">${esc(selectedVolMeta.full || `${selectedVolMeta.code} · ${selectedVolMeta.name}`)} <span class="vde-badge-sm">${selectedVolMeta.count} 条</span>${isProtectedVol ? ' <span class="vde-badge-sm is-red">保护卷</span>' : ''}</div>
                        <div class="vde-uid-desc">${isProtectedVol ? '默认关闭防串味，点击右侧开关即可整卷开启或关闭' : '整卷一键开启或关闭，单条手动开关优先于分卷开关'}</div>
                    </div>
                    <button type="button" class="vde-switch${volOn ? ' is-on' : ''}" data-vde-act="fetish-toggle-vol" data-vol="${esc(selectedVolMeta.code)}" aria-pressed="${volOn ? 'true' : 'false'}"></button>
                </div>
            ` : ''}

            <div class="vde-fetish-list-head">
                <span>匹配 ${res.total.toLocaleString('en-US')} 条 · 第 ${res.page} / ${res.totalPages} 页</span>
                <div class="vde-seg-group">
                    <button type="button" class="vde-btn-xs" data-vde-act="fetish-page" data-page="${Math.max(1, res.page - 1)}"${res.page <= 1 ? ' disabled' : ''}>上页</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="fetish-page" data-page="${Math.min(res.totalPages, res.page + 1)}"${res.page >= res.totalPages ? ' disabled' : ''}>下页</button>
                </div>
            </div>

            <div class="vde-fetish-list">
                ${res.items.length === 0 ? `
                    <div class="vde-empty-box">
                        <div>当前筛选下暂无匹配的性癖词条</div>
                        <button type="button" class="vde-btn-xs is-accent" data-vde-act="fetish-clear-filter" style="margin-top:8px;">一键清空筛选</button>
                    </div>
                ` : res.items.map(it => {
                    const isExp = expandedUid === it.uid;
                    return `
                        <div class="vde-fetish-row${it.enabled ? ' is-on' : ''}${it.pinned ? ' is-pinned' : ''}${isExp ? ' is-open' : ''}">
                            <div class="vde-fetish-row-top">
                                <div class="vde-fetish-main" data-vde-act="fetish-expand" data-uid="${it.uid}" role="button" tabindex="0">
                                    <div class="vde-fetish-title-line">
                                        <span class="vde-fetish-title">${esc(it.title)}</span>
                                        <span class="vde-badge-sm">${esc(it.vol)}卷</span>
                                        ${it.pinned ? '<span class="vde-badge-sm is-gold">常驻</span>' : ''}
                                        ${it.hitThisTurn ? '<span class="vde-badge-sm is-cyan">命中</span>' : ''}
                                        ${it.guard ? '<span class="vde-badge-sm is-red">保护</span>' : ''}
                                    </div>
                                    <div class="vde-fetish-summary">${esc(it.summary)}</div>
                                </div>
                                <div class="vde-fetish-ops">
                                    <button type="button" class="vde-fetish-pin-btn${it.pinned ? ' is-on' : ''}" data-vde-act="fetish-pin" data-uid="${it.uid}">${it.pinned ? '📌已钉' : '📌钉选'}</button>
                                    <button type="button" class="vde-switch${it.enabled ? ' is-on' : ''}" data-vde-act="fetish-toggle-uid" data-uid="${it.uid}" aria-pressed="${it.enabled ? 'true' : 'false'}" aria-label="${esc(it.title)}"></button>
                                </div>
                            </div>
                            ${isExp ? `
                                <div class="vde-fetish-reader">
                                    <div class="vde-fetish-keys">触发词：${esc((it.keys || []).join(' / '))}${it.selective ? '（需色情语境或自闭环专名）' : '（直触）'}</div>
                                    <div class="vde-fetish-body">${esc(it.content)}</div>
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>

            ${res.totalPages > 1 ? `
                <div class="vde-fetish-pager-foot">
                    <button type="button" class="vde-btn-xs" data-vde-act="fetish-page" data-page="${Math.max(1, res.page - 1)}"${res.page <= 1 ? ' disabled' : ''}>上一页</button>
                    <span>第 ${res.page} / ${res.totalPages} 页</span>
                    <button type="button" class="vde-btn-xs" data-vde-act="fetish-page" data-page="${Math.min(res.totalPages, res.page + 1)}"${res.page >= res.totalPages ? ' disabled' : ''}>下一页</button>
                </div>
            ` : ''}
            <div class="vde-inline-toast" aria-live="polite"></div>
        </div>
    `;
}

// ==================== Standalone Primary Page: 成就 (#page-achievements) ====================

export function renderStandaloneAchievementsHtml() {
    const de = getDesireState();
    const dossier = ensureCharacterDossier();
    const stats = getChatStatCounters();
    const unlockedSet = new Set(Object.keys(de.unlockedAchievements || {}));
    const pct = Math.round((unlockedSet.size / Math.max(1, ACHIEVEMENTS_408.length)) * 100);
    const flipped = Boolean(de.uiState.dualCardFlipped);
    const achCat = de.uiState.achCategory || '全部';
    const achQ = String(de.uiState.achSearch || '').trim().toLowerCase();

    const filteredAchs = ACHIEVEMENTS_408.filter(a => {
        if (achCat !== '全部' && achCat !== '近期' && a.cat !== achCat) return false;
        if (achCat === '近期' && !unlockedSet.has(a.id)) return false;
        if (achQ && !String(a.name).toLowerCase().includes(achQ) && !String(a.intro || '').toLowerCase().includes(achQ)) return false;
        return true;
    }).slice(0, 80);

    const shortNm = formatShortRoleLabel(dossier.name);
    const defPct = Math.max(0, Math.min(100, Number(dossier.surface.defense) || 0));

    return `
        <div class="vde-standalone-scroll">
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>全局成就进度（跨存档永久保留）</span>
                    <span class="vde-badge-sm is-gold">欢愉点数 ${Number(userState.fatePoints) || 0} FP</span>
                </div>
                <div class="vde-hz-detail-head">
                    <span>已解锁 <b>${unlockedSet.size}</b> / ${ACHIEVEMENTS_408.length} 项</span>
                    <span class="vde-badge-sm is-accent">${pct}%</span>
                </div>
                <div class="vde-hz-prog-track"><div class="vde-hz-prog-fill" style="width:${pct}%;"></div></div>
            </div>

            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>本聊天存档独立经历统计（${esc(shortNm)}）</span>
                    <button type="button" class="vde-btn-xs" data-vde-act="reset-chat-stats">重置本档统计</button>
                </div>
                <div class="vde-chat-stat-grid">
                    <div class="vde-chat-stat-cell"><span>亲密回数</span><b>${stats.sexCount || 0}</b></div>
                    <div class="vde-chat-stat-cell"><span>高潮次数</span><b>${stats.orgasmCount || 0}</b></div>
                    <div class="vde-chat-stat-cell"><span>内射记录</span><b>${stats.creampieCount || 0}</b></div>
                    <div class="vde-chat-stat-cell"><span>调教开发分</span><b>${stats.tuneScore || 0}</b></div>
                    <div class="vde-chat-stat-cell"><span>玩具使用</span><b>${stats.toysUsedCount || 0}</b></div>
                    <div class="vde-chat-stat-cell"><span>暗网奇物</span><b>${stats.darkwebUsedCount || 0}</b></div>
                </div>
                <div class="vde-hint-line">本统计按当前聊天存档独立隔离，切换角色卡或新开对话自动归零，绝不影响上方全局 408 成就墙</div>
            </div>

            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>表里双面身份档案卡（${esc(shortNm)}）</span>
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="flip-dual-card">${flipped ? '切回表层清白卡' : '翻转里层恶堕卡'}</button>
                </div>
                <div class="vde-dual-card ${flipped ? 'is-inner' : 'is-surface'}">
                    <div class="vde-seal-stamp">${flipped ? '里 · 失守恶堕刻印' : '表 · 守序清白档案'}</div>
                    <div class="vde-def-bar-wrap">
                        <span>理智心防 ${defPct}%</span>
                        <div class="vde-hz-prog-track"><div class="vde-hz-prog-fill" style="width:${defPct}%;"></div></div>
                    </div>
                    ${flipped ? `
                        <div class="vde-kv-grid">
                            <span>隐秘欲求 <b>${esc(dossier.inner.secretDesire)}</b></span>
                            <span>堕落阶段 <b>${esc(dossier.inner.corruptStage)}</b></span>
                            <span>核心偏向 <b>${esc(dossier.inner.fetishBias)}</b></span>
                            <span>初夜状态 <b>${esc(dossier.purity.firstTimeStatus)}</b></span>
                        </div>
                    ` : `
                        <div class="vde-kv-grid">
                            <span>公开身份 <b>${esc(dossier.surface.identity)}</b></span>
                            <span>对玩家态度 <b>${esc(dossier.surface.attitude)}</b></span>
                            <span>当前情绪 <b>${esc(dossier.surface.mood)}</b></span>
                            <span>初夜状态 <b>${esc(dossier.purity.firstTimeStatus)}</b></span>
                        </div>
                    `}
                </div>
            </div>

            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>408 成就徽章墙（点击可手动点亮或取消）</span>
                    <span class="vde-badge-sm">${ACHIEVEMENT_CATEGORIES.length} 大类</span>
                </div>
                <div class="vde-chip-row">
                    <button type="button" class="vde-mini-chip${achCat === '全部' ? ' is-on' : ''}" data-vde-act="ach-cat" data-val="全部">全部</button>
                    ${ACHIEVEMENT_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${achCat === c ? ' is-on' : ''}" data-vde-act="ach-cat" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
                </div>
                <input type="search" class="vde-input-sm" data-vde-search="ach" value="${esc(de.uiState.achSearch || '')}" placeholder="搜 408 项成就名称或解锁条件…" style="width:100%;" />
                <div class="vde-ach-list">
                    ${filteredAchs.map(a => {
                        const lit = unlockedSet.has(a.id);
                        return `
                            <div class="vde-ach-item${lit ? ' is-lit' : ''}" data-vde-act="toggle-ach" data-id="${esc(a.id)}">
                                <div class="vde-ach-name">${lit ? '★' : '○'} ${esc(a.name)} <span class="vde-badge-sm">${esc(a.cat)}</span></div>
                                <div class="vde-ach-intro">${esc(a.intro)}</div>
                                ${lit && a.quping ? `<div class="vde-ach-quping">「${esc(a.quping)}」</div>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
            <div class="vde-inline-toast" aria-live="polite"></div>
        </div>
    `;
}

// ==================== Standalone Primary Page: 词库 (#page-worldbook — 22,769 Built-in Worldbook Browser) ====================

function renderEntryReaderView() {
    const e = localUi.editorEntry;
    if (!e) return '';
    const { isOutfit, isAccessory } = isOutfitOrAccessoryEntry(e);
    const keyStr = Array.isArray(e.key) ? e.key.join(', ') : String(e.key || '');
    const key2Str = Array.isArray(e.keysecondary) ? e.keysecondary.join(', ') : String(e.keysecondary || '');
    return `
        <div class="vde-sec-card vde-wb-editor-view">
            <div class="vde-sec-head">
                <button type="button" class="vde-btn-xs" data-vde-act="close-editor">← 返回词库目录</button>
                <span>词条原文 · UID #${esc(e.uid)}</span>
            </div>
            ${(isOutfit || isAccessory) ? `
                <div class="vde-chip-row">
                    ${isOutfit ? '<button type="button" class="vde-btn-xs is-accent" data-vde-act="editor-pin-outer">钉为当前外穿</button>' : ''}
                    ${isAccessory ? '<button type="button" class="vde-btn-xs" data-vde-act="editor-pin-acc">叠挂局部单品</button>' : ''}
                </div>
            ` : ''}
            <div class="vde-editor-meta-grid">
                <label>标题 (comment)<input type="text" class="vde-input-sm vde-ed-comment" value="${esc(e.comment || '')}" /></label>
                <label>主触发词 (key)<input type="text" class="vde-input-sm vde-ed-key" value="${esc(keyStr)}" /></label>
                <label>次触发词 (keysecondary)<input type="text" class="vde-input-sm vde-ed-key2" value="${esc(key2Str)}" /></label>
                <div class="vde-editor-num-row">
                    <label><input type="checkbox" class="vde-ed-constant"${e.constant ? ' checked' : ''} /> 蓝灯常驻</label>
                    <label><input type="checkbox" class="vde-ed-disable"${e.disable ? ' checked' : ''} /> 禁用</label>
                    <label>Pos<input type="number" class="vde-input-sm vde-ed-pos" style="width:50px;" value="${esc(e.position ?? 0)}" /></label>
                    <label>Depth<input type="number" class="vde-input-sm vde-ed-depth" style="width:50px;" value="${esc(e.depth ?? 4)}" /></label>
                    <label>Order<input type="number" class="vde-input-sm vde-ed-order" style="width:58px;" value="${esc(e.order ?? 100)}" /></label>
                </div>
                <div class="vde-bypass-img-slot" data-uid-img-slot="${esc(e.uid)}">旁路配图槽位（UID #${esc(e.uid)} · 零污染纯文本世界书）</div>
            </div>
            <textarea class="vde-editor-textarea vde-ed-content" rows="9">${esc(e.content || '')}</textarea>
            <div class="vde-editor-foot">
                <span class="vde-hint-line">${esc(localUi.editorStatus || (localUi.editorOffline ? '当前为内置离线预览，实机酒馆环境下支持原地无损写回' : '保存时 100% 保留 delayUntilRecursion 等原始未知字段'))}</span>
                <button type="button" class="vde-btn-primary" data-vde-act="save-editor">保存修改回词库</button>
            </div>
        </div>
    `;
}

export function renderStandaloneWorldbookHtml() {
    const de = getDesireState();
    if (localUi.editorOpen && localUi.editorEntry) {
        return `<div class="vde-standalone-scroll"><div class="vde-wb-page">${renderEntryReaderView()}</div><div class="vde-inline-toast" aria-live="polite"></div></div>`;
    }

    const wb = getDesireWorldbookStatus();
    const totalCountText = Number(V10_4_META?.totalEntries || wb.totalEntries || 22769).toLocaleString('en-US');
    const masterOn = de.engineMasterEnabled !== false;
    const statusBadge = wb.linked ? '真实酒馆已自动同步' : '内置离线直连';
    const wbRes = localUi.wbListResult;
    const suitesWithEntries = Object.values(SYSTEM_SUITES_14).filter(s => Array.isArray(s.allUids) && s.allUids.length > 0);

    return `
        <div class="vde-standalone-scroll">
            <div class="vde-wb-page">
                <div class="vde-sec-card vde-builtin-card">
                    <div class="vde-builtin-head">
                        <div class="vde-builtin-title">
                            <span class="vde-wb-dot is-ok"></span>
                            <span>内置主世界书 · ${esc(totalCountText)} 词条已集成</span>
                        </div>
                        <span class="vde-badge-sm is-cyan">${esc(statusBadge)}</span>
                    </div>
                    <div class="vde-uid-row${masterOn ? ' is-on' : ''}">
                        <div class="vde-uid-main">
                            <div class="vde-uid-title">引擎总开关</div>
                            <div class="vde-uid-desc">关闭后立即停止全部欲望提示词注入并解除内置世界书全局挂载</div>
                        </div>
                        <div class="vde-uid-ops">
                            <button type="button" class="vde-switch${masterOn ? ' is-on' : ''}" data-vde-act="toggle-master" aria-pressed="${masterOn ? 'true' : 'false'}" aria-label="引擎总开关"></button>
                        </div>
                    </div>
                    <div class="vde-inline-form">
                        <input type="search" class="vde-input-sm vde-wb-search-inp" value="${esc(localUi.wbQuery)}" placeholder="搜内置词库标题 / 触发词 / UID / 正文…" style="flex:1; min-width:0;" />
                        <button type="button" class="vde-btn-xs is-accent" data-vde-act="wb-search-run">检索</button>
                        <button type="button" class="vde-btn-xs vde-btn-warn" data-vde-act="reset-v9">恢复 V9 基准</button>
                        ${(localUi.wbL2Token || localUi.wbQuery || localUi.wbSuiteId) ? '<button type="button" class="vde-btn-xs" data-vde-act="wb-clear-list">清空</button>' : ''}
                    </div>
                </div>

                ${wbRes ? `
                    <div class="vde-sec-card vde-wb-browser">
                        <div class="vde-wb-browser-head">
                            <span>${esc(localUi.wbL2Label || `检索「${localUi.wbQuery}」`)} · 共 ${wbRes.total} 条 (${wbRes.page}/${wbRes.pageCount})</span>
                            <div class="vde-seg-group">
                                <button type="button" class="vde-btn-xs" data-vde-act="wb-page" data-page="${Math.max(1, wbRes.page - 1)}"${wbRes.page <= 1 ? ' disabled' : ''}>上页</button>
                                <button type="button" class="vde-btn-xs" data-vde-act="wb-page" data-page="${Math.min(wbRes.pageCount, wbRes.page + 1)}"${wbRes.page >= wbRes.pageCount ? ' disabled' : ''}>下页</button>
                            </div>
                        </div>
                        <div class="vde-wb-entry-list">
                            ${wbRes.items.length === 0 ? '<div class="vde-empty-box">未匹配到对应词条，可换用其他关键词或 UID 检索</div>' : wbRes.items.map(it => `
                                <div class="vde-wb-entry-row">
                                    <div class="vde-uid-main" data-vde-act="open-uid-reader" data-uid="${it.uid}" style="cursor:pointer;">
                                        <div class="vde-uid-title">
                                            <span class="vde-lamp ${it.constant ? 'is-blue' : 'is-green'}"></span>
                                            ${esc(it.comment || `条目 #${it.uid}`)} <span class="vde-uid-num">#${it.uid}</span>
                                        </div>
                                        <div class="vde-uid-desc">${esc(it.contentPreview)}</div>
                                    </div>
                                    ${(() => {
                                        const liveOn = Object.prototype.hasOwnProperty.call(de.uidStates || {}, String(it.uid))
                                            ? Boolean(de.uidStates[String(it.uid)])
                                            : (it.enabled !== undefined ? Boolean(it.enabled) : !Boolean(it.disable));
                                        return `<button type="button" class="vde-switch${liveOn ? ' is-on' : ''}" data-vde-act="wb-toggle-uid" data-uid="${it.uid}" aria-pressed="${liveOn ? 'true' : 'false'}"></button>`;
                                    })()}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <div class="vde-sec-card">
                    <div class="vde-sec-head">
                        <span>原版系统与模式词条分卷速查</span>
                        <span class="vde-badge-sm">${suitesWithEntries.length} 卷</span>
                    </div>
                    <div class="vde-chip-row">
                        ${suitesWithEntries.map(s => `
                            <button type="button" class="vde-mini-chip${localUi.wbSuiteId === s.id ? ' is-on' : ''}" data-vde-act="wb-browse-suite" data-sys="${esc(s.id)}" data-label="${esc(s.title)}">
                                ${esc(s.title.slice(0, 10))} (${s.allUids.length})
                            </button>
                        `).join('')}
                    </div>
                </div>

                <div class="vde-sec-card">
                    <div class="vde-sec-head"><span>11×50 基础词库分闸目录树</span><span class="vde-badge-sm">11 类 · 50 闸</span></div>
                    <div class="vde-outlet-tree">
                        ${OUTLET_TREE_11X50.map(l1 => {
                            const l1On = DesireEngine.isUidEnabled(l1.uid);
                            const subOn = l1.l2.filter(x => l1On && DesireEngine.isUidEnabled(x.uid)).length;
                            const isOpen = Boolean(localUi.expandedL1[l1.uid]);
                            return `
                                <div class="vde-l1-block">
                                    <div class="vde-l1-head">
                                        <button type="button" class="vde-l1-title-btn" data-vde-act="toggle-l1-expand" data-uid="${l1.uid}">
                                            <span>${isOpen ? '▾' : '▸'} ${esc(l1.comment)}</span>
                                            <span class="vde-badge-sm">${subOn}/${l1.l2.length}</span>
                                        </button>
                                        <button type="button" class="vde-switch${l1On ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${l1.uid}" aria-pressed="${l1On ? 'true' : 'false'}"></button>
                                    </div>
                                    ${isOpen ? `
                                        <div class="vde-l2-list">
                                            ${l1.l2.map(l2 => {
                                                const on2 = DesireEngine.isUidEnabled(l2.uid);
                                                return `
                                                    <div class="vde-l2-row${on2 ? ' is-on' : ''}">
                                                        <button type="button" class="vde-l2-browse-btn" data-vde-act="wb-browse-l2" data-token="${esc(l2.token)}" data-label="${esc(l2.comment)}">
                                                            <span>${esc(l2.comment)}</span>
                                                            <span class="vde-uid-num">${l2.count}条 ›</span>
                                                        </button>
                                                        <button type="button" class="vde-switch${on2 ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${l2.uid}" aria-pressed="${on2 ? 'true' : 'false'}"></button>
                                                    </div>
                                                `;
                                            }).join('')}
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            </div>
            <div class="vde-inline-toast" aria-live="polite"></div>
        </div>
    `;
}

// ==================== Inline Red-Lock Confirmation ====================

function renderRedLockInline() {
    const p = localUi.redLockPrompt;
    if (!p) return '';
    return `
        <div class="vde-redlock-inline">
            <div class="vde-redlock-title">二级红锁安全确认 · ${esc(p.title)}</div>
            <div class="vde-redlock-body">${esc(p.desc || '开启后将同步解除对应重口词条的禁用锁，请确认是否继续。')}</div>
            <div class="vde-redlock-actions">
                <button type="button" class="vde-btn-xs" data-vde-act="redlock-cancel">取消返回</button>
                <button type="button" class="vde-btn-xs vde-btn-danger" data-vde-act="redlock-confirm">确认解锁开启</button>
            </div>
        </div>
    `;
}

// ==================== Unified 7-Tab Shell Builder (Panel & Dock) ====================

function renderTabBody(de, activeTab, hostMode) {
    const leftList = LEFT_RAIL_MAP[activeTab] || null;
    const redLockHtml = renderRedLockInline();

    const fullTabContent = () => {
        if (activeTab === 'systems') return renderSystemsTab(de);
        if (activeTab === 'simulation') return renderSimulationTab(de);
        if (activeTab === 'status') return renderStatusTab(de);
        if (activeTab === 'darkweb') return renderDarkwebTab(de);
        if (activeTab === 'quick') return renderQuickTab(de);
        return '';
    };

    if (!leftList) {
        if (hostMode === 'dock') {
            return `<div class="vde-drawer-scroll">${redLockHtml}${fullTabContent()}</div>`;
        }
        return `<div class="vde-workspace-body"><div class="vde-canvas vde-canvas-full">${redLockHtml}${fullTabContent()}</div></div>`;
    }

    const activeLeft = leftList.some(x => x.id === de.uiState.engineLeft?.[activeTab])
        ? de.uiState.engineLeft[activeTab]
        : leftList[0].id;

    const conflictHtml = activeTab === 'control' ? renderConflictBanner() : '';
    const sectionHtml = activeTab === 'control'
        ? renderControlSection(de, activeLeft)
        : renderStyleSection(de, activeLeft);

    if (hostMode === 'dock') {
        return `
            <div class="vde-drawer-scroll">
                <div class="vde-dock-anchor-bar">
                    ${leftList.map(it => `
                        <button type="button" class="vde-mini-chip${activeLeft === it.id ? ' is-on' : ''}" data-vde-act="set-left-tab" data-tab="${activeTab}" data-val="${it.id}">${esc(it.label)}</button>
                    `).join('')}
                </div>
                ${conflictHtml}
                ${redLockHtml}
                ${sectionHtml}
            </div>
        `;
    }

    return `
        <div class="vde-workspace-body has-rail">
            <nav class="vde-left-rail" aria-label="子分区锚点">
                ${leftList.map(it => `
                    <button type="button" class="vde-left-btn${activeLeft === it.id ? ' is-active' : ''}" data-vde-act="set-left-tab" data-tab="${activeTab}" data-val="${it.id}">${esc(it.label)}</button>
                `).join('')}
            </nav>
            <div class="vde-canvas">
                ${conflictHtml}
                ${redLockHtml}
                ${sectionHtml}
            </div>
        </div>
    `;
}

export function renderDesireWorkspaceHtml(hostMode = 'panel') {
    const de = getDesireState();
    const isDock = hostMode === 'dock';
    const tabList = isDock ? VDE_DOCK_TABS : VDE_ENGINE_TABS;
    const rawActive = isDock ? de.uiState.drawerTab : de.uiState.engineTab;
    const activeTab = tabList.some(t => t.id === rawActive) ? rawActive : tabList[0].id;

    const subnavHtml = `
        <div class="vde-subnav-bar${isDock ? ' is-dock' : ''}" role="tablist">
            <div class="vde-subnav-track">
                ${tabList.map(t => `
                    <button type="button" class="vde-subtab${activeTab === t.id ? ' is-active' : ''}" role="tab" aria-selected="${activeTab === t.id ? 'true' : 'false'}" data-vde-act="set-subtab" data-val="${t.id}">${esc(t.label)}</button>
                `).join('')}
            </div>
            ${isDock ? `
                <div class="vde-dock-quick-icons">
                    <button type="button" class="vde-dock-expand-btn" data-vde-act="open-worldbook-page" title="打开独立词库目录" aria-label="打开独立词库目录">📖</button>
                    <button type="button" class="vde-dock-expand-btn" data-vde-act="expand-to-panel" title="在大面板中打开欲望引擎" aria-label="在大面板中打开欲望引擎">⤢</button>
                </div>
            ` : ''}
        </div>
    `;

    return `
        ${subnavHtml}
        ${renderTabBody(de, activeTab, hostMode)}
        <div class="vde-inline-toast" aria-live="polite"></div>
    `;
}

export function getDesireWorkspaceSignature() {
    const de = getDesireState();
    const sum = DesireEngine.getSummaryStats();
    const ui = de.uiState || {};
    const mq = de.microQueue || {};
    const dossier = ensureCharacterDossier();
    const activeHz = dossier.hotzones?.[ui.activeHotzone || 'earNeck'] || { dev: 0 };
    return [
        localUi.renderRev,
        de.engineMasterEnabled === false ? 0 : 1,
        de.activeDesirePresetId || '',
        de.targetScope || 'all',
        de.promptAnchorMode || 'chat_tail',
        de.paradoxSim?.enabled ? 1 : 0,
        de.paradoxSim?.mode || '',
        (de.persistentItems || []).map(x => x.id).join(','),
        sum.activeSystemCount,
        sum.activeSystems.join(','),
        sum.activeProseCount,
        sum.apiMode,
        sum.unlockedCount,
        de.postCumLock ? 1 : 0,
        dossier.name,
        dossier.anatomyType || 'female',
        ui.drawerTab,
        ui.engineTab,
        JSON.stringify(ui.engineLeft || {}),
        ui.activeHotzone,
        ui.hotzoneCardOpen === false ? 0 : 1,
        activeHz.dev,
        ui.quickSection,
        ui.playSubMode || 'roleplay',
        ui.quickSendMode,
        ui.quickWriteMode,
        ui.quickCat,
        ui.qrExpandedToy || '',
        (ui.qrChain || []).length,
        ui.qrChainJoiner || '',
        ui.ewSubView || '',
        ui.stealthBehindRevealed ? 1 : 0,
        JSON.stringify(de.flirt643State || {}),
        JSON.stringify(de.corruptionState || {}),
        JSON.stringify(ui.builderStep || {}),
        ui.playCategory,
        ui.playSearch,
        ui.x15Cat,
        ui.x15Search,
        JSON.stringify(ui.expandedCards || {}),
        mq.flow,
        mq.speed,
        mq.attitude,
        mq.ejacSite,
        mq.playCard?.uid ?? '',
        mq.itemInject?.id ?? '',
        de.pinnedOuterOutfit?.title ?? '',
        (de.pinnedAccessories || []).map(a => a.id).join(','),
        de.peachDiceChance,
        de.tempoState?.tier,
        dossier.cycle?.day,
        dossier.cycle?.protection,
        dossier.cycle?.pregnant ? dossier.cycle.pregnantWeeks : 0,
        dossier.evilWoman?.playerLv,
        dossier.evilWoman?.playerHp,
        dossier.stealthCuckold?.stage,
        dossier.stealthCuckold?.corruptGrade,
        (de.pinnedFetishes || []).map(x => x.uid).join(','),
        JSON.stringify(de.chatHypnoState || {}),
        JSON.stringify(de.chatCrestState || {}),
        localUi.redLockPrompt ? localUi.redLockPrompt.title : '',
        localUi.addingCharOpen ? 1 : 0,
    ].join('|');
}

// ==================== Controller & Event Delegation ====================

export const DesireWorkspace = {
    panelContainer: null,
    fetishContainer: null,
    achievementsContainer: null,
    worldbookContainer: null,
    onRefreshHost: null,
    onOpenPanelTab: null,
    onOpenPrimaryTab: null,
    toastTimerMap: new WeakMap(),

    configure({ onRefreshHost = null, onOpenPanelTab = null, onOpenPrimaryTab = null } = {}) {
        if (onRefreshHost) this.onRefreshHost = onRefreshHost;
        if (onOpenPanelTab) this.onOpenPanelTab = onOpenPanelTab;
        if (onOpenPrimaryTab) this.onOpenPrimaryTab = onOpenPrimaryTab;
    },

    showLocalToast(root, msg, externalToast = null) {
        const clean = String(msg || '').replace(/[\uFF01\u0021]/g, '').trim();
        if (!clean) return;
        if (typeof externalToast === 'function') {
            externalToast(clean);
            return;
        }
        const el = root?.querySelector?.('.vde-inline-toast');
        if (!el) return;
        el.textContent = clean;
        el.classList.add('is-show');
        const prev = this.toastTimerMap.get(root);
        if (prev) clearTimeout(prev);
        const tid = setTimeout(() => {
            el.classList.remove('is-show');
        }, 1800);
        this.toastTimerMap.set(root, tid);
    },

    preserveScrollAndRender(root, hostMode, { resetScroll = false } = {}) {
        if (!root) return;
        const scrollSel = hostMode === 'dock'
            ? '.vde-drawer-scroll'
            : (hostMode === 'achievements' || hostMode === 'worldbook' || hostMode === 'fetish')
                ? '.vde-standalone-scroll'
                : '.vde-canvas';
        const prevScroll = resetScroll ? 0 : (root.querySelector?.(scrollSel)?.scrollTop || 0);
        const prevDetailsOpen = !resetScroll && typeof root.querySelectorAll === 'function'
            ? Array.from(root.querySelectorAll('details')).map(d => Boolean(d.open))
            : null;
        if (hostMode === 'fetish') {
            root.innerHTML = renderStandaloneFetishHtml();
        } else if (hostMode === 'achievements') {
            root.innerHTML = renderStandaloneAchievementsHtml();
        } else if (hostMode === 'worldbook') {
            root.innerHTML = renderStandaloneWorldbookHtml();
        } else {
            root.innerHTML = renderDesireWorkspaceHtml(hostMode);
        }
        if (prevDetailsOpen && prevDetailsOpen.length > 0 && typeof root.querySelectorAll === 'function') {
            const nextDetails = Array.from(root.querySelectorAll('details'));
            if (nextDetails.length === prevDetailsOpen.length) {
                for (let i = 0; i < nextDetails.length; i++) {
                    nextDetails[i].open = prevDetailsOpen[i];
                }
            }
        }
        const nextScroller = root.querySelector?.(scrollSel);
        if (nextScroller) {
            nextScroller.scrollTop = resetScroll ? 0 : prevScroll;
        }
    },

    refreshPanelIfMounted() {
        if (this.panelContainer && this.panelContainer.isConnected !== false) {
            this.preserveScrollAndRender(this.panelContainer, 'panel');
        }
    },

    refreshAllMounted() {
        this.refreshPanelIfMounted();
        if (this.fetishContainer && this.fetishContainer.isConnected !== false) {
            this.preserveScrollAndRender(this.fetishContainer, 'fetish');
        }
        if (this.achievementsContainer && this.achievementsContainer.isConnected !== false) {
            this.preserveScrollAndRender(this.achievementsContainer, 'achievements');
        }
        if (this.worldbookContainer && this.worldbookContainer.isConnected !== false) {
            this.preserveScrollAndRender(this.worldbookContainer, 'worldbook');
        }
    },

    mountPanel(container, { subTab = null } = {}) {
        if (!container) return;
        this.panelContainer = container;
        container.classList.add('vde-scope');
        const de = getDesireState();
        const mapped = mapLegacyDesireTab(subTab);
        if (mapped && VDE_ENGINE_TABS.some(t => t.id === mapped)) {
            de.uiState.engineTab = mapped;
            saveState();
        }
        if (!container.dataset.vdeBound) {
            container.dataset.vdeBound = '1';
            this.bindEvents(container, { hostMode: 'panel' });
        }
        this.preserveScrollAndRender(container, 'panel');
    },

    mountFetishPage(container) {
        if (!container) return;
        this.fetishContainer = container;
        container.classList.add('vde-scope');
        if (!container.dataset.vdeBound) {
            container.dataset.vdeBound = '1';
            this.bindEvents(container, { hostMode: 'fetish' });
        }
        this.preserveScrollAndRender(container, 'fetish');
    },

    mountAchievementsPage(container) {
        if (!container) return;
        this.achievementsContainer = container;
        container.classList.add('vde-scope');
        if (!container.dataset.vdeBound) {
            container.dataset.vdeBound = '1';
            this.bindEvents(container, { hostMode: 'achievements' });
        }
        this.preserveScrollAndRender(container, 'achievements');
    },

    mountWorldbookPage(container) {
        if (!container) return;
        this.worldbookContainer = container;
        container.classList.add('vde-scope');
        if (!container.dataset.vdeBound) {
            container.dataset.vdeBound = '1';
            this.bindEvents(container, { hostMode: 'worldbook' });
        }
        this.preserveScrollAndRender(container, 'worldbook');
    },

    createDockElement({ showToast = null, dock = null } = {}) {
        const root = document.createElement('div');
        root.className = 'sw-vc-tab-pane vde-compact-drawer vde-scope';
        root.innerHTML = renderDesireWorkspaceHtml('dock');
        this.bindEvents(root, { hostMode: 'dock', showToast, dock });
        return root;
    },

    bindEvents(root, { hostMode = 'panel', showToast = null, dock = null } = {}) {
        const rerenderBoth = ({ focusSelector = '', resetScroll = false } = {}) => {
            localUi.renderRev++;
            syncDesirePrompts();
            this.preserveScrollAndRender(root, hostMode, { resetScroll });
            if (focusSelector) {
                const inp = root.querySelector?.(focusSelector);
                if (inp && typeof inp.focus === 'function') {
                    inp.focus();
                    try { inp.selectionStart = inp.selectionEnd = inp.value.length; } catch { /* ignore */ }
                }
            }
            if (hostMode === 'dock') {
                this.refreshAllMounted();
            } else {
                if (hostMode !== 'panel') this.refreshPanelIfMounted();
                if (hostMode !== 'fetish' && this.fetishContainer) this.preserveScrollAndRender(this.fetishContainer, 'fetish');
                if (hostMode !== 'achievements' && this.achievementsContainer) this.preserveScrollAndRender(this.achievementsContainer, 'achievements');
                if (hostMode !== 'worldbook' && this.worldbookContainer) this.preserveScrollAndRender(this.worldbookContainer, 'worldbook');
                this.onRefreshHost?.();
            }
            if (dock && typeof dock.mountOrUpdate === 'function' && hostMode === 'dock') {
                const dockNode = root.closest?.('[data-sw-void-core="1"]');
                if (dockNode) {
                    const prevSig = dockNode.getAttribute('data-sw-dock-sig') || '';
                    if (prevSig.includes(':custom:desire:')) {
                        const base = prevSig.split(':custom:desire:')[0];
                        dockNode.setAttribute('data-sw-dock-sig', `${base}:custom:desire:${getDesireWorkspaceSignature()}`);
                    }
                }
            }
        };

        const runWbList = async (page = 1) => {
            localUi.wbPage = page;
            const res = await listDesireWorldbookEntries({
                l2Token: localUi.wbL2Token,
                suiteId: localUi.wbSuiteId,
                query: localUi.wbQuery,
                page,
                pageSize: 25,
            });
            localUi.wbListResult = res;
            rerenderBoth();
        };

        const openUidReader = async (uid) => {
            const loaded = await readEntryByUid(uid);
            if (!loaded || !loaded.entry) {
                this.showLocalToast(root, '未找到该词条数据', showToast);
                return;
            }
            localUi.editorEntry = loaded.entry;
            localUi.editorOffline = Boolean(loaded.offlineBuiltin);
            localUi.editorOpen = true;
            localUi.editorStatus = '';
            rerenderBoth();
        };

        const pushToChain = (de, label, prompt) => {
            if (!Array.isArray(de.uiState.qrChain)) de.uiState.qrChain = [];
            if (de.uiState.qrChain.length >= 6) {
                this.showLocalToast(root, '连招托盘最多串联 6 步动作', showToast);
                return;
            }
            de.uiState.qrChain.push({ label: String(label || '').slice(0, 18), prompt: String(prompt || '') });
            saveState();
            this.showLocalToast(root, `已加入连招托盘：${label}`, showToast);
            rerenderBoth();
        };

        const dispatchQuickPrompt = (de, label, prompt) => {
            const sendMode = de.uiState.quickSendMode === 'send' ? 'send' : 'fill';
            const writeMode = de.uiState.quickWriteMode === 'overwrite' ? 'overwrite' : 'append';
            const ok = writeTextToChatInput(prompt, { sendMode, writeMode });
            this.showLocalToast(root, ok ? (sendMode === 'send' ? `已直发：${label}` : `已填入：${label}`) : '未找到聊天输入框', showToast);
        };

        root.addEventListener('change', async (e) => {
            const t = e.target;
            if (!t) return;
            const de = getDesireState();
            if (t.dataset?.vdeActChange === 'ded-pick-model' && t.value) {
                de.dedicatedApi.model = t.value;
                saveState();
                rerenderBoth();
                return;
            }
            if (t.dataset?.vdeActChange === 'flirt-quote-bank') {
                await DesireEngine.updateFlirt643State({ quoteBankToken: t.value });
                rerenderBoth();
                return;
            }
            if (t.dataset?.vdeField) {
                const [objKey, propKey] = t.dataset.vdeField.split('.');
                if (objKey === 'dedicatedApi' && propKey) {
                    de.dedicatedApi[propKey] = t.value;
                    saveState();
                }
            }
        });

        root.addEventListener('input', (e) => {
            const t = e.target;
            if (!t) return;
            const de = getDesireState();
            if (t.classList?.contains('vde-desire-preset-name-inp')) {
                localUi.desirePresetDraftName = t.value;
                return;
            }
            if (t.classList?.contains('vde-dw-forge-name')) { localUi.dwForgeName = t.value; return; }
            if (t.classList?.contains('vde-dw-forge-target')) { localUi.dwForgeTarget = t.value; return; }
            if (t.classList?.contains('vde-dw-forge-effect')) { localUi.dwForgeEffect = t.value; return; }
            if (t.classList?.contains('vde-hypno-target')) { localUi.hypnoTargetDraft = t.value; DesireEngine.setHypnoTarget(t.value); return; }
            if (t.classList?.contains('vde-hypno-order')) { localUi.hypnoOrderDraft = t.value; return; }
            if (t.classList?.contains('vde-hypno-rule-inp')) { localUi.hypnoRuleDraft = t.value; return; }
            if (t.classList?.contains('vde-crest-target')) { localUi.crestTargetDraft = t.value; return; }
            if (t.dataset?.vdeField) {
                const [objKey, propKey] = t.dataset.vdeField.split('.');
                if (objKey === 'dedicatedApi' && propKey) {
                    de.dedicatedApi[propKey] = t.value;
                    saveState();
                }
                return;
            }
            if (t.dataset?.vdeRange === 'peach') {
                DesireEngine.setPeachDiceChance(Number(t.value) || 0);
                rerenderBoth();
                return;
            }
            if (t.dataset?.vdeRange === 'corr-weight') {
                DesireEngine.updateCorruptionState({ cogWeight: Number(t.value) || 0 });
                rerenderBoth();
                return;
            }
            if (t.dataset?.vdeSearch === 'prose') {
                localUi.proseQuery = t.value;
                rerenderBoth({ focusSelector: '[data-vde-search="prose"]' });
                return;
            }
            if (t.dataset?.vdeSearch === 'outfit575') {
                localUi.outfit575Query = t.value;
                rerenderBoth({ focusSelector: '[data-vde-search="outfit575"]' });
                return;
            }
            if (t.dataset?.vdeSearch === 'ach') {
                de.uiState.achSearch = t.value;
                saveState();
                rerenderBoth({ focusSelector: '[data-vde-search="ach"]' });
                return;
            }
            if (t.dataset?.vdeSearch === 'play') {
                de.uiState.playSearch = t.value;
                saveState();
                rerenderBoth({ focusSelector: '[data-vde-search="play"]' });
                return;
            }
            if (t.dataset?.vdeSearch === 'x15') {
                de.uiState.x15Search = t.value;
                saveState();
                rerenderBoth({ focusSelector: '[data-vde-search="x15"]' });
                return;
            }
            if (t.dataset?.vdeSearch === 'v7') {
                de.uiState.v7Search = t.value;
                localUi.v7Page = 1;
                saveState();
                rerenderBoth({ focusSelector: '[data-vde-search="v7"]' });
                return;
            }
            if (t.dataset?.vdeSearch === 'qr-scenes') {
                localUi.qrSceneQuery = t.value;
                localUi.qrScenePage = 1;
                rerenderBoth({ focusSelector: '[data-vde-search="qr-scenes"]' });
                return;
            }
            if (t.dataset?.vdeSearch === 'fetish') {
                de.uiState.fetishQuery = t.value;
                de.uiState.fetishPage = 1;
                saveState();
                rerenderBoth({ focusSelector: '[data-vde-search="fetish"]' });
            }
        });

        root.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            if (e.target?.classList?.contains('vde-add-role-inp')) {
                e.preventDefault();
                root.querySelector?.('[data-vde-act="add-guard-role"]')?.click?.();
            } else if (e.target?.classList?.contains('vde-wb-search-inp')) {
                e.preventDefault();
                root.querySelector?.('[data-vde-act="wb-search-run"]')?.click?.();
            } else if (e.target?.classList?.contains('vde-add-char-inp')) {
                e.preventDefault();
                root.querySelector?.('[data-vde-act="confirm-add-char"]')?.click?.();
            }
        });

        root.addEventListener('click', async (e) => {
            const hzHit = e.target?.closest?.('[data-vde-hz]');
            const btn = e.target?.closest?.('[data-vde-act]');
            if (!btn && hzHit) {
                e.stopPropagation();
                const hzId = hzHit.dataset?.vdeHz || hzHit.getAttribute?.('data-vde-hz');
                if (hzId) {
                    const de = getDesireState();
                    de.uiState.activeHotzone = hzId;
                    saveState();
                    rerenderBoth();
                }
                return;
            }
            if (!btn) return;
            e.stopPropagation();
            const act = btn.dataset?.vdeAct || btn.getAttribute?.('data-vde-act');
            const de = getDesireState();

            if (act === 'set-subtab' || act === 'jump-subtab') {
                const nextTab = btn.dataset.val;
                if (hostMode === 'dock') de.uiState.drawerTab = nextTab;
                else de.uiState.engineTab = nextTab;
                localUi.editorOpen = false;
                saveState();
                rerenderBoth({ resetScroll: true });
                return;
            }
            if (act === 'expand-to-panel') {
                const curTab = de.uiState.drawerTab || 'control';
                de.uiState.engineTab = curTab;
                saveState();
                this.onOpenPanelTab?.(curTab);
                return;
            }
            if (act === 'open-worldbook-page') {
                if (typeof this.onOpenPrimaryTab === 'function') this.onOpenPrimaryTab('worldbook');
                else this.onOpenPanelTab?.('worldbook');
                return;
            }
            if (act === 'set-left-tab') {
                const tabKey = btn.dataset.tab || (hostMode === 'dock' ? de.uiState.drawerTab : de.uiState.engineTab);
                de.uiState.engineLeft[tabKey] = btn.dataset.val;
                saveState();
                rerenderBoth({ resetScroll: true });
                return;
            }
            if (act === 'toggle-master') {
                const on = DesireEngine.setEngineMasterEnabled(de.engineMasterEnabled === false);
                this.showLocalToast(root, on ? '欲望引擎总开关已开启' : '欲望引擎总开关已暂停', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'apply-desire-preset') {
                const res = DesireEngine.applyDesirePreset(btn.dataset.val || 'v9_default');
                this.showLocalToast(root, res.ok ? '已切换并同步 V9 默认预设（56 项基准）' : (res.error || '切换失败'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'load-selected-desire-preset') {
                const sel = root.querySelector?.('.vde-desire-preset-sel')?.value || 'v9_default';
                const res = DesireEngine.applyDesirePreset(sel);
                this.showLocalToast(root, res.ok ? '已应用选定的欲望系统预设' : (res.error || '应用失败'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'del-selected-desire-preset') {
                const sel = root.querySelector?.('.vde-desire-preset-sel')?.value || '';
                const res = DesireEngine.deleteCustomDesirePreset(sel);
                this.showLocalToast(root, res.ok ? '已删除该自定义欲望预设' : (res.error || '不可删除'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'save-desire-preset') {
                const inp = root.querySelector?.('.vde-desire-preset-name-inp');
                const nm = String(inp?.value || localUi.desirePresetDraftName || '').trim();
                const res = DesireEngine.saveCustomDesirePreset(nm);
                if (res.ok) localUi.desirePresetDraftName = '';
                this.showLocalToast(root, res.ok ? `已保存欲望预设：${res.preset.name}` : (res.error || '请输入预设名'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'calibrate-host-wi') {
                const res = calibrateHostWorldInfoEngine();
                this.showLocalToast(root, res.ok ? '已开启宿主世界书递归扫描并校准步数' : '请在酒馆世界书设置中手动勾选递归扫描', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-api-mode') {
                de.apiMode = btn.dataset.val;
                saveState();
                this.showLocalToast(root, `后台通道已切换为：${DESIRE_API_MODE_META[de.apiMode]?.short || de.apiMode}`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-anchor-mode') {
                const m = DesireEngine.setPromptAnchorMode(btn.dataset.val);
                this.showLocalToast(root, m === 'post_history' ? '已切至后置高优锚点槽位' : '已切至聊天末端锚点槽位', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-target-scope') {
                const dossier = ensureCharacterDossier();
                DesireEngine.setTargetScope(btn.dataset.val, dossier.name);
                this.showLocalToast(root, btn.dataset.val === 'focused' ? `系统作用已锁定为：${formatShortRoleLabel(dossier.name)}` : '系统作用已切回全场通用', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-auto-opt-pack') {
                const on = DesireEngine.setAutoSyncOptionPack(de.autoSyncSystemOptionPack === false);
                this.showLocalToast(root, on ? '开启系统时将自动联动配套行动选项包' : '已关闭自动联动选项包', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'apply-opt-pack') {
                const res = DesireEngine.applyLinkedOptionPack(btn.dataset.pack);
                this.showLocalToast(root, res.ok ? `已应用行动选项包：${res.name || btn.dataset.pack}` : (res.error || '切换失败'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-post-cum-lock') {
                const on = DesireEngine.togglePostCumLock();
                this.showLocalToast(root, on ? '射后防跳时段收场锁已开启' : '射后防跳时段收场锁已关闭', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-ai-proactive') {
                const on = DesireEngine.toggleAiProactive(!DesireEngine.isAiProactiveEnabled());
                this.showLocalToast(root, on ? 'AI 主动推进已开启（缝合位精准放行）' : 'AI 主动推进已关闭（回归主预设防发情基线）', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-wb-engine-mode') {
                const mode = btn.dataset.val === 'native_worldbook' ? 'native_worldbook' : 'local_fast';
                this.showLocalToast(root, mode === 'local_fast' ? '正在切换至插件极速自扫引擎并卸下原生大书…' : '正在切换至酒馆原生世界书模式…', showToast);
                await DesireEngine.setWorldbookEngineMode(mode);
                this.showLocalToast(root, mode === 'local_fast' ? '已切至极速自扫引擎（0 API · 毫秒级）' : '已切至酒馆原生世界书模式', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-local-draw-mode') {
                const m = DesireEngine.setLocalDrawMode(btn.dataset.val);
                this.showLocalToast(root, m === '4c_inspire_3' ? '已切至 4C 灵感三选（互斥池 1 条 · 玩法池 3 选 1–2）' : '已切至 V9 纯稳态（全池每池严格 1 条）', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-local-max-entries') {
                const n = DesireEngine.setLocalMaxTurnEntries(Number(btn.dataset.val));
                this.showLocalToast(root, `单轮总条数上限已设为 ${n} 条`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-local-scan-depth') {
                const d = DesireEngine.setLocalScanDepth(Number(btn.dataset.val));
                this.showLocalToast(root, `极速自扫深度已设为最近 ${d} 楼`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'export-clean-wb') {
                this.showLocalToast(root, '正在打包净化版标准酒馆世界书…', showToast);
                const obj = await DesireEngine.exportCleanedWorldbook();
                if (!obj) {
                    this.showLocalToast(root, '导出失败：内置词库尚未就绪', showToast);
                    return;
                }
                try {
                    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = '梵妮莎的欲望引擎_净化版_v1.4.6.json';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                    this.showLocalToast(root, '已触发下载：梵妮莎的欲望引擎_净化版_v1.4.6.json', showToast);
                } catch (err) {
                    this.showLocalToast(root, `浏览器导出受限：${err?.message || '未知错误'}`, showToast);
                }
                return;
            }
            if (act === 'toggle-paradox-sim') {
                const st = DesireEngine.setParadoxSim({ enabled: !de.paradoxSim?.enabled });
                this.showLocalToast(root, st.enabled ? '梵妮莎悖论模拟高维覆写已启用' : '悖论模拟包装已暂停', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-paradox-mode') {
                const st = DesireEngine.setParadoxSim({ mode: btn.dataset.val });
                this.showLocalToast(root, st.mode === 'lucid_anomaly_cage' ? '已切至：清醒规则囚笼态' : '已切至：常识无缝篡改态', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'paradox-branch') {
                const res = await DesireEngine.startParadoxSimulationBranch();
                this.showLocalToast(root, res.branched ? '已为你分叉新存档并开启悖论模拟' : (res.hint || '已启用悖论模拟'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'paradox-dismiss') {
                const disRes = DesireEngine.dismissParadoxSimulation();
                this.showLocalToast(
                    root,
                    disRes?.pendingDismissNotice
                        ? '已关闭全部世界观模拟，并在下轮注入一次性的幻境收束回退令'
                        : '当前未开启任何世界观模拟，已保持洁净基线',
                    showToast
                );
                rerenderBoth();
                return;
            }
            if (act === 'toggle-uid' || act === 'wb-toggle-uid') {
                const uid = Number(btn.dataset.uid);
                const syncWbRow = (targetUid, enabledVal) => {
                    if (!localUi.wbListResult?.items) return;
                    const hit = localUi.wbListResult.items.find(x => Number(x.uid) === Number(targetUid));
                    if (hit) {
                        hit.enabled = Boolean(enabledVal);
                        hit.disable = !Boolean(enabledVal);
                    }
                };
                const res = DesireEngine.toggleUid(uid);
                if (res.requireRedLock) {
                    localUi.redLockPrompt = {
                        title: V10_4_UID_LABELS[String(uid)] || `UID #${uid}`,
                        desc: '该条目属于非纯男女或重口词池，受二级红锁保护，请确认解锁。',
                        onConfirm: () => {
                            const unlockedRes = DesireEngine.toggleUid(uid, true, { redLockConfirmed: true });
                            syncWbRow(uid, unlockedRes.enabled !== false);
                            saveState();
                            this.showLocalToast(root, `已解锁开启 #${uid}`, showToast);
                        },
                    };
                } else {
                    syncWbRow(uid, res.enabled);
                    saveState();
                }
                rerenderBoth();
                return;
            }
            if (act === 'toggle-suite') {
                const sysId = btn.dataset.sys;
                const res = DesireEngine.toggleSystemSuite(sysId);
                if (res.requireRedLock) {
                    localUi.redLockPrompt = {
                        title: res.title || sysId,
                        desc: '开启后将同步激活对应重口法则与关联知识总闸，请二次确认。',
                        onConfirm: () => {
                            const uRes = DesireEngine.toggleSystemSuite(sysId, true, { redLockConfirmed: true });
                            const gateTip = uRes.autoOpenedGates?.length ? `（已自动代开总闸 ${uRes.autoOpenedGates.map(u => `#${u}`).join('、')}）` : '';
                            this.showLocalToast(root, `已解锁开启 ${res.title || sysId}${gateTip}`, showToast);
                        },
                    };
                } else {
                    const extra = res.autoOpenedGates?.length
                        ? `（已联动开启总闸 ${res.autoOpenedGates.map(u => `#${u}`).join('、')}）`
                        : (res.autoRestoredGates?.length ? `（已复原代开总闸 ${res.autoRestoredGates.map(u => `#${u}`).join('、')}）` : '');
                    this.showLocalToast(root, `${SYSTEM_SUITES_14[sysId]?.title || sysId}：${res.enabled ? '已开启' : '已关闭'}${extra}`, showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'toggle-a4-v30') {
                const res = DesireEngine.toggleA4V30Extension();
                this.showLocalToast(root, res.enabled ? 'V30 绿帽夫妻扩展 7 条已开启' : 'V30 绿帽夫妻扩展 7 条已关闭', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-anatomy') {
                const dossier = ensureCharacterDossier();
                setCharacterAnatomyType(dossier.name, btn.dataset.val);
                const tpl = getAnatomyTemplate(btn.dataset.val);
                this.showLocalToast(root, `${formatShortRoleLabel(dossier.name)} 已切换为 ${tpl.label}`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-stealth-spoiler') {
                de.uiState.stealthBehindRevealed = !de.uiState.stealthBehindRevealed;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'reset-chat-stats') {
                resetCurrentChatStats();
                this.showLocalToast(root, '当前聊天存档独立统计已归零（全局 408 成就墙保持不变）', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-suite-expand') {
                localUi.expandedSuites[btn.dataset.sys] = !localUi.expandedSuites[btn.dataset.sys];
                rerenderBoth();
                return;
            }
            if (act === 'set-ntr-var') {
                DesireEngine.switchNtrVariant(btn.dataset.val);
                this.showLocalToast(root, btn.dataset.val === 'inevitable' ? '已切换至 NTR 宿命必然版' : '已切换至 NTR 普通可逆版', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-abyss') {
                const poolId = btn.dataset.pool;
                const res = DesireEngine.toggleAbyssPool(poolId);
                if (res.requireRedLock) {
                    localUi.redLockPrompt = {
                        title: res.label || 'R18G 重口词池',
                        desc: '开启 R18G 重口深渊池需要二次确认。',
                        onConfirm: () => {
                            DesireEngine.toggleAbyssPool(poolId, true, { redLockConfirmed: true });
                            this.showLocalToast(root, 'R18G 重口词池已解锁开启', showToast);
                        },
                    };
                }
                rerenderBoth();
                return;
            }
            if (act === 'redlock-cancel') {
                localUi.redLockPrompt = null;
                rerenderBoth();
                return;
            }
            if (act === 'redlock-confirm') {
                const fn = localUi.redLockPrompt?.onConfirm;
                localUi.redLockPrompt = null;
                if (typeof fn === 'function') fn();
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'set-prose-mix') {
                DesireEngine.setProseMixMode(btn.dataset.val);
                rerenderBoth();
                return;
            }
            if (act === 'set-contrast') {
                DesireEngine.setContrastAxis(btn.dataset.axis, Number(btn.dataset.val));
                rerenderBoth();
                return;
            }
            if (act === 'clear-contrast') {
                DesireEngine.clearContrastAxes();
                this.showLocalToast(root, '17 组反差轴已全部归零', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-outfit-mode') {
                DesireEngine.setOutfitMode(btn.dataset.val);
                rerenderBoth();
                return;
            }
            if (act === 'unpin-outer') {
                DesireEngine.unpinOuterOutfit();
                rerenderBoth();
                return;
            }
            if (act === 'unpin-acc') {
                DesireEngine.unpinAccessoryItem(btn.dataset.id);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-acc-preset') {
                const preset = QUICK_ACCESSORY_PRESETS.find(p => p.id === btn.dataset.id);
                if (preset) {
                    const exists = (de.pinnedAccessories || []).some(a => a.id === preset.id);
                    if (exists) DesireEngine.unpinAccessoryItem(preset.id);
                    else DesireEngine.pinAccessoryItem(preset);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'toggle-575') {
                localUi.outfit575Open = !localUi.outfit575Open;
                if (localUi.outfit575Open && !isFastIndexReady()) {
                    ensureLocalScannerFullyReady().then(() => this.refreshAllMounted()).catch(() => {});
                }
                rerenderBoth();
                return;
            }
            if (act === 'pin-575' || act === 'pin-outfit-entry' || act === 'pin-acc-entry') {
                const src = btn.dataset.src || 'outfit_575';
                const idStr = String(btn.dataset.id || '');
                let payload = null;
                if (src === 'v12') {
                    const uid = Number(idStr);
                    const qRes = queryLocalLexiconEntries({ uidFilter: uid, uidStates: de.uidStates, localOverrides: de.localEntryOverrides, limit: 1 });
                    const row = qRes.items?.[0];
                    if (row) {
                        const fullTxt = getLocalEntryContentSync(uid, de.localEntryOverrides) || row.contentPreview || '';
                        payload = { id: `v12_${uid}`, uid, title: row.comment || `词条 #${uid}`, content: fullTxt, source: 'v12_worldbook' };
                    }
                } else {
                    const hit = OUTFIT_MANAGER_575.find(o => String(o.id) === idStr);
                    if (hit) {
                        payload = { id: `outfit575_${hit.id}`, title: hit.name, content: hit.description || '', source: 'outfit_575' };
                    }
                }
                if (payload) {
                    if (act === 'pin-acc-entry') {
                        DesireEngine.pinAccessoryItem(payload);
                        this.showLocalToast(root, `已叠挂局部单品：${payload.title}`, showToast);
                    } else {
                        DesireEngine.pinOuterOutfit(payload);
                        this.showLocalToast(root, `已钉选外穿：${payload.title}`, showToast);
                    }
                    rerenderBoth();
                }
                return;
            }
            if (act === 'add-guard-role') {
                const inp = root.querySelector?.('.vde-add-role-inp');
                const nm = String(inp?.value || '').trim();
                if (nm) {
                    DesireEngine.addCustomRole(nm);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'set-role-guard') {
                DesireEngine.setRoleGuardrail(btn.dataset.role, btn.dataset.val);
                rerenderBoth();
                return;
            }
            if (act === 'ded-fetch-models') {
                localUi.apiTestStatus = '正在拉取模型列表…';
                rerenderBoth();
                try {
                    const models = await DesireEngine.fetchDedicatedModels();
                    localUi.apiModelList = models;
                    localUi.apiTestStatus = `已拉取 ${models.length} 个模型`;
                } catch (err) {
                    localUi.apiTestStatus = `拉取失败：${err?.message || err}`;
                }
                rerenderBoth();
                return;
            }
            if (act === 'ded-test-api') {
                localUi.apiTestStatus = '正在测试独立 API 连接…';
                rerenderBoth();
                const res = await DesireEngine.testDedicatedApiConnection();
                localUi.apiTestStatus = res.ok ? `连接成功：${res.reply || '响应正常'}` : `连接失败：${res.error || '无响应'}`;
                rerenderBoth();
                return;
            }

            // Status tab interactions
            if (act === 'toggle-card') {
                const cid = btn.dataset.cid;
                const prev = de.uiState.expandedCards?.[cid];
                de.uiState.expandedCards[cid] = prev === undefined ? false : !prev;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'toggle-hz-card') {
                de.uiState.hotzoneCardOpen = de.uiState.hotzoneCardOpen === false;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'select-dossier-char') {
                DesireEngine.setActiveCharName(btn.dataset.char);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-add-char') {
                localUi.addingCharOpen = !localUi.addingCharOpen;
                rerenderBoth({ focusSelector: localUi.addingCharOpen ? '.vde-add-char-inp' : '' });
                return;
            }
            if (act === 'confirm-add-char') {
                const inp = root.querySelector?.('.vde-add-char-inp');
                const nm = String(inp?.value || '').trim();
                if (nm) {
                    DesireEngine.addDossierCharacter(nm);
                    localUi.addingCharOpen = false;
                    this.showLocalToast(root, `已切换至角色档案：${nm}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'select-hz') {
                const hzId = btn.dataset.hz;
                if (hzId) {
                    de.uiState.activeHotzone = hzId;
                    saveState();
                    rerenderBoth();
                }
                return;
            }
            if (act === 'hz-dev-plus' || act === 'hz-dev-reset') {
                const hzId = btn.dataset.hz || de.uiState.activeHotzone || 'earNeck';
                const dossier = ensureCharacterDossier();
                const updated = DesireEngine.updateHotzoneDev(dossier.name, hzId, act === 'hz-dev-plus' ? 15 : 0, { reset: act === 'hz-dev-reset' });
                if (updated) {
                    this.showLocalToast(root, `${updated.label}：${updated.dev}% · Lv.${updated.level} ${updated.stageName}`, showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'hz-tease') {
                const hzId = btn.dataset.hz || de.uiState.activeHotzone || 'earNeck';
                const dossier = ensureCharacterDossier();
                const txt = DesireEngine.getHotzoneTeaseText(dossier.name, hzId);
                const ok = writeTextToChatInput(txt, { sendMode: 'fill', writeMode: 'append' });
                this.showLocalToast(root, ok ? '已将部位挑逗动作填入输入框' : '未找到聊天输入框', showToast);
                return;
            }
            if (act === 'ew-subview') {
                de.uiState.ewSubView = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'ew-stat') {
                const d = ensureCharacterDossier();
                const field = btn.dataset.field;
                const delta = Number(btn.dataset.delta || 0);
                if (field === 'playerLv') d.evilWoman.playerLv = Math.max(1, (Number(d.evilWoman.playerLv) || 1) + delta);
                if (field === 'playerHp') d.evilWoman.playerHp = Math.max(0, Math.min(d.evilWoman.playerMaxHp || 100, (Number(d.evilWoman.playerHp) || 0) + delta));
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'ew-four-opt') {
                const key = btn.dataset.opt;
                const d = ensureCharacterDossier();
                const meta = EW_FOUR_FALLBACKS.find(x => x.key === key);
                const parsed = d.evilWoman.fourOptions?.[key] || '';
                const text = parsed || meta?.fallback || '';
                if (text) dispatchQuickPrompt(de, `恶女·${meta?.label || key}`, text);
                return;
            }
            if (act === 'ew-quick-act') {
                const text = btn.dataset.val === 'workshop'
                    ? '（推开城镇秘法工坊的木门，将随身装备摆上工作台委托强化改造）'
                    : '（走进起始城镇的补给商店，仔细查看货架上的恢复药剂与防身道具）';
                dispatchQuickPrompt(de, btn.dataset.val === 'workshop' ? '前往工坊' : '前往商店', text);
                return;
            }
            if (act === 'sc-stage') {
                const d = ensureCharacterDossier();
                d.stealthCuckold.stage = Math.max(1, Math.min(7, Number(btn.dataset.val) || 1));
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'sc-grade') {
                const d = ensureCharacterDossier();
                if (/^[A-F]$/.test(btn.dataset.val || '')) d.stealthCuckold.corruptGrade = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'sc-lamp') {
                const d = ensureCharacterDossier();
                const lp = STEALTH_SCENE_LAMPS.find(x => x.id === btn.dataset.val);
                if (lp) {
                    d.stealthCuckold.activeSceneLamp = lp.id;
                    saveState();
                    dispatchQuickPrompt(de, lp.label, lp.prompt);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'corr-stage') {
                DesireEngine.updateCorruptionState({ stage: Number(btn.dataset.val) || 1 });
                rerenderBoth();
                return;
            }
            if (act === 'corr-quad') {
                DesireEngine.updateCorruptionState({
                    rankAxis: btn.dataset.rank || 'upper',
                    intimacyAxis: btn.dataset.int || 'distant',
                });
                rerenderBoth();
                return;
            }
            if (act === 'flirt-set') {
                const field = btn.dataset.field;
                if (['style', 'intensity', 'talkHeat', 'corpusToken', 'quoteMode'].includes(field)) {
                    DesireEngine.updateFlirt643State({ [field]: btn.dataset.val }).then(() => rerenderBoth()).catch(() => {});
                    rerenderBoth();
                }
                return;
            }
            if (act === 'flirt-mode') {
                DesireEngine.updateFlirt643State({
                    modeId: btn.dataset.val,
                    detailTag: '',
                    detailPrompt: '',
                }).then(() => rerenderBoth()).catch(() => {});
                rerenderBoth();
                return;
            }
            if (act === 'flirt-detail') {
                const modeObj = (FLIRT_643_ROUTER_SPEC?.modes || []).find(m => m.id === btn.dataset.mode);
                const det = modeObj?.details?.[Number(btn.dataset.idx)];
                if (det) {
                    const nextTag = de.flirt643State.detailTag === det.tag ? '' : det.tag;
                    DesireEngine.updateFlirt643State({
                        detailTag: nextTag,
                        detailPrompt: nextTag ? det.prompt : '',
                    }).then(() => rerenderBoth()).catch(() => {});
                    rerenderBoth();
                }
                return;
            }
            if (act === 'flirt-fill-detail') {
                if (de.flirt643State?.detailPrompt) {
                    dispatchQuickPrompt(de, de.flirt643State.detailTag || '聊骚细项', `（${de.flirt643State.detailPrompt}）`);
                }
                return;
            }
            if (act === 'set-tempo') {
                const tier = btn.dataset.val;
                if (TEMPO_TIER_META[tier]) {
                    DesireEngine.setTempoState({ tier, guidance: TEMPO_TIER_META[tier].desc });
                    this.showLocalToast(root, `节奏棒已切换：${TEMPO_TIER_META[tier].label}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'cycle-step' || act === 'cycle-day') {
                const d = ensureCharacterDossier();
                d.cycle.day = act === 'cycle-day'
                    ? Number(btn.dataset.day) || 14
                    : ((d.cycle.day - 1 + Number(btn.dataset.delta || 0) + 28) % 28) + 1;
                saveState();
                DesireEngine.emitChange('cycle');
                rerenderBoth();
                return;
            }
            if (act === 'cycle-prot') {
                const d = ensureCharacterDossier();
                d.cycle.protection = btn.dataset.val;
                saveState();
                DesireEngine.emitChange('cycle');
                rerenderBoth();
                return;
            }
            if (act === 'cycle-roll') {
                const d = ensureCharacterDossier();
                const res = runConceptionCheck(d.name);
                DesireEngine.emitChange('cycle');
                this.showLocalToast(root, res.conceived ? `受孕检定命中（${res.percentText}）` : `检定未命中（${res.percentText}）`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'cycle-week-plus') {
                const d = ensureCharacterDossier();
                d.cycle.pregnantWeeks = Math.min(40, (Number(d.cycle.pregnantWeeks) || 1) + 1);
                saveState();
                DesireEngine.emitChange('cycle');
                rerenderBoth();
                return;
            }
            if (act === 'cycle-reset-preg') {
                const d = ensureCharacterDossier();
                d.cycle.pregnant = false;
                d.cycle.pregnantWeeks = 0;
                saveState();
                DesireEngine.emitChange('cycle');
                rerenderBoth();
                return;
            }

            // Achievements standalone page interactions
            if (act === 'flip-dual-card') {
                de.uiState.dualCardFlipped = !de.uiState.dualCardFlipped;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'ach-cat') {
                de.uiState.achCategory = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'toggle-ach') {
                DesireEngine.toggleAchievement(btn.dataset.id);
                rerenderBoth();
                return;
            }

            // Darkweb tab interactions
            if (act === 'unequip-pitem') {
                DesireEngine.unequipPersistentItem(btn.dataset.id);
                this.showLocalToast(root, '已撕除停用该持续奇物', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'bag-inject-turn' || act === 'bag-equip-pitem') {
                const idx = Number(btn.dataset.idx);
                const item = Array.isArray(userState.gachaInventory) ? userState.gachaInventory[idx] : null;
                if (!item) return;
                const nm = item.name || String(item);
                const sum = item.summary || item.desc || item.power || '按奇物设定生效';
                if (act === 'bag-inject-turn') {
                    DesireEngine.queueItemInjection({ id: item.id || `bag_${idx}`, name: nm, source: 'bag', summary: sum });
                    bumpChatStatCounter('darkwebUsedCount', 1);
                    this.showLocalToast(root, `已将背包奇物投放到本轮：${nm}`, showToast);
                } else {
                    const eq = DesireEngine.equipPersistentItem({ id: item.id || `bag_${idx}`, name: nm, target: item.target || '', effect: sum, source: 'bag' });
                    this.showLocalToast(root, eq.ok ? `已佩戴至持续槽：${nm}` : (eq.error || '槽位已满'), showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'dw-forge-bag' || act === 'dw-forge-equip') {
                const nm = String(root.querySelector?.('.vde-dw-forge-name')?.value || localUi.dwForgeName || '').trim();
                const tg = String(root.querySelector?.('.vde-dw-forge-target')?.value || localUi.dwForgeTarget || '').trim();
                const ef = String(root.querySelector?.('.vde-dw-forge-effect')?.value || localUi.dwForgeEffect || '').trim();
                const res = DesireEngine.createCustomDarkwebItem({ name: nm, target: tg, effect: ef, equipNow: act === 'dw-forge-equip' });
                if (res.ok) {
                    localUi.dwForgeName = '';
                    localUi.dwForgeTarget = '';
                    localUi.dwForgeEffect = '';
                }
                this.showLocalToast(root, res.ok ? (res.equipped ? `已造物并持续佩戴：${res.item.name}` : `已造物并存入背包：${res.item.name}`) : (res.error || '请输入名称'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'x15-cat') {
                de.uiState.x15Cat = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'x15-random') {
                const it = X15_DARKWEB_ITEMS[Math.floor(Math.random() * X15_DARKWEB_ITEMS.length)];
                if (it) {
                    DesireEngine.queueItemInjection({ id: `x15_${it.code}`, name: it.name, source: 'x15', summary: it.summary || it.content });
                    bumpChatStatCounter('darkwebUsedCount', 1);
                    this.showLocalToast(root, `随机抽取并投放本轮：${it.name}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'x15-inject' || act === 'x15-equip') {
                const it = X15_DARKWEB_ITEMS.find(x => x.code === btn.dataset.code);
                if (!it) return;
                if (act === 'x15-inject') {
                    DesireEngine.queueItemInjection({ id: `x15_${it.code}`, name: it.name, source: 'x15', summary: it.summary || it.content });
                    bumpChatStatCounter('darkwebUsedCount', 1);
                    this.showLocalToast(root, `已具现投放本轮：${it.name}`, showToast);
                } else {
                    const eq = DesireEngine.equipPersistentItem({ id: `x15_${it.code}`, name: it.name, effect: it.summary || it.content, source: 'x15' });
                    this.showLocalToast(root, eq.ok ? `已持续佩戴生效：${it.name}` : (eq.error || '槽位已满'), showToast);
                }
                rerenderBoth();
                return;
            }

            // Quick tab interactions
            if (act === 'set-quick-sec') {
                de.uiState.quickSection = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'play-submode') {
                de.uiState.playSubMode = btn.dataset.val === 'positions' ? 'positions' : 'roleplay';
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'set-quick-send') {
                de.uiState.quickSendMode = btn.dataset.val === 'send' ? 'send' : 'fill';
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'set-quick-write') {
                de.uiState.quickWriteMode = btn.dataset.val === 'overwrite' ? 'overwrite' : 'append';
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'set-quick-cat') {
                de.uiState.quickCat = btn.dataset.val;
                de.uiState.qrExpandedToy = '';
                localUi.v7Page = 1;
                localUi.qrScenePage = 1;
                saveState();
                rerenderBoth({ resetScroll: true });
                return;
            }
            if (act === 'toggle-toy-group') {
                const gid = btn.dataset.id;
                de.uiState.qrExpandedToy = de.uiState.qrExpandedToy === gid ? '' : gid;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'qr-group-default' || act === 'qr-group-variant' || act === 'qr-chain-add') {
                const kind = btn.dataset.kind;
                const list = kind === 'extreme'
                    ? (VDE_FULL_QUICK_REPLIES.extremeGroups || [])
                    : kind === 'weirdprops'
                        ? (VDE_FULL_QUICK_REPLIES.weirdPropGroups || [])
                        : (VDE_FULL_QUICK_REPLIES.toyGroups || []);
                const grp = list.find(g => g.id === btn.dataset.gid);
                if (!grp) return;
                if (act === 'qr-group-default') {
                    if (kind !== 'extreme') bumpChatStatCounter('toysUsedCount', 1);
                    dispatchQuickPrompt(de, grp.short || grp.label, grp.defaultPrompt);
                } else {
                    const v = grp.variants?.[Number(btn.dataset.idx)];
                    if (!v) return;
                    if (act === 'qr-chain-add') pushToChain(de, `${grp.short || grp.label}·${v.label}`, v.prompt);
                    else {
                        if (kind !== 'extreme') bumpChatStatCounter('toysUsedCount', 1);
                        dispatchQuickPrompt(de, `${grp.short || grp.label}·${v.label}`, v.prompt);
                    }
                }
                return;
            }
            if (act === 'qr-cat-item' || act === 'qr-chain-add-cat') {
                const catObj = VDE_FULL_QUICK_REPLIES.categories?.[btn.dataset.cat];
                const item = catObj?.items?.[Number(btn.dataset.idx)];
                if (!item) return;
                const displayLabel = item.label || item.title || '快捷动作';
                if (act === 'qr-chain-add-cat') pushToChain(de, displayLabel, item.prompt);
                else dispatchQuickPrompt(de, displayLabel, item.prompt);
                return;
            }
            if (act === 'v7-toggle-vol') {
                de.uiState.v7ExpandedGroup = de.uiState.v7ExpandedGroup === btn.dataset.grp ? '' : btn.dataset.grp;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'v7-page') {
                localUi.v7Page = Math.max(1, Number(btn.dataset.page) || 1);
                rerenderBoth();
                return;
            }
            if (act === 'v7-pick' || act === 'v7-chain-add') {
                const val = String(btn.dataset.val || '').trim();
                if (!val) return;
                const tpl = String(VDE_FULL_QUICK_REPLIES.v7PromptTemplate || '请根据设定自然切入并执行【{{item}}】。');
                const prompt = tpl.replace(/\{\{item\}\}/g, val);
                if (act === 'v7-chain-add') pushToChain(de, val.slice(0, 14), prompt);
                else dispatchQuickPrompt(de, val.slice(0, 14), prompt);
                return;
            }
            if (act === 'qr-scene-book') {
                localUi.qrSceneBook = btn.dataset.val || '';
                localUi.qrScenePage = 1;
                rerenderBoth();
                return;
            }
            if (act === 'qr-scene-page') {
                localUi.qrScenePage = Math.max(1, Number(btn.dataset.page) || 1);
                rerenderBoth();
                return;
            }
            if (act === 'qr-scene-clear') {
                localUi.qrSceneBook = '';
                localUi.qrSceneQuery = '';
                localUi.qrScenePage = 1;
                rerenderBoth();
                return;
            }
            if (act === 'qr-scene-pick' || act === 'qr-scene-chain') {
                const bIdx = Number(btn.dataset.bidx);
                const sIdx = Number(btn.dataset.sidx);
                const sc = qrScenesCache?.books?.[bIdx]?.scenes?.[sIdx];
                if (!sc) return;
                if (act === 'qr-scene-chain') pushToChain(de, String(sc.title || '剧情片段').slice(0, 14), sc.prompt);
                else dispatchQuickPrompt(de, sc.title || '剧情片段', sc.prompt);
                return;
            }

            // Hypnotism V2 & Lewd Crest V2 interactions
            if (act === 'hypno-instant-body' || act === 'hypno-instant-climax') {
                const hc = VDE_FULL_QUICK_REPLIES.hypnoCrest?.hypnotism || {};
                const actId = act === 'hypno-instant-body' ? 'body_control' : 'forced_orgasm';
                const spec = (hc.instantActions || []).find(a => a.id === actId);
                if (!spec) return;
                const targetInp = root.querySelector?.('.vde-hypno-target')?.value;
                const target = String(targetInp || localUi.hypnoTargetDraft || DesireEngine.getChatHypnoState().target || de.activeCharName || getSTContext()?.name2 || '{{char}}').trim();
                const orderInp = root.querySelector?.('.vde-hypno-order')?.value;
                const order = String(orderInp || localUi.hypnoOrderDraft || spec.defaultOrder || '').trim();
                const uName = getSTContext()?.name1 || '{{user}}';
                const prompt = String(spec.promptTemplate || '')
                    .replace(/\{\{target\}\}/g, target)
                    .replace(/\{\{user\}\}/g, uName)
                    .replace(/\{\{order\}\}/g, order);
                DesireEngine.setHypnoTarget(target);
                dispatchQuickPrompt(de, actId === 'body_control' ? '催眠·身体操纵' : '催眠·强制高潮', prompt);
                return;
            }
            if (act === 'hypno-add-rule') {
                const inp = root.querySelector?.('.vde-hypno-rule-inp');
                const txt = String(inp?.value || localUi.hypnoRuleDraft || '').trim();
                const res = DesireEngine.addCommonSenseRule(txt);
                if (res.ok) localUi.hypnoRuleDraft = '';
                this.showLocalToast(root, res.ok ? '已添加跨轮常识篡改规则' : (res.error || '请输入常识规则'), showToast);
                rerenderBoth();
                return;
            }
            if (act === 'hypno-add-tpl') {
                const templates = VDE_FULL_QUICK_REPLIES.hypnoCrest?.hypnotism?.commonSenseTemplates || [];
                const tpl = templates[Number(btn.dataset.idx)];
                if (tpl) {
                    DesireEngine.addCommonSenseRule(tpl);
                    this.showLocalToast(root, '已挂入快捷常识篡改模板', showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'hypno-rm-rule') {
                DesireEngine.removeCommonSenseRule(Number(btn.dataset.idx));
                rerenderBoth();
                return;
            }
            if (act === 'hypno-toggle-constrained') {
                const target = String(root.querySelector?.('.vde-hypno-target')?.value || localUi.hypnoTargetDraft || '').trim();
                if (target) DesireEngine.setHypnoTarget(target);
                const res = DesireEngine.toggleConstrainedMode();
                this.showLocalToast(root, res.enabled ? '禁锢模式已开启（跨轮持续生效）' : '禁锢模式已关闭', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'hypno-toggle-doll') {
                const target = String(root.querySelector?.('.vde-hypno-target')?.value || localUi.hypnoTargetDraft || '').trim();
                if (target) DesireEngine.setHypnoTarget(target);
                const res = DesireEngine.toggleDollMode();
                if (!res.enabled && res.amnesiaPrompt) {
                    writeTextToChatInput(res.amnesiaPrompt, { sendMode: 'fill', writeMode: 'append' });
                    this.showLocalToast(root, '洋娃娃模式已关闭，失忆留余韵解除指令已填入并挂入下轮', showToast);
                } else {
                    this.showLocalToast(root, res.enabled ? '洋娃娃模式已开启（跨轮持续生效）' : '洋娃娃模式已关闭', showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'hypno-reset') {
                DesireEngine.resetHypnoState();
                localUi.hypnoOrderDraft = '';
                localUi.hypnoRuleDraft = '';
                this.showLocalToast(root, '当前聊天的催眠状态已全部重置', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'crest-imprint') {
                const target = String(root.querySelector?.('.vde-crest-target')?.value || localUi.crestTargetDraft || de.activeCharName || getSTContext()?.name2 || '').trim();
                DesireEngine.imprintLewdCrest(target);
                this.showLocalToast(root, `已烙印快感引爆淫纹（目标：${target || '当前角色'}）`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'crest-adjust') {
                const delta = Number(btn.dataset.delta || 15);
                const st = DesireEngine.adjustLewdCrestPleasure(delta);
                this.showLocalToast(root, `淫纹快感蓄积已更新至 ${st.pleasure}`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'crest-detonate') {
                const res = DesireEngine.detonateLewdCrest();
                dispatchQuickPrompt(de, `引爆淫纹·${res.tier?.label || ''}`, res.prompt);
                this.showLocalToast(root, `已触发${res.tier?.label || '引爆'}（累计 ${res.pleasure}），淫纹已归零`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'crest-reset') {
                DesireEngine.resetLewdCrest();
                this.showLocalToast(root, '当前聊天的淫纹状态已清除', showToast);
                rerenderBoth();
                return;
            }

            // Fetish Encyclopedia standalone page interactions (#page-fetish)
            if (act === 'fetish-toggle-enabled') {
                const on = DesireEngine.setFetishEnabled(DesireEngine.getFetishState().enabled === false);
                this.showLocalToast(root, on ? '3,074 条性癖百科已启用' : '性癖百科已暂停注入', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'fetish-preset') {
                const mode = btn.dataset.val || 'default22';
                const st = DesireEngine.applyFetishPreset(mode);
                const msg = mode === 'all26'
                    ? `已开启全部 26 卷（启用 ${st.enabledCount} 条）`
                    : mode === 'off'
                        ? '已关闭全部性癖百科词条'
                        : `已恢复常规 22 卷默认开启（启用 ${st.enabledCount} 条）`;
                this.showLocalToast(root, msg, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'fetish-export-wb') {
                this.showLocalToast(root, '正在导出性癖百科标准世界书…', showToast);
                const obj = await DesireEngine.exportCleanedFetishWorldbook();
                if (!obj) {
                    this.showLocalToast(root, '导出失败：性癖百科尚未加载完成', showToast);
                    return;
                }
                try {
                    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = '梵妮莎性癖百科_3074条_v1.4.6.json';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                    this.showLocalToast(root, '已触发下载：梵妮莎性癖百科_3074条_v1.4.6.json', showToast);
                } catch (err) {
                    this.showLocalToast(root, `导出受限：${err?.message || '未知错误'}`, showToast);
                }
                return;
            }
            if (act === 'fetish-filter') {
                de.uiState.fetishFilter = btn.dataset.val || 'all';
                if (de.uiState.fetishFilter === 'all') de.uiState.fetishVol = 'ALL';
                de.uiState.fetishPage = 1;
                saveState();
                rerenderBoth({ resetScroll: true });
                return;
            }
            if (act === 'fetish-vol') {
                de.uiState.fetishFilter = 'all';
                de.uiState.fetishVol = String(btn.dataset.val || 'ALL').toUpperCase();
                de.uiState.fetishPage = 1;
                saveState();
                rerenderBoth({ resetScroll: true });
                return;
            }
            if (act === 'fetish-toggle-vol') {
                const code = String(btn.dataset.vol || '').toUpperCase();
                if (code) {
                    const fs = DesireEngine.getFetishState();
                    const vols = getFetishVolumes();
                    const meta = vols.find(v => v.code === code);
                    const cur = Object.prototype.hasOwnProperty.call(fs.volStates || {}, code)
                        ? Boolean(fs.volStates[code])
                        : Boolean(meta?.defaultOn);
                    const next = DesireEngine.setFetishVolState(code, !cur);
                    this.showLocalToast(root, `${code} 卷已整卷${next ? '开启' : '关闭'}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'fetish-page') {
                de.uiState.fetishPage = Math.max(1, Number(btn.dataset.page) || 1);
                saveState();
                rerenderBoth({ resetScroll: true });
                return;
            }
            if (act === 'fetish-expand') {
                const uid = Number(btn.dataset.uid) || 0;
                de.uiState.fetishExpandedUid = Number(de.uiState.fetishExpandedUid) === uid ? 0 : uid;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'fetish-pin') {
                const uid = Number(btn.dataset.uid);
                const pinned = DesireEngine.getPinnedFetishes();
                const exists = pinned.some(p => Number(p.uid) === uid);
                if (exists) {
                    DesireEngine.unpinFetish(uid);
                    this.showLocalToast(root, '已取消本局常驻钉选', showToast);
                } else {
                    const entry = getFetishEntryByUid(uid);
                    DesireEngine.pinFetish({ uid, title: entry?.title || `#${uid}`, vol: entry?.vol || '' });
                    this.showLocalToast(root, `已钉选本局常驻：${entry?.title || `#${uid}`}`, showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'fetish-unpin') {
                DesireEngine.unpinFetish(Number(btn.dataset.uid));
                this.showLocalToast(root, '已移除常驻性癖', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'fetish-toggle-uid') {
                const uid = Number(btn.dataset.uid);
                const entry = getFetishEntryByUid(uid);
                if (entry) {
                    const fs = DesireEngine.getFetishState();
                    const cur = Object.prototype.hasOwnProperty.call(fs.uidStates || {}, String(uid))
                        ? Boolean(fs.uidStates[String(uid)])
                        : (Object.prototype.hasOwnProperty.call(fs.volStates || {}, entry.vol)
                            ? Boolean(fs.volStates[entry.vol])
                            : Boolean(entry.defaultOn));
                    DesireEngine.setFetishUidState(uid, !cur);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'fetish-clear-filter') {
                de.uiState.fetishFilter = 'all';
                de.uiState.fetishVol = 'ALL';
                de.uiState.fetishQuery = '';
                de.uiState.fetishPage = 1;
                saveState();
                rerenderBoth({ resetScroll: true });
                return;
            }
            if (act === 'qr-chain-joiner') {
                de.uiState.qrChainJoiner = btn.dataset.val === '然后' ? '然后' : '同时';
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'qr-chain-rm') {
                const idx = Number(btn.dataset.idx);
                if (Array.isArray(de.uiState.qrChain) && idx >= 0) {
                    de.uiState.qrChain.splice(idx, 1);
                    saveState();
                    rerenderBoth();
                }
                return;
            }
            if (act === 'qr-chain-clear') {
                de.uiState.qrChain = [];
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'qr-chain-apply') {
                const chain = Array.isArray(de.uiState.qrChain) ? de.uiState.qrChain : [];
                if (chain.length === 0) return;
                const joiner = de.uiState.qrChainJoiner === '然后' ? '，接着' : '，同时';
                const cleanStep = (s) => String(s || '').trim().replace(/^[（(]|[）)]$/g, '');
                const combined = `（${chain.map(c => cleanStep(c.prompt)).filter(Boolean).join(joiner)}）`;
                const ok = writeTextToChatInput(combined, {
                    sendMode: btn.dataset.send === 'send' ? 'send' : 'fill',
                    writeMode: de.uiState.quickWriteMode === 'overwrite' ? 'overwrite' : 'append',
                });
                if (ok) {
                    de.uiState.qrChain = [];
                    saveState();
                    rerenderBoth();
                }
                this.showLocalToast(root, ok ? (btn.dataset.send === 'send' ? '连招动作已直发' : '连招动作已合并填入') : '未找到聊天输入框', showToast);
                return;
            }
            if (act === 'micro') {
                DesireEngine.setMicroField(btn.dataset.field, btn.dataset.val);
                rerenderBoth();
                return;
            }
            if (act === 'clear-micro') {
                DesireEngine.clearMicroQueue();
                this.showLocalToast(root, '本轮微操已清空', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'builder-pick') {
                const step = btn.dataset.step;
                const val = btn.dataset.val;
                de.uiState.builderStep[step] = de.uiState.builderStep[step] === val ? '' : val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'builder-clear') {
                de.uiState.builderStep = { who: '', where: '', action: '', pace: '', line: '' };
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'builder-apply') {
                const txt = composeBuilderPreview(de.uiState.builderStep || {});
                if (!txt) {
                    this.showLocalToast(root, '请先点选至少一项动作标签', showToast);
                    return;
                }
                const ok = writeTextToChatInput(txt, {
                    sendMode: btn.dataset.send === 'send' ? 'send' : 'fill',
                    writeMode: de.uiState.quickWriteMode === 'overwrite' ? 'overwrite' : 'append',
                });
                this.showLocalToast(root, ok ? (btn.dataset.send === 'send' ? '已发送组装动作' : '已填入组装动作') : '未找到聊天输入框', showToast);
                return;
            }
            if (act === 'play-cat') {
                de.uiState.playCategory = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'queue-roleplay-card' || act === 'fill-roleplay-card') {
                const uid = Number(btn.dataset.uid);
                const card = PLAY_CARDS_481.find(c => Number(c.uid) === uid);
                if (!card) return;
                if (act === 'queue-roleplay-card') {
                    DesireEngine.queuePlayCard(card, { coupleRoleplay: true });
                    this.showLocalToast(root, `已挂载情侣扮演（不改真实人设）：${card.title}`, showToast);
                    rerenderBoth();
                } else {
                    dispatchQuickPrompt(de, card.title, buildCoupleRoleplayPrompt(card));
                }
                return;
            }
            if (act === 'queue-play-card' || act === 'fill-play-card') {
                const uid = Number(btn.dataset.uid);
                const card = PLAY_CARDS_481.find(c => Number(c.uid) === uid);
                if (!card) return;
                if (act === 'queue-play-card') {
                    DesireEngine.queuePlayCard(card, { coupleRoleplay: false });
                    this.showLocalToast(root, `已挂载本轮体位：${card.title}`, showToast);
                    rerenderBoth();
                } else {
                    dispatchQuickPrompt(de, card.title, `（顺势切换至体位【${card.title}】：${String(card.content || '').slice(0, 140)}）`);
                }
                return;
            }

            // Worldbook standalone page interactions
            if (act === 'reset-v9') {
                DesireEngine.applyDesirePreset('v9_default');
                this.showLocalToast(root, '已恢复 V9 默认基准（56 项核心启用）', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-l1-expand') {
                const uid = String(btn.dataset.uid);
                localUi.expandedL1[uid] = !localUi.expandedL1[uid];
                rerenderBoth();
                return;
            }
            if (act === 'wb-browse-l2') {
                localUi.wbL2Token = btn.dataset.token || '';
                localUi.wbSuiteId = '';
                localUi.wbL2Label = btn.dataset.label || localUi.wbL2Token;
                localUi.wbQuery = '';
                await runWbList(1);
                return;
            }
            if (act === 'wb-browse-suite') {
                localUi.wbSuiteId = btn.dataset.sys || '';
                localUi.wbL2Token = '';
                localUi.wbL2Label = btn.dataset.label || localUi.wbSuiteId;
                localUi.wbQuery = '';
                await runWbList(1);
                return;
            }
            if (act === 'wb-search-run') {
                const inp = root.querySelector?.('.vde-wb-search-inp');
                localUi.wbQuery = String(inp?.value || '').trim();
                localUi.wbL2Token = '';
                localUi.wbSuiteId = '';
                localUi.wbL2Label = localUi.wbQuery ? `检索「${localUi.wbQuery}」` : '全部词条';
                await runWbList(1);
                return;
            }
            if (act === 'wb-clear-list') {
                localUi.wbQuery = '';
                localUi.wbL2Token = '';
                localUi.wbSuiteId = '';
                localUi.wbL2Label = '';
                localUi.wbListResult = null;
                rerenderBoth();
                return;
            }
            if (act === 'wb-page') {
                await runWbList(Number(btn.dataset.page) || 1);
                return;
            }
            if (act === 'open-uid-reader') {
                await openUidReader(Number(btn.dataset.uid));
                return;
            }
            if (act === 'close-editor') {
                localUi.editorOpen = false;
                localUi.editorEntry = null;
                rerenderBoth();
                return;
            }
            if (act === 'editor-pin-outer') {
                const en = localUi.editorEntry;
                if (en) {
                    DesireEngine.pinOuterOutfit({ uid: en.uid, title: en.comment || `词条 #${en.uid}`, content: en.content || '' });
                    this.showLocalToast(root, `已钉选外穿：${en.comment || `#${en.uid}`}`, showToast);
                }
                return;
            }
            if (act === 'editor-pin-acc') {
                const en = localUi.editorEntry;
                if (en) {
                    DesireEngine.pinAccessoryItem({ uid: en.uid, title: en.comment || `单品 #${en.uid}`, content: en.content || '' });
                    this.showLocalToast(root, `已叠挂局部单品：${en.comment || `#${en.uid}`}`, showToast);
                }
                return;
            }
            if (act === 'save-editor') {
                const en = localUi.editorEntry;
                if (!en) return;
                const patch = {
                    comment: root.querySelector?.('.vde-ed-comment')?.value ?? en.comment,
                    key: root.querySelector?.('.vde-ed-key')?.value ?? en.key,
                    keysecondary: root.querySelector?.('.vde-ed-key2')?.value ?? en.keysecondary,
                    constant: Boolean(root.querySelector?.('.vde-ed-constant')?.checked),
                    disable: Boolean(root.querySelector?.('.vde-ed-disable')?.checked),
                    position: Number(root.querySelector?.('.vde-ed-pos')?.value ?? en.position),
                    depth: Number(root.querySelector?.('.vde-ed-depth')?.value ?? en.depth),
                    order: Number(root.querySelector?.('.vde-ed-order')?.value ?? en.order),
                    content: root.querySelector?.('.vde-ed-content')?.value ?? en.content,
                };
                localUi.editorStatus = '正在写回世界书…';
                rerenderBoth();
                const res = await updateEntryByUid(en.uid, patch);
                if (res.ok) {
                    localUi.editorEntry = res.entry;
                    localUi.editorStatus = '已无损保存回世界书，所有未知字段完好保留';
                    this.showLocalToast(root, '词条修改已写回世界书', showToast);
                } else {
                    localUi.editorStatus = res.error || '写回失败';
                }
                rerenderBoth();
            }
        });
    },
};

DesireEngine.onChange(() => {
    DesireWorkspace.refreshAllMounted();
});
