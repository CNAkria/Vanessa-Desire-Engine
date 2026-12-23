// modules/desire_engine.js — Vanessa Desire Engine v1.1.2 core state machine, 14 system suites,
// A5 fertility cycle, 12-hotzone development model, 408 achievements, micro queue, wardrobe pinning & 4-mode API routing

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
    FLIRT_643_ROUTER_SPEC,
} from './desire_data/v10_4_registry.js';
import { ACHIEVEMENTS_408 } from './desire_data/achievements_408_data.js';
import { PLAY_CARDS_481 } from './desire_data/play_cards_481_data.js';
import { X15_DARKWEB_ITEMS, SESE_GACHA_ITEMS_630 } from './desire_data/x15_and_gacha_data.js';
import {
    ensureBuiltinWorldbookProvisioned,
    syncBuiltinWorldbookGlobalActivation,
    detectAndBindDesireWorldbook,
    batchSetUidsEnabled,
    pullEnabledStatesFromWorldbook,
    getDesireWorldbookStatus,
    markUserUidMutation,
} from './desire_worldbook_bridge.js';
import {
    GOOGLE_SAFETY_FULL,
    GOOGLE_SAFETY_CORE4,
    KUNLUN_LITERARY_WORKBENCH_CALIBRATION,
    KUNLUN_MANUSCRIPT_ACK,
    generateKunlunRollBlock,
    sanitizeCompanionContextText,
    extractAndStripModelOutput,
    parseOpenAiStreamOrJsonResponse,
} from './jailbreak.js';
import { purifyMessage } from './purifier.js';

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

export const STAGE_GATE_META = Object.freeze({
    daily:  { id: 'daily',  label: '日常', prompt: '保持自然日常对话与剧情流推进，收敛露骨亲密动作，仅留极微弱的关系氛围。' },
    tease:  { id: 'tease',  label: '暧昧', prompt: '聚焦近距离试探、呼吸体温拉扯与隔衣碰触，维持将破未破的挑逗张力，不急于直接推进至交合。' },
    climax: { id: 'climax', label: '正戏', prompt: '顺势推进至实质性交合与高密度五感黏膜描写，完整展现生理反应、节奏起伏与体态细节。' },
    after:  { id: 'after',  label: '事后', prompt: '切入高潮后的余韵温存、呼吸平复、汗湿贴靠与穿衣回弹过渡，保留细腻余温与心理反差。' },
});

export const HOTZONE_LEVEL_META = Object.freeze([
    { level: 0, min: 0,  max: 0,   name: '未开发' },
    { level: 1, min: 1,  max: 24,  name: '初敏' },
    { level: 2, min: 25, max: 49,  name: '泛潮' },
    { level: 3, min: 50, max: 74,  name: '熟稔' },
    { level: 4, min: 75, max: 94,  name: '迷恋' },
    { level: 5, min: 95, max: 100, name: '沦陷' },
]);

