// modules/desire_workspace_ui.js — Unified Isomorphic Vanessa Desire Engine v1.1.2 Workspace Renderer
// Shared by both floating panel (#page-desire, hostMode='panel') and bottom Void Core dock (hostMode='dock')

import { saveState } from './storage.js';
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
    V211_HOTZONES_12,
    FLIRT_643_ROUTER_SPEC,
} from './desire_data/v10_4_registry.js';
import { VDE_FULL_QUICK_REPLIES } from './desire_data/quick_replies_full_data.js';
import { ACHIEVEMENTS_408, ACHIEVEMENT_CATEGORIES } from './desire_data/achievements_408_data.js';
import { PLAY_CARDS_481, PLAY_CARD_CATEGORIES } from './desire_data/play_cards_481_data.js';
import { OUTFIT_MANAGER_575, X15_DARKWEB_ITEMS, X15_CATEGORIES } from './desire_data/x15_and_gacha_data.js';
import {
    DesireEngine,
    DESIRE_API_MODE_META,
    STAGE_GATE_META,
    CONTRACEPTION_META,
    TEMPO_TIER_META,
    NTR_FIVE_STAGES,
    NTR_TIMELINE_STAGES,
    getDesireState,
    ensureCharacterDossier,
    getHotzoneStageInfo,
    calculateConceptionProbability,
    runConceptionCheck,
} from './desire_engine.js';
import {
    getDesireWorldbookStatus,
    readEntryByUid,
    updateEntryByUid,
    listDesireWorldbookEntries,
} from './desire_worldbook_bridge.js';
import { syncDesirePrompts } from './desire_prompt_composer.js';

// Data-driven secondary sub-navigation tabs (ready for v1.2 module insertion)
export const VDE_ENGINE_TABS = Object.freeze([
    { id: 'control',   label: '总控', hasLeftRail: true  },
    { id: 'style',     label: '风格', hasLeftRail: true  },
    { id: 'systems',   label: '系统', hasLeftRail: true  },
    { id: 'status',    label: '状态', hasLeftRail: false },
    { id: 'quick',     label: '快捷', hasLeftRail: false },
    { id: 'worldbook', label: '词库', hasLeftRail: false },
]);

export const VDE_DOCK_TABS = Object.freeze([
    { id: 'status',    label: '状态' },
    { id: 'quick',     label: '快捷' },
    { id: 'control',   label: '总控' },
    { id: 'style',     label: '风格' },
    { id: 'systems',   label: '系统' },
    { id: 'worldbook', label: '词库' },
]);

const LEFT_RAIL_MAP = Object.freeze({
    control: [
        { id: 'channel', label: '通道门控' },
        { id: 'gaze',    label: '凝视主动' },
        { id: 'power',   label: '权力护栏' },
        { id: 'cot',     label: '思维视角' },
        { id: 'block',   label: '禁涩名单' },
    ],
    style: [
        { id: 'prose',    label: `文风${PROSE_STYLES.length}` },
        { id: 'voice',    label: '语态情话' },
        { id: 'contrast', label: '反差17轴' },
        { id: 'closeup',  label: '微距声线' },
        { id: 'outfit',   label: '换装穿搭' },
    ],
    systems: [
        { id: 'shelfA', label: '架A博弈' },
        { id: 'shelfB', label: '架B世界' },
        { id: 'shelfC', label: '架C引擎' },
        { id: 'abyss',  label: '深渊四池' },
    ],
});

// 10 high-frequency statusbar systems on the persistent top toggle strip
const STATUS_SYS_STRIP = Object.freeze([
    { id: 'A1_evil_woman',          short: '恶女RPG' },
    { id: 'A2_stealth_cuckold',     short: '隐奸双轨' },
    { id: 'A3_ntr_progression',     short: 'NTR心防' },
    { id: 'A4_ntl_hunter',          short: 'NTL夫妻' },
    { id: 'A5_fertility_cycle',     short: '生理周期' },
    { id: 'A6_purity_achievements', short: '双面成就' },
    { id: 'A8_corruption_7stage',   short: '七阶调教' },
    { id: 'C2_flirt_643_router',    short: '情话路由' },
    { id: 'B3_darkweb_mall',        short: '暗网奇物' },
    { id: 'A7_peach_luck_dice',     short: '桃色性付' },
]);

// 12 anatomical hotzone coordinates calibrated on hourglass silhouette viewBox="0 0 120 210"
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

const QUICK_ACCESSORY_PRESETS = Object.freeze([
    { id: 'acc_preset_black_silk', title: '15D 超薄黑丝连裤袜', content: '哑光油亮薄黑丝贴合腿部曲线，脚尖微透肤色' },
    { id: 'acc_preset_glasses',    title: '细框金属眼镜',       content: '轻架鼻梁，俯视或潮红起雾时凸显克制反差' },
    { id: 'acc_preset_gloves',     title: '过肘蕾丝长手套',     content: '轻薄半透蕾丝包裹前臂与手背，保留半穿脱张力' },
    { id: 'acc_preset_collar',     title: '细皮银扣项圈',       content: '贴合纤细颈部，微收领口留出隐约暗红勒痕' },
]);

const QUICK_CAT_RAIL = Object.freeze([
    { id: 'toys',     icon: '🧸', label: `玩具道具 (${VDE_FULL_QUICK_REPLIES.toyGroups.length}类)` },
    { id: 'push',     icon: '🔥', label: '推进调度' },
    { id: 'foreplay', icon: '💋', label: '亲密前戏' },
    { id: 'poses',    icon: '🧘', label: '体位变速' },
    { id: 'climax',   icon: '💦', label: '射精事后' },
    { id: 'undress',  icon: '🪞', label: '脱衣神态' },
    { id: 'extreme',  icon: '⛓️', label: `极限调教 (${VDE_FULL_QUICK_REPLIES.extremeGroups.length}类)` },
    { id: 'theaters', icon: '🎬', label: '番外剧场' },
    { id: 'v7vault',  icon: '📚', label: `调教题库 (${VDE_FULL_QUICK_REPLIES.v7TuningVolumes.length}章)` },
    { id: 'builder',  icon: '🧩', label: '五步组装' },
]);

const QUICK_CAT_BADGE = Object.freeze({
    push: '调度',
    foreplay: '前戏',
    poses: '体位',
    climax: '事后',
    undress: '神态',
    theaters: '剧场',
});