const HOTZONE_DETAIL_MAP = Object.freeze({
    earNeck: {
        baseline: '畏痒易缩肩，耳廓沾到温热呼吸便会本能偏头避让',
        reactions: [
            '尚未深入触碰，耳尖与后颈保持日常防备',
            '贴近耳廓低语时耳尖发红，后颈泛起细微战栗',
            '轻吮耳垂便呼吸发乱，肩线卸力向掌心倾斜',
            '指腹划过颈侧动脉即发出短促鼻音，身体明显发软',
            '只要气息拂过耳后便条件反射仰颈迎合，腿根暗自发紧',
            '后颈与耳廓沦为直通神经开关，轻咬一口即失神颤抖',
        ],
        tease: '（俯身贴近{name}耳畔放低嗓音，温热气息擦过耳廓，指腹顺着后颈细绒轻轻摩挲）',
    },
    oral: {
        baseline: '唇瓣紧抿守礼，面对近距亲吻会下意识屏息后撤',
        reactions: [
            '保持日常礼貌分寸，唇舌尚未深入纠缠',
            '轻啄唇角时睫毛急颤，舌尖试探触碰略显生涩',
            '唇瓣逐渐松软微张，允许舌尖撬开齿关交换温热津液',
            '熟稔回应深吻节奏，喉间溢出细碎吞咽水声与湿热喘息',
            '主动追逐唇舌纠缠，深吻片刻便眼尾泛潮、呼吸短促',
            '口腔与咽喉形成强烈依恋记忆，唇舌交缠即令神智发晕',
        ],
        tease: '（拇指轻按住{name}微凉的下唇缓缓揉开，随即俯身吻住，借着换气间隙低声哄她张口）',
    },
    clavicle: {
        baseline: '锁骨与肩颈线条紧绷，衣领稍滑便会抬手拢紧遮挡',
        reactions: [
            '衣领整洁端庄，锁骨肩颈尚无明显触碰反应',
            '指尖擦过锁骨凹窝时肩头微颤，皮肤迅速浮出浅红',
            '唇瓣流连肩颈交界处便呼吸变浅，手掌虚扶却不再推拒',
            '轻嘬锁骨留痕时喉间泄出压抑轻哼，肩背顺势贴近怀里',
            '衣领半滑露出一侧锁骨肩颈便泛起酥麻热意，渴望被覆压吮吻',
            '锁骨肩颈一经轻咬便全身过电般发软，彻底卸下体面矜持',
        ],
        tease: '（手指勾住{name}领口边缘轻轻拉开一寸，低头在锁骨肩颈交界处落下一连串温热吻痕）',
    },
    chest: {
        baseline: '对胸前视线极度警觉，隔衣碰触也会立刻护住前襟',
        reactions: [
            '双乳保持日常遮蔽状态，乳尖未受持续刺激',
            '隔着布料揉按弧度时呼吸一滞，乳尖悄然发硬顶起衣料',
            '指腹打圈轻捻乳尖便带出明显酥胀，胸口起伏加快',
            '掌心揉捏与唇舌含吮交替时腰背轻弓，喉间溢出甜腻喘音',
            '仅需轻扯领口或隔衣拨弄乳尖即阵阵泛潮，主动挺胸迎向掌心',
            '双乳乳尖敏感度近乎过载，持续吮咬与揉搓即可直接逼出高潮',
        ],
        tease: '（顺势隔着贴身衣料托住{name}胸前弧度，指腹隔层轻轻拨弄逐渐立起的乳尖）',
    },
    armHand: {
        baseline: '十指克制微收，被握住手腕时会本能抽离保持距离',
        reactions: [
            '手腕与指尖维持克制戒备，尚未产生亲密牵连',
            '十指交扣或轻摩腕内侧时掌心微汗，指节轻颤',
            '被反扣手腕按向床褥或墙面时抵抗迅速变弱，心跳失速',
            '指尖被含吮或腕部受轻度压制时反而生出隐秘安全与依赖感',
            '手腕一被握紧便本能顺从卸力，指尖无意识攥紧衣角回应',
            '掌心十指与腕部束缚直连快感回路，轻扣手腕即眼神迷离',
        ],
        tease: '（顺手握住{name}手腕轻按在身侧，指腹缓慢摩挲腕内侧温热脉搏，顺势与她十指相扣）',
    },
    waistBelly: {
        baseline: '腰肢纤细怕痒，被环腰揽近时会脊背僵直',
        reactions: [
            '腰窝与小腹敏感度仍处基线，轻触易引起退缩',
            '手掌覆上腰窝轻揉时腰线微塌，下腹悄悄绷紧',
            '指腹沿小腹缓向下滑便引起肌肉细碎痉挛与急促吸气',
            '揽住腰侧控住重心时身体自然贴合，下腹泛起绵密暖流',
            '轻掐腰肉或按压下腹便腿脚发虚，主动蹭靠寻求更深贴合',
            '腰窝与小腹高度敏化，轻托腰侧便能清晰感到深处抽搐回应',
        ],
        tease: '（掌心探入衣摆贴住{name}腰窝轻轻一捏，温热手掌顺着平滑小腹打圈摩挲）',
    },
    hips: {
        baseline: '习惯挺直端坐，后侧被触碰会立刻羞恼侧身避开',
        reactions: [
            '臀瓣保持日常紧实线条，尚未适应揉按与拍打',
            '托住臀弧揉捏时肌肉瞬间绷紧，耳根染上深红',
            '掌心拍落或沿股沟缓缓摩挲时既羞耻又泛出隐隐燥热',
            '被按住臀肉调整姿态时顺从微翘，臀浪随呼吸起伏',
            '轻拍臀瓣或揉开股沟即可迅速唤起强烈臣服与渴求感',
            '臀部成为极易失控的开关，掌掴与揉捏皆转化为直冲脊背的快感',
        ],
        tease: '（手掌沿腰线滑落覆上{name}饱满臀弧，五指微陷轻轻揉按并贴着股沟缓缓摩挲）',
    },
    clit: {
        baseline: '极度娇嫩怕碰，稍有摩擦便会并腿缩身难以承受',
        reactions: [
            '敏感核深藏未开，仅在无意擦碰时略有异样',
            '隔着薄布轻压打圈便泛起尖锐酥麻，呼吸骤然卡顿',
            '湿润指腹直接绕圈轻捻时细喘连连，股间迅速沁出滑腻水光',
            '能承接持续轻拨与唇舌吸吮，快感叠升带动腰胯不自主轻摆',
            '稍一触碰便充血肿胀，极短时间内即可攀上连续颤栗高点',
            '阴蒂敏感度彻底放开，轻吮或震颤刺激便足以瞬间击溃防线',
        ],
        tease: '（指尖顺着湿润腿根探入，先轻绕外侧挑逗片刻，再以指腹稳稳按住{name}敏感核细缓打圈）',
    },
    vagina: {
        baseline: '甬道紧致生涩，需要充分耐心安抚与渐进润滑',
        reactions: [
            '前穴保持初始紧致状态，防备心强',
            '浅探试探时内壁紧绷发烫，渗出清亮润滑液缓和阻尼',
            '逐渐适应深入抽送，湿软褶皱层层包裹并随节奏绞紧',
            '熟悉内部敏感褶皱位置，进出带出绵密水声与成串断续喘息',
            '刚一碰触穴口便急切泛潮软化，内壁主动吸吮缠裹不舍抽离',
            '前穴完全按对方形状驯熟，深顶研磨间高频痉挛喷涌不止',
        ],
        tease: '（沿着湿热缝隙缓缓分开软肉，借着滑腻爱液以指尖浅入探寻{name}前壁敏感褶皱）',
    },
    womb: {
        baseline: '深处极其隐秘敏感，触及深腔时会因酸胀而急促喘息',
        reactions: [
            '深腔尚未承受实质顶撞，保留着原始酸胀阈值',
            '偶被顶至深处时会猛然屏息，小腹泛起陌生酥酸感',
            '逐渐习惯沉稳深顶与停留碾磨，酸胀开始向深层快感转化',
            '宫口轻触即引发全身细密痉挛，眼神失焦并无意识攀紧肩背',
            '渴望被彻底顶到底端灌注温热，深处微张迎合每一次重击',
            '宫颈深处化作极致沉溺中枢，重顶研磨即可触发灭顶失神潮吹',
        ],
        tease: '（放缓节奏扣住{name}腰胯沉稳压入最深处，抵着敏感深腔轻轻停留碾磨试探她的呼吸）',
    },
    anal: {
        baseline: '戒备极深且紧闭羞耻，平时绝不允许他人轻易碰触',
        reactions: [
            '后庭完全未曾开发，紧闭排斥异物触碰',
            '外缘涂抹润滑轻揉打圈时羞耻发颤，紧张感中混入异样酥痒',
            '放缓呼吸配合浅度扩张，紧致括约肌逐渐放松接纳指尖',
            '适应深浅进出摩擦，禁忌羞耻与紧窄包裹快感剧烈叠加',
            '被触及后庭便会下意识挺腰放松，从排斥转为暗自渴求填满',
            '后庭沦为第二核心敏感带，单靠深处抽送便能引发失控高潮',
        ],
        tease: '（指腹蘸足温热润滑沿着{name}臀缝向下轻滑，在紧致后庭外缘缓缓打圈安抚试探）',
    },
    thighFoot: {
        baseline: '大腿内侧与足弓极怕痒，被握住脚踝便会蜷起脚趾躲闪',
        reactions: [
            '腿根与足部维持日常体态，尚未习惯亲密把玩',
            '掌心揉过腿内侧与足弓时脚趾瞬间蜷紧，腿肉轻颤',
            '脚踝被托起轻吻或揉捏足心时羞红蔓延至膝窝，不再强硬挣脱',
            '顺从伸出脚背与丝袜腿弯任凭把玩，呼吸随足尖摩挲逐渐急促',
            '大腿内侧与足弓一受抚触便激起沿着腿根直窜下腹的酥麻热意',
            '腿足成为高敏愉悦延展带，握住脚踝轻吮足趾即浑身发软潮湿',
        ],
        tease: '（单手托起{name}纤细脚踝，拇指顺着细腻足弓缓慢揉按，另一手沿着大腿内侧一路向上轻抚）',
    },
});

export function getHotzoneStageInfo(dev) {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(dev) || 0)));
    for (const row of HOTZONE_LEVEL_META) {
        if (clamped >= row.min && clamped <= row.max) {
            return { dev: clamped, level: row.level, stageName: row.name };
        }
    }
    return { dev: clamped, level: 0, stageName: '未开发' };
}

let promptSyncCallback = null;
export function registerPromptSyncer(fn) {
    if (typeof fn === 'function') promptSyncCallback = fn;
}
function syncPromptsSafely() {
    if (typeof promptSyncCallback === 'function') {
        try { promptSyncCallback(); } catch { /* ignore */ }
    }
}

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
        const meta = HOTZONE_DETAIL_MAP[hz.id];
        hotzones[hz.id] = {
            id: hz.id,
            label: hz.label,
            dev: 0,
            level: 0,
            initialNote: meta?.baseline || '初见敏感未开发',
            currentNote: meta?.reactions?.[0] || '尚未深入触碰',
        };
    }
    return {
        name: stripExcl(name) || '当前角色',
        evilWoman: {
            playerLv: 1,
            playerHp: 100,
            playerMaxHp: 100,
            playerMp: 100,
            playerAtk: 12,
            playerDef: 10,
            playerMag: 10,
            playerBuffs: ['初入试炼'],
            playerBag: ['基础恢复药剂'],
            drainedCount: 0,
            drainedLv: 0,
            opponentFavor: 30,
            pressureState: '势均力敌',
            enemyName: '当前对手',
            enemyLv: 5,
            enemyHp: 180,
            enemyMaxHp: 180,
            enemyAtk: 24,
            enemyDef: 16,
            enemyMag: 22,
            enemyBuffs: ['上位威压'],
            enemyItems: ['拘束银链'],
            enemySkills: ['魅惑视线', '精力汲取'],
            fourOptions: { fall: '', give: '', worship: '', explore: '' },
        },
        stealthCuckold: {
            stage: 1,
            corruptGrade: 'A',
            surfacePersona: '端庄克制',
            hiddenDepravity: 15,
            behindNote: '暂无幕后异常动向',
            dualFilterMode: '台面克制 / 幕后暗流',
            activeSceneLamp: '',
        },
        wear: {
            stage: 'SFW',
            pos: '自然站姿',
            outer: '角色原装外穿',
            inner: '贴身内衣',
            legwear: '鞋袜未变更',
            acc: '常规配饰',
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
        engineMasterEnabled: true,
        boundWorldbookName: '',
        apiMode: 'none', // 'none' | 'fast_channel' | 'companion' | 'dedicated'
        dedicatedApi: {
            apiType: 'openai',
            baseUrl: '',
            apiKey: '',
            model: '',
            temperature: 0.35,
        },
        stageGate: '',     // '' | 'daily' | 'tease' | 'climax' | 'after'
        postCumLock: false,
        proseMixMode: 'single', // 'single' | 'dual'
        proseSelectionOrder: [],
        uidStates: createV9BaselineUidStates(),
        enabledSystems,
        ntrVariant: 'reversible', // 'reversible' | 'inevitable'
        flirt643State: {
            style: FLIRT_643_ROUTER_SPEC?.styles?.[0] || '甜撩',
            intensity: FLIRT_643_ROUTER_SPEC?.intensities?.[1] || 'L2中',
            talkHeat: FLIRT_643_ROUTER_SPEC?.talkHeat?.[1] || 'L2坏嘴',
            modeId: FLIRT_643_ROUTER_SPEC?.modes?.[0]?.id || '外出日常任务',
            detailTag: '',
            detailPrompt: '',
            corpusToken: FLIRT_643_ROUTER_SPEC?.corpusPresets?.[0]?.token || 'CORPUS_PRESET:中文日常暧昧',
            quoteMode: 'OFF',
            quoteBankToken: FLIRT_643_ROUTER_SPEC?.quoteBanks?.[0]?.token || 'QUOTE_BANK:甜撩轻挑',
        },
        corruptionState: {
            stage: 1,
            cogWeight: 65,
            bodyWeight: 35,
            rankAxis: 'upper',
            intimacyAxis: 'distant',
        },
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
            engineTab: 'control',
            engineLeft: { control: 'channel', style: 'prose', systems: 'shelfA' },
            masterTab: 'tab1',
            masterLeft: { tab1: 'gaze', tab2: 'prose', tab3: 'shelfA', tab4: 'outlet' },
            activeHotzone: 'earNeck',
            hotzoneCardOpen: true,
            quickSection: 'reply',
            quickSendMode: 'fill',
            quickWriteMode: 'append',
            quickCat: 'toys',
            qrExpandedToy: '',
            qrChain: [],
            qrChainJoiner: '同时',
            ewSubView: 'battle',
            wbSuiteFilter: '',
            v7Search: '',
            v7ExpandedGroup: '',
            x15Search: '',
            x15Cat: 'all',
            builderStep: { who: '', where: '', action: '', pace: '', line: '' },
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
        engineMasterEnabled: raw.engineMasterEnabled !== false,
        dedicatedApi: { ...def.dedicatedApi, ...(raw.dedicatedApi || {}) },
        uidStates: { ...(raw.uidStates && typeof raw.uidStates === 'object' ? raw.uidStates : def.uidStates) },
        enabledSystems: { ...def.enabledSystems, ...(raw.enabledSystems || {}) },
        flirt643State: { ...def.flirt643State, ...(raw.flirt643State || {}) },
        corruptionState: { ...def.corruptionState, ...(raw.corruptionState || {}) },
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
            engineLeft: { ...def.uiState.engineLeft, ...(raw.uiState?.engineLeft || {}) },
            masterLeft: { ...def.uiState.masterLeft, ...(raw.uiState?.masterLeft || {}) },
            builderStep: { ...def.uiState.builderStep, ...(raw.uiState?.builderStep || {}) },
            expandedCards: { ...(raw.uiState?.expandedCards || {}) },
            qrChain: Array.isArray(raw.uiState?.qrChain) ? raw.uiState.qrChain.slice(0, 8) : [],
        },
    };

    if (!DESIRE_API_MODE_META[merged.apiMode]) merged.apiMode = 'none';
    if (!['', 'daily', 'tease', 'climax', 'after'].includes(merged.stageGate)) merged.stageGate = '';
    merged.postCumLock = Boolean(merged.postCumLock);
    if (merged.proseMixMode !== 'dual') merged.proseMixMode = 'single';
    if (merged.ntrVariant !== 'inevitable') merged.ntrVariant = 'reversible';
    if (!['lurk', 'interlude', 'push'].includes(merged.tempoState.tier)) merged.tempoState.tier = 'lurk';
    merged.peachDiceChance = Math.max(0, Math.min(100, Number(merged.peachDiceChance ?? 15) || 0));
    merged.corruptionState.stage = Math.max(1, Math.min(7, Math.round(Number(merged.corruptionState.stage) || 1)));
    const cw = Math.max(0, Math.min(100, Math.round(Number(merged.corruptionState.cogWeight ?? 65))));
    merged.corruptionState.cogWeight = cw;
    merged.corruptionState.bodyWeight = 100 - cw;
    if (!['upper', 'equal', 'lower'].includes(merged.corruptionState.rankAxis)) merged.corruptionState.rankAxis = 'upper';
    if (!['distant', 'close'].includes(merged.corruptionState.intimacyAxis)) merged.corruptionState.intimacyAxis = 'distant';
    if (merged.uiState.qrChainJoiner !== '然后') merged.uiState.qrChainJoiner = '同时';
    if (!['battle', 'shop', 'identity'].includes(merged.uiState.ewSubView)) merged.uiState.ewSubView = 'battle';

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
        cur.evilWoman = {
            ...base.evilWoman,
            ...(cur.evilWoman || {}),
            playerBuffs: Array.isArray(cur.evilWoman?.playerBuffs) ? cur.evilWoman.playerBuffs : base.evilWoman.playerBuffs,
            playerBag: Array.isArray(cur.evilWoman?.playerBag) ? cur.evilWoman.playerBag : base.evilWoman.playerBag,
            enemyBuffs: Array.isArray(cur.evilWoman?.enemyBuffs) ? cur.evilWoman.enemyBuffs : base.evilWoman.enemyBuffs,
            enemyItems: Array.isArray(cur.evilWoman?.enemyItems) ? cur.evilWoman.enemyItems : base.evilWoman.enemyItems,
            enemySkills: Array.isArray(cur.evilWoman?.enemySkills) ? cur.evilWoman.enemySkills : base.evilWoman.enemySkills,
            fourOptions: { ...base.evilWoman.fourOptions, ...(cur.evilWoman?.fourOptions || {}) },
        };
        cur.stealthCuckold = { ...base.stealthCuckold, ...(cur.stealthCuckold || {}) };
        cur.wear = { ...base.wear, ...(cur.wear || {}) };
        cur.ntr = { ...base.ntr, ...(cur.ntr || {}), silentTraces: Array.isArray(cur.ntr?.silentTraces) ? cur.ntr.silentTraces : [] };
        cur.ntl = { ...base.ntl, ...(cur.ntl || {}) };
        cur.cycle = { ...base.cycle, ...(cur.cycle || {}) };
        cur.sexCurrency = { ...base.sexCurrency, ...(cur.sexCurrency || {}) };
        cur.surface = { ...base.surface, ...(cur.surface || {}) };
        cur.inner = { ...base.inner, ...(cur.inner || {}) };
        cur.purity = { ...base.purity, ...(cur.purity || {}) };
        const mergedHz = {};
        const levelToDefaultDev = [0, 15, 35, 60, 85, 100];
        for (const hz of V211_HOTZONES_12) {
            const defHz = base.hotzones[hz.id];
            const rawHz = cur.hotzones?.[hz.id] || {};
            const hasDev = typeof rawHz.dev === 'number' && Number.isFinite(rawHz.dev);
            const fallbackLv = Math.max(0, Math.min(5, Math.round(Number(rawHz.level) || 0)));
            const devVal = hasDev ? Math.max(0, Math.min(100, Math.round(rawHz.dev))) : levelToDefaultDev[fallbackLv];
            const info = getHotzoneStageInfo(devVal);
            const meta = HOTZONE_DETAIL_MAP[hz.id];
            const cleanNote = (v, fb) => {
                const s = String(v || '').trim();
                if (!s || s === '初见敏感未开发' || s === '尚未深入触碰') return fb;
                return s;
            };
            mergedHz[hz.id] = {
                id: hz.id,
                label: hz.label,
                dev: info.dev,
                level: info.level,
                initialNote: cleanNote(rawHz.initialNote, defHz.initialNote),
                currentNote: cleanNote(rawHz.currentNote, meta?.reactions?.[info.level] || defHz.currentNote),
            };
        }
        cur.hotzones = mergedHz;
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