const BUILDER_OPTIONS = Object.freeze({
    who:    ['贴近她身侧', '从背后环住她', '俯身压近她', '将她揽进怀里', '在镜前托住她'],
    where:  ['耳廓与后颈', '锁骨与肩颈', '双乳与胸前', '腰窝与小腹', '大腿内侧与腿根', '敏感核与前穴', '臀弧与腿弯', '脚踝与足弓'],
    action: ['缓缓摩挲', '低头细吻', '隔衣拨弄', '轻掐轻揉', '缓慢深探', '临界悬停寸止', '加快律动深顶'],
    pace:   ['放慢节奏试探呼吸', '时轻时重打乱节奏', '不急不躁持续施压', '趁她失神顺势加重'],
    line:   ['低声问她还撑得住吗', '贴耳拆穿她身体的诚实反应', '柔声安抚让她放松靠过来', '笑着要她亲口说出想要什么'],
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

/**
 * Display-only label formatter for character pills and summaries (never alters underlying dossier storage key).
 */
export function formatShortRoleLabel(rawName) {
    const orig = String(rawName ?? '').trim();
    if (!orig) return '当前角色';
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

// Shared transient UI state (persists seamlessly between panel & dock without polluting saved settings)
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
    redLockPrompt: null, // { title, desc, onConfirm }
    expandedSuites: {},
    expandedL1: {},
    apiTestStatus: '',
    apiModelList: [],
    previewPlayCardUid: null,
    addingCharOpen: false,
    renderRev: 0,
};

// ==================== Pure Switch Row (Strictly NO 原文 button) ====================

function renderSwitchRow(uid, title, desc = '') {
    const on = DesireEngine.isUidEnabled(uid);
    return `
        <div class="vde-uid-row${on ? ' is-on' : ''}">
            <div class="vde-uid-main">
                <div class="vde-uid-title">${esc(title)} <span class="vde-uid-num">#${uid}</span></div>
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
            <div class="vde-conflict-head">组合提醒 (${conflicts.length})</div>
            ${conflicts.map(c => `<div class="vde-conflict-item is-${c.level}">${esc(c.text)}</div>`).join('')}
        </div>
    `;
}

// ==================== Sub-Tab 1: 总控 (control) ====================

function renderControlSection(de, sectionId) {
    if (sectionId === 'channel') {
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
                    <span>运行通道（后台状态同步）</span>
                    <span class="vde-badge-sm is-cyan">${esc(DESIRE_API_MODE_META[de.apiMode]?.short || '不用API')}</span>
                </div>
                <div class="vde-seg-group vde-seg-wrap">${apiModeHtml}</div>
                <div class="vde-hint-line">${esc(DESIRE_API_MODE_META[de.apiMode]?.label || '')}</div>
                ${dedicatedBox}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>四阶场景门控（再点已选项可取消）</span>
                    <span class="vde-badge-sm">${de.stageGate ? esc(STAGE_GATE_META[de.stageGate]?.label || '默认') : '默认自然'}</span>
                </div>
                <div class="vde-seg-group vde-seg-grid-5">
                    <button type="button" class="vde-seg-btn${!de.stageGate ? ' is-on' : ''}" data-vde-act="set-stage-gate" data-val="">默认</button>
                    ${Object.values(STAGE_GATE_META).map(sg => `
                        <button type="button" class="vde-seg-btn${de.stageGate === sg.id ? ' is-on' : ''}" data-vde-act="set-stage-gate" data-val="${sg.id}">${esc(sg.label)}</button>
                    `).join('')}
                </div>
                <div class="vde-uid-row${de.postCumLock ? ' is-on' : ''}">
                    <div class="vde-uid-main">
                        <div class="vde-uid-title">射后待换位防擅自收场锁</div>
                        <div class="vde-uid-desc">高潮或泄身后停留在余韵贴靠，禁止自行跳时段散场</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${de.postCumLock ? ' is-on' : ''}" data-vde-act="toggle-post-cum-lock" aria-pressed="${de.postCumLock ? 'true' : 'false'}" aria-label="射后待换位防擅自收场锁"></button>
                    </div>
                </div>
            </div>
        `;
    }
    if (sectionId === 'gaze') {
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>镜头凝视（单选可取消）</span></div>
                ${TAB1_SUBJECT_SPEC.gazeLens.map(it => renderSwitchRow(it.uid, it.label, it.desc)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>角色主动性（与 AI 矜持慢热自动互斥）</span></div>
                ${TAB1_SUBJECT_SPEC.agency.map(it => renderSwitchRow(it.uid, it.label, it.desc)).join('')}
            </div>
        `;
    }
    if (sectionId === 'power') {
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>权力位阶（纯加法可叠开）</span></div>
                ${TAB1_SUBJECT_SPEC.powerStructure.map(it => renderSwitchRow(it.uid, it.label, it.desc)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>叙事护栏 5 项</span></div>
                ${TAB1_SUBJECT_SPEC.guardrails.map(it => renderSwitchRow(it.uid, it.label, it.desc)).join('')}
            </div>
        `;
    }
    if (sectionId === 'cot') {
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>RP 思维链引擎 V6（3 款）</span></div>
                ${TAB1_SUBJECT_SPEC.rpCotEngines.map(it => renderSwitchRow(it.uid, it.label)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>视角与世界立场辅助 5 项</span></div>
                ${TAB1_SUBJECT_SPEC.povHelpers.map(it => renderSwitchRow(it.uid, it.label)).join('')}
            </div>
        `;
    }
    // block
    const roles = DesireEngine.scanPresentRoles();
    return `
        <div class="vde-sec-card">
            <div class="vde-sec-head"><span>在场角色禁涩 BLOCK 名单（最高优先级 @D0）</span></div>
            <div class="vde-inline-form">
                <input type="text" class="vde-input-sm vde-add-role-inp" placeholder="手动输入角色名并添加…" style="flex:1; min-width:0;" />
                <button type="button" class="vde-btn-xs" data-vde-act="add-guard-role">添加</button>
            </div>
            <div class="vde-role-list">
                ${roles.length === 0 ? '<div class="vde-empty-box">暂无检测到的在场角色，可手动输入人名</div>' : roles.map(nm => {
                    const tag = de.roleGuardrails[nm] || 'normal';
                    return `
                        <div class="vde-role-row">
                            <span class="vde-role-nm">${esc(nm)}</span>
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
    `;
}

// ==================== Sub-Tab 2: 风格 (style) ====================

function renderStyleSection(de, sectionId) {
    if (sectionId === 'prose') {
        const q = String(localUi.proseQuery || '').trim().toLowerCase();
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head">
                    <span>${PROSE_STYLES.length} 款文风底色库（${PROSE_STYLE_FOLDERS.length} 分类夹）</span>
                    <div class="vde-seg-group">
                        <button type="button" class="vde-seg-btn${de.proseMixMode === 'single' ? ' is-on' : ''}" data-vde-act="set-prose-mix" data-val="single">单选</button>
                        <button type="button" class="vde-seg-btn${de.proseMixMode === 'dual' ? ' is-on' : ''}" data-vde-act="set-prose-mix" data-val="dual">双混搭(2)</button>
                    </div>
                </div>
                <input type="search" class="vde-input-sm" data-vde-search="prose" value="${esc(localUi.proseQuery)}" placeholder="搜 ${PROSE_STYLES.length} 款文风名称或 UID…" style="width:100%;" />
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
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>12 款床榻语态 (#8..#19)</span></div>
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
    if (sectionId === 'closeup') {
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>7 项身体微距特化</span></div>
                ${BODY_CLOSEUPS.map(b => renderSwitchRow(b.uid, b.label, b.desc)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>声线特效与 Emoji 符号总闸</span></div>
                ${VOICE_AND_SYMBOL_FX.map(v => renderSwitchRow(v.uid, v.label)).join('')}
                <div class="vde-sub-lbl">Emoji 细分规则子项 (#4952..#4954)</div>
                ${EMOJI_SUB_UIDS.map(u => renderSwitchRow(u, V10_4_UID_LABELS[String(u)] || `Emoji 子项 #${u}`)).join('')}
            </div>
        `;
    }
    // outfit
    const q = String(localUi.outfit575Query || '').trim().toLowerCase();
    const filtered575 = q
        ? OUTFIT_MANAGER_575.filter(o =>
            String(o.name || '').toLowerCase().includes(q) ||
            String(o.category || '').toLowerCase().includes(q) ||
            String(o.style || '').toLowerCase().includes(q) ||
            String(o.description || '').toLowerCase().includes(q)
        ).slice(0, 30)
        : OUTFIT_MANAGER_575.slice(0, 20);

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
            <div class="vde-sec-head"><span>外穿与局部恋物单品分离钉选槽</span></div>
            <div class="vde-pin-slot-line">
                <span class="vde-micro-lbl">外穿槽 (1)：</span>
                ${de.pinnedOuterOutfit
                    ? `<span class="vde-pin-tag">${esc(de.pinnedOuterOutfit.title)} <button type="button" data-vde-act="unpin-outer">✕</button></span>`
                    : '<span class="vde-hint-line">未钉选（可从下方 575 套或内置词库词条钉入）</span>'}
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
                <span>575 套纯文本穿搭速搜</span>
                <button type="button" class="vde-btn-xs" data-vde-act="toggle-575">${localUi.outfit575Open ? '收起' : '展开搜衣'}</button>
            </div>
            ${localUi.outfit575Open ? `
                <input type="search" class="vde-input-sm" data-vde-search="outfit575" value="${esc(localUi.outfit575Query)}" placeholder="搜 575 套穿搭（如 旗袍/黑丝/女仆/居家）…" style="width:100%;" />
                <div class="vde-outfit575-list">
                    ${filtered575.map(o => `
                        <div class="vde-outfit575-row">
                            <div class="vde-uid-main">
                                <div class="vde-uid-title">${esc(o.name)} <span class="vde-badge-sm">${esc(o.category || o.style || '')}</span></div>
                                <div class="vde-uid-desc">${esc(String(o.description || '').slice(0, 82))}</div>
                            </div>
                            <button type="button" class="vde-btn-xs" data-vde-act="pin-575" data-id="${esc(o.id)}">钉外穿</button>
                        </div>
                    `).join('')}
                </div>
            ` : '<div class="vde-hint-line">展开可按风格与关键词快速检索并钉入外穿槽</div>'}
        </div>
    `;
}

// ==================== Sub-Tab 3: 系统 (systems — Shelf A / Shelf B / Shelf C / Abyss) ====================

function renderSystemsSection(de, sectionId) {
    if (sectionId === 'abyss') {
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head"><span>深渊特癖分池开关（4 池 · R18G 带二级红锁）</span></div>
                ${ABYSS_POOLS_4.map(pool => {
                    const on = pool.uids.every(u => DesireEngine.isUidEnabled(u));
                    return `
                        <div class="vde-uid-row${on ? ' is-on' : ''}${pool.redLock ? ' is-redlock' : ''}">
                            <div class="vde-uid-main">
                                <div class="vde-uid-title">${esc(pool.label)} ${pool.redLock ? '<span class="vde-badge-sm is-red">二级红锁</span>' : ''}</div>
                                <div class="vde-uid-desc">受控 UID：${pool.uids.map(u => `#${u}`).join('、')}</div>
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

    const shelf = sectionId === 'shelfC' ? 'C' : (sectionId === 'shelfB' ? 'B' : 'A');
    const suites = Object.values(SYSTEM_SUITES_14).filter(s => s.shelf === shelf);
    return `
        <div class="vde-suite-list">
            ${suites.map(s => {
                const isOn = Boolean(de.enabledSystems?.[s.id]);
                const hasEntries = Array.isArray(s.entries) && s.entries.length > 0;
                const expanded = Boolean(localUi.expandedSuites[s.id]);
                const activeSubCount = hasEntries ? s.entries.filter(e => DesireEngine.isUidEnabled(e.uid)).length : 0;
                const shownSubEntries = hasEntries && expanded ? s.entries.slice(0, 80) : [];
                return `
                    <div class="vde-suite-card${isOn ? ' is-on' : ''}${s.redLock ? ' is-redlock' : ''}">
                        <div class="vde-suite-head">
                            <div class="vde-suite-title-wrap">
                                <span class="vde-suite-title">${esc(s.title)}</span>
                                <span class="vde-badge-sm">${esc(s.badge)}</span>
                                ${s.statusbar ? '<span class="vde-badge-sm is-cyan">状态卡</span>' : ''}
                                ${s.redLock ? '<span class="vde-badge-sm is-red">红锁</span>' : ''}
                            </div>
                            <button type="button" class="vde-switch${isOn ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="${s.id}" aria-pressed="${isOn ? 'true' : 'false'}" aria-label="${esc(s.title)}"></button>
                        </div>
                        <div class="vde-suite-desc">${esc(s.desc)}</div>
                        ${s.standaloneSubModes ? '<div class="vde-hint-line">十二大独立架空世界观：开启总闸仅默认点亮首项，可展开按需单选切换</div>' : ''}
                        ${s.id === 'A3_ntr_progression' ? `
                            <div class="vde-ntr-var-row">
                                <span>版本：</span>
                                <button type="button" class="vde-seg-btn${de.ntrVariant === 'reversible' ? ' is-on' : ''}" data-vde-act="set-ntr-var" data-val="reversible">普通可逆版</button>
                                <button type="button" class="vde-seg-btn${de.ntrVariant === 'inevitable' ? ' is-on' : ''}" data-vde-act="set-ntr-var" data-val="inevitable">宿命必然版</button>
                            </div>
                        ` : ''}
                        ${hasEntries ? `
                            <button type="button" class="vde-suite-expand-btn" data-vde-act="toggle-suite-expand" data-sys="${s.id}">
                                ${expanded ? '▴ 收起' : '▾ 展开'}分立子条目 (${activeSubCount}/${s.entries.length} 已开)
                            </button>
                            ${expanded ? `
                                <div class="vde-suite-sublist">
                                    ${shownSubEntries.map(e => renderSwitchRow(e.uid, e.label, e.core ? '系统核心条目' : '可选扩展子开关')).join('')}
                                    ${s.entries.length > shownSubEntries.length ? `<div class="vde-hint-line">该套件共 ${s.entries.length} 条原版词条，前 ${shownSubEntries.length} 条已列出，完整分卷可前往「词库」页查阅</div>` : ''}
                                </div>
                            ` : ''}
                        ` : '<div class="vde-hint-line">原生追踪系统，开启后即在「状态」页展示实时交互卡片</div>'}
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

// ==================== Sub-Tab 4: 状态 (status) — 1:1 Styled Original Status Cards + 12-Hotzone SVG ====================

function renderHotzoneBodyCard(de, dossier) {
    const isOpen = de.uiState.hotzoneCardOpen !== false;
    const activeHzId = HOTZONE_SVG_COORDS[de.uiState.activeHotzone] ? de.uiState.activeHotzone : 'earNeck';
    const activeHzMeta = V211_HOTZONES_12.find(x => x.id === activeHzId) || V211_HOTZONES_12[0];
    const activeRec = dossier.hotzones?.[activeHzId] || { dev: 0, level: 0, initialNote: '', currentNote: '' };
    const stageInfo = getHotzoneStageInfo(activeRec.dev);
    const chars = DesireEngine.getDossierCharacterList();
    const wear = dossier.wear || { stage: 'SFW', pos: '自然站姿', outer: '角色原装外穿', inner: '贴身内衣', legwear: '鞋袜未变更', acc: '常规配饰' };

    const avgDev = Math.round(
        V211_HOTZONES_12.reduce((sum, h) => sum + (Number(dossier.hotzones?.[h.id]?.dev) || 0), 0) / V211_HOTZONES_12.length
    );

    const svgNodes = V211_HOTZONES_12.map(hz => {
        const pt = HOTZONE_SVG_COORDS[hz.id] || { x: 60, y: 100 };
        const rec = dossier.hotzones?.[hz.id] || { dev: 0, level: 0 };
        const isActive = hz.id === activeHzId;
        const dev = Number(rec.dev) || 0;
        const fill = dev >= 50 ? '#e11d62' : (dev > 0 ? '#eab308' : 'rgba(203, 213, 225, 0.72)');
        const stroke = isActive ? '#ffffff' : (dev >= 50 ? '#fda4af' : (dev > 0 ? '#fde047' : 'rgba(148, 163, 184, 0.5)'));
        const ringHtml = isActive
            ? `<circle class="vde-hz-ring" cx="${pt.x}" cy="${pt.y}" r="8.2" fill="none" stroke="rgba(225, 29, 98, 0.48)" stroke-width="1.4" />
               <circle class="vde-hz-ring-inner" cx="${pt.x}" cy="${pt.y}" r="5.6" fill="none" stroke="#f472b6" stroke-width="1" />`
            : '';
        const analGuide = hz.id === 'anal'
            ? `<line x1="62" y1="122" x2="${pt.x - 4}" y2="${pt.y}" stroke="rgba(255,255,255,0.22)" stroke-dasharray="2 2" stroke-width="0.8" />`
            : '';
        return `
            <g class="vde-hz-svg-g${isActive ? ' is-active' : ''}${dev > 0 ? ' is-lit' : ''}" data-vde-act="select-hz" data-hz="${hz.id}">
                ${analGuide}
                ${ringHtml}
                <circle cx="${pt.x}" cy="${pt.y}" r="9.5" fill="transparent" data-vde-hz="${hz.id}" />
                <circle class="vde-hz-dot" cx="${pt.x}" cy="${pt.y}" r="${isActive ? '4.1' : (dev > 0 ? '3.5' : '2.9')}" fill="${fill}" stroke="${stroke}" stroke-width="${isActive ? '1.2' : '0.8'}" data-vde-hz="${hz.id}">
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
                    <span class="vde-stat-card-title">12 热区人体开发度与敏感档案</span>
                    <span class="vde-stat-card-sum">${isOpen ? `${esc(shortDossierName)} · 均开发 ${avgDev}% ▴` : `${esc(shortDossierName)} · 均开发 ${avgDev}% ▾`}</span>
                </button>
            </div>
            ${isOpen ? `
                <div class="vde-stat-card-body">
                    <div class="vde-char-strip">
                        ${chars.map(nm => `
                            <button type="button" class="vde-char-pill${nm === dossier.name ? ' is-on' : ''}" data-vde-act="select-dossier-char" data-char="${esc(nm)}" title="${esc(nm)}">${esc(formatShortRoleLabel(nm))}</button>
                        `).join('')}
                        <button type="button" class="vde-char-pill is-add" data-vde-act="toggle-add-char">+ 角色</button>
                    </div>
                    ${localUi.addingCharOpen ? `
                        <div class="vde-inline-form">
                            <input type="text" class="vde-input-sm vde-add-char-inp" placeholder="输入新角色名…" style="flex:1; min-width:0;" />
                            <button type="button" class="vde-btn-xs" data-vde-act="confirm-add-char">确认添加</button>
                            <button type="button" class="vde-btn-xs" data-vde-act="toggle-add-char">取消</button>
                        </div>
                    ` : ''}
                    <div class="vde-wear-strip">
                        <span class="vde-wear-stg">${esc(wear.stage)}</span>
                        <span class="vde-wear-item"><b>外穿</b> ${esc(wear.outer)}</span>
                        <span class="vde-wear-item"><b>内衣</b> ${esc(wear.inner)}</span>
                        <span class="vde-wear-item"><b>鞋袜</b> ${esc(wear.legwear)}</span>
                        <span class="vde-wear-item"><b>饰品</b> ${esc(wear.acc)}</span>
                    </div>
                    <div class="vde-body-wrap">
                        <div class="vde-svg-stage">
                            <svg viewBox="0 0 120 210" class="vde-body-svg" role="img" aria-label="12 热区女性素体开发度图">
                                <defs>
                                    <linearGradient id="vdeBodyStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stop-color="#eab308" stop-opacity="0.78" />
                                        <stop offset="50%" stop-color="#e11d62" stop-opacity="0.72" />
                                        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.65" />
                                    </linearGradient>
                                    <linearGradient id="vdeBodyFill" x1="0%" y1="0%" x2="0%" y2="100%">
                                        <stop offset="0%" stop-color="#eab308" stop-opacity="0.1" />
                                        <stop offset="52%" stop-color="#e11d62" stop-opacity="0.12" />
                                        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.06" />
                                    </linearGradient>
                                </defs>
                                <line x1="60" y1="8" x2="60" y2="202" stroke="rgba(255,255,255,0.08)" stroke-dasharray="2.5 3" stroke-width="0.85" />
                                <path d="M60,9 C67.5,9 71.5,16 70.5,23.5 C69.8,29 66,33 60,34 C54,33 50.2,29 49.5,23.5 C48.5,16 52.5,9 60,9 Z" fill="url(#vdeBodyFill)" stroke="url(#vdeBodyStroke)" stroke-width="1.2" />
                                <path d="M55,33.5 C54.5,38 53,41.5 47,44 C39,46 33.5,48.5 31.5,56 C29,66 26.5,82 24.5,95 C24,99 27.5,100 29.5,96 C32,86 35,71 38,61 C39.5,67 40.5,73 43.5,81 C45.2,86 45,91 41.5,97 C36.5,105.5 33.5,113.5 34.5,124 C36,138 41.5,155 44.5,169 C46,177 45.5,187 46,195 C46.2,199 51.5,200 53.5,197 C54.5,194 54,184 55,172 C56,158 58.2,140 59.4,127 C59.8,125.5 60.2,125.5 60.6,127 C61.8,140 64,158 65,172 C66,184 65.5,194 66.5,197 C68.5,200 73.8,199 74,195 C74.5,187 74,177 75.5,169 C78.5,155 84,138 85.5,124 C86.5,113.5 83.5,105.5 78.5,97 C75,91 74.8,86 76.5,81 C79.5,73 80.5,67 82,61 C85,71 88,86 90.5,96 C92.5,100 96,99 95.5,95 C93.5,82 91,66 88.5,56 C86.5,48.5 81,46 73,44 C67,41.5 65.5,38 65,33.5" fill="url(#vdeBodyFill)" stroke="url(#vdeBodyStroke)" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round" />
                                <path d="M44,47 Q52,50.5 60,48.5 Q68,50.5 76,47" fill="none" stroke="rgba(255, 255, 255, 0.22)" stroke-width="0.85" stroke-linecap="round" />
                                <path d="M42.5,64 C44,73.5 55.5,75 59.2,67.5 C60.5,65 60.5,65 60.8,67.5 C64.5,75 76,73.5 77.5,64" fill="none" stroke="rgba(234, 179, 8, 0.42)" stroke-width="0.95" stroke-linecap="round" />
                                <path d="M44,108 Q60,120 76,108" fill="none" stroke="rgba(255, 255, 255, 0.16)" stroke-dasharray="2 2.5" stroke-width="0.85" />
                                ${svgNodes}
                            </svg>
                        </div>
                        <div class="vde-hz-grid-3x4">
                            ${V211_HOTZONES_12.map(hz => {
                                const rec = dossier.hotzones?.[hz.id] || { dev: 0, level: 0 };
                                const active = hz.id === activeHzId;
                                const dev = Number(rec.dev) || 0;
                                return `
                                    <button type="button" class="vde-hz-chip${active ? ' is-active' : ''}${dev > 0 ? ' is-lit' : ''}" data-vde-act="select-hz" data-hz="${hz.id}">
                                        <span class="vde-hz-chip-lbl">${esc(hz.label)}</span>
                                        <span class="vde-hz-chip-lv">Lv.${rec.level}</span>
                                        <span class="vde-hz-chip-bar"><i style="width:${dev}%;"></i></span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                    <div class="vde-hz-detail">
                        <div class="vde-hz-detail-head">
                            <span class="vde-hz-detail-title">${esc(activeHzMeta.label)}</span>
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
    const subView = ['battle', 'shop', 'identity'].includes(de.uiState.ewSubView) ? de.uiState.ewSubView : 'battle';
    const suite = SYSTEM_SUITES_14.A1_evil_woman || {};
    const pPct = Math.max(0, Math.min(100, Math.round((ew.playerHp / Math.max(1, ew.playerMaxHp || 100)) * 100)));
    const ePct = Math.max(0, Math.min(100, Math.round((ew.enemyHp / Math.max(1, ew.enemyMaxHp || 180)) * 100)));

    let inner = '';
    if (subView === 'shop') {
        const facilities = Array.isArray(suite.facilities) ? suite.facilities : [];
        inner = `
            <div class="vde-ew-subblock">
                <div class="vde-micro-lbl">恶女商店与秘法工坊 · 起始城镇设施</div>
                ${facilities.map(f => renderSwitchRow(f.uid, f.label, f.core ? '核心城镇设施' : '可选扩展地点')).join('')}
                <div class="vde-chip-row">
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="ew-quick-act" data-val="shop">前往城镇商店休整购置道具</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="ew-quick-act" data-val="workshop">进入工坊委托改造装备</button>
                </div>
            </div>
        `;
    } else if (subView === 'identity') {
        const identities = Array.isArray(suite.identities) ? suite.identities : [];
        const weapons = Array.isArray(suite.weapons) ? suite.weapons : [];
        inner = `
            <div class="vde-ew-subblock">
                <div class="vde-micro-lbl">7 大开局身份（单选自动互斥）</div>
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
                <div class="vde-micro-lbl" style="margin-top:4px;">5 大专属武器</div>
                ${weapons.map(w => renderSwitchRow(w.uid, w.label, '专武词条开关')).join('')}
            </div>
        `;
    } else {
        inner = `
            <div class="vde-ew-dual-grid">
                <div class="vde-ew-side is-player">
                    <div class="vde-ew-side-head">
                        <span>玩家状态</span>
                        <span class="vde-ew-lv">LV.${ew.playerLv}</span>
                    </div>
                    <div class="vde-ew-hp-bar"><i style="width:${pPct}%;"></i></div>
                    <div class="vde-ew-stat-line">
                        <span>HP ${ew.playerHp}/${ew.playerMaxHp}</span>
                        <span>MP ${ew.playerMp}</span>
                    </div>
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
                    <div class="vde-ew-side-head">
                        <span>${esc(formatShortRoleLabel(ew.enemyName || '敌方恶女'))}</span>
                        <span class="vde-ew-lv is-enemy">LV.${ew.enemyLv}</span>
                    </div>
                    <div class="vde-ew-hp-bar is-enemy"><i style="width:${ePct}%;"></i></div>
                    <div class="vde-ew-stat-line">
                        <span>HP ${ew.enemyHp}/${ew.enemyMaxHp}</span>
                        <span>好感 ${ew.opponentFavor}</span>
                    </div>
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

    return `
        <div class="vde-seg-group vde-ew-tabs">
            <button type="button" class="vde-seg-btn${subView === 'battle' ? ' is-on' : ''}" data-vde-act="ew-subview" data-val="battle">⚔️ 双边战斗栏</button>
            <button type="button" class="vde-seg-btn${subView === 'shop' ? ' is-on' : ''}" data-vde-act="ew-subview" data-val="shop">🏛️ 商店与工坊</button>
            <button type="button" class="vde-seg-btn${subView === 'identity' ? ' is-on' : ''}" data-vde-act="ew-subview" data-val="identity">🎭 7身份与5专武</button>
        </div>
        ${inner}
    `;
}

function renderFlirt643CardBody(de) {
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

    return `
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
            <div class="vde-micro-lbl">8 款语料预设</div>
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
    `;
}

function buildStatusCardsModel(de, dossier) {
    const es = de.enabledSystems || {};
    const cards = [];

    if (es.A1_evil_woman) {
        const ew = dossier.evilWoman;
        cards.push({
            id: 'card_a1',
            sysIds: 'A1_evil_woman',
            title: '恶女双边 RPG 战斗状态栏',
            summary: `LV.${ew.playerLv} HP ${ew.playerHp}/${ew.playerMaxHp} vs ${formatShortRoleLabel(ew.enemyName)} LV.${ew.enemyLv}`,
            bodyHtml: renderEvilWomanCardBody(de, dossier),
        });
    }
    if (es.A2_stealth_cuckold) {
        const sc = dossier.stealthCuckold;
        cards.push({
            id: 'card_a2',
            sysIds: 'A2_stealth_cuckold',
            title: '隐奸 v3 双轨监视器',
            summary: `第 ${sc.stage || 1}/7 阶 · 恶堕 ${sc.corruptGrade || 'A'} 级 · 里层 ${sc.hiddenDepravity}%`,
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
                <div class="vde-note-line">幕后动态：${esc(sc.behindNote)}</div>
                <div class="vde-micro-lbl">隐秘修罗场场景灯（点击填入试探指令）</div>
                <div class="vde-chip-row">
                    ${STEALTH_SCENE_LAMPS.map(lp => `
                        <button type="button" class="vde-mini-chip${sc.activeSceneLamp === lp.id ? ' is-on' : ''}" data-vde-act="sc-lamp" data-val="${lp.id}">${esc(lp.label)}</button>
                    `).join('')}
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
            sysIds: 'A3_ntr_progression',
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
            sysIds: 'A4_ntl_hunter',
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
    if (es.A5_fertility_cycle) {
        const cyc = dossier.cycle;
        const calc = calculateConceptionProbability({ day: cyc.day, protection: cyc.protection, fertilityProfile: cyc.fertilityProfile });
        const pctWidth = Math.round((cyc.day / 28) * 100);
        cards.push({
            id: 'card_a5',
            sysIds: 'A5_fertility_cycle',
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
    if (es.A6_purity_achievements) {
        const flipped = Boolean(de.uiState.dualCardFlipped);
        const unlockedSet = new Set(Object.keys(de.unlockedAchievements || {}));
        const showWall = Boolean(de.uiState.showAchWall);
        const achCat = de.uiState.achCategory || '全部';
        const achQ = String(de.uiState.achSearch || '').trim().toLowerCase();
        const filteredAchs = showWall ? ACHIEVEMENTS_408.filter(a => {
            if (achCat !== '全部' && achCat !== '近期' && a.cat !== achCat) return false;
            if (achCat === '近期' && !unlockedSet.has(a.id)) return false;
            if (achQ && !String(a.name).toLowerCase().includes(achQ) && !String(a.intro || '').toLowerCase().includes(achQ)) return false;
            return true;
        }).slice(0, 60) : [];

        const shortNm = formatShortRoleLabel(dossier.name);
        const wear = dossier.wear || {};
        const defPct = Math.max(0, Math.min(100, Number(dossier.surface.defense) || 0));

        cards.push({
            id: 'card_a6',
            sysIds: 'A6_purity_achievements',
            title: `A6 表里双面身份卡与 408 成就 (${unlockedSet.size}/${ACHIEVEMENTS_408.length})`,
            summary: `${shortNm} · 亲密 ${dossier.purity.intimateCount} 次 · 成就 ${unlockedSet.size}`,
            bodyHtml: `
                <div class="vde-dual-card ${flipped ? 'is-inner' : 'is-surface'}">
                    <div class="vde-seal-stamp">${flipped ? '里 · 失守恶堕刻印' : '表 · 守序清白档案'}</div>
                    <div class="vde-dual-head">
                        <span class="vde-dual-role">${esc(shortNm)} · ${flipped ? '里层私密记录' : '表层社会身份'}</span>
                    </div>
                    <div class="vde-wear-mini">
                        <span>外穿:${esc(wear.outer || '原装')}</span>
                        <span>内衣:${esc(wear.inner || '贴身')}</span>
                        <span>鞋袜:${esc(wear.legwear || '常规')}</span>
                        <span>饰品:${esc(wear.acc || '无')}</span>
                    </div>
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
                            <span>亲密/内射 <b>${dossier.purity.intimateCount} / ${dossier.purity.creampieCount}</b></span>
                            <span>高潮统计 <b>${dossier.purity.orgasmCount} 次</b></span>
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
                <div class="vde-ach-toggle-row" style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    <button type="button" class="vde-mini-chip" data-vde-act="flip-dual-card">${flipped ? '切回表层清白卡' : '翻转里层恶堕卡'}</button>
                    <button type="button" class="vde-mini-chip is-accent" data-vde-act="toggle-ach-wall">${showWall ? '收起' : '展开'} 408 成就图鉴墙 (${unlockedSet.size}/408)</button>
                </div>
                ${showWall ? `
                    <div class="vde-ach-wall">
                        <div class="vde-chip-row">
                            <button type="button" class="vde-mini-chip${achCat === '全部' ? ' is-on' : ''}" data-vde-act="ach-cat" data-val="全部">全部</button>
                            ${ACHIEVEMENT_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${achCat === c ? ' is-on' : ''}" data-vde-act="ach-cat" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
                        </div>
                        <input type="search" class="vde-input-sm" data-vde-search="ach" value="${esc(de.uiState.achSearch || '')}" placeholder="搜 408 项成就名称或条件…" style="width:100%; margin:4px 0;" />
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
                ` : ''}
            `,
        });
    }
    if (es.A8_corruption_7stage) {
        const cs = de.corruptionState || { stage: 1, cogWeight: 65, bodyWeight: 35, rankAxis: 'upper', intimacyAxis: 'distant' };
        cards.push({
            id: 'card_a8',
            sysIds: 'A8_corruption_7stage',
            title: '七阶双轨调教阶段锁与六象限矩阵',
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
    if (es.C2_flirt_643_router) {
        const st = de.flirt643State || {};
        cards.push({
            id: 'card_c2',
            sysIds: 'C2_flirt_643_router',
            title: '情话 6.4.3 双人身体聊骚路由台',
            summary: `${st.style || '甜撩'} · ${st.intensity || 'L2中'} · ${st.talkHeat || 'L2坏嘴'}`,
            bodyHtml: renderFlirt643CardBody(de),
        });
    }
    if (es.B3_darkweb_mall) {
        const inj = de.microQueue?.itemInject;
        cards.push({
            id: 'card_b3',
            sysIds: 'B3_darkweb_mall',
            title: '暗网奇物具现中控台 (173件)',
            summary: inj ? `待投放：${inj.name}` : '已挂载 173 件跨位面奇物池',
            bodyHtml: `
                <div class="vde-note-line">${inj ? `本轮已挂载具现物品：${esc(inj.name)}（${esc(inj.summary || '按设定触发')}）` : '当前未挂载具现物品，可一键随机抽取或进入暗网奇物库挑选'}</div>
                <div class="vde-chip-row">
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="x15-random">随机抽 1 件并投放 @D0</button>
                    <button type="button" class="vde-btn-xs" data-vde-act="jump-x15">前往暗网奇物库</button>
                </div>
            `,
        });
    }
    if (es.A7_peach_luck_dice || es.B1_sex_currency) {
        const lastRoll = de.lastPeachRoll;
        const activeSysList = [
            es.A7_peach_luck_dice ? 'A7_peach_luck_dice' : '',
            es.B1_sex_currency ? 'B1_sex_currency' : '',
        ].filter(Boolean).join(',');
        cards.push({
            id: 'card_a7_b1',
            sysIds: activeSysList,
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
    const cards = buildStatusCardsModel(de, dossier);
    const multi = cards.length >= 2;

    return `
        <div class="vde-status-page">
            <div class="vde-sys-strip-wrap">
                <div class="vde-sys-strip">
                    ${STATUS_SYS_STRIP.map(it => {
                        const on = Boolean(de.enabledSystems?.[it.id]);
                        return `
                            <button type="button" class="vde-sys-pill${on ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="${it.id}" aria-pressed="${on ? 'true' : 'false'}">
                                <span class="vde-sys-dot"></span>
                                <span>${esc(it.short)}</span>
                            </button>
                        `;
                    }).join('')}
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
                                    <button type="button" class="vde-card-close-btn" data-vde-act="turn-off-sys" data-sys="${esc(c.sysIds)}" title="关闭该系统">关闭</button>
                                </div>
                                ${isExpanded ? `<div class="vde-stat-card-body">${c.bodyHtml}</div>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : ''}

            ${renderHotzoneBodyCard(de, dossier)}
        </div>
    `;
}

// ==================== Sub-Tab 5: 快捷 (quick) — 20-Class 111-Usage Toys, Full Replies, Chain Tray, Micro, 481 Cards & X15 ====================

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

function renderQuickTab(de) {
    const mq = de.microQueue || {};
    const previewParts = [];
    if (mq.flow) previewParts.push(MICRO_DIRECTOR_CONTROLS.quickFlow.find(x => x.id === mq.flow)?.label || mq.flow);
    if (mq.speed) previewParts.push(MICRO_DIRECTOR_CONTROLS.speeds.find(x => x.id === mq.speed)?.label || mq.speed);
    if (mq.attitude) previewParts.push(MICRO_DIRECTOR_CONTROLS.attitudes.find(x => x.id === mq.attitude)?.label || mq.attitude);
    if (mq.ejacSite) previewParts.push(MICRO_DIRECTOR_CONTROLS.ejacSites.find(x => x.id === mq.ejacSite)?.label || mq.ejacSite);
    if (mq.playCard) previewParts.push(`玩法:${mq.playCard.title}`);
    if (mq.itemInject) previewParts.push(`投放:${mq.itemInject.name}`);

    const hasPins = Boolean(de.pinnedOuterOutfit || (de.pinnedAccessories && de.pinnedAccessories.length > 0));
    const sendMode = de.uiState.quickSendMode === 'send' ? 'send' : 'fill';
    const writeMode = de.uiState.quickWriteMode === 'overwrite' ? 'overwrite' : 'append';
    const qSec = ['reply', 'micro', 'cards', 'x15'].includes(de.uiState.quickSection) ? de.uiState.quickSection : 'reply';
    const validCats = QUICK_CAT_RAIL.map(x => x.id);
    const qCat = validCats.includes(de.uiState.quickCat) ? de.uiState.quickCat : 'toys';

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
                ${hasPins ? `
                    <div class="vde-pin-tags">
                        ${de.pinnedOuterOutfit ? `<span class="vde-pin-tag">外穿:${esc(de.pinnedOuterOutfit.title)} <button type="button" data-vde-act="unpin-outer">✕</button></span>` : ''}
                        ${(de.pinnedAccessories || []).map(a => `<span class="vde-pin-tag is-acc">单品:${esc(a.title)} <button type="button" data-vde-act="unpin-acc" data-id="${esc(a.id)}">✕</button></span>`).join('')}
                    </div>
                ` : ''}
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
        `;
    } else if (qSec === 'cards') {
        const cat = de.uiState.playCategory || '全部';
        const q = String(de.uiState.playSearch || '').trim().toLowerCase();
        const matched = PLAY_CARDS_481.filter(c => {
            if (cat !== '全部' && c.category !== cat) return false;
            if (q && !String(c.title).toLowerCase().includes(q) && !String(c.content || '').toLowerCase().includes(q)) return false;
            return true;
        });
        const shown = matched.slice(0, 36);
        const previewCard = localUi.previewPlayCardUid !== null
            ? PLAY_CARDS_481.find(c => Number(c.uid) === Number(localUi.previewPlayCardUid))
            : null;
        const activeUid = de.microQueue?.playCard?.uid;

        bodyHtml = `
            <div class="vde-sec-card vde-play-wrap">
                <div class="vde-inline-form">
                    <input type="search" class="vde-input-sm" data-vde-search="play" value="${esc(de.uiState.playSearch || '')}" placeholder="搜 481 张玩法/体位卡…" style="flex:1; min-width:0;" />
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="play-random">随机抽 1 张</button>
                </div>
                <div class="vde-chip-row">
                    ${PLAY_CARD_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${cat === c ? ' is-on' : ''}" data-vde-act="play-cat" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
                </div>
                ${previewCard ? `
                    <div class="vde-play-preview">
                        <div class="vde-dual-head">
                            <span>${esc(previewCard.title)} (${esc(previewCard.category)})</span>
                            <div class="vde-chip-row">
                                <button type="button" class="vde-mini-chip is-accent" data-vde-act="play-pick" data-uid="${previewCard.uid}">加入微操</button>
                                <button type="button" class="vde-mini-chip" data-vde-act="play-close-preview">✕</button>
                            </div>
                        </div>
                        <pre class="vde-play-pre">${esc(previewCard.content)}</pre>
                    </div>
                ` : ''}
                <div class="vde-play-list">
                    ${shown.map(c => `
                        <div class="vde-play-row${activeUid === c.uid ? ' is-on' : ''}">
                            <button type="button" class="vde-play-pick-btn" data-vde-act="play-pick" data-uid="${c.uid}">
                                <span>${esc(c.title)}</span>
                                <span class="vde-badge-sm">${esc(c.category)}</span>
                            </button>
                            <button type="button" class="vde-btn-xs" data-vde-act="play-preview" data-uid="${c.uid}">查看</button>
                        </div>
                    `).join('')}
                    ${matched.length > shown.length ? `<div class="vde-hint-line">共匹配 ${matched.length} 张，展示前 ${shown.length} 张</div>` : ''}
                </div>
            </div>
        `;
    } else if (qSec === 'x15') {
        const xCat = de.uiState.x15Cat || 'all';
        const xQ = String(de.uiState.x15Search || '').trim().toLowerCase();
        const matched = X15_DARKWEB_ITEMS.filter(it => {
            if (xCat !== 'all' && it.categoryId !== xCat) return false;
            if (xQ && !String(it.name).toLowerCase().includes(xQ) && !String(it.summary || '').toLowerCase().includes(xQ) && !String(it.code).includes(xQ)) return false;
            return true;
        });
        const shown = matched.slice(0, 32);
        bodyHtml = `
            <div class="vde-sec-card vde-play-wrap">
                <div class="vde-inline-form">
                    <input type="search" class="vde-input-sm" data-vde-search="x15" value="${esc(de.uiState.x15Search || '')}" placeholder="搜 173 件暗网奇物（名称/编号/效果）…" style="flex:1; min-width:0;" />
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="x15-random">随机抽 1 件</button>
                </div>
                <div class="vde-chip-row">
                    <button type="button" class="vde-mini-chip${xCat === 'all' ? ' is-on' : ''}" data-vde-act="x15-cat" data-val="all">全部 (${X15_DARKWEB_ITEMS.length})</button>
                    ${X15_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${xCat === c.id ? ' is-on' : ''}" data-vde-act="x15-cat" data-val="${esc(c.id)}">${esc(c.name.slice(0, 4))}</button>`).join('')}
                </div>
                <div class="vde-play-list">
                    ${shown.map(it => `
                        <div class="vde-x15-row">
                            <div class="vde-uid-main">
                                <div class="vde-uid-title">#${esc(it.code)} ${esc(it.name)} <span class="vde-badge-sm">${esc(it.categoryName?.slice(0, 4) || '')}</span></div>
                                <div class="vde-uid-desc">${esc(it.summary || '')}</div>
                            </div>
                            <div class="vde-x15-ops">
                                <button type="button" class="vde-btn-xs is-accent" data-vde-act="x15-inject" data-code="${esc(it.code)}">投放@D0</button>
                                <button type="button" class="vde-btn-xs" data-vde-act="x15-fill" data-code="${esc(it.code)}">填入</button>
                            </div>
                        </div>
                    `).join('')}
                    ${matched.length > shown.length ? `<div class="vde-hint-line">共匹配 ${matched.length} 件，展示前 ${shown.length} 件</div>` : ''}
                </div>
            </div>
        `;
    } else {
        // 快捷键盘 (reply)
        let replyBody = '';
        if (qCat === 'toys') {
            replyBody = renderGroupCardsWithDrawer(VDE_FULL_QUICK_REPLIES.toyGroups, de.uiState.qrExpandedToy || '', 'toy');
        } else if (qCat === 'extreme') {
            replyBody = renderGroupCardsWithDrawer(VDE_FULL_QUICK_REPLIES.extremeGroups, de.uiState.qrExpandedToy || '', 'extreme');
        } else if (qCat === 'v7vault') {
            const vq = String(de.uiState.v7Search || '').trim().toLowerCase();
            const expGrp = de.uiState.v7ExpandedGroup || '';
            const vols = VDE_FULL_QUICK_REPLIES.v7TuningVolumes || [];
            const filteredVols = vols
                .map((v, gIdx) => {
                    const items = vq ? v.items.filter(s => s.toLowerCase().includes(vq) || v.group.toLowerCase().includes(vq)) : v.items;
                    return { ...v, gIdx, items };
                })
                .filter(v => v.items.length > 0);
            replyBody = `
                <div class="vde-v7-box">
                    <input type="search" class="vde-input-sm" data-vde-search="v7" value="${esc(de.uiState.v7Search || '')}" placeholder="搜 64 章 603 项调教机制题库…" style="width:100%;" />
                    <div class="vde-v7-list">
                        ${filteredVols.slice(0, 64).map(v => {
                            const isOpen = Boolean(vq) || expGrp === v.group;
                            return `
                                <div class="vde-v7-vol">
                                    <button type="button" class="vde-v7-head" data-vde-act="v7-toggle-vol" data-grp="${esc(v.group)}">
                                        <span>${isOpen ? '▾' : '▸'} ${esc(v.group)}</span>
                                        <span class="vde-badge-sm">${v.items.length}</span>
                                    </button>
                                    ${isOpen ? `
                                        <div class="vde-v7-items">
                                            ${v.items.slice(0, 40).map((itemStr, iIdx) => `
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
                                <span class="vde-qr-title">${esc(item.title || item.label)}</span>
                                <span class="vde-qr-tag">${esc(badgeText)}</span>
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
                    ${QUICK_CAT_RAIL.map(c => `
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
            <div class="vde-quick-seg-bar is-4" role="tablist">
                <button type="button" class="vde-seg-btn${qSec === 'reply' ? ' is-on' : ''}" data-vde-act="set-quick-sec" data-val="reply">快捷键盘</button>
                <button type="button" class="vde-seg-btn${qSec === 'micro' ? ' is-on' : ''}" data-vde-act="set-quick-sec" data-val="micro">本轮微操${previewParts.length > 0 ? `(${previewParts.length})` : ''}</button>
                <button type="button" class="vde-seg-btn${qSec === 'cards' ? ' is-on' : ''}" data-vde-act="set-quick-sec" data-val="cards">481玩法卡</button>
                <button type="button" class="vde-seg-btn${qSec === 'x15' ? ' is-on' : ''}" data-vde-act="set-quick-sec" data-val="x15">暗网奇物</button>
            </div>
            ${bodyHtml}
        </div>
    `;
}

// ==================== Sub-Tab 6: 词库 (worldbook) — Seamless Built-in 14,209-Entry Library ====================

function renderEntryReaderView() {
    const e = localUi.editorEntry;
    if (!e) return '';
    const { isOutfit, isAccessory } = isOutfitOrAccessoryEntry(e);
    const keyStr = Array.isArray(e.key) ? e.key.join(', ') : String(e.key || '');
    const key2Str = Array.isArray(e.keysecondary) ? e.keysecondary.join(', ') : String(e.keysecondary || '');
    return `
        <div class="vde-sec-card vde-wb-editor-view">
            <div class="vde-sec-head">
                <button type="button" class="vde-btn-xs" data-vde-act="close-editor">← 返回目录</button>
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

function renderWorldbookTab(de) {
    if (localUi.editorOpen && localUi.editorEntry) {
        return `<div class="vde-wb-page">${renderEntryReaderView()}</div>`;
    }

    const wb = getDesireWorldbookStatus();
    const totalCountText = Number(V10_4_META?.totalEntries || wb.totalEntries || 14209).toLocaleString('en-US');
    const masterOn = de.engineMasterEnabled !== false;
    const statusBadge = wb.linked ? '真实酒馆已自动同步' : '内置离线直连';
    const wbRes = localUi.wbListResult;
    const suitesWithEntries = Object.values(SYSTEM_SUITES_14).filter(s => Array.isArray(s.allUids) && s.allUids.length > 0);

    return `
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
                        <div class="vde-uid-desc">关闭后立即暂停 @D0/@D2 扩展提示词注入并解除内置世界书全局挂载</div>
                    </div>
                    <div class="vde-uid-ops">
                        <button type="button" class="vde-switch${masterOn ? ' is-on' : ''}" data-vde-act="toggle-master" aria-pressed="${masterOn ? 'true' : 'false'}" aria-label="引擎总开关"></button>
                    </div>
                </div>
                <div class="vde-inline-form">
                    <input type="search" class="vde-input-sm vde-wb-search-inp" value="${esc(localUi.wbQuery)}" placeholder="搜内置词库标题 / 触发词 / UID / 正文…" style="flex:1; min-width:0;" />
                    <button type="button" class="vde-btn-xs is-accent" data-vde-act="wb-search-run">检索</button>
                    <button type="button" class="vde-btn-xs vde-btn-warn" data-vde-act="reset-v9">恢复默认基线</button>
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
                            <div class="vde-wb-entry-row" data-vde-act="open-uid-reader" data-uid="${it.uid}">
                                <div class="vde-uid-main">
                                    <div class="vde-uid-title">
                                        <span class="vde-lamp ${it.constant ? 'is-blue' : 'is-green'}"></span>
                                        ${esc(it.comment || `条目 #${it.uid}`)} <span class="vde-uid-num">#${it.uid}</span>
                                    </div>
                                    <div class="vde-uid-desc">${esc(it.contentPreview)}</div>
                                </div>
                                <span class="vde-badge-sm">${it.disable ? '关' : '开'}</span>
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

// ==================== Unified Shell Builder (Panel & Dock) ====================

function renderTabBody(de, activeTab, hostMode) {
    const leftList = LEFT_RAIL_MAP[activeTab] || null;
    const redLockHtml = renderRedLockInline();

    if (activeTab === 'status') {
        return `<div class="vde-canvas vde-canvas-full">${redLockHtml}${renderStatusTab(de)}</div>`;
    }
    if (activeTab === 'quick') {
        return `<div class="vde-canvas vde-canvas-full">${redLockHtml}${renderQuickTab(de)}</div>`;
    }
    if (activeTab === 'worldbook') {
        return `<div class="vde-canvas vde-canvas-full">${redLockHtml}${renderWorldbookTab(de)}</div>`;
    }

    const activeLeft = (leftList && leftList.some(x => x.id === de.uiState.engineLeft?.[activeTab]))
        ? de.uiState.engineLeft[activeTab]
        : (leftList?.[0]?.id || 'channel');

    const conflictHtml = activeTab === 'control' ? renderConflictBanner() : '';
    const sectionHtml = activeTab === 'control'
        ? renderControlSection(de, activeLeft)
        : activeTab === 'style'
            ? renderStyleSection(de, activeLeft)
            : renderSystemsSection(de, activeLeft);

    if (hostMode === 'dock') {
        return `
            <div class="vde-drawer-scroll">
                <div class="vde-dock-anchor-bar">
                    ${(leftList || []).map(it => `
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
                ${(leftList || []).map(it => `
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
            ${isDock ? '<button type="button" class="vde-dock-expand-btn" data-vde-act="expand-to-panel" title="在大面板中打开欲望引擎" aria-label="在大面板中打开欲望引擎">⤢</button>' : ''}
        </div>
    `;

    const bodyHtml = isDock
        ? (activeTab === 'status' || activeTab === 'quick' || activeTab === 'worldbook'
            ? `<div class="vde-drawer-scroll">${renderRedLockInline()}${activeTab === 'status' ? renderStatusTab(de) : activeTab === 'quick' ? renderQuickTab(de) : renderWorldbookTab(de)}</div>`
            : renderTabBody(de, activeTab, 'dock'))
        : (activeTab === 'status' || activeTab === 'quick' || activeTab === 'worldbook'
            ? `<div class="vde-workspace-body">${renderTabBody(de, activeTab, 'panel')}</div>`
            : renderTabBody(de, activeTab, 'panel'));

    return `
        ${subnavHtml}
        ${bodyHtml}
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
        sum.activeSystemCount,
        sum.activeSystems.join(','),
        sum.activeProseCount,
        sum.apiMode,
        sum.unlockedCount,
        de.stageGate,
        de.postCumLock ? 1 : 0,
        de.activeCharName,
        ui.drawerTab,
        ui.engineTab,
        JSON.stringify(ui.engineLeft || {}),
        ui.activeHotzone,
        ui.hotzoneCardOpen === false ? 0 : 1,
        activeHz.dev,
        ui.quickSection,
        ui.quickSendMode,
        ui.quickWriteMode,
        ui.quickCat,
        ui.qrExpandedToy || '',
        (ui.qrChain || []).length,
        ui.qrChainJoiner || '',
        ui.ewSubView || '',
        JSON.stringify(de.flirt643State || {}),
        JSON.stringify(de.corruptionState || {}),
        JSON.stringify(ui.builderStep || {}),
        ui.dualCardFlipped ? 1 : 0,
        ui.showAchWall ? 1 : 0,
        ui.achCategory,
        ui.achSearch,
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
        localUi.editorOpen ? (localUi.editorEntry?.uid ?? 'ed') : '',
        localUi.redLockPrompt ? localUi.redLockPrompt.title : '',
        localUi.addingCharOpen ? 1 : 0,
    ].join('|');
}

// ==================== Controller & Event Delegation ====================

export const DesireWorkspace = {
    panelContainer: null,
    onRefreshHost: null,
    onOpenPanelTab: null,
    toastTimerMap: new WeakMap(),

    configure({ onRefreshHost = null, onOpenPanelTab = null } = {}) {
        if (onRefreshHost) this.onRefreshHost = onRefreshHost;
        if (onOpenPanelTab) this.onOpenPanelTab = onOpenPanelTab;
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

    preserveScrollAndRender(root, hostMode) {
        if (!root) return;
        const scrollSel = hostMode === 'dock' ? '.vde-drawer-scroll' : '.vde-canvas';
        const prevScroll = root.querySelector?.(scrollSel)?.scrollTop || 0;
        root.innerHTML = renderDesireWorkspaceHtml(hostMode);
        const nextScroller = root.querySelector?.(scrollSel);
        if (nextScroller && prevScroll > 0) {
            nextScroller.scrollTop = prevScroll;
        }
    },

    refreshPanelIfMounted() {
        if (this.panelContainer && this.panelContainer.isConnected !== false) {
            this.preserveScrollAndRender(this.panelContainer, 'panel');
        }
    },

    mountPanel(container, { subTab = null } = {}) {
        if (!container) return;
        this.panelContainer = container;
        container.classList.add('vde-scope');
        const de = getDesireState();
        const mapped = mapLegacyDesireTab(subTab);
        if (mapped) {
            de.uiState.engineTab = mapped;
            saveState();
        }
        if (!container.dataset.vdeBound) {
            container.dataset.vdeBound = '1';
            this.bindEvents(container, { hostMode: 'panel' });
        }
        this.preserveScrollAndRender(container, 'panel');
    },

    createDockElement({ showToast = null, dock = null } = {}) {
        const root = document.createElement('div');
        root.className = 'sw-vc-tab-pane vde-compact-drawer vde-scope';
        root.innerHTML = renderDesireWorkspaceHtml('dock');
        this.bindEvents(root, { hostMode: 'dock', showToast, dock });
        return root;
    },

    bindEvents(root, { hostMode = 'panel', showToast = null, dock = null } = {}) {
        const rerenderBoth = ({ focusSelector = '' } = {}) => {
            localUi.renderRev++;
            syncDesirePrompts();
            this.preserveScrollAndRender(root, hostMode);
            if (focusSelector) {
                const inp = root.querySelector?.(focusSelector);
                if (inp && typeof inp.focus === 'function') {
                    inp.focus();
                    try { inp.selectionStart = inp.selectionEnd = inp.value.length; } catch { /* ignore */ }
                }
            }
            if (hostMode === 'dock') {
                this.refreshPanelIfMounted();
            } else {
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
                de.flirt643State.quoteBankToken = t.value;
                saveState();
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
            if (t.dataset?.vdeField) {
                const [objKey, propKey] = t.dataset.vdeField.split('.');
                if (objKey === 'dedicatedApi' && propKey) {
                    de.dedicatedApi[propKey] = t.value;
                    saveState();
                }
                return;
            }
            if (t.dataset?.vdeRange === 'peach') {
                de.peachDiceChance = Math.max(0, Math.min(100, Number(t.value) || 0));
                saveState();
                rerenderBoth();
                return;
            }
            if (t.dataset?.vdeRange === 'corr-weight') {
                const cw = Math.max(0, Math.min(100, Math.round(Number(t.value) || 0)));
                de.corruptionState.cogWeight = cw;
                de.corruptionState.bodyWeight = 100 - cw;
                saveState();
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
                saveState();
                rerenderBoth({ focusSelector: '[data-vde-search="v7"]' });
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
                if (HOTZONE_SVG_COORDS[hzId]) {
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

            if (act === 'set-subtab') {
                const nextTab = btn.dataset.val;
                if (hostMode === 'dock') de.uiState.drawerTab = nextTab;
                else de.uiState.engineTab = nextTab;
                localUi.editorOpen = false;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'expand-to-panel') {
                const curTab = de.uiState.drawerTab || 'status';
                de.uiState.engineTab = curTab;
                saveState();
                this.onOpenPanelTab?.(curTab);
                return;
            }
            if (act === 'set-left-tab') {
                const tabKey = btn.dataset.tab || (hostMode === 'dock' ? de.uiState.drawerTab : de.uiState.engineTab);
                de.uiState.engineLeft[tabKey] = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'toggle-master') {
                const on = DesireEngine.setEngineMasterEnabled(de.engineMasterEnabled === false);
                this.showLocalToast(root, on ? '欲望引擎总开关已开启' : '欲望引擎总开关已暂停', showToast);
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
            if (act === 'set-stage-gate') {
                const next = DesireEngine.setStageGate(btn.dataset.val || '');
                this.showLocalToast(root, next ? `场景门控已设至：${STAGE_GATE_META[next]?.label}` : '场景门控已恢复默认自然', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-post-cum-lock') {
                const on = DesireEngine.togglePostCumLock();
                this.showLocalToast(root, on ? '射后防擅自收场锁已开启' : '射后防擅自收场锁已关闭', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-uid') {
                const uid = Number(btn.dataset.uid);
                const res = DesireEngine.toggleUid(uid);
                if (res.requireRedLock) {
                    localUi.redLockPrompt = {
                        title: V10_4_UID_LABELS[String(uid)] || `UID #${uid}`,
                        desc: '该条目属于 R18G 重口词池，受二级红锁保护。',
                        onConfirm: () => {
                            DesireEngine.toggleUid(uid, true, { redLockConfirmed: true });
                            this.showLocalToast(root, `已解锁开启 #${uid}`, showToast);
                        },
                    };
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
                        desc: '开启后将同步激活对应重口世界法则条目，请二次确认。',
                        onConfirm: () => {
                            DesireEngine.toggleSystemSuite(sysId, true, { redLockConfirmed: true });
                            this.showLocalToast(root, `已解锁并开启 ${res.title || sysId}`, showToast);
                        },
                    };
                } else {
                    this.showLocalToast(root, `${SYSTEM_SUITES_14[sysId]?.title || sysId}：${res.enabled ? '已开启' : '已关闭'}`, showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'turn-off-sys') {
                const sysIds = String(btn.dataset.sys || '').split(',').map(s => s.trim()).filter(Boolean);
                const closedNames = [];
                for (const id of sysIds) {
                    const res = DesireEngine.toggleSystemSuite(id, false);
                    if (res.ok) closedNames.push(SYSTEM_SUITES_14[id]?.title || id);
                }
                if (closedNames.length > 0) {
                    this.showLocalToast(root, `已关闭：${closedNames.join('、')}`, showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'toggle-suite-expand') {
                const sysId = btn.dataset.sys;
                localUi.expandedSuites[sysId] = !localUi.expandedSuites[sysId];
                rerenderBoth();
                return;
            }
            if (act === 'set-ntr-var') {
                DesireEngine.switchNtrVariant(btn.dataset.val);
                this.showLocalToast(root, `NTR 版本已切换为：${btn.dataset.val === 'inevitable' ? '宿命必然版' : '普通可逆版'}`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-a4-v30') {
                const res = DesireEngine.toggleA4V30Extension();
                this.showLocalToast(root, res.enabled ? '已开启 V30 绿帽夫妻扩展 7 条' : '已关闭 V30 绿帽夫妻扩展 7 条', showToast);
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
                this.showLocalToast(root, '已将 17 组表里反差轴全部归零', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'add-guard-role') {
                const inp = root.querySelector?.('.vde-add-role-inp');
                if (inp && inp.value.trim()) {
                    DesireEngine.addCustomRole(inp.value.trim());
                    rerenderBoth();
                }
                return;
            }
            if (act === 'set-role-guard') {
                DesireEngine.setRoleGuardrail(btn.dataset.role, btn.dataset.val);
                rerenderBoth();
                return;
            }
            if (act === 'set-outfit-mode') {
                DesireEngine.setOutfitMode(btn.dataset.val);
                this.showLocalToast(root, '已切换服装换装模式', showToast);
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
                rerenderBoth();
                return;
            }
            if (act === 'pin-575') {
                const hit = OUTFIT_MANAGER_575.find(o => o.id === btn.dataset.id);
                if (hit) {
                    DesireEngine.pinOuterOutfit({ title: hit.name, content: hit.description, source: 'outfit_575' });
                    this.showLocalToast(root, `已钉选当前外穿：${hit.name}`, showToast);
                    rerenderBoth();
                }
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
            if (act === 'toggle-abyss') {
                const poolId = btn.dataset.pool;
                const res = DesireEngine.toggleAbyssPool(poolId);
                if (res.requireRedLock) {
                    localUi.redLockPrompt = {
                        title: res.label || poolId,
                        desc: '该深渊词池包含 R18G 极端内容，需二级红锁二次确认。',
                        onConfirm: () => {
                            DesireEngine.toggleAbyssPool(poolId, true, { redLockConfirmed: true });
                            this.showLocalToast(root, `已解锁开启 ${res.label}`, showToast);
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
                const cb = localUi.redLockPrompt?.onConfirm;
                localUi.redLockPrompt = null;
                if (typeof cb === 'function') cb();
                rerenderBoth();
                return;
            }

            // ---- Status Tab: 12-Hotzone SVG & 1:1 Original Styled Status Cards ----
            if (act === 'ew-subview') {
                de.uiState.ewSubView = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'ew-stat') {
                const d = ensureCharacterDossier();
                const field = btn.dataset.field;
                const delta = Number(btn.dataset.delta) || 0;
                if (field === 'playerLv') d.evilWoman.playerLv = Math.max(1, (Number(d.evilWoman.playerLv) || 1) + delta);
                else if (field === 'playerHp') d.evilWoman.playerHp = Math.max(0, Math.min(d.evilWoman.playerMaxHp || 100, (Number(d.evilWoman.playerHp) || 0) + delta));
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'ew-four-opt') {
                const d = ensureCharacterDossier();
                const meta = EW_FOUR_FALLBACKS.find(x => x.key === btn.dataset.opt);
                const txt = d.evilWoman.fourOptions?.[btn.dataset.opt] || meta?.fallback || '';
                if (txt) {
                    const ok = writeTextToChatInput(txt, { sendMode: 'fill', writeMode: de.uiState.quickWriteMode || 'append' });
                    this.showLocalToast(root, ok ? `已填入${meta?.label || ''}行动` : '未找到聊天输入框', showToast);
                }
                return;
            }
            if (act === 'ew-quick-act') {
                const txt = btn.dataset.val === 'workshop'
                    ? '（转身前往城镇秘法工坊，检查随身装备并委托工匠进行改造与强化）'
                    : '（前往城镇商店稍作休整，清点随身补给并购置恢复药剂与实用道具）';
                const ok = writeTextToChatInput(txt, { sendMode: 'fill', writeMode: de.uiState.quickWriteMode || 'append' });
                this.showLocalToast(root, ok ? '已填入城镇设施行动' : '未找到聊天输入框', showToast);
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
                d.stealthCuckold.corruptGrade = btn.dataset.val || 'A';
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'sc-lamp') {
                const d = ensureCharacterDossier();
                const lp = STEALTH_SCENE_LAMPS.find(x => x.id === btn.dataset.val);
                if (lp) {
                    d.stealthCuckold.activeSceneLamp = d.stealthCuckold.activeSceneLamp === lp.id ? '' : lp.id;
                    saveState();
                    const ok = writeTextToChatInput(lp.prompt, { sendMode: 'fill', writeMode: de.uiState.quickWriteMode || 'append' });
                    this.showLocalToast(root, ok ? `已填入隐奸场景：${lp.label}` : `已切换场景灯：${lp.label}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'corr-stage') {
                de.corruptionState.stage = Math.max(1, Math.min(7, Number(btn.dataset.val) || 1));
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'corr-quad') {
                de.corruptionState.rankAxis = btn.dataset.rank || 'upper';
                de.corruptionState.intimacyAxis = btn.dataset.int || 'distant';
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'flirt-set') {
                const field = btn.dataset.field;
                if (field && ['style', 'intensity', 'talkHeat', 'corpusToken', 'quoteMode'].includes(field)) {
                    de.flirt643State[field] = btn.dataset.val;
                    saveState();
                    rerenderBoth();
                }
                return;
            }
            if (act === 'flirt-mode') {
                de.flirt643State.modeId = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'flirt-detail') {
                const modeObj = (FLIRT_643_ROUTER_SPEC?.modes || []).find(m => m.id === btn.dataset.mode);
                const det = modeObj?.details?.[Number(btn.dataset.idx)];
                if (det) {
                    const same = de.flirt643State.detailTag === det.tag;
                    de.flirt643State.detailTag = same ? '' : det.tag;
                    de.flirt643State.detailPrompt = same ? '' : det.prompt;
                    saveState();
                    this.showLocalToast(root, same ? '已取消任务细项' : `已挂载路由细项：${det.label}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'flirt-fill-detail') {
                const txt = de.flirt643State?.detailPrompt;
                if (txt) {
                    const ok = writeTextToChatInput(`（${txt}）`, { sendMode: 'fill', writeMode: de.uiState.quickWriteMode || 'append' });
                    this.showLocalToast(root, ok ? '已填入情话任务引子' : '未找到聊天输入框', showToast);
                }
                return;
            }
            if (act === 'jump-x15') {
                if (hostMode === 'dock') de.uiState.drawerTab = 'quick';
                else de.uiState.engineTab = 'quick';
                de.uiState.quickSection = 'x15';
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
                const nm = inp ? inp.value.trim() : '';
                if (nm) {
                    DesireEngine.addDossierCharacter(nm);
                    localUi.addingCharOpen = false;
                    this.showLocalToast(root, `已切换角色档案：${nm}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'select-hz') {
                const hzId = btn.dataset?.hz || btn.getAttribute?.('data-hz');
                if (HOTZONE_SVG_COORDS[hzId]) {
                    de.uiState.activeHotzone = hzId;
                    saveState();
                    rerenderBoth();
                }
                return;
            }
            if (act === 'hz-dev-plus') {
                const hzId = btn.dataset.hz || de.uiState.activeHotzone || 'earNeck';
                const out = DesireEngine.updateHotzoneDev(de.activeCharName, hzId, 15);
                if (out) {
                    this.showLocalToast(root, `${out.label} 开发度提升至 ${out.dev}%（Lv.${out.level} ${out.stageName}）`, showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'hz-dev-reset') {
                const hzId = btn.dataset.hz || de.uiState.activeHotzone || 'earNeck';
                const out = DesireEngine.updateHotzoneDev(de.activeCharName, hzId, 0, { reset: true });
                if (out) {
                    this.showLocalToast(root, `${out.label} 开发度已重置为 0%`, showToast);
                }
                rerenderBoth();
                return;
            }
            if (act === 'hz-tease') {
                const hzId = btn.dataset.hz || de.uiState.activeHotzone || 'earNeck';
                const text = DesireEngine.getHotzoneTeaseText(de.activeCharName, hzId);
                const wrote = writeTextToChatInput(text, { sendMode: 'fill', writeMode: de.uiState.quickWriteMode || 'append' });
                this.showLocalToast(root, wrote ? '已将部位挑逗动作填入输入框' : '未找到聊天输入框', showToast);
                return;
            }
            if (act === 'toggle-card') {
                const cid = btn.dataset.cid;
                const dossier = ensureCharacterDossier();
                const cards = buildStatusCardsModel(de, dossier);
                const idx = cards.findIndex(x => x.id === cid);
                const defOpen = idx === 0 || cards.length < 2;
                const cur = de.uiState.expandedCards?.[cid] !== undefined ? Boolean(de.uiState.expandedCards[cid]) : defOpen;
                de.uiState.expandedCards[cid] = !cur;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'set-tempo') {
                const tier = btn.dataset.val;
                if (TEMPO_TIER_META[tier]) {
                    de.tempoState = { tier, guidance: TEMPO_TIER_META[tier].desc, updatedAt: Date.now() };
                    saveState();
                    this.showLocalToast(root, `节奏棒已切至：${TEMPO_TIER_META[tier].label}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'cycle-step') {
                const d = ensureCharacterDossier();
                const delta = Number(btn.dataset.delta) || 0;
                d.cycle.day = ((d.cycle.day - 1 + delta + 28) % 28) + 1;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'cycle-day') {
                const d = ensureCharacterDossier();
                d.cycle.day = Math.max(1, Math.min(28, Number(btn.dataset.day) || 14));
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'cycle-prot') {
                const d = ensureCharacterDossier();
                d.cycle.protection = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'cycle-roll') {
                const out = runConceptionCheck();
                this.showLocalToast(root, out.conceived ? '检定命中，已进入孕周追踪' : `单次受孕检定未中奖 (${out.percentText})`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'cycle-week-plus') {
                const d = ensureCharacterDossier();
                d.cycle.pregnantWeeks = (Number(d.cycle.pregnantWeeks) || 1) + 1;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'cycle-reset-preg') {
                const d = ensureCharacterDossier();
                d.cycle.pregnant = false;
                d.cycle.pregnantWeeks = 0;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'flip-dual-card') {
                de.uiState.dualCardFlipped = !de.uiState.dualCardFlipped;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'toggle-ach-wall') {
                de.uiState.showAchWall = !de.uiState.showAchWall;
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
                const on = DesireEngine.toggleAchievement(btn.dataset.id);
                this.showLocalToast(root, on ? '已点亮成就' : '已取消成就点亮', showToast);
                rerenderBoth();
                return;
            }

            // ---- Quick Tab: 20-Class Toys, Full Quick Replies, Chain Tray, V7 Vault, Micro, 481 Cards & X15 ----
            if (act === 'micro') {
                DesireEngine.setMicroField(btn.dataset.field, btn.dataset.val);
                rerenderBoth();
                return;
            }
            if (act === 'clear-micro') {
                DesireEngine.clearMicroQueue();
                this.showLocalToast(root, '已清空本轮待发微操', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'set-quick-sec') {
                de.uiState.quickSection = ['reply', 'micro', 'cards', 'x15'].includes(btn.dataset.val) ? btn.dataset.val : 'reply';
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
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'toggle-toy-group') {
                const gid = btn.dataset.id;
                de.uiState.qrExpandedToy = de.uiState.qrExpandedToy === gid ? '' : gid;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'qr-group-default') {
                const list = btn.dataset.kind === 'extreme' ? VDE_FULL_QUICK_REPLIES.extremeGroups : VDE_FULL_QUICK_REPLIES.toyGroups;
                const grp = list.find(x => x.id === btn.dataset.gid);
                if (grp) dispatchQuickPrompt(de, grp.short || grp.label, grp.defaultPrompt);
                return;
            }
            if (act === 'qr-group-variant') {
                const list = btn.dataset.kind === 'extreme' ? VDE_FULL_QUICK_REPLIES.extremeGroups : VDE_FULL_QUICK_REPLIES.toyGroups;
                const grp = list.find(x => x.id === btn.dataset.gid);
                const item = grp?.variants?.[Number(btn.dataset.idx)];
                if (item) dispatchQuickPrompt(de, item.label, item.prompt);
                return;
            }
            if (act === 'qr-chain-add') {
                const list = btn.dataset.kind === 'extreme' ? VDE_FULL_QUICK_REPLIES.extremeGroups : VDE_FULL_QUICK_REPLIES.toyGroups;
                const grp = list.find(x => x.id === btn.dataset.gid);
                const item = grp?.variants?.[Number(btn.dataset.idx)];
                if (item) pushToChain(de, item.label, item.prompt);
                return;
            }
            if (act === 'qr-cat-item') {
                const catObj = VDE_FULL_QUICK_REPLIES.categories?.[btn.dataset.cat];
                const item = catObj?.items?.[Number(btn.dataset.idx)];
                if (item) dispatchQuickPrompt(de, item.title || item.label, item.prompt);
                return;
            }
            if (act === 'qr-chain-add-cat') {
                const catObj = VDE_FULL_QUICK_REPLIES.categories?.[btn.dataset.cat];
                const item = catObj?.items?.[Number(btn.dataset.idx)];
                if (item) pushToChain(de, item.title || item.label, item.prompt);
                return;
            }
            if (act === 'v7-toggle-vol') {
                const grp = btn.dataset.grp || '';
                de.uiState.v7ExpandedGroup = de.uiState.v7ExpandedGroup === grp ? '' : grp;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'v7-pick') {
                const val = btn.dataset.val || '';
                if (val) dispatchQuickPrompt(de, val, `（顺势切入「${val}」主题调教推进，细写过程节奏、心理反差与即时身体反应）`);
                return;
            }
            if (act === 'v7-chain-add') {
                const val = btn.dataset.val || '';
                if (val) pushToChain(de, val, `顺势切入「${val}」主题调教推进`);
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
                const joiner = de.uiState.qrChainJoiner === '然后' ? '，然后' : '，同时';
                const merged = chain.map(s => String(s.prompt || '').replace(/^[（(]|[）)]$/g, '').trim()).filter(Boolean).join(joiner);
                const sendMode = btn.dataset.send === 'send' ? 'send' : 'fill';
                const writeMode = de.uiState.quickWriteMode === 'overwrite' ? 'overwrite' : 'append';
                const ok = writeTextToChatInput(`（${merged}）`, { sendMode, writeMode });
                if (ok) {
                    de.uiState.qrChain = [];
                    saveState();
                    this.showLocalToast(root, sendMode === 'send' ? '已合并发送连招指令' : '已合并填入连招指令', showToast);
                    rerenderBoth();
                } else {
                    this.showLocalToast(root, '未找到聊天输入框', showToast);
                }
                return;
            }
            if (act === 'builder-pick') {
                const step = btn.dataset.step;
                const val = btn.dataset.val;
                if (!de.uiState.builderStep) de.uiState.builderStep = {};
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
                const text = composeBuilderPreview(de.uiState.builderStep || {});
                if (!text) {
                    this.showLocalToast(root, '请先点选至少一项动作标签', showToast);
                    return;
                }
                const sendMode = btn.dataset.send === 'send' ? 'send' : 'fill';
                const writeMode = de.uiState.quickWriteMode === 'overwrite' ? 'overwrite' : 'append';
                const ok = writeTextToChatInput(text, { sendMode, writeMode });
                this.showLocalToast(root, ok ? (sendMode === 'send' ? '已发送拼装指令' : '已填入拼装指令') : '未找到聊天输入框', showToast);
                return;
            }
            if (act === 'play-cat') {
                de.uiState.playCategory = btn.dataset.val;
                saveState();
                rerenderBoth();
                return;
            }
            if (act === 'play-random') {
                const cat = de.uiState.playCategory || '全部';
                const pool = cat === '全部' ? PLAY_CARDS_481 : PLAY_CARDS_481.filter(c => c.category === cat);
                const picked = pool[Math.floor(Math.random() * pool.length)];
                if (picked) {
                    DesireEngine.queuePlayCard(picked);
                    localUi.previewPlayCardUid = picked.uid;
                    this.showLocalToast(root, `已抽中并加入微操：${picked.title}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'play-pick') {
                const card = PLAY_CARDS_481.find(c => Number(c.uid) === Number(btn.dataset.uid));
                if (card) {
                    DesireEngine.queuePlayCard(card);
                    this.showLocalToast(root, `已加入本轮指定玩法：${card.title}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'play-preview') {
                const u = Number(btn.dataset.uid);
                localUi.previewPlayCardUid = localUi.previewPlayCardUid === u ? null : u;
                rerenderBoth();
                return;
            }
            if (act === 'play-close-preview') {
                localUi.previewPlayCardUid = null;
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
                const xCat = de.uiState.x15Cat || 'all';
                const pool = xCat === 'all' ? X15_DARKWEB_ITEMS : X15_DARKWEB_ITEMS.filter(x => x.categoryId === xCat);
                const picked = pool[Math.floor(Math.random() * pool.length)];
                if (picked) {
                    DesireEngine.queueItemInjection({ id: picked.code, name: picked.name, source: 'x15', summary: picked.summary });
                    this.showLocalToast(root, `已抽中并投放 @D0：#${picked.code} ${picked.name}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'x15-inject') {
                const hit = X15_DARKWEB_ITEMS.find(x => x.code === btn.dataset.code);
                if (hit) {
                    DesireEngine.queueItemInjection({ id: hit.code, name: hit.name, source: 'x15', summary: hit.summary });
                    this.showLocalToast(root, `已挂载本轮具现奇物：${hit.name}`, showToast);
                    rerenderBoth();
                }
                return;
            }
            if (act === 'x15-fill') {
                const hit = X15_DARKWEB_ITEMS.find(x => x.code === btn.dataset.code);
                if (hit) {
                    const txt = `（取出暗网奇物「${hit.name}」并启动其效果：${hit.summary || '按设定自然生效'}）`;
                    const ok = writeTextToChatInput(txt, { sendMode: 'fill', writeMode: de.uiState.quickWriteMode || 'append' });
                    this.showLocalToast(root, ok ? `已填入奇物指令：${hit.name}` : '未找到聊天输入框', showToast);
                }
                return;
            }

            // ---- Built-in Library Tab (词库) ----
            if (act === 'reset-v9') {
                DesireEngine.resetToV9Baseline();
                this.showLocalToast(root, '已一键恢复 V9 默认 56 UID 黄金基线', showToast);
                rerenderBoth();
                return;
            }
            if (act === 'toggle-l1-expand') {
                const uid = btn.dataset.uid;
                localUi.expandedL1[uid] = !localUi.expandedL1[uid];
                rerenderBoth();
                return;
            }
            if (act === 'wb-browse-l2') {
                localUi.wbL2Token = btn.dataset.token || '';
                localUi.wbL2Label = btn.dataset.label || '';
                localUi.wbSuiteId = '';
                localUi.wbQuery = '';
                await runWbList(1);
                return;
            }
            if (act === 'wb-browse-suite') {
                localUi.wbSuiteId = btn.dataset.sys || '';
                localUi.wbL2Label = btn.dataset.label || localUi.wbSuiteId;
                localUi.wbL2Token = '';
                localUi.wbQuery = '';
                await runWbList(1);
                return;
            }
            if (act === 'wb-search-run') {
                const inp = root.querySelector?.('.vde-wb-search-inp');
                localUi.wbQuery = inp ? inp.value.trim() : '';
                localUi.wbL2Token = '';
                localUi.wbSuiteId = '';
                localUi.wbL2Label = '';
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
            if (act === 'editor-pin-outer' && localUi.editorEntry) {
                const en = localUi.editorEntry;
                DesireEngine.pinOuterOutfit({ uid: en.uid, title: en.comment || `条目#${en.uid}`, content: en.content, source: 'worldbook' });
                this.showLocalToast(root, `已钉为当前外穿：${en.comment || `#${en.uid}`}`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'editor-pin-acc' && localUi.editorEntry) {
                const en = localUi.editorEntry;
                DesireEngine.pinAccessoryItem({ uid: en.uid, title: en.comment || `条目#${en.uid}`, content: en.content });
                this.showLocalToast(root, `已叠挂局部单品：${en.comment || `#${en.uid}`}`, showToast);
                rerenderBoth();
                return;
            }
            if (act === 'save-editor' && localUi.editorEntry) {
                const patch = {
                    comment: root.querySelector?.('.vde-ed-comment')?.value ?? localUi.editorEntry.comment,
                    key: root.querySelector?.('.vde-ed-key')?.value ?? '',
                    keysecondary: root.querySelector?.('.vde-ed-key2')?.value ?? '',
                    constant: Boolean(root.querySelector?.('.vde-ed-constant')?.checked),
                    disable: Boolean(root.querySelector?.('.vde-ed-disable')?.checked),
                    position: Number(root.querySelector?.('.vde-ed-pos')?.value ?? 0),
                    depth: Number(root.querySelector?.('.vde-ed-depth')?.value ?? 4),
                    order: Number(root.querySelector?.('.vde-ed-order')?.value ?? 100),
                    content: root.querySelector?.('.vde-ed-content')?.value ?? '',
                };
                const res = await updateEntryByUid(localUi.editorEntry.uid, patch);
                if (res.ok) {
                    localUi.editorEntry = res.entry;
                    localUi.editorStatus = '已保存回内置主世界书并保留全部原始未知字段';
                    this.showLocalToast(root, '词条原文已保存', showToast);
                } else {
                    localUi.editorStatus = res.error || '保存失败';
                }
                rerenderBoth();
                return;
            }
            if (act === 'ded-fetch-models') {
                localUi.apiTestStatus = '正在拉取模型列表…';
                rerenderBoth();
                try {
                    const models = await DesireEngine.fetchDedicatedModels();
                    localUi.apiModelList = models;
                    localUi.apiTestStatus = `已拉取 ${models.length} 个可用模型`;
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
                localUi.apiTestStatus = res.ok ? `连接正常：${res.reply || '响应有效'}` : `连接失败：${res.error || '请检查配置'}`;
                rerenderBoth();
            }
        });
    },
};

DesireEngine.onChange((reason) => {
    if (reason === 'state_patch' || reason === 'local_scan' || reason === 'micro_clear' || reason === 'floor_live_status') {
        DesireWorkspace.refreshPanelIfMounted();
    }
});