// ==================== 28+ System Suites & UID Control ====================

function collectUidChangesForSystem(sysId, enable, ntrVariant = 'reversible', currentUidStates = null) {
    const suite = SYSTEM_SUITES_14[sysId];
    if (!suite) return {};
    const updates = {};
    if (enable) {
        if (suite.standaloneSubModes) {
            // Standalone mutually-exclusive worldviews (e.g. B5_worldviews_802c): if none ON, turn ON only the 1st sub-mode
            const allList = Array.isArray(suite.allUids) ? suite.allUids : [];
            const alreadyAnyOn = allList.some(u => Boolean(currentUidStates?.[String(u)]));
            if (!alreadyAnyOn && allList.length > 0) {
                updates[String(allList[0])] = true;
            }
            return updates;
        }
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

const HEAVY_STATUS_OR_FOLD_SUITES = Object.freeze([
    'A1_evil_woman',
    'A2_stealth_cuckold',
    'A3_ntr_progression',
    'A6_purity_achievements',
    'A8_corruption_7stage',
    'B6_beastmen_society',
    'C1_v211_director_347',
]);

function mapChinesePartToHotzoneId(partText) {
    const t = String(partText || '').trim();
    if (!t) return '';
    if (/耳|后颈|脖|颈/.test(t)) return 'earNeck';
    if (/唇|舌|口|嘴|喉/.test(t)) return 'oral';
    if (/锁骨|肩/.test(t)) return 'clavicle';
    if (/胸|乳/.test(t)) return 'chest';
    if (/腕|手|指|臂/.test(t)) return 'armHand';
    if (/腰|腹|肚/.test(t)) return 'waistBelly';
    if (/宫|深处|子宫/.test(t)) return 'womb';
    if (/臀|屁|股沟/.test(t)) return 'hips';
    if (/蒂|豆|敏感核/.test(t)) return 'clit';
    if (/前穴|甬道|小穴|阴唇|私处|穴/.test(t)) return 'vagina';
    if (/后庭|肛|菊/.test(t)) return 'anal';
    if (/腿|脚|足|趾|踝/.test(t)) return 'thighFoot';
    return '';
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

    _initPromise: null,

    whenReady() {
        return this._initPromise || Promise.resolve();
    },

    async init() {
        const run = (async () => {
            const de = getDesireState();
            const prov = await ensureBuiltinWorldbookProvisioned({ force: false }).catch(() => ({ ok: false, offlineBuiltin: true }));
            if (prov?.offlineBuiltin) {
                await detectAndBindDesireWorldbook({ forceRefresh: false }).catch(() => {});
            }
            const st = getDesireWorldbookStatus();
            if (st.linked) {
                await syncBuiltinWorldbookGlobalActivation(de.engineMasterEnabled !== false).catch(() => {});
                await pullEnabledStatesFromWorldbook(st.bookName).catch(() => {});
            }
            // Silently scan the latest AI floor on initialization for zero-API status sync
            try {
                const chat = getSTContext()?.chat || [];
                for (let i = chat.length - 1; i >= 0; i--) {
                    const m = chat[i];
                    if (m && !m.is_user && !m.is_system && m.mes) {
                        this.parseFloorLiveStatus(m.mes);
                        break;
                    }
                }
            } catch { /* ignore */ }
            if (typeof window !== 'undefined') {
                window.__VANESSA_DESIRE_ENGINE_WB_READY__ = true;
            }
        })();
        this._initPromise = run;
        return run;
    },

    setEngineMasterEnabled(enabled) {
        const de = getDesireState();
        de.engineMasterEnabled = Boolean(enabled);
        syncBuiltinWorldbookGlobalActivation(de.engineMasterEnabled);
        saveState();
        syncPromptsSafely();
        this.emitChange('master_toggle');
        return de.engineMasterEnabled;
    },

    detectActiveConflicts() {
        const de = getDesireState();
        const es = de.enabledSystems || {};
        const alerts = [];
        if (es.A3_ntr_progression && es.A4_ntl_hunter) {
            alerts.push({
                level: 'warn',
                text: '当前同时开启了 NTR（苦主视角）与 NTL（主动夺妻视角），两套叙事主视角存在拉扯，建议按本局定位保留其一。',
            });
        }
        if (es.B8_horny_ghost_1130 && (de.stageGate === 'daily' || Boolean(de.uidStates?.['9407']))) {
            alerts.push({
                level: 'warn',
                text: '全局高欲倒贴覆写与「日常门控 / AI 矜持慢热」存在方向冲突，建议调整其中一项。',
            });
        }
        const heavyCount = HEAVY_STATUS_OR_FOLD_SUITES.filter(id => Boolean(es[id])).length;
        if (heavyCount >= 4) {
            alerts.push({
                level: 'info',
                text: `当前同时开启了 ${heavyCount} 套重型状态栏或幕后折叠块系统，可能增加上下文与输出压力，建议按场景收束至 2 至 3 套。`,
            });
        }
        return alerts;
    },

    /**
     * Zero-API live floor status parser: extracts Evil Woman RPG dual stats & 4-color options,
     * V2.11 <nsfw_state_delta> / <nsfw_char_init> wear & hotzone observations, and Stealth Cuckold 1-7 stage & A-F grade.
     */
    parseFloorLiveStatus(rawMes) {
        const text = String(rawMes || '');
        if (!text.trim()) return { updated: false };
        let updated = false;

        try {
            const defaultDossier = ensureCharacterDossier();
            const ew = defaultDossier.evilWoman;

            // 1. Parse Evil Woman 4 colored action options
            const optPatterns = [
                { key: 'fall',    re: /🩶\s*堕落选项\s*🩶?\s*[:：]?\s*([^\r\n]+)/ },
                { key: 'give',    re: /🩵\s*白给选项\s*🩵?\s*[:：]?\s*([^\r\n]+)/ },
                { key: 'worship', re: /🩷\s*崇拜选项\s*🩷?\s*[:：]?\s*([^\r\n]+)/ },
                { key: 'explore', re: /🔪\s*探索选项\s*🔪?\s*[:：]?\s*([^\r\n]+)/ },
            ];
            for (const op of optPatterns) {
                const m = text.match(op.re);
                if (m && m[1]) {
                    const clean = stripExcl(m[1]).slice(0, 120);
                    if (clean) {
                        ew.fourOptions[op.key] = clean;
                        updated = true;
                    }
                }
            }

            // 1b. Parse Evil Woman RPG dual-side numeric stats if present
            const parseSideStats = (block, side) => {
                if (!block) return;
                const lvM = block.match(/(?:LV|Lv|等级)\s*[:：.]?\s*(\d{1,4})/);
                if (lvM) {
                    const v = Math.max(1, Number(lvM[1]));
                    if (side === 'player') ew.playerLv = v; else ew.enemyLv = v;
                    updated = true;
                }
                const hpM = block.match(/(?:HP|生命)\s*[:：]?\s*(\d{1,6})(?:\s*\/\s*(\d{1,6}))?/i);
                if (hpM) {
                    const cur = Math.max(0, Number(hpM[1]));
                    const max = hpM[2] ? Math.max(cur, Number(hpM[2])) : Math.max(cur, side === 'player' ? ew.playerMaxHp : ew.enemyMaxHp);
                    if (side === 'player') { ew.playerHp = cur; ew.playerMaxHp = max; }
                    else { ew.enemyHp = cur; ew.enemyMaxHp = max; }
                    updated = true;
                }
                const mpM = block.match(/(?:MP|体力|精力)\s*[:：]?\s*(\d{1,6})/i);
                if (mpM && side === 'player') {
                    ew.playerMp = Math.max(0, Number(mpM[1]));
                    updated = true;
                }
                const atkM = block.match(/(?:ATK|攻击)\s*[:：]?\s*(\d{1,5})/i);
                if (atkM) {
                    if (side === 'player') ew.playerAtk = Number(atkM[1]); else ew.enemyAtk = Number(atkM[1]);
                    updated = true;
                }
                const defM = block.match(/(?:DEF|防御)\s*[:：]?\s*(\d{1,5})/i);
                if (defM) {
                    if (side === 'player') ew.playerDef = Number(defM[1]); else ew.enemyDef = Number(defM[1]);
                    updated = true;
                }
                const magM = block.match(/(?:MAG|魔力)\s*[:：]?\s*(\d{1,5})/i);
                if (magM) {
                    if (side === 'player') ew.playerMag = Number(magM[1]); else ew.enemyMag = Number(magM[1]);
                    updated = true;
                }
                const buffM = block.match(/BUFF\s*[:：]\s*([^\r\n]+)/i);
                if (buffM && buffM[1]) {
                    const arr = buffM[1].split(/[、,，|/]/).map(x => stripExcl(x)).filter(Boolean).slice(0, 6);
                    if (arr.length > 0) {
                        if (side === 'player') ew.playerBuffs = arr; else ew.enemyBuffs = arr;
                        updated = true;
                    }
                }
                const bagM = block.match(/(?:背包|持有道具)\s*[:：]\s*([^\r\n]+)/);
                if (bagM && bagM[1]) {
                    const arr = bagM[1].split(/[、,，|/]/).map(x => stripExcl(x)).filter(Boolean).slice(0, 8);
                    if (arr.length > 0) {
                        if (side === 'player') ew.playerBag = arr; else ew.enemyItems = arr;
                        updated = true;
                    }
                }
                const skillM = block.match(/(?:榨取技能|技能)\s*[:：]\s*([^\r\n]+)/);
                if (skillM && skillM[1] && side === 'enemy') {
                    const arr = skillM[1].split(/[、,，|/]/).map(x => stripExcl(x)).filter(Boolean).slice(0, 6);
                    if (arr.length > 0) {
                        ew.enemySkills = arr;
                        updated = true;
                    }
                }
            };

            const playerSecM = text.match(/(?:【?玩家(?:状态|面板|属性)?】?|Player\s*Status)([\s\S]{0,420}?)(?=(?:【?(?:敌方|对手|恶女)|Enemy\s*Status|🩶|$))/i);
            const enemySecM = text.match(/(?:【?(?:敌方|对手|恶女)(?:状态|面板|属性)?】?|Enemy\s*Status)\s*(?:[（(]([^）)\r\n]{1,20})[）)])?([\s\S]{0,460}?)(?=(?:🩶|🩵|🩷|🔪|<\/details>|$))/i);
            if (playerSecM) parseSideStats(playerSecM[1], 'player');
            if (enemySecM) {
                if (enemySecM[1] && stripExcl(enemySecM[1])) ew.enemyName = stripExcl(enemySecM[1]);
                parseSideStats(enemySecM[2], 'enemy');
            }

            // 2. Parse V2.11 <nsfw_state_delta> and <nsfw_char_init> blocks
            const v211Blocks = [
                ...text.matchAll(/<nsfw_state_delta(?:\s[^>]*)?>([\s\S]*?)<\/nsfw_state_delta>/gi),
                ...text.matchAll(/<nsfw_char_init(?:\s[^>]*)?>([\s\S]*?)<\/nsfw_char_init>/gi),
            ].map(m => m[1] || '').filter(Boolean);

            for (const blk of v211Blocks) {
                const stgM = blk.match(/\bSTG\s*[:：]\s*([^\r\n|]+)/i);
                if (stgM && stripExcl(stgM[1])) {
                    defaultDossier.wear.stage = stripExcl(stgM[1]).slice(0, 32);
                    updated = true;
                }
                const posM = blk.match(/\bPOS\s*[:：]\s*([^\r\n]+)/i);
                if (posM && stripExcl(posM[1])) {
                    defaultDossier.wear.pos = stripExcl(posM[1]).slice(0, 64);
                    updated = true;
                }
                const wearMatches = [...blk.matchAll(/WEAR\[([^\]]+)\]\s*[:：]\s*([^\r\n]+)/gi)];
                for (const wm of wearMatches) {
                    const roleNm = stripExcl(wm[1]);
                    const d = roleNm ? ensureCharacterDossier(roleNm) : defaultDossier;
                    if (stgM && stripExcl(stgM[1])) d.wear.stage = stripExcl(stgM[1]).slice(0, 32);
                    if (posM && stripExcl(posM[1])) d.wear.pos = stripExcl(posM[1]).slice(0, 64);
                    const segs = String(wm[2] || '').split('|');
                    for (const seg of segs) {
                        const kv = seg.match(/^\s*([^=：:]+)\s*[=：:]\s*(.+)$/);
                        if (!kv) continue;
                        const k = kv[1].trim();
                        const v = stripExcl(kv[2]).slice(0, 60);
                        if (!v) continue;
                        if (/外层|外穿|上装/.test(k)) { d.wear.outer = v; updated = true; }
                        else if (/内衣|贴身/.test(k)) { d.wear.inner = v; updated = true; }
                        else if (/鞋袜|下装|腿/.test(k)) { d.wear.legwear = v; updated = true; }
                        else if (/饰品|配饰/.test(k)) { d.wear.acc = v; updated = true; }
                    }
                }
                const lookMatches = [...blk.matchAll(/LOOK\[([^\]]+)\]\s*@([^\s:：]+)\s*[:：]\s*([^\r\n]+)/gi)];
                for (const lm of lookMatches) {
                    const roleNm = stripExcl(lm[1]);
                    const hzId = mapChinesePartToHotzoneId(lm[2]);
                    const note = stripExcl(lm[3]).slice(0, 100);
                    if (hzId && note) {
                        const d = roleNm ? ensureCharacterDossier(roleNm) : defaultDossier;
                        if (d.hotzones?.[hzId]) {
                            d.hotzones[hzId].currentNote = note;
                            updated = true;
                        }
                    }
                }
            }

            // 3. Parse Stealth Cuckold stage (1..7) and corrupt grade (A..F)
            const scStageM = text.match(/隐奸阶段\s*[:：]?\s*(?:第)?\s*([1-7])\s*阶?/);
            if (scStageM) {
                defaultDossier.stealthCuckold.stage = Math.max(1, Math.min(7, Number(scStageM[1])));
                updated = true;
            }
            const scGradeM = text.match(/恶堕等级\s*[:：]?\s*([A-F])(?:\b|级|档)/i);
            if (scGradeM) {
                defaultDossier.stealthCuckold.corruptGrade = scGradeM[1].toUpperCase();
                updated = true;
            }
        } catch {
            // Zero-crash parser guarantee
        }

        if (updated) {
            saveState();
            this.emitChange('floor_live_status');
        }
        return { updated };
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

    setStageGate(stageId) {
        const de = getDesireState();
        const valid = ['', 'daily', 'tease', 'climax', 'after'].includes(stageId) ? stageId : '';
        de.stageGate = (valid && de.stageGate === valid) ? '' : valid;
        saveState();
        syncPromptsSafely();
        this.emitChange('stage_gate');
        return de.stageGate;
    },

    togglePostCumLock(forceVal = undefined) {
        const de = getDesireState();
        de.postCumLock = forceVal !== undefined ? Boolean(forceVal) : !Boolean(de.postCumLock);
        saveState();
        syncPromptsSafely();
        this.emitChange('post_cum_lock');
        return de.postCumLock;
    },

    setActiveCharName(charName) {
        const clean = stripExcl(charName);
        if (!clean) return getActiveCharacterName();
        const de = getDesireState();
        de.activeCharName = clean;
        ensureCharacterDossier(clean);
        saveState();
        syncPromptsSafely();
        this.emitChange('active_char');
        return clean;
    },

    addDossierCharacter(charName) {
        const clean = stripExcl(charName);
        if (!clean) return null;
        const de = getDesireState();
        if (!de.customRoles.includes(clean)) de.customRoles.push(clean);
        de.activeCharName = clean;
        const dossier = ensureCharacterDossier(clean);
        saveState();
        syncPromptsSafely();
        this.emitChange('dossier_char');
        return dossier;
    },

    getDossierCharacterList() {
        const de = getDesireState();
        const names = new Set();
        const active = getActiveCharacterName();
        if (active) names.add(active);
        for (const nm of this.scanPresentRoles()) {
            if (nm) names.add(nm);
        }
        for (const k of Object.keys(de.dossiers || {})) {
            if (k && k.trim()) names.add(k.trim());
        }
        return [...names];
    },

    updateHotzoneDev(charName, hzId, delta = 15, { reset = false } = {}) {
        const dossier = ensureCharacterDossier(charName);
        const hz = dossier.hotzones?.[hzId];
        if (!hz) return null;
        const nextDev = reset ? 0 : Math.max(0, Math.min(100, Math.round((Number(hz.dev) || 0) + Number(delta || 0))));
        const info = getHotzoneStageInfo(nextDev);
        const meta = HOTZONE_DETAIL_MAP[hzId];
        hz.dev = info.dev;
        hz.level = info.level;
        hz.currentNote = meta?.reactions?.[info.level] || hz.currentNote;
        saveState();
        this.emitChange('hotzone');
        return { ...hz, stageName: info.stageName };
    },

    getHotzoneTeaseText(charName, hzId) {
        const cleanName = stripExcl(charName) || getActiveCharacterName();
        const meta = HOTZONE_DETAIL_MAP[hzId];
        if (meta?.tease) {
            return meta.tease.replace(/\{name\}/g, cleanName);
        }
        const hzMeta = V211_HOTZONES_12.find(x => x.id === hzId);
        const label = hzMeta?.label || '敏感部位';
        return `（缓缓贴近${cleanName}，指尖试探着轻触其${label}并观察呼吸变化）`;
    },

    toggleUid(uid, forceVal = undefined, { redLockConfirmed = false, immediateSync = false } = {}) {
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

        // 4. Suite-level automatic mutexPairs protection (e.g. A1 7 starter identities & 4 advantage/disadvantage pairs, B1/B7/B8 mutexes)
        if (next) {
            for (const suite of Object.values(SYSTEM_SUITES_14)) {
                if (!Array.isArray(suite.mutexPairs)) continue;
                for (const group of suite.mutexPairs) {
                    if (!Array.isArray(group) || !group.includes(numUid)) continue;
                    for (const other of group) {
                        if (other !== numUid && de.uidStates[String(other)]) {
                            updates[String(other)] = false;
                        }
                    }
                }
            }
        }

        for (const [k, v] of Object.entries(updates)) {
            de.uidStates[k] = v;
        }
        markUserUidMutation();
        saveState();
        syncPromptsSafely();
        this.emitChange('uid');

        // 0ms optimistic update: background worldbook write never blocks UI
        const syncPromise = batchSetUidsEnabled(updates, { immediate: Boolean(immediateSync) })
            .catch(() => ({ ok: false, saved: false, changed: 0 }));
        return { ok: true, uid: numUid, enabled: next, updates, syncPromise };
    },

    toggleSystemSuite(sysId, forceVal = undefined, { redLockConfirmed = false, immediateSync = false } = {}) {
        const suite = SYSTEM_SUITES_14[sysId];
        if (!suite) return { ok: false, error: `未知系统 ${sysId}` };

        const de = getDesireState();
        const cur = Boolean(de.enabledSystems[sysId]);
        const next = forceVal !== undefined ? Boolean(forceVal) : !cur;

        if (next && suite.redLock && !redLockConfirmed) {
            return { ok: false, requireRedLock: true, sysId, title: suite.title };
        }

        de.enabledSystems[sysId] = next;
        const updates = collectUidChangesForSystem(sysId, next, de.ntrVariant, de.uidStates);
        for (const [k, v] of Object.entries(updates)) {
            de.uidStates[k] = v;
        }
        if (Object.keys(updates).length > 0) markUserUidMutation();
        saveState();
        syncPromptsSafely();
        this.emitChange('system');

        const syncPromise = Object.keys(updates).length > 0
            ? batchSetUidsEnabled(updates, { immediate: Boolean(immediateSync) }).catch(() => ({ ok: false, saved: false, changed: 0 }))
            : Promise.resolve({ ok: true, saved: false, changed: 0 });
        return { ok: true, sysId, enabled: next, updates, syncPromise };
    },

    toggleA4V30Extension(forceVal = undefined, { immediateSync = false } = {}) {
        const uids = SYSTEM_SUITES_14.A4_ntl_hunter?.v30Uids || [];
        if (uids.length === 0) return { ok: false };
        const de = getDesireState();
        const curOn = uids.every(u => Boolean(de.uidStates[String(u)]));
        const next = forceVal !== undefined ? Boolean(forceVal) : !curOn;
        const updates = {};
        for (const u of uids) {
            de.uidStates[String(u)] = next;
            updates[String(u)] = next;
        }
        markUserUidMutation();
        saveState();
        syncPromptsSafely();
        this.emitChange('uid');
        const syncPromise = batchSetUidsEnabled(updates, { immediate: Boolean(immediateSync) })
            .catch(() => ({ ok: false, saved: false, changed: 0 }));
        return { ok: true, enabled: next, updates, syncPromise };
    },

    switchNtrVariant(variant, { immediateSync = false } = {}) {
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
        if (Object.keys(updates).length > 0) markUserUidMutation();
        saveState();
        syncPromptsSafely();
        this.emitChange('ntr_variant');

        const syncPromise = Object.keys(updates).length > 0
            ? batchSetUidsEnabled(updates, { immediate: Boolean(immediateSync) }).catch(() => ({ ok: false, saved: false, changed: 0 }))
            : Promise.resolve({ ok: true, saved: false, changed: 0 });
        return { ok: true, variant: nextVar, updates, syncPromise };
    },

    setOutfitMode(modeId, { immediateSync = false } = {}) {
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
        markUserUidMutation();
        saveState();
        syncPromptsSafely();
        this.emitChange('outfit_mode');

        const syncPromise = Object.keys(updates).length > 0
            ? batchSetUidsEnabled(updates, { immediate: Boolean(immediateSync) }).catch(() => ({ ok: false, saved: false, changed: 0 }))
            : Promise.resolve({ ok: true, saved: false, changed: 0 });
        return { ok: true, mode: target.id, updates, syncPromise };
    },

    toggleAbyssPool(poolId, forceVal = undefined, { redLockConfirmed = false, immediateSync = false } = {}) {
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
        markUserUidMutation();
        saveState();
        syncPromptsSafely();
        this.emitChange('abyss');

        const syncPromise = batchSetUidsEnabled(updates, { immediate: Boolean(immediateSync) })
            .catch(() => ({ ok: false, saved: false, changed: 0 }));
        return { ok: true, poolId, enabled: next, updates, syncPromise };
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

    resetToV9Baseline({ immediateSync = false } = {}) {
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
        de.stageGate = '';
        de.postCumLock = false;
        for (const id of Object.keys(de.enabledSystems)) de.enabledSystems[id] = false;
        for (const k of Object.keys(de.contrastAxes)) de.contrastAxes[k] = 0;
        de.outfitMode = 'default_off';
        de.pinnedOuterOutfit = null;
        de.pinnedAccessories = [];
        de.microQueue = { flow: '', speed: '', attitude: '', ejacSite: '', playCard: null, itemInject: null };
        de.tempoState = { tier: 'lurk', guidance: '', updatedAt: 0 };
        markUserUidMutation();
        saveState();
        syncPromptsSafely();
        this.emitChange('reset_v9');

        const syncPromise = batchSetUidsEnabled(syncMap, { immediate: Boolean(immediateSync) })
            .catch(() => ({ ok: false, saved: false, changed: 0 }));
        return { ok: true, syncPromise };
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
        const explicitChar = stripExcl(patch.character || '');
        const charName = explicitChar || getActiveCharacterName();
        const dossier = ensureCharacterDossier(charName);
        if (explicitChar) {
            const ctx = getSTContext();
            const cardName = stripExcl(ctx?.characters?.[ctx?.characterId]?.name || ctx?.name2 || '');
            if (!de.activeCharName || de.activeCharName === cardName || de.dossiers?.[explicitChar]) {
                de.activeCharName = explicitChar;
            }
        }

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

        const cleanBody = purifyMessage(String(rawProse || ''), userState) || String(rawProse || '');
        const sanitizedTarget = sanitizeCompanionContextText(cleanBody.slice(-4200));

        const systemPrompt = [
            KUNLUN_LITERARY_WORKBENCH_CALIBRATION,
            '你是虚构文学文稿的结构化状态增量提取器。仅依据 <manuscript_context> 中的 <target_floor> 提取单行紧凑 JSON 并包裹在 <vde_state_patch>...</vde_state_patch> 内，不得输出多余说明或感叹号。',
            '输出格式示例：<vde_state_patch>{"character":"本楼焦点女主名","mood":"情绪","defenseDelta":0,"ntrStage":null,"ntrWaveringDelta":0,"silentTrace":"","ntlStep":null,"hadSex":false,"creampie":false,"contraception":"","tempoTier":"lurk|interlude|push","tempoGuidance":"30字内下一轮节奏建议"}</vde_state_patch>',
        ].join('\n\n');

        const userTurn1 = [
            generateKunlunRollBlock(2, 12),
            `<manuscript_context>\n<target_floor>\n${sanitizedTarget}\n</target_floor>\n</manuscript_context>`,
        ].join('\n\n');

        const userTurn2 = `请针对上方 <manuscript_context> 中的 <target_floor> 直接输出闭合标签块 <vde_state_patch>...</vde_state_patch>（严禁复述原正文，不加任何前缀说明或 Markdown 代码块）：\n${generateKunlunRollBlock(4, 16)}`;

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
                    { role: 'user', content: userTurn1 },
                    { role: 'assistant', content: KUNLUN_MANUSCRIPT_ACK },
                    { role: 'user', content: userTurn2 },
                ],
                temperature: cfg.temperature,
                max_tokens: 4096,
                reasoning_effort: 'low',
                stream: false,
            };
        } else {
            const modelId = model.startsWith('models/') ? model : `models/${model}`;
            const root = baseUrl.replace(/\/v1beta$/i, '');
            fetchUrl = `${root}/v1beta/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
            body = {
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [
                    { role: 'user', parts: [{ text: userTurn1 }] },
                    { role: 'model', parts: [{ text: KUNLUN_MANUSCRIPT_ACK }] },
                    { role: 'user', parts: [{ text: userTurn2 }] },
                ],
                generationConfig: { temperature: cfg.temperature, maxOutputTokens: 4096 },
                safetySettings: GOOGLE_SAFETY_FULL,
            };
        }

        try {
            let resp = await fetch(fetchUrl, { method: 'POST', headers, body: JSON.stringify(body) });
            if (!resp.ok && cfg.apiType === 'openai' && resp.status === 400 && body.reasoning_effort) {
                const errTxt = await resp.text().catch(() => '');
                if (/reasoning_effort|unknown|unrecognized|extra_forbidden/i.test(errTxt)) {
                    const retryBody = { ...body };
                    delete retryBody.reasoning_effort;
                    resp = await fetch(fetchUrl, { method: 'POST', headers, body: JSON.stringify(retryBody) });
                } else {
                    return { ok: false, error: `HTTP ${resp.status}` };
                }
            } else if (!resp.ok && cfg.apiType === 'native' && resp.status === 400) {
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
        // Zero-API live status parser (Evil Woman RPG stats/options, V2.11 delta/wear, Stealth Cuckold stage/grade)
        this.parseFloorLiveStatus(rawProse);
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
