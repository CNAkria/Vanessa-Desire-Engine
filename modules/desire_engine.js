// modules/desire_engine.js — Vanessa Desire Engine v1.4.5 core state machine, 29 system suites,
// Layer 1 desire presets, linkedGateUids smart sync, cross-gender anatomy templates, per-chat isolation
// (dossiers, outfits, accessories, persistent items, paradoxSim, microQueue, pinnedFetishes, hypno & lewdCrest),
// mesId+swipeId rollback, 3,074 fetish encyclopedia controls, and local-proxy-aware sub-API routing.

import {
    getSTContext,
    userState,
    saveState,
    saveChatMetadataSafe,
    saveChatMessagesSafe,
    registerDesireStateNormalizer,
    registerDesirePresetApplier,
} from './storage.js';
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
    BODY_ANATOMY_TEMPLATES,
    FLIRT_643_TOKEN_UID_MAP,
    HARVESTER_18DIM_SCHEMA,
    FLIRT_643_ROUTER_SPEC,
} from './desire_data/v10_4_registry.js';
import { ACHIEVEMENTS_408 } from './desire_data/achievements_408_data.js';
import { PLAY_CARDS_481 } from './desire_data/play_cards_481_data.js';
import { X15_DARKWEB_ITEMS, SESE_GACHA_ITEMS_630 } from './desire_data/x15_and_gacha_data.js';
import { VDE_FULL_QUICK_REPLIES } from './desire_data/quick_replies_full_data.js';
import {
    ensureBuiltinWorldbookProvisioned,
    syncBuiltinWorldbookGlobalActivation,
    unmountBuiltinGlobalWorldbookOnly,
    detectAndBindDesireWorldbook,
    batchSetUidsEnabled,
    pullEnabledStatesFromWorldbook,
    getDesireWorldbookStatus,
    markUserUidMutation,
    resolveEntriesSummaryByUids,
    resolveEntriesSummaryByUidsSync,
    inspectHostWorldInfoEngine,
    calibrateHostWorldInfoEngine,
} from './desire_worldbook_bridge.js';
import {
    ensureFastIndexLoaded,
    ensureContentStoreLoaded,
    ensureLocalScannerFullyReady,
    isFastIndexReady,
    isContentStoreReady,
    getLastLocalScanReport,
    getFastIndexSummaryStats,
    exportCleanedWorldbookObject,
} from './desire_local_scanner.js';
import {
    ensureFetishEncyclopediaLoaded,
    isFetishEncyclopediaReady,
    getFetishSummaryStats,
    getFetishVolumes,
    exportFetishWorldbookObject,
} from './desire_fetish_engine.js';
import {
    enqueueProxyRequest,
    normalizeModelAndEffort,
    buildNativeThinkingConfig,
    extractUpstreamHttpError,
    isCorsOrNetworkFetchError,
    tryTavernBackendFallback,
    MODEL_NOT_FOUND_RETRY_RE,
} from './local_proxy_adapter.js';
import { setTopStatusSlot, clearTopStatusSlot } from './top_status_bus.js';
import {
    GOOGLE_SAFETY_FULL,
    GOOGLE_SAFETY_CORE4,
    KUNLUN_LITERARY_WORKBENCH_CALIBRATION,
    KUNLUN_MANUSCRIPT_ACK,
    generateKunlunRollBlock,
    shouldUseKunlunHandshake,
    sanitizeCompanionContextText,
    extractAndStripModelOutput,
    parseOpenAiStreamOrJsonResponse,
} from './jailbreak.js';
import { purifyMessage } from './purifier.js';
import { getAllPaletteEntries } from './palette_registry.js';

const EXCL_STRIP_RE = /[\uFF01\u0021]/g;
const PROSE_UID_SET = new Set(PROSE_STYLES.map(p => Number(p.uid)));
const GAZE_UIDS = TAB1_SUBJECT_SPEC.gazeLens.map(g => Number(g.uid));
const AGENCY_ACTIVE_UIDS = [9406, 9397, 9402];
const AGENCY_RESERVED_UID = 9407;
const RED_LOCK_UID_SET = new Set([
    4074, 4489, 4507,
    4908, 4909, 4916, 4917,
    4941, 4942, 4943, 4944, 4945, 4946, 4947, 4948, 4951, 4960,
    ...ABYSS_POOLS_4.filter(p => p.redLock).flatMap(p => p.uids || []),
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

const FEMALE_SVG_COORDS = Object.freeze({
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

const MALE_HOTZONE_OVERRIDES = Object.freeze({
    earNeck: {
        baseline: '喉结与颈侧警戒感较强，被温热呼吸贴近时会下意识紧绷下颌',
        reactions: [
            '耳廓与喉结保持日常防备，尚未受近距刺激',
            '轻触喉结与颈侧时吞咽一顿，耳根迅速升温',
            '唇舌沿颈侧滑过喉结时呼吸明显加重，肩背微微僵硬',
            '舔吮耳垂与喉结引发低沉压抑喘息，掌心反扣寻觅支撑',
            '颈侧与喉结成为显著弱点，气息掠过便克制不住轻颤',
            '耳廓与喉结完全敏化，轻咬即刻击溃克制防线',
        ],
        tease: '（贴近{name}颈侧放缓呼吸，指腹沿着滚动的喉结轻按，唇瓣顺势贴上耳廓低语）',
    },
    chest: {
        baseline: '胸膛肌理紧实克制，很少承受细致揉按与挑逗',
        reactions: [
            '胸膛与乳首维持初始平缓反应',
            '指腹划过胸肌轮廓与乳首时胸口微紧，呼吸略显停顿',
            '轻捻乳首激起意外酥麻，胸膛起伏频率明显加快',
            '唇舌含吮与指尖拨弄交替时喉间溢出一声低哑闷哼',
            '隔衣擦碰胸前乳首便迅速发硬泛红，眼神泛起暗潮',
            '胸膛乳首化作高敏快感开关，持续揉捻即可令其呼吸失控',
        ],
        tease: '（掌心贴住{name}温热胸膛缓滑，指腹故意停在微微发硬的乳首上轻揉打圈）',
    },
    clit: {
        baseline: '冠沟与系带极其敏锐，轻触便会引起下腹瞬间绷紧',
        reactions: [
            '冠沟与系带处于未开发基线，刺激耐受尚低',
            '指腹隔着薄布擦过冠沟便激起细微抽动与滚烫脉动',
            '湿润指尖细致摩挲系带时呼吸发沉，前端迅速沁出清亮腺液',
            '轻含慢吮冠沟并配合指腹点按，腰腹开始抑制不住地轻顶',
            '稍作打圈挑逗便充血发胀发颤，快感迅速积聚至临界边缘',
            '冠沟与系带高度敏化，舌尖细密扫过即可直接逼至失控高潮',
        ],
        tease: '（拇指蘸取湿润水光顺着{name}发烫的冠沟缓缓画圈，指腹精准擦过最敏感的系带位置）',
    },
    vagina: {
        baseline: '柱身紧绷炙热，被完整握住时脉动感格外清晰',
        reactions: [
            '柱身与根部尚未适应持续节奏掌控',
            '掌心贴合柱身缓缓套弄时呼吸渐粗，体温显著抬升',
            '指腹沿根部向顶端缓慢撸动，能感到明显抽搐与沉重吐息',
            '快慢交替配合临界悬停寸止时眼神泛湿，主动迎合掌心节奏',
            '单是轻握根部控住节奏便全身发紧，急切渴求更深包裹',
            '柱身与根部完全驯服于掌控节奏，稍作加速即可触发连续震颤',
        ],
        tease: '（掌心完整包住{name}炙热挺立的柱身，从根部缓缓向上贴合滑磨，故意在临界处放慢节奏）',
    },
    womb: {
        baseline: '深处前列腺防线紧闭，从未体会过来自内侧的深层压迫',
        reactions: [
            '前列腺区域处于完全未开发状态，戒备心极强',
            '浅探触及前壁微凸时浑身猛然一僵，传出陌生而尖锐的酸胀电流',
            '循序渐进轻按碾磨后紧张感松动，酸胀开始转为奇异酥麻',
            '稳定按压前列腺点即可诱发连绵低喘与腰胯失控轻颤',
            '前列腺区域逐渐形成强烈依赖，深处按压瞬间令理智发白',
            '前列腺彻底敏化为直通失神开关，持续刺激即可引出连绵干潮与泄身',
        ],
        tease: '（借着温热润滑缓缓深探，指腹精准抵住{name}内侧隐秘的前列腺微凸轻轻按压打圈）',
    },
});

const FUTA_HOTZONE_OVERRIDES = Object.freeze({
    clit: {
        baseline: '前端阳具与冠沟极为敏锐，轻触便令双处同步泛起燥热',
        reactions: [
            '前端阳具与冠沟保持初始敏锐度，尚未充分刺激',
            '隔衣摩擦前端轮廓便微微抬头，冠沟渗出些许清亮前液',
            '指腹沿冠沟与系带打圈挑逗时细喘不断，身后花穴同步泛潮',
            '含吮前端配合轻揉根部时腰胯急颤，双重快感相互叠加放大',
            '稍一拨弄前端便炙热充血发颤，前后敏感带同步涌出强烈渴求',
            '前端冠沟敏感度彻底解放，持续刺激即可触发前后共振的灭顶高潮',
        ],
        tease: '（指尖顺着{name}温热的前端阳具缓缓游走，拇指细细擦过发烫的冠沟，同时留意另一处泛起的湿润）',
    },
});

export function getAnatomyTemplate(anatomyType = 'female') {
    const key = (anatomyType === 'male' || anatomyType === 'futa') ? anatomyType : 'female';
    const raw = BODY_ANATOMY_TEMPLATES?.[key] || BODY_ANATOMY_TEMPLATES?.female || { id: 'female', label: '女性躯体', supportsPregnancy: true, zones: [] };
    const zones = (Array.isArray(raw.zones) && raw.zones.length > 0 ? raw.zones : V211_HOTZONES_12).map(z => {
        const fb = FEMALE_SVG_COORDS[z.id] || { x: 60, y: 100, short: z.label };
        return {
            id: z.id,
            label: z.label || fb.short,
            short: z.short || String(z.label || fb.short).slice(0, 5),
            x: Number.isFinite(Number(z.x)) ? Number(z.x) : fb.x,
            y: Number.isFinite(Number(z.y)) ? Number(z.y) : fb.y,
        };
    });
    return {
        id: key,
        label: raw.label || (key === 'male' ? '男性躯体' : key === 'futa' ? '双性躯体' : '女性躯体'),
        supportsPregnancy: raw.supportsPregnancy !== undefined ? Boolean(raw.supportsPregnancy) : key !== 'male',
        zones,
    };
}

function getHotzoneDetailSpec(hzId, anatomyType = 'female') {
    if (anatomyType === 'male' && MALE_HOTZONE_OVERRIDES[hzId]) return MALE_HOTZONE_OVERRIDES[hzId];
    if (anatomyType === 'futa' && FUTA_HOTZONE_OVERRIDES[hzId]) return FUTA_HOTZONE_OVERRIDES[hzId];
    return HOTZONE_DETAIL_MAP[hzId] || null;
}

export function isGenericWorldCardName(rawName) {
    const s = String(rawName || '').trim();
    if (!s) return true;
    // Strip bracketed/parenthesized version prefixes such as [A1221_4]; if no CJK or Latin letters remain (e.g. pure emoji ensemble card), treat as generic world container
    const stripped = s.replace(/\[[^\]]*\]|\([^)]*\)|（[^）]*）/g, '').trim();
    if (!stripped || !/[\u4e00-\u9fffA-Za-z]/.test(stripped)) return true;
    return /模拟器|世界|学园|宗门|大陆|群像|RPG|剧场|Sandbox|World|系统总控|默认角色/i.test(s);
}

function isIgnorableExtractedRole(roleName, protagonistName = '') {
    const r = stripExcl(roleName);
    if (!r) return true;
    if (protagonistName && r === stripExcl(protagonistName)) return true;
    if (/^(?:旁白|系统|解说|画外音|narrator|system|user|player|玩家|主角|你|我)$/i.test(r)) return true;
    if (isGenericWorldCardName(r)) return true;
    return false;
}

function extractRealSpeakerFromFloor(msg, protagonistName = '') {
    if (!msg || typeof msg !== 'object') return '';
    // 1. Prefer highest-frequency real character role from FastChannel spans of the active swipe
    const swipeKey = String(msg.swipe_id ?? 0);
    const fcRec = msg.extra?.sigeaWorld?.fastChannel?.[swipeKey];
    const patchChar = stripExcl(fcRec?.vdeStatePatch?.character || '');
    if (patchChar && !isIgnorableExtractedRole(patchChar, protagonistName)) {
        return patchChar;
    }
    const spans = Array.isArray(fcRec?.spans) ? fcRec.spans : [];
    if (spans.length > 0) {
        const counts = new Map();
        for (const sp of spans) {
            const role = stripExcl(sp?.roleName || sp?.role || '');
            if (isIgnorableExtractedRole(role, protagonistName)) continue;
            const weight = sp?.kind === 'dialogue' ? 3 : 1;
            counts.set(role, (counts.get(role) || 0) + weight);
        }
        if (counts.size > 0) {
            let bestRole = '';
            let bestCount = -1;
            for (const [role, cnt] of counts.entries()) {
                if (cnt > bestCount) {
                    bestRole = role;
                    bestCount = cnt;
                }
            }
            if (bestRole) return bestRole;
        }
    }

    // 2. Fallback: extract [[角色名:: speaker tags from floor prose
    const rawMes = String(msg.mes || '');
    if (rawMes.includes('[[')) {
        const counts = new Map();
        const tagRe = /\[\[([^\]\[:：\n]{1,24})::/g;
        let m;
        while ((m = tagRe.exec(rawMes)) !== null) {
            const role = stripExcl(m[1] || '');
            if (isIgnorableExtractedRole(role, protagonistName)) continue;
            counts.set(role, (counts.get(role) || 0) + 1);
        }
        if (counts.size > 0) {
            let bestRole = '';
            let bestCount = -1;
            for (const [role, cnt] of counts.entries()) {
                if (cnt > bestCount) {
                    bestRole = role;
                    bestCount = cnt;
                }
            }
            if (bestRole) return bestRole;
        }
    }
    return '';
}

function purgeGenericDossierKeys(bucket, de) {
    if (bucket?.dossiers && typeof bucket.dossiers === 'object') {
        for (const k of Object.keys(bucket.dossiers)) {
            if (k && k !== '当前出场角色' && isGenericWorldCardName(k)) {
                delete bucket.dossiers[k];
            }
        }
        const realKeys = Object.keys(bucket.dossiers).filter(k => k && k !== '当前出场角色' && !isGenericWorldCardName(k));
        if (realKeys.length > 0 && bucket.dossiers['当前出场角色']) {
            delete bucket.dossiers['当前出场角色'];
            if (bucket.activeCharName === '当前出场角色') bucket.activeCharName = realKeys[0];
        }
    }
    if (bucket && bucket.activeCharName && isGenericWorldCardName(bucket.activeCharName)) {
        bucket.activeCharName = '';
    }
    if (de && de.focusedCharacter && isGenericWorldCardName(de.focusedCharacter)) {
        de.focusedCharacter = '';
    }
    if (de && de.activeCharName && isGenericWorldCardName(de.activeCharName)) {
        de.activeCharName = '';
    }
}

let promptSyncCallback = null;
let syncingPromptsInEmit = false;
export function registerPromptSyncer(fn) {
    if (typeof fn === 'function') promptSyncCallback = fn;
}
function syncPromptsSafely() {
    if (typeof promptSyncCallback === 'function') {
        try { promptSyncCallback(); } catch { /* ignore */ }
    }
}

let optionPackApplier = null;
export function registerOptionPackApplier(fn) {
    if (typeof fn === 'function') optionPackApplier = fn;
}

// Per-chat isolated state & floor swipe rollback caches
const CHAT_DESIRE_META_KEY = 'vanessaDesireChatState';
const fallbackChatStateMap = new Map();
const floorBaselineCache = new Map();  // `${chatKey}:${mesId}` -> snapshot
const floorSwipeCache = new Map();     // `${chatKey}:${mesId}:${swipeId}` -> snapshot
const lastAppliedSwipeMap = new Map(); // `${chatKey}:${mesId}` -> swipeId string
const countedStatSwipeMap = new Map(); // `${chatKey}:${mesId}:${swipeId}` -> { sex, creampie, orgasm }

function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

export function createDefaultChatStatCounters() {
    return {
        sexCount: 0,
        creampieCount: 0,
        orgasmCount: 0,
        tuneScore: 0,
        toysUsedCount: 0,
        darkwebUsedCount: 0,
    };
}

export function getCurrentDesireChatKey() {
    const ctx = getSTContext();
    if (!ctx) return 'default';
    if (ctx.chatId) return String(ctx.chatId);
    if (ctx.chat_id) return String(ctx.chat_id);
    const charName = ctx.characters?.[ctx.characterId]?.name || ctx.name2 || '';
    return `char_${ctx.characterId ?? 'x'}_${String(charName || 'default').slice(0, 24)}`;
}

function createDefaultChatParadoxSim() {
    return {
        enabled: false,
        mode: 'common_sense_override',
        preSimFloorId: null,
        pendingDismissNotice: false,
    };
}

function createDefaultChatMicroQueue() {
    return {
        flow: '',
        speed: '',
        attitude: '',
        ejacSite: '',
        playCard: null,
        itemInject: null,
    };
}

function createDefaultChatHypnoState() {
    return {
        target: '',
        commonSenseRules: [],
        constrainedMode: false,
        dollMode: false,
        pendingDollOffAmnesia: false,
    };
}

function createDefaultChatCrestState() {
    return {
        active: false,
        target: '',
        pleasure: 0,
    };
}

function createFreshChatDesireBucket() {
    return {
        activeCharName: '',
        dossiers: {},
        chatStatCounters: createDefaultChatStatCounters(),
        pinnedOuterOutfit: null,
        pinnedAccessories: [],
        persistentItems: [],
        paradoxSim: createDefaultChatParadoxSim(),
        microQueue: createDefaultChatMicroQueue(),
        pinnedFetishes: [],
        chatHypnoState: createDefaultChatHypnoState(),
        chatCrestState: createDefaultChatCrestState(),
    };
}

// One-time legacy global -> first active chat migration buffer (populated only when upgrading <= v1.4.4 settings.json)
let pendingLegacyChatMigration = null;

function ensureBucketShape(b) {
    if (!b.dossiers || typeof b.dossiers !== 'object') b.dossiers = {};
    if (!b.chatStatCounters || typeof b.chatStatCounters !== 'object') {
        b.chatStatCounters = createDefaultChatStatCounters();
    } else {
        const defStats = createDefaultChatStatCounters();
        for (const [k, v] of Object.entries(defStats)) {
            if (b.chatStatCounters[k] === undefined) b.chatStatCounters[k] = v;
        }
    }
    if (typeof b.activeCharName !== 'string') b.activeCharName = '';
    if (b.pinnedOuterOutfit === undefined) b.pinnedOuterOutfit = null;
    if (!Array.isArray(b.pinnedAccessories)) b.pinnedAccessories = [];
    if (!Array.isArray(b.persistentItems)) b.persistentItems = [];
    if (!b.paradoxSim || typeof b.paradoxSim !== 'object') {
        b.paradoxSim = createDefaultChatParadoxSim();
    } else {
        const defP = createDefaultChatParadoxSim();
        if (b.paradoxSim.enabled === undefined) b.paradoxSim.enabled = defP.enabled;
        else b.paradoxSim.enabled = Boolean(b.paradoxSim.enabled);
        if (b.paradoxSim.pendingDismissNotice === undefined) b.paradoxSim.pendingDismissNotice = defP.pendingDismissNotice;
        else b.paradoxSim.pendingDismissNotice = Boolean(b.paradoxSim.pendingDismissNotice);
        b.paradoxSim.mode = b.paradoxSim.mode === 'lucid_anomaly_cage' ? 'lucid_anomaly_cage' : 'common_sense_override';
    }
    if (!b.microQueue || typeof b.microQueue !== 'object') {
        b.microQueue = createDefaultChatMicroQueue();
    } else {
        const defMq = createDefaultChatMicroQueue();
        for (const [k, v] of Object.entries(defMq)) {
            if (b.microQueue[k] === undefined) b.microQueue[k] = v;
        }
    }
    if (!Array.isArray(b.pinnedFetishes)) b.pinnedFetishes = [];
    if (!b.chatHypnoState || typeof b.chatHypnoState !== 'object') {
        b.chatHypnoState = createDefaultChatHypnoState();
    } else {
        if (typeof b.chatHypnoState.target !== 'string') b.chatHypnoState.target = String(b.chatHypnoState.target || '');
        if (!Array.isArray(b.chatHypnoState.commonSenseRules)) b.chatHypnoState.commonSenseRules = [];
        b.chatHypnoState.constrainedMode = Boolean(b.chatHypnoState.constrainedMode);
        b.chatHypnoState.dollMode = Boolean(b.chatHypnoState.dollMode);
        b.chatHypnoState.pendingDollOffAmnesia = Boolean(b.chatHypnoState.pendingDollOffAmnesia);
    }
    if (!b.chatCrestState || typeof b.chatCrestState !== 'object') {
        b.chatCrestState = createDefaultChatCrestState();
    } else {
        b.chatCrestState.active = Boolean(b.chatCrestState.active);
        if (typeof b.chatCrestState.target !== 'string') b.chatCrestState.target = String(b.chatCrestState.target || '');
        b.chatCrestState.pleasure = Math.max(0, Math.min(120, Math.round(Number(b.chatCrestState.pleasure) || 0)));
    }
    return b;
}

function applyOneTimeLegacyMigrationToBucket(b) {
    if (!pendingLegacyChatMigration) return;
    const mig = pendingLegacyChatMigration;
    pendingLegacyChatMigration = null;
    if (!b.pinnedOuterOutfit && mig.pinnedOuterOutfit) b.pinnedOuterOutfit = deepClone(mig.pinnedOuterOutfit);
    if (b.pinnedAccessories.length === 0 && Array.isArray(mig.pinnedAccessories) && mig.pinnedAccessories.length > 0) {
        b.pinnedAccessories = deepClone(mig.pinnedAccessories).slice(0, 3);
    }
    if (b.persistentItems.length === 0 && Array.isArray(mig.persistentItems) && mig.persistentItems.length > 0) {
        b.persistentItems = deepClone(mig.persistentItems).slice(0, 4);
    }
    if (!b.paradoxSim.enabled && !b.paradoxSim.pendingDismissNotice && mig.paradoxSim && (mig.paradoxSim.enabled || mig.paradoxSim.pendingDismissNotice)) {
        b.paradoxSim = { ...createDefaultChatParadoxSim(), ...deepClone(mig.paradoxSim) };
    }
    if (mig.microQueue && Object.values(mig.microQueue).some(Boolean)) {
        b.microQueue = { ...createDefaultChatMicroQueue(), ...deepClone(mig.microQueue) };
    }
    if (userState.desireEngine && typeof userState.desireEngine === 'object') {
        userState.desireEngine._migratedChatIsolatedV145 = true;
    }
    saveChatMetadataSafe();
}

export function getChatDesireState() {
    const ctx = getSTContext();
    const chatKey = getCurrentDesireChatKey();
    const ensureBucket = (holder) => {
        if (!holder.byChat || typeof holder.byChat !== 'object') {
            holder.byChat = {};
        }
        const isBrandNew = !holder.byChat[chatKey] || typeof holder.byChat[chatKey] !== 'object';
        if (isBrandNew) {
            holder.byChat[chatKey] = createFreshChatDesireBucket();
        }
        const b = ensureBucketShape(holder.byChat[chatKey]);
        if (isBrandNew && pendingLegacyChatMigration) {
            applyOneTimeLegacyMigrationToBucket(b);
        }
        return b;
    };

    if (ctx && ctx.chatMetadata && typeof ctx.chatMetadata === 'object') {
        if (!ctx.chatMetadata[CHAT_DESIRE_META_KEY] || typeof ctx.chatMetadata[CHAT_DESIRE_META_KEY] !== 'object') {
            ctx.chatMetadata[CHAT_DESIRE_META_KEY] = { byChat: {} };
        }
        return ensureBucket(ctx.chatMetadata[CHAT_DESIRE_META_KEY]);
    }
    const isBrandNew = !fallbackChatStateMap.has(chatKey);
    if (isBrandNew) {
        fallbackChatStateMap.set(chatKey, createFreshChatDesireBucket());
    }
    const b = ensureBucketShape(fallbackChatStateMap.get(chatKey));
    if (isBrandNew && pendingLegacyChatMigration) {
        applyOneTimeLegacyMigrationToBucket(b);
    }
    return b;
}

export function resetFallbackChatDesireStateForTest() {
    fallbackChatStateMap.clear();
    pendingLegacyChatMigration = null;
}

function attachChatIsolatedAccessors(deObj) {
    if (!deObj || typeof deObj !== 'object') return deObj;
    const defineField = (prop, sanitize) => {
        Object.defineProperty(deObj, prop, {
            enumerable: true,
            configurable: true,
            get() {
                return getChatDesireState()[prop];
            },
            set(val) {
                const b = getChatDesireState();
                b[prop] = sanitize ? sanitize(val) : val;
            },
        });
    };
    defineField('activeCharName', (v) => String(v || ''));
    defineField('dossiers', (v) => (v && typeof v === 'object' ? v : {}));
    defineField('pinnedOuterOutfit', (v) => (v && typeof v === 'object' ? v : null));
    defineField('pinnedAccessories', (v) => (Array.isArray(v) ? v.slice(0, 3) : []));
    defineField('persistentItems', (v) => (Array.isArray(v) ? v.filter(Boolean).slice(0, 4) : []));
    defineField('paradoxSim', (v) => ({
        ...createDefaultChatParadoxSim(),
        ...(v && typeof v === 'object' ? v : {}),
        enabled: Boolean(v?.enabled),
        pendingDismissNotice: Boolean(v?.pendingDismissNotice),
        mode: v?.mode === 'lucid_anomaly_cage' ? 'lucid_anomaly_cage' : 'common_sense_override',
    }));
    defineField('microQueue', (v) => ({
        ...createDefaultChatMicroQueue(),
        ...(v && typeof v === 'object' ? v : {}),
    }));
    defineField('pinnedFetishes', (v) => (Array.isArray(v) ? v.filter(Boolean) : []));
    defineField('chatHypnoState', (v) => ({
        ...createDefaultChatHypnoState(),
        ...(v && typeof v === 'object' ? v : {}),
    }));
    defineField('chatCrestState', (v) => ({
        ...createDefaultChatCrestState(),
        ...(v && typeof v === 'object' ? v : {}),
    }));
    return deObj;
}

function persistChatDesireState() {
    saveChatMetadataSafe();
    saveState();
}

export function getChatStatCounters() {
    return getChatDesireState().chatStatCounters;
}

export function bumpChatStatCounter(field, delta = 1) {
    const stats = getChatStatCounters();
    if (!Object.prototype.hasOwnProperty.call(stats, field)) return 0;
    stats[field] = Math.max(0, (Number(stats[field]) || 0) + Number(delta || 0));
    persistChatDesireState();
    return stats[field];
}

export function resetCurrentChatStats() {
    const bucket = getChatDesireState();
    bucket.chatStatCounters = createDefaultChatStatCounters();
    for (const d of Object.values(bucket.dossiers || {})) {
        if (d?.purity) {
            d.purity.intimateCount = 0;
            d.purity.creampieCount = 0;
            d.purity.orgasmCount = 0;
        }
    }
    const chatKey = getCurrentDesireChatKey();
    for (const k of [...countedStatSwipeMap.keys()]) {
        if (k.startsWith(`${chatKey}:`)) countedStatSwipeMap.delete(k);
    }
    persistChatDesireState();
    DesireEngine.emitChange('chat_stats_reset');
    return bucket.chatStatCounters;
}

const DOSSIER_DIFF_SECTIONS = Object.freeze([
    'evilWoman',
    'stealthCuckold',
    'wear',
    'ntr',
    'ntl',
    'cycle',
    'sexCurrency',
    'surface',
    'inner',
    'purity',
]);

function isJsonEqual(a, b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Compress a full chat state snapshot into a sparse `_v: 2` delta representation (>80% smaller in .jsonl).
 * Only stores non-default fields per character dossier while preserving 100% lossless hydration parity.
 */
export function compactChatSnapshot(fullSnap) {
    if (!fullSnap || typeof fullSnap !== 'object') return null;
    if (fullSnap._v === 2) return deepClone(fullSnap);

    const defStats = createDefaultChatStatCounters();
    const compactStats = {};
    for (const [k, defVal] of Object.entries(defStats)) {
        const curVal = Number(fullSnap.chatStatCounters?.[k] ?? defVal);
        if (curVal !== defVal) compactStats[k] = curVal;
    }

    const compactDossiers = {};
    for (const [roleName, dossier] of Object.entries(fullSnap.dossiers || {})) {
        if (!dossier || typeof dossier !== 'object') continue;
        const anat = (dossier.anatomyType === 'male' || dossier.anatomyType === 'futa') ? dossier.anatomyType : 'female';
        const base = createDefaultDossier(roleName, anat);
        const diff = {};
        if (anat !== 'female') diff.anatomyType = anat;

        // Diff hotzones sparsely: keep only entries with dev > 0, level > 0, or custom notes
        const hzDiff = {};
        for (const [hzId, hz] of Object.entries(dossier.hotzones || {})) {
            if (!hz || typeof hz !== 'object') continue;
            const defHz = base.hotzones?.[hzId];
            const entryDiff = {};
            const devNum = Number(hz.dev) || 0;
            const lvNum = Number(hz.level) || 0;
            if (devNum !== (defHz?.dev ?? 0)) entryDiff.dev = devNum;
            if (lvNum !== (defHz?.level ?? 0)) entryDiff.level = lvNum;
            if (hz.initialNote && hz.initialNote !== defHz?.initialNote) entryDiff.initialNote = hz.initialNote;
            if (hz.currentNote && hz.currentNote !== defHz?.currentNote) entryDiff.currentNote = hz.currentNote;
            if (Object.keys(entryDiff).length > 0) {
                hzDiff[hzId] = entryDiff;
            }
        }
        if (Object.keys(hzDiff).length > 0) diff.hotzones = hzDiff;

        for (const sec of DOSSIER_DIFF_SECTIONS) {
            const curSec = dossier[sec];
            const defSec = base[sec];
            if (!curSec || typeof curSec !== 'object' || !defSec) continue;
            const secDiff = {};
            for (const [k, v] of Object.entries(curSec)) {
                if (!isJsonEqual(v, defSec[k])) {
                    secDiff[k] = deepClone(v);
                }
            }
            if (Object.keys(secDiff).length > 0) {
                diff[sec] = secDiff;
            }
        }
        compactDossiers[roleName] = diff;
    }

    return {
        _v: 2,
        activeCharName: String(fullSnap.activeCharName || ''),
        chatStatCounters: compactStats,
        dossiers: compactDossiers,
    };
}

/**
 * Losslessly hydrate either a `_v: 2` sparse delta snapshot or a legacy v1 full snapshot back into runtime format.
 */
export function hydrateChatSnapshot(rawSnap) {
    if (!rawSnap || typeof rawSnap !== 'object') return null;
    if (rawSnap._v !== 2) {
        return {
            activeCharName: String(rawSnap.activeCharName || ''),
            dossiers: deepClone(rawSnap.dossiers || {}),
            chatStatCounters: { ...createDefaultChatStatCounters(), ...(deepClone(rawSnap.chatStatCounters || {})) },
        };
    }

    const hydratedDossiers = {};
    for (const [roleName, diff] of Object.entries(rawSnap.dossiers || {})) {
        if (!diff || typeof diff !== 'object') continue;
        const anat = (diff.anatomyType === 'male' || diff.anatomyType === 'futa') ? diff.anatomyType : 'female';
        const base = createDefaultDossier(roleName, anat);
        if (diff.hotzones && typeof diff.hotzones === 'object') {
            for (const [hzId, hzPatch] of Object.entries(diff.hotzones)) {
                if (!base.hotzones[hzId] || !hzPatch || typeof hzPatch !== 'object') continue;
                Object.assign(base.hotzones[hzId], deepClone(hzPatch));
            }
        }
        for (const sec of DOSSIER_DIFF_SECTIONS) {
            const secPatch = diff[sec];
            if (!secPatch || typeof secPatch !== 'object') continue;
            if (sec === 'evilWoman' && secPatch.fourOptions && typeof secPatch.fourOptions === 'object') {
                const { fourOptions, ...rest } = secPatch;
                Object.assign(base.evilWoman, deepClone(rest));
                base.evilWoman.fourOptions = { ...base.evilWoman.fourOptions, ...deepClone(fourOptions) };
            } else {
                Object.assign(base[sec], deepClone(secPatch));
            }
        }
        hydratedDossiers[roleName] = base;
    }

    return {
        activeCharName: String(rawSnap.activeCharName || ''),
        dossiers: hydratedDossiers,
        chatStatCounters: { ...createDefaultChatStatCounters(), ...(deepClone(rawSnap.chatStatCounters || {})) },
    };
}

function captureChatSnapshot() {
    const bucket = getChatDesireState();
    return deepClone({
        activeCharName: bucket.activeCharName,
        dossiers: bucket.dossiers,
        chatStatCounters: bucket.chatStatCounters,
    });
}

function applyChatSnapshot(snap) {
    const hydrated = hydrateChatSnapshot(snap);
    if (!hydrated) return false;
    const bucket = getChatDesireState();
    bucket.activeCharName = hydrated.activeCharName;
    bucket.dossiers = hydrated.dossiers;
    bucket.chatStatCounters = hydrated.chatStatCounters;
    const de = getDesireState();
    de.activeCharName = bucket.activeCharName;
    de.dossiers = bucket.dossiers;
    persistChatDesireState();
    return true;
}

function prepareFloorMutationBaseline(mesId, swipeId, { isFullFloorRun = false } = {}) {
    const idx = parseInt(mesId, 10);
    if (!Number.isFinite(idx)) return;
    const swKey = String(swipeId ?? 0);
    const chatKey = getCurrentDesireChatKey();
    const floorKey = `${chatKey}:${idx}`;
    const ctx = getSTContext();
    const msg = Array.isArray(ctx?.chat) ? ctx.chat[idx] : null;
    if (msg && (!msg.extra || typeof msg.extra !== 'object')) msg.extra = {};

    const existingBaseline = msg?.extra?.vdePreFloorBaseline || floorBaselineCache.get(floorKey) || null;
    if (!existingBaseline) {
        const snap = captureChatSnapshot();
        const compact = compactChatSnapshot(snap);
        floorBaselineCache.set(floorKey, compact);
        if (msg) {
            msg.extra.vdePreFloorBaseline = deepClone(compact);
            saveChatMessagesSafe();
        }
    } else {
        const prevAppliedSwipe = lastAppliedSwipeMap.get(floorKey);
        if (isFullFloorRun || (prevAppliedSwipe !== undefined && prevAppliedSwipe !== swKey)) {
            applyChatSnapshot(existingBaseline);
            countedStatSwipeMap.delete(`${floorKey}:${swKey}`);
        }
    }
}

function commitFloorSwipeSnapshot(mesId, swipeId) {
    const idx = parseInt(mesId, 10);
    if (!Number.isFinite(idx)) return;
    const swKey = String(swipeId ?? 0);
    const chatKey = getCurrentDesireChatKey();
    const floorKey = `${chatKey}:${idx}`;
    const snap = captureChatSnapshot();
    const compact = compactChatSnapshot(snap);
    floorSwipeCache.set(`${floorKey}:${swKey}`, compact);
    lastAppliedSwipeMap.set(floorKey, swKey);
    const ctx = getSTContext();
    const msg = Array.isArray(ctx?.chat) ? ctx.chat[idx] : null;
    if (msg) {
        if (!msg.extra || typeof msg.extra !== 'object') msg.extra = {};
        if (!msg.extra.vdeSwipeResult || typeof msg.extra.vdeSwipeResult !== 'object') {
            msg.extra.vdeSwipeResult = {};
        }
        msg.extra.vdeSwipeResult[swKey] = deepClone(compact);
        saveChatMessagesSafe();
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

export function createDefaultDossier(name = '当前出场角色', anatomyType = 'female') {
    const tpl = getAnatomyTemplate(anatomyType);
    const hotzones = {};
    for (const hz of tpl.zones) {
        const meta = getHotzoneDetailSpec(hz.id, tpl.id);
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
        name: stripExcl(name) || '当前出场角色',
        anatomyType: tpl.id,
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
        // Layer 1 Desire Engine Presets
        activeDesirePresetId: 'v9_default',
        savedDesirePresets: [],
        // v1.4.5 3,074-entry 1:1 Deterministic Non-Random Fetish Encyclopedia preferences
        fetishState: {
            enabled: true,
            volStates: {},
            uidStates: {},
        },
        _migratedChatIsolatedV145: true,
        // v1.4.0 Ultra-Fast Local Self-Scan Worldbook Engine & Stratified Sampling (0-API, <10ms)
        worldbookEngineMode: 'local_fast',  // 'local_fast' (default 0-lag) | 'native_worldbook'
        localDrawMode: '4c_inspire_3',      // '4c_inspire_3' (mutex=1, inspire=3-pick) | 'v9_stable_1' (all=1)
        localMaxTurnEntries: 14,            // 6..24 hard cap per turn
        localScanDepth: 2,                  // 1..6 recent chat turns to scan
        localEntryOverrides: {},            // uid -> { comment?, content?, key? } (0ms local edits)
        // Scope, Anchor, Option Pack Sync & Smart Linked Gates
        targetScope: 'all',          // 'all' | 'focused'
        focusedCharacter: '',
        promptAnchorMode: 'chat_tail', // 'chat_tail' | 'post_history'
        autoSyncSystemOptionPack: true,
        autoOpenedGatesBySuite: {},  // suiteId -> number[] of linkedGateUids auto-opened by that suite
        // Vanessa Paradox Simulation (High-Dimensional Worldview Override)
        paradoxSim: {
            enabled: false,
            mode: 'common_sense_override', // 'common_sense_override' | 'lucid_anomaly_cage'
            preSimFloorId: null,
            pendingDismissNotice: false,
        },
        // Cross-turn persistent Darkweb items / talismans (max 4, injected at @D2)
        persistentItems: [],
        // Flirt 6.4.3 resolved live content cache for direct @D2 injection
        _activeFlirt643ResolvedText: '',
        stageGate: '',     // Deprecated in v1.2.0 (kept empty for state compatibility)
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
            drawerTab: 'control',
            engineTab: 'control',
            engineLeft: { control: 'preset', style: 'prose', systems: 'systems' },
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
            darkwebCustomOpen: false,
            stealthBehindRevealed: false,
            controlAdvancedOpen: false,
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
            playSubMode: 'roleplay',
            fetishVol: 'ALL',
            fetishFilter: 'all',
            fetishQuery: '',
            fetishPage: 1,
            fetishExpandedUid: 0,
            qrSceneQuery: '',
            qrSceneBook: '',
            qrScenePage: 1,
            v7Page: 1,
            hypnoTarget: '',
            hypnoOrder: '',
            hypnoCommonSenseDraft: '',
            crestTarget: '',
            outfitQuery: '',
        },
    };
}

export function normalizeDesireEngineState(raw) {
    const def = createDefaultDesireEngineState();
    if (!raw || typeof raw !== 'object') return attachChatIsolatedAccessors(def);

    // Detect legacy v1.4.4 global chat-scoped fields for smooth one-time migration into first active chat bucket
    const hadLegacyChatFields = !raw._migratedChatIsolatedV145 && Boolean(
        raw.pinnedOuterOutfit ||
        (Array.isArray(raw.pinnedAccessories) && raw.pinnedAccessories.length > 0) ||
        (Array.isArray(raw.persistentItems) && raw.persistentItems.length > 0) ||
        raw.paradoxSim?.enabled ||
        raw.paradoxSim?.pendingDismissNotice ||
        (raw.microQueue && Object.values(raw.microQueue).some(Boolean))
    );
    if (hadLegacyChatFields) {
        pendingLegacyChatMigration = {
            pinnedOuterOutfit: raw.pinnedOuterOutfit || null,
            pinnedAccessories: Array.isArray(raw.pinnedAccessories) ? raw.pinnedAccessories.slice(0, 3) : [],
            persistentItems: Array.isArray(raw.persistentItems) ? raw.persistentItems.filter(Boolean).slice(0, 4) : [],
            paradoxSim: raw.paradoxSim && typeof raw.paradoxSim === 'object' ? { ...raw.paradoxSim } : null,
            microQueue: raw.microQueue && typeof raw.microQueue === 'object' ? { ...raw.microQueue } : null,
        };
    }

    const rawFetish = raw.fetishState && typeof raw.fetishState === 'object' ? raw.fetishState : {};
    const merged = {
        ...def,
        ...raw,
        engineMasterEnabled: raw.engineMasterEnabled !== false,
        dedicatedApi: { ...def.dedicatedApi, ...(raw.dedicatedApi || {}) },
        activeDesirePresetId: typeof raw.activeDesirePresetId === 'string' && raw.activeDesirePresetId.trim() ? raw.activeDesirePresetId.trim() : 'v9_default',
        savedDesirePresets: Array.isArray(raw.savedDesirePresets) ? raw.savedDesirePresets.slice(0, 24) : [],
        fetishState: {
            enabled: rawFetish.enabled !== false,
            volStates: rawFetish.volStates && typeof rawFetish.volStates === 'object' ? { ...rawFetish.volStates } : {},
            uidStates: rawFetish.uidStates && typeof rawFetish.uidStates === 'object' ? { ...rawFetish.uidStates } : {},
        },
        _migratedChatIsolatedV145: !hadLegacyChatFields,
        targetScope: raw.targetScope === 'focused' ? 'focused' : 'all',
        focusedCharacter: typeof raw.focusedCharacter === 'string' ? raw.focusedCharacter : '',
        promptAnchorMode: raw.promptAnchorMode === 'post_history' ? 'post_history' : 'chat_tail',
        autoSyncSystemOptionPack: raw.autoSyncSystemOptionPack !== false,
        autoOpenedGatesBySuite: raw.autoOpenedGatesBySuite && typeof raw.autoOpenedGatesBySuite === 'object' ? raw.autoOpenedGatesBySuite : {},
        _activeFlirt643ResolvedText: typeof raw._activeFlirt643ResolvedText === 'string' ? raw._activeFlirt643ResolvedText : '',
        uidStates: { ...(raw.uidStates && typeof raw.uidStates === 'object' ? raw.uidStates : def.uidStates) },
        enabledSystems: { ...def.enabledSystems, ...(raw.enabledSystems || {}) },
        flirt643State: { ...def.flirt643State, ...(raw.flirt643State || {}) },
        corruptionState: { ...def.corruptionState, ...(raw.corruptionState || {}) },
        contrastAxes: { ...def.contrastAxes, ...(raw.contrastAxes || {}) },
        roleGuardrails: { ...(raw.roleGuardrails || {}) },
        customRoles: Array.isArray(raw.customRoles) ? raw.customRoles.filter(Boolean) : [],
        proseSelectionOrder: Array.isArray(raw.proseSelectionOrder) ? raw.proseSelectionOrder.map(Number).filter(Number.isFinite) : [],
        tempoState: { ...def.tempoState, ...(raw.tempoState || {}) },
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

    // Strip own data copies of chat-isolated keys before attaching live chatMetadata getters/setters
    for (const ck of [
        'activeCharName', 'dossiers', 'pinnedOuterOutfit', 'pinnedAccessories',
        'persistentItems', 'paradoxSim', 'microQueue', 'pinnedFetishes',
        'chatHypnoState', 'chatCrestState',
    ]) {
        delete merged[ck];
    }
    attachChatIsolatedAccessors(merged);

    if (!DESIRE_API_MODE_META[merged.apiMode]) merged.apiMode = 'none';
    if (!['local_fast', 'native_worldbook'].includes(merged.worldbookEngineMode)) {
        merged.worldbookEngineMode = 'local_fast';
    }
    if (!['4c_inspire_3', 'v9_stable_1'].includes(merged.localDrawMode)) {
        merged.localDrawMode = '4c_inspire_3';
    }
    merged.localMaxTurnEntries = Math.max(4, Math.min(24, parseInt(merged.localMaxTurnEntries, 10) || 14));
    merged.localScanDepth = Math.max(1, Math.min(8, parseInt(merged.localScanDepth, 10) || 2));
    if (!merged.localEntryOverrides || typeof merged.localEntryOverrides !== 'object') {
        merged.localEntryOverrides = {};
    }
    merged.stageGate = '';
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
    if (!['roleplay', 'positions'].includes(merged.uiState.playSubMode)) merged.uiState.playSubMode = 'roleplay';

    // One-time v1.4.2 lossless migration: lock non-BG/red-lock pools, clear legacy 9400 brake lock & ghost dismiss notice
    if (!merged._migratedV142CleanPools) {
        const cleanPoolUids = [9400, 4908, 4909, 4916, 4917, 4941, 4942, 4943, 4944, 4945, 4946, 4947, 4948, 4951, 4960];
        const protectedLinkedGates = new Set();
        for (const [sysId, isOn] of Object.entries(merged.enabledSystems || {})) {
            if (!isOn) continue;
            const suite = SYSTEM_SUITES_14[sysId];
            if (!suite) continue;
            if ((suite.redLock || suite.tabCategory === 'simulation') && Array.isArray(suite.linkedGateUids)) {
                for (const g of suite.linkedGateUids) protectedLinkedGates.add(Number(g));
            }
        }
        for (const u of cleanPoolUids) {
            if (protectedLinkedGates.has(u)) continue;
            merged.uidStates[String(u)] = false;
        }
        const hasActiveSim = Object.values(SYSTEM_SUITES_14).some(
            s => s.tabCategory === 'simulation' && Boolean(merged.enabledSystems?.[s.id])
        ) || (SYSTEM_SUITES_14.B5_worldviews_802c?.allUids || []).some(
            u => Boolean(merged.uidStates?.[String(u)])
        );
        if (!merged.paradoxSim.enabled && !hasActiveSim) {
            merged.paradoxSim.pendingDismissNotice = false;
        }
        merged._migratedV142CleanPools = true;
    }

    return merged;
}

export function getDesireState() {
    if (!userState.desireEngine || typeof userState.desireEngine !== 'object') {
        userState.desireEngine = attachChatIsolatedAccessors(createDefaultDesireEngineState());
    } else {
        const desc = Object.getOwnPropertyDescriptor(userState.desireEngine, 'pinnedFetishes');
        if (!desc || typeof desc.get !== 'function') {
            attachChatIsolatedAccessors(userState.desireEngine);
        }
    }
    return userState.desireEngine;
}

export function getActiveCharacterName() {
    const bucket = getChatDesireState();
    const de = getDesireState();
    purgeGenericDossierKeys(bucket, de);

    if (bucket.activeCharName && bucket.activeCharName.trim() && !isGenericWorldCardName(bucket.activeCharName)) {
        return bucket.activeCharName.trim();
    }
    if (de.focusedCharacter && de.focusedCharacter.trim() && !isGenericWorldCardName(de.focusedCharacter)) {
        return de.focusedCharacter.trim();
    }
    const ctx = getSTContext();
    const cardName = stripExcl(ctx?.characters?.[ctx?.characterId]?.name || ctx?.name2 || '');
    if (cardName && !isGenericWorldCardName(cardName)) {
        return cardName;
    }
    // Generic world/simulator/emoji-ensemble card detected: inspect recent AI floors for real speakers, FastChannel spans roles, or [[Role:: tags
    const protagonistName = stripExcl(ctx?.name1 || '');
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    for (let i = chat.length - 1; i >= Math.max(0, chat.length - 12); i--) {
        const m = chat[i];
        if (!m || m.is_user || m.is_system) continue;
        const nm = stripExcl(m.name || '');
        if (nm && !isGenericWorldCardName(nm)) return nm;
        const extracted = extractRealSpeakerFromFloor(m, protagonistName);
        if (extracted) return extracted;
    }
    const existingKeys = Object.keys(bucket.dossiers || {}).filter(k => k && k !== '当前出场角色' && !isGenericWorldCardName(k));
    if (existingKeys.length > 0) return existingKeys[0];
    return '当前出场角色';
}

export function ensureCharacterDossier(charName = '') {
    const de = getDesireState();
    const bucket = getChatDesireState();
    purgeGenericDossierKeys(bucket, de);
    const rawKey = stripExcl(charName);
    const key = (rawKey && !isGenericWorldCardName(rawKey)) ? rawKey : getActiveCharacterName();

    if (!bucket.dossiers[key]) {
        bucket.dossiers[key] = createDefaultDossier(key, 'female');
    } else {
        const cur = bucket.dossiers[key];
        const anat = (cur.anatomyType === 'male' || cur.anatomyType === 'futa') ? cur.anatomyType : 'female';
        cur.anatomyType = anat;
        const base = createDefaultDossier(key, anat);
        const tpl = getAnatomyTemplate(anat);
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
        for (const hz of tpl.zones) {
            const defHz = base.hotzones[hz.id];
            const rawHz = cur.hotzones?.[hz.id] || {};
            const hasDev = typeof rawHz.dev === 'number' && Number.isFinite(rawHz.dev);
            const fallbackLv = Math.max(0, Math.min(5, Math.round(Number(rawHz.level) || 0)));
            const devVal = hasDev ? Math.max(0, Math.min(100, Math.round(rawHz.dev))) : levelToDefaultDev[fallbackLv];
            const info = getHotzoneStageInfo(devVal);
            const meta = getHotzoneDetailSpec(hz.id, anat);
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
    de.dossiers = bucket.dossiers;
    return bucket.dossiers[key];
}

export function doesCharacterSupportPregnancy(charName = '') {
    const dossier = ensureCharacterDossier(charName);
    return getAnatomyTemplate(dossier.anatomyType).supportsPregnancy;
}

export function setCharacterAnatomyType(charName, anatomyType) {
    const valid = (anatomyType === 'male' || anatomyType === 'futa') ? anatomyType : 'female';
    const dossier = ensureCharacterDossier(charName);
    const prev = dossier.anatomyType || 'female';
    dossier.anatomyType = valid;
    const tpl = getAnatomyTemplate(valid);
    for (const hz of tpl.zones) {
        const rec = dossier.hotzones?.[hz.id];
        if (!rec) continue;
        rec.label = hz.label;
        if (prev !== valid) {
            const meta = getHotzoneDetailSpec(hz.id, valid);
            if (meta) {
                rec.initialNote = meta.baseline;
                rec.currentNote = meta.reactions?.[rec.level || 0] || meta.reactions?.[0] || rec.currentNote;
            }
        }
    }
    if (!tpl.supportsPregnancy && dossier.cycle) {
        dossier.cycle.pregnant = false;
        dossier.cycle.pregnantWeeks = 0;
    }
    persistChatDesireState();
    syncPromptsSafely();
    DesireEngine.emitChange('anatomy');
    return dossier;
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
    const stats = getChatStatCounters();
    stats.sexCount = (Number(stats.sexCount) || 0) + 1;
    if (dossier.cycle.protection === 'none') {
        dossier.purity.creampieCount = (Number(dossier.purity.creampieCount) || 0) + 1;
        stats.creampieCount = (Number(stats.creampieCount) || 0) + 1;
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
    persistChatDesireState();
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
    lastActivatedWorldInfo: [],
    lastPromptTelemetry: null,

    onChange(fn) {
        if (typeof fn === 'function') this.changeListeners.add(fn);
        return () => this.changeListeners.delete(fn);
    },

    emitChange(reason = 'state') {
        if (!syncingPromptsInEmit && reason !== 'telemetry') {
            syncingPromptsInEmit = true;
            try {
                syncPromptsSafely();
            } finally {
                syncingPromptsInEmit = false;
            }
        }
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
            const isLocalFast = de.worldbookEngineMode !== 'native_worldbook';

            if (isLocalFast) {
                // v1.4.5 Ultra-Fast Local Engine: load deduplicated index + content store + 3,074 fetish encyclopedia
                await ensureLocalScannerFullyReady().catch(() => null);
                ensureFetishEncyclopediaLoaded().catch(() => null);
                // Cleanly uncheck the 70MB native built-in worldbook from Luker/ST global selection so ST never lags scanning it
                await unmountBuiltinGlobalWorldbookOnly().catch(() => {});
            } else {
                ensureFetishEncyclopediaLoaded().catch(() => null);
                const prov = await ensureBuiltinWorldbookProvisioned({ force: false }).catch(() => ({ ok: false, offlineBuiltin: true }));
                if (prov?.offlineBuiltin) {
                    await detectAndBindDesireWorldbook({ forceRefresh: false }).catch(() => {});
                }
                const st = getDesireWorldbookStatus();
                if (st.linked) {
                    await syncBuiltinWorldbookGlobalActivation(de.engineMasterEnabled !== false).catch(() => {});
                    await pullEnabledStatesFromWorldbook(st.bookName).catch(() => {});
                }
            }
            // Auto-calibrate host World Info recursive scan when engine is enabled so L1/L2 -> L3 routing (and Sigea books) never silently fails
            if (de.engineMasterEnabled !== false) {
                try {
                    const wiDiag = inspectHostWorldInfoEngine();
                    if (wiDiag.needsCalibration) {
                        calibrateHostWorldInfoEngine();
                    }
                } catch { /* ignore */ }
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
            if (de.enabledSystems?.C2_flirt_643_router) {
                await this.refreshActiveFlirt643Content().catch(() => {});
            }
            if (typeof window !== 'undefined') {
                window.__VANESSA_DESIRE_ENGINE_WB_READY__ = true;
            }
            syncPromptsSafely();
            this.emitChange('init_ready');
        })();
        this._initPromise = run;
        return run;
    },

    async setWorldbookEngineMode(mode) {
        const de = getDesireState();
        const next = mode === 'native_worldbook' ? 'native_worldbook' : 'local_fast';
        de.worldbookEngineMode = next;
        saveState();
        if (next === 'local_fast') {
            await ensureFastIndexLoaded().catch(() => null);
            await ensureContentStoreLoaded().catch(() => null);
            await unmountBuiltinGlobalWorldbookOnly().catch(() => {});
        } else {
            await ensureBuiltinWorldbookProvisioned({ force: false }).catch(() => {});
            const st = getDesireWorldbookStatus();
            if (st.linked) {
                await syncBuiltinWorldbookGlobalActivation(de.engineMasterEnabled !== false).catch(() => {});
            }
        }
        syncPromptsSafely();
        this.emitChange('engine_mode');
        return next;
    },

    setLocalDrawMode(mode) {
        const de = getDesireState();
        de.localDrawMode = mode === 'v9_stable_1' ? 'v9_stable_1' : '4c_inspire_3';
        // Adjust sensible default entry cap when switching draw modes
        if (de.localDrawMode === 'v9_stable_1' && de.localMaxTurnEntries === 14) {
            de.localMaxTurnEntries = 10;
        } else if (de.localDrawMode === '4c_inspire_3' && de.localMaxTurnEntries === 10) {
            de.localMaxTurnEntries = 14;
        }
        saveState();
        this.emitChange('draw_mode');
        return de.localDrawMode;
    },

    setLocalMaxTurnEntries(n) {
        const de = getDesireState();
        de.localMaxTurnEntries = Math.max(4, Math.min(24, parseInt(n, 10) || 14));
        saveState();
        this.emitChange('max_turn_entries');
        return de.localMaxTurnEntries;
    },

    setLocalScanDepth(n) {
        const de = getDesireState();
        de.localScanDepth = Math.max(1, Math.min(8, parseInt(n, 10) || 2));
        saveState();
        this.emitChange('scan_depth');
        return de.localScanDepth;
    },

    isAiProactiveEnabled() {
        const de = getDesireState();
        return Boolean(de.uidStates?.['9397']);
    },

    toggleAiProactive(enabled, { immediateSync = false } = {}) {
        const de = getDesireState();
        const want = Boolean(enabled);
        de.uidStates['9397'] = want;
        const patch = { '9397': want };
        if (want && de.uidStates['9407']) {
            // Avoid direct contradiction with AI Reserved lock (9407)
            de.uidStates['9407'] = false;
            patch['9407'] = false;
        }
        markUserUidMutation();
        saveState();
        batchSetUidsEnabled(patch, { immediate: immediateSync });
        syncPromptsSafely();
        this.emitChange('ai_proactive');
        return want;
    },

    getLocalScanReport() {
        return getLastLocalScanReport();
    },

    getFastIndexStats() {
        return getFastIndexSummaryStats();
    },

    async exportCleanedWorldbook() {
        const de = getDesireState();
        return exportCleanedWorldbookObject({
            uidStates: de.uidStates || {},
            localOverrides: de.localEntryOverrides || {},
        });
    },

    setEngineMasterEnabled(enabled) {
        const de = getDesireState();
        de.engineMasterEnabled = Boolean(enabled);
        if (!de.engineMasterEnabled) {
            syncBuiltinWorldbookGlobalActivation(false).catch?.(() => {});
            unmountBuiltinGlobalWorldbookOnly().catch(() => {});
        } else if (de.worldbookEngineMode === 'native_worldbook') {
            syncBuiltinWorldbookGlobalActivation(true).catch?.(() => {});
        } else {
            unmountBuiltinGlobalWorldbookOnly().catch(() => {});
        }
        if (de.engineMasterEnabled) {
            try {
                const wiDiag = inspectHostWorldInfoEngine();
                if (wiDiag.needsCalibration) {
                    calibrateHostWorldInfoEngine();
                }
            } catch { /* ignore */ }
        }
        saveState();
        syncPromptsSafely();
        this.emitChange('master_toggle');
        return de.engineMasterEnabled;
    },

    // ==================== 3,074 Fetish Encyclopedia Controls & Per-Chat Pinned Fetishes ====================

    getFetishState() {
        const de = getDesireState();
        if (!de.fetishState || typeof de.fetishState !== 'object') {
            de.fetishState = { enabled: true, volStates: {}, uidStates: {} };
        }
        if (!de.fetishState.volStates || typeof de.fetishState.volStates !== 'object') de.fetishState.volStates = {};
        if (!de.fetishState.uidStates || typeof de.fetishState.uidStates !== 'object') de.fetishState.uidStates = {};
        return de.fetishState;
    },

    setFetishEnabled(enabled) {
        const fs = this.getFetishState();
        fs.enabled = Boolean(enabled);
        saveState();
        syncPromptsSafely();
        this.emitChange('fetish');
        return fs.enabled;
    },

    setFetishVolState(volCode, enabled) {
        const code = String(volCode || '').trim().toUpperCase();
        if (!code) return false;
        const fs = this.getFetishState();
        fs.volStates[code] = Boolean(enabled);
        saveState();
        syncPromptsSafely();
        this.emitChange('fetish');
        return fs.volStates[code];
    },

    setFetishUidState(uid, enabled) {
        const u = Number(uid);
        if (!Number.isFinite(u)) return false;
        const fs = this.getFetishState();
        fs.uidStates[String(u)] = Boolean(enabled);
        saveState();
        syncPromptsSafely();
        this.emitChange('fetish');
        return fs.uidStates[String(u)];
    },

    applyFetishPreset(mode = 'default22') {
        const fs = this.getFetishState();
        const vols = getFetishVolumes();
        if (mode === 'off') {
            fs.enabled = false;
            fs.volStates = {};
            fs.uidStates = {};
        } else if (mode === 'all26') {
            fs.enabled = true;
            fs.uidStates = {};
            const nextVols = { NON_BG: true };
            for (const v of vols) nextVols[v.code] = true;
            for (const code of ['O', 'W', 'X', 'Z']) nextVols[code] = true;
            fs.volStates = nextVols;
        } else {
            // default22: 22 regular BG volumes ON, O/W/X/Z protected volumes OFF
            fs.enabled = true;
            fs.volStates = {};
            fs.uidStates = {};
        }
        saveState();
        syncPromptsSafely();
        this.emitChange('fetish');
        return getFetishSummaryStats(getDesireState());
    },

    getPinnedFetishes() {
        const bucket = getChatDesireState();
        return Array.isArray(bucket.pinnedFetishes) ? bucket.pinnedFetishes : [];
    },

    pinFetish({ uid, title = '', vol = '' } = {}) {
        const u = Number(uid);
        if (!Number.isFinite(u)) return { ok: false, error: '无效性癖 UID' };
        const bucket = getChatDesireState();
        const list = Array.isArray(bucket.pinnedFetishes) ? [...bucket.pinnedFetishes] : [];
        const existingIdx = list.findIndex(x => Number(x?.uid) === u);
        const rec = { uid: u, title: stripExcl(title || `#${u}`), vol: String(vol || '') };
        if (existingIdx >= 0) {
            list[existingIdx] = rec;
        } else {
            list.push(rec);
        }
        bucket.pinnedFetishes = list;
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('fetish_pin');
        return { ok: true, count: list.length, item: rec };
    },

    unpinFetish(uid) {
        const u = Number(uid);
        const bucket = getChatDesireState();
        const before = (bucket.pinnedFetishes || []).length;
        bucket.pinnedFetishes = (bucket.pinnedFetishes || []).filter(x => Number(x?.uid) !== u);
        if (bucket.pinnedFetishes.length !== before) {
            persistChatDesireState();
            syncPromptsSafely();
            this.emitChange('fetish_pin');
            return true;
        }
        return false;
    },

    async exportCleanedFetishWorldbook() {
        await ensureFetishEncyclopediaLoaded().catch(() => null);
        return exportFetishWorldbookObject(getDesireState(), this.getPinnedFetishes());
    },

    // ==================== Per-Chat Hypnotism V2 & Lewd Crest V2 State ====================

    getChatHypnoState() {
        return getChatDesireState().chatHypnoState;
    },

    setHypnoTarget(target) {
        const st = getChatDesireState().chatHypnoState;
        st.target = stripExcl(target || '');
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return st;
    },

    addCommonSenseRule(ruleText) {
        const clean = stripExcl(ruleText || '');
        if (!clean) return { ok: false, error: '常识篡改内容不能为空' };
        const st = getChatDesireState().chatHypnoState;
        if (!Array.isArray(st.commonSenseRules)) st.commonSenseRules = [];
        if (!st.commonSenseRules.includes(clean)) {
            st.commonSenseRules.push(clean);
            if (st.commonSenseRules.length > 8) st.commonSenseRules = st.commonSenseRules.slice(-8);
        }
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return { ok: true, rules: [...st.commonSenseRules] };
    },

    removeCommonSenseRule(idxOrRule) {
        const st = getChatDesireState().chatHypnoState;
        if (!Array.isArray(st.commonSenseRules)) return false;
        const before = st.commonSenseRules.length;
        if (typeof idxOrRule === 'number') {
            st.commonSenseRules.splice(idxOrRule, 1);
        } else {
            st.commonSenseRules = st.commonSenseRules.filter(r => r !== idxOrRule);
        }
        if (st.commonSenseRules.length !== before) {
            persistChatDesireState();
            syncPromptsSafely();
            this.emitChange('hypno_crest');
            return true;
        }
        return false;
    },

    toggleConstrainedMode(forceVal = undefined) {
        const st = getChatDesireState().chatHypnoState;
        const next = forceVal !== undefined ? Boolean(forceVal) : !Boolean(st.constrainedMode);
        st.constrainedMode = next;
        if (next) {
            st.dollMode = false;
            st.pendingDollOffAmnesia = false;
        }
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return { enabled: next, state: { ...st } };
    },

    toggleDollMode(forceVal = undefined) {
        const st = getChatDesireState().chatHypnoState;
        const prev = Boolean(st.dollMode);
        const next = forceVal !== undefined ? Boolean(forceVal) : !prev;
        st.dollMode = next;
        let amnesiaPrompt = '';
        if (next) {
            st.constrainedMode = false;
            st.pendingDollOffAmnesia = false;
        } else if (prev && !next) {
            st.pendingDollOffAmnesia = true;
            const tpl = VDE_FULL_QUICK_REPLIES?.hypnoCrest?.hypnotism?.persistentPrompts?.dollOffAmnesia || '';
            const target = st.target || getActiveCharacterName() || '{{char}}';
            const uName = getSTContext()?.name1 || '{{user}}';
            amnesiaPrompt = tpl.replace(/\{\{target\}\}/g, target).replace(/\{\{user\}\}/g, uName);
        }
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return { enabled: next, amnesiaPrompt, state: { ...st } };
    },

    resetHypnoState() {
        const b = getChatDesireState();
        b.chatHypnoState = createDefaultChatHypnoState();
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return b.chatHypnoState;
    },

    getChatCrestState() {
        return getChatDesireState().chatCrestState;
    },

    imprintLewdCrest(targetName = '') {
        const b = getChatDesireState();
        const target = stripExcl(targetName || b.chatCrestState?.target || getActiveCharacterName() || '');
        b.chatCrestState = { active: true, target, pleasure: 0 };
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return { ...b.chatCrestState };
    },

    adjustLewdCrestPleasure(delta = 15) {
        const st = getChatDesireState().chatCrestState;
        if (!st.active) st.active = true;
        st.pleasure = Math.max(0, Math.min(120, Math.round((Number(st.pleasure) || 0) + Number(delta || 0))));
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return { ...st };
    },

    detonateLewdCrest() {
        const b = getChatDesireState();
        const st = b.chatCrestState;
        const pleasure = Math.max(0, Math.round(Number(st.pleasure) || 0));
        const target = stripExcl(st.target || getActiveCharacterName() || '{{char}}');
        const uName = getSTContext()?.name1 || '{{user}}';
        const tiers = Array.isArray(VDE_FULL_QUICK_REPLIES?.hypnoCrest?.lewdCrest?.detonateTiers)
            ? VDE_FULL_QUICK_REPLIES.hypnoCrest.lewdCrest.detonateTiers
            : [];
        const matched = tiers.find(t => pleasure >= Number(t.min ?? 0) && pleasure <= Number(t.max ?? 99999))
            || tiers[tiers.length - 1]
            || { label: '引爆', prompt: '{{user}}引爆了{{target}}身上的快感淫纹。' };
        const prompt = String(matched.prompt || '')
            .replace(/\{\{target\}\}/g, target)
            .replace(/\{\{user\}\}/g, uName)
            .replace(/\{\{pleasure\}\}/g, String(pleasure));
        b.chatCrestState = createDefaultChatCrestState();
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return { ok: true, pleasure, tier: matched, prompt };
    },

    resetLewdCrest() {
        const b = getChatDesireState();
        b.chatCrestState = createDefaultChatCrestState();
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('hypno_crest');
        return b.chatCrestState;
    },

    detectActiveConflicts() {
        const de = getDesireState();
        const es = de.enabledSystems || {};
        const alerts = [];
        const seenPairs = new Set();

        for (const [sysId, suite] of Object.entries(SYSTEM_SUITES_14)) {
            if (!es[sysId] || !Array.isArray(suite.mutexWithSuites)) continue;
            for (const otherId of suite.mutexWithSuites) {
                if (!es[otherId]) continue;
                const pairKey = [sysId, otherId].sort().join('|');
                if (seenPairs.has(pairKey)) continue;
                seenPairs.add(pairKey);
                const otherSuite = SYSTEM_SUITES_14[otherId];
                alerts.push({
                    level: 'warn',
                    text: `当前同时开启了「${suite.title}」与「${otherSuite?.title || otherId}」，两套系统存在主视角或核心机制互斥，建议按本局定位保留其一。`,
                });
            }
        }
        if (es.B8_horny_ghost_1130 && Boolean(de.uidStates?.['9407'])) {
            alerts.push({
                level: 'warn',
                text: '全员高欲服务社会模拟与「AI 矜持慢热」存在方向冲突，建议调整其中一项。',
            });
        }
        const heavyCount = HEAVY_STATUS_OR_FOLD_SUITES.filter(id => Boolean(es[id])).length;
        if (heavyCount >= 4) {
            alerts.push({
                level: 'info',
                text: `当前同时开启了 ${heavyCount} 套重型状态栏或幕后折叠块系统，可能增加上下文与输出压力，建议按场景收束至 2 至 3 套。`,
            });
        }

        // Paradox Simulation lucid_anomaly_cage vs zero-shame internalized worldview conflict guidance
        const b5AllUids = SYSTEM_SUITES_14.B5_worldviews_802c?.allUids || [];
        const activeB5Count = b5AllUids.filter(u => Boolean(de.uidStates?.[String(u)])).length;
        const activeOtherSimCount = Object.values(SYSTEM_SUITES_14)
            .filter(s => s.tabCategory === 'simulation' && s.id !== 'B5_worldviews_802c' && Boolean(es[s.id]))
            .length;
        const simActive = Boolean(de.paradoxSim?.enabled) || activeOtherSimCount > 0 || activeB5Count > 0;
        const shameFreeSuites = ['B1_sex_currency', 'B2_public_erotic_law', 'B8_horny_ghost_1130', 'B6_bnwo_world'];
        const shameFreeUids = [15268, 15272];
        const hasShameFreeWorld = shameFreeSuites.some(id => Boolean(es[id])) || shameFreeUids.some(u => Boolean(de.uidStates?.[String(u)]));
        if (simActive && de.paradoxSim?.mode === 'lucid_anomaly_cage' && hasShameFreeWorld) {
            alerts.push({
                level: 'warn',
                text: '当前处于「清醒规则囚笼态」，社会与生理法则仍会即刻生效，但主角或女主将保留原有羞耻心抗拒；若希望全员天经地义零羞耻顺从，建议切至「无缝常识覆写态」。',
            });
        }

        const totalActiveWorldviews = activeB5Count + activeOtherSimCount;
        if (totalActiveWorldviews >= 3) {
            alerts.push({
                level: 'info',
                text: `当前同时开启了 ${totalActiveWorldviews} 套独立架空世界观，后置权威块已自动扩容完整注入，但过多异构社会制度并行可能分散叙事焦点，建议按场景收敛至 1 至 2 套。`,
            });
        }

        return alerts;
    },

    hasActiveBehindFoldSystem() {
        const de = getDesireState();
        const es = de.enabledSystems || {};
        return Object.values(SYSTEM_SUITES_14).some(s => Boolean(s.hasBehindFold && es[s.id]));
    },

    onChatChanged() {
        getChatDesireState();
        this.emitChange('chat_changed');
    },

    restoreFloorSwipeState(mesId, targetSwipeId = null) {
        const idx = parseInt(mesId, 10);
        if (!Number.isFinite(idx)) return false;
        const chatKey = getCurrentDesireChatKey();
        const floorKey = `${chatKey}:${idx}`;
        const ctx = getSTContext();
        const msg = Array.isArray(ctx?.chat) ? ctx.chat[idx] : null;
        const sw = String(targetSwipeId !== null && targetSwipeId !== undefined ? targetSwipeId : (msg?.swipe_id ?? 0));

        const swipeSnap = msg?.extra?.vdeSwipeResult?.[sw] || floorSwipeCache.get(`${floorKey}:${sw}`) || null;
        if (swipeSnap) {
            applyChatSnapshot(swipeSnap);
            lastAppliedSwipeMap.set(floorKey, sw);
            syncPromptsSafely();
            this.emitChange('swipe_restore');
            return true;
        }
        const baseSnap = msg?.extra?.vdePreFloorBaseline || floorBaselineCache.get(floorKey) || null;
        if (baseSnap) {
            applyChatSnapshot(baseSnap);
            lastAppliedSwipeMap.delete(floorKey);
            syncPromptsSafely();
            this.emitChange('swipe_restore');
            return true;
        }
        return false;
    },

    handleFloorDeleted(mesId, deletedMsgSnapshot = null) {
        const idx = parseInt(mesId, 10);
        if (!Number.isFinite(idx)) return false;
        const chatKey = getCurrentDesireChatKey();
        const floorKey = `${chatKey}:${idx}`;
        const ctx = getSTContext();
        const msg = deletedMsgSnapshot || (Array.isArray(ctx?.chat) ? ctx.chat[idx] : null);
        const baseSnap = msg?.extra?.vdePreFloorBaseline || floorBaselineCache.get(floorKey) || null;

        // Clean cached snapshots for this and subsequent floor indices
        for (const k of [...floorBaselineCache.keys()]) {
            if (!k.startsWith(`${chatKey}:`)) continue;
            const n = parseInt(k.slice(chatKey.length + 1), 10);
            if (Number.isFinite(n) && n >= idx) floorBaselineCache.delete(k);
        }
        for (const k of [...floorSwipeCache.keys()]) {
            if (!k.startsWith(`${chatKey}:`)) continue;
            const n = parseInt(k.slice(chatKey.length + 1).split(':')[0], 10);
            if (Number.isFinite(n) && n >= idx) floorSwipeCache.delete(k);
        }
        for (const k of [...lastAppliedSwipeMap.keys()]) {
            if (!k.startsWith(`${chatKey}:`)) continue;
            const n = parseInt(k.slice(chatKey.length + 1), 10);
            if (Number.isFinite(n) && n >= idx) lastAppliedSwipeMap.delete(k);
        }
        for (const k of [...countedStatSwipeMap.keys()]) {
            if (!k.startsWith(`${chatKey}:`)) continue;
            const n = parseInt(k.slice(chatKey.length + 1).split(':')[0], 10);
            if (Number.isFinite(n) && n >= idx) countedStatSwipeMap.delete(k);
        }

        if (baseSnap) {
            applyChatSnapshot(baseSnap);
            syncPromptsSafely();
            this.emitChange('floor_deleted');
            return true;
        }
        return false;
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
        if (!clean || isGenericWorldCardName(clean)) return getActiveCharacterName();
        const de = getDesireState();
        const bucket = getChatDesireState();
        bucket.activeCharName = clean;
        de.activeCharName = clean;
        ensureCharacterDossier(clean);
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('active_char');
        return clean;
    },

    addDossierCharacter(charName) {
        const clean = stripExcl(charName);
        if (!clean) return null;
        const de = getDesireState();
        const bucket = getChatDesireState();
        if (!de.customRoles.includes(clean)) de.customRoles.push(clean);
        bucket.activeCharName = clean;
        de.activeCharName = clean;
        const dossier = ensureCharacterDossier(clean);
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('dossier_char');
        return dossier;
    },

    getDossierCharacterList() {
        const bucket = getChatDesireState();
        const names = new Set();
        const active = getActiveCharacterName();
        if (active && !isGenericWorldCardName(active)) names.add(active);
        for (const nm of this.scanPresentRoles()) {
            if (nm && !isGenericWorldCardName(nm)) names.add(nm);
        }
        for (const k of Object.keys(bucket.dossiers || {})) {
            if (k && k.trim() && !isGenericWorldCardName(k)) names.add(k.trim());
        }
        if (names.size === 0) names.add('当前出场角色');
        return [...names];
    },

    updateHotzoneDev(charName, hzId, delta = 15, { reset = false } = {}) {
        const dossier = ensureCharacterDossier(charName);
        const hz = dossier.hotzones?.[hzId];
        if (!hz) return null;
        const nextDev = reset ? 0 : Math.max(0, Math.min(100, Math.round((Number(hz.dev) || 0) + Number(delta || 0))));
        const info = getHotzoneStageInfo(nextDev);
        const meta = getHotzoneDetailSpec(hzId, dossier.anatomyType || 'female');
        hz.dev = info.dev;
        hz.level = info.level;
        hz.currentNote = meta?.reactions?.[info.level] || hz.currentNote;
        if (!reset && Number(delta) > 0) {
            bumpChatStatCounter('tuneScore', Math.round(Number(delta) / 3) || 1);
        } else {
            persistChatDesireState();
        }
        syncPromptsSafely();
        this.emitChange('hotzone');
        return { ...hz, stageName: info.stageName };
    },

    getHotzoneTeaseText(charName, hzId) {
        const dossier = ensureCharacterDossier(charName);
        const cleanName = stripExcl(charName) || dossier.name || getActiveCharacterName();
        const anat = dossier.anatomyType || 'female';
        const meta = getHotzoneDetailSpec(hzId, anat);
        if (meta?.tease) {
            return meta.tease.replace(/\{name\}/g, cleanName);
        }
        const tpl = getAnatomyTemplate(anat);
        const hzMeta = tpl.zones.find(x => x.id === hzId);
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
        const autoOpenedGates = [];
        const autoRestoredGates = [];

        // Smart "Framework x Knowledge" linkedGateUids auto-open & safe auto-restore
        if (!de.autoOpenedGatesBySuite || typeof de.autoOpenedGatesBySuite !== 'object') {
            de.autoOpenedGatesBySuite = {};
        }
        const linkedGates = Array.isArray(suite.linkedGateUids) ? suite.linkedGateUids.map(Number).filter(Number.isFinite) : [];
        if (next && linkedGates.length > 0) {
            const newlyOpened = [];
            for (const gUid of linkedGates) {
                if (!de.uidStates[String(gUid)]) {
                    updates[String(gUid)] = true;
                    newlyOpened.push(gUid);
                    autoOpenedGates.push(gUid);
                }
            }
            if (newlyOpened.length > 0) {
                de.autoOpenedGatesBySuite[sysId] = newlyOpened;
            } else {
                delete de.autoOpenedGatesBySuite[sysId];
            }
        } else if (!next) {
            const prevAuto = Array.isArray(de.autoOpenedGatesBySuite[sysId]) ? de.autoOpenedGatesBySuite[sysId] : [];
            for (const gUid of prevAuto) {
                // Only close if NO other enabled suite still depends on gUid; otherwise transfer ownership so it closes cleanly when the last dependent suite closes
                const dependentOwner = Object.entries(de.enabledSystems).find(([otherId, isOn]) => {
                    if (!isOn || otherId === sysId) return false;
                    const otherGates = SYSTEM_SUITES_14[otherId]?.linkedGateUids;
                    return Array.isArray(otherGates) && otherGates.map(Number).includes(Number(gUid));
                });
                if (!dependentOwner) {
                    updates[String(gUid)] = false;
                    autoRestoredGates.push(gUid);
                } else {
                    const [otherId] = dependentOwner;
                    const curList = Array.isArray(de.autoOpenedGatesBySuite[otherId]) ? de.autoOpenedGatesBySuite[otherId] : [];
                    if (!curList.includes(Number(gUid))) {
                        de.autoOpenedGatesBySuite[otherId] = [...curList, Number(gUid)];
                    }
                }
            }
            delete de.autoOpenedGatesBySuite[sysId];
        }

        for (const [k, v] of Object.entries(updates)) {
            de.uidStates[k] = v;
        }
        if (Object.keys(updates).length > 0) markUserUidMutation();

        // Optional linkedOptionPackId auto-sync (e.g. A1 -> vde_evil_woman_4color, A2 -> vde_stealth_cuckold_probe, A4 -> vde_ntl_hunter_pack)
        let appliedOptionPackId = '';
        if (next && suite.linkedOptionPackId && de.autoSyncSystemOptionPack !== false && typeof optionPackApplier === 'function') {
            const packRes = optionPackApplier(suite.linkedOptionPackId);
            if (packRes?.ok) appliedOptionPackId = suite.linkedOptionPackId;
        }

        // Refresh Flirt 6.4.3 direct content if C2 enabled
        if (sysId === 'C2_flirt_643_router') {
            if (next) {
                this.refreshActiveFlirt643Content().catch(() => {});
            } else {
                de._activeFlirt643ResolvedText = '';
            }
        }

        saveState();
        syncPromptsSafely();
        this.emitChange('system');

        const syncPromise = Object.keys(updates).length > 0
            ? batchSetUidsEnabled(updates, { immediate: Boolean(immediateSync) }).catch(() => ({ ok: false, saved: false, changed: 0 }))
            : Promise.resolve({ ok: true, saved: false, changed: 0 });
        return {
            ok: true,
            sysId,
            enabled: next,
            updates,
            autoOpenedGates,
            autoRestoredGates,
            appliedOptionPackId,
            syncPromise,
        };
    },

    applyLinkedOptionPack(packId) {
        if (typeof optionPackApplier !== 'function' || !packId) {
            return { ok: false, error: '选项包服务尚未就绪' };
        }
        const res = optionPackApplier(packId);
        if (res?.ok) this.emitChange('option_pack');
        return res;
    },

    // ==================== Flirt 6.4.3 Direct UID Resolver ====================

    resolveFlirt643ActiveUids() {
        const de = getDesireState();
        const st = de.flirt643State || {};
        const tokenMap = FLIRT_643_TOKEN_UID_MAP || {};
        const keys = [];
        const pushTok = (raw) => {
            const t = String(raw || '').trim();
            if (!t) return;
            keys.push(t);
            if (!t.startsWith('[')) keys.push(`[${t}]`);
            else keys.push(t.replace(/^\[|\]$/g, ''));
        };

        const styleVal = st.style || '甜撩';
        pushTok(`DT_STYLE:${styleVal}`);
        const allLocked = Array.isArray(FLIRT_643_ROUTER_SPEC?.coreLockedTokens) ? FLIRT_643_ROUTER_SPEC.coreLockedTokens : [];
        for (const t of allLocked.slice(0, 8)) pushTok(t);
        const styles = Array.isArray(FLIRT_643_ROUTER_SPEC?.styles) ? FLIRT_643_ROUTER_SPEC.styles : [];
        const sIdx = styles.indexOf(styleVal);
        if (sIdx >= 0) {
            if (allLocked[8 + sIdx]) pushTok(allLocked[8 + sIdx]);
            if (allLocked[16 + sIdx]) pushTok(allLocked[16 + sIdx]);
        }
        if (st.corpusToken) pushTok(st.corpusToken);
        if (st.quoteMode && st.quoteMode !== 'OFF' && st.quoteBankToken) pushTok(st.quoteBankToken);
        if (st.detailTag) pushTok(st.detailTag);

        const uids = [];
        const seen = new Set();
        for (const k of keys) {
            const arr = tokenMap[k];
            if (!Array.isArray(arr)) continue;
            for (const u of arr) {
                const n = Number(u);
                if (Number.isFinite(n) && !seen.has(n)) {
                    seen.add(n);
                    uids.push(n);
                }
            }
        }
        return uids;
    },

    getFlirt643SyncSummary(maxChars = 760) {
        const uids = this.resolveFlirt643ActiveUids();
        if (uids.length === 0) return '';
        return resolveEntriesSummaryByUidsSync(uids, { maxChars, forPrompt: true });
    },

    async refreshActiveFlirt643Content(maxChars = 760) {
        const de = getDesireState();
        if (!de.enabledSystems?.C2_flirt_643_router) {
            de._activeFlirt643ResolvedText = '';
            return { ok: true, uids: [], text: '' };
        }
        const uids = this.resolveFlirt643ActiveUids();
        const text = uids.length > 0 ? await resolveEntriesSummaryByUids(uids, { maxChars, forPrompt: true }) : '';
        de._activeFlirt643ResolvedText = text;
        syncPromptsSafely();
        return { ok: true, uids, text };
    },

    async updateFlirt643State(patch = {}) {
        const de = getDesireState();
        if (!de.flirt643State || typeof de.flirt643State !== 'object') {
            de.flirt643State = createDefaultDesireEngineState().flirt643State;
        }
        if (patch && typeof patch === 'object') {
            const allowed = ['style', 'intensity', 'talkHeat', 'modeId', 'detailTag', 'detailPrompt', 'corpusToken', 'quoteMode', 'quoteBankToken'];
            for (const k of allowed) {
                if (patch[k] !== undefined) {
                    de.flirt643State[k] = typeof patch[k] === 'string' ? stripExcl(patch[k]) : patch[k];
                }
            }
        }
        saveState();
        let resolved = { ok: true, uids: [], text: '' };
        if (de.enabledSystems?.C2_flirt_643_router) {
            resolved = await this.refreshActiveFlirt643Content().catch(() => ({ ok: false, uids: [], text: '' }));
        } else {
            de._activeFlirt643ResolvedText = '';
        }
        syncPromptsSafely();
        this.emitChange('flirt643_updated');
        return { ok: true, state: { ...de.flirt643State }, resolved };
    },

    updateCorruptionState(patch = {}) {
        const de = getDesireState();
        if (!de.corruptionState || typeof de.corruptionState !== 'object') {
            de.corruptionState = createDefaultDesireEngineState().corruptionState;
        }
        if (patch && typeof patch === 'object') {
            if (patch.stage !== undefined) {
                de.corruptionState.stage = Math.max(1, Math.min(7, Math.round(Number(patch.stage) || 1)));
            }
            if (patch.cogWeight !== undefined) {
                const cw = Math.max(0, Math.min(100, Math.round(Number(patch.cogWeight) || 0)));
                de.corruptionState.cogWeight = cw;
                de.corruptionState.bodyWeight = 100 - cw;
            } else if (patch.bodyWeight !== undefined) {
                const bw = Math.max(0, Math.min(100, Math.round(Number(patch.bodyWeight) || 0)));
                de.corruptionState.bodyWeight = bw;
                de.corruptionState.cogWeight = 100 - bw;
            }
            if (['upper', 'equal', 'lower'].includes(patch.rankAxis)) {
                de.corruptionState.rankAxis = patch.rankAxis;
            }
            if (['distant', 'close'].includes(patch.intimacyAxis)) {
                de.corruptionState.intimacyAxis = patch.intimacyAxis;
            }
        }
        saveState();
        this.emitChange('corruption_updated');
        return { ...de.corruptionState };
    },

    setTempoState(patch = {}) {
        const de = getDesireState();
        const tier = typeof patch === 'string' ? patch : patch?.tier;
        const validTier = TEMPO_TIER_META[tier] ? tier : (de.tempoState?.tier || 'lurk');
        const guidance = typeof patch === 'object' && patch?.guidance !== undefined
            ? stripExcl(patch.guidance)
            : (TEMPO_TIER_META[validTier]?.desc || '');
        de.tempoState = {
            tier: validTier,
            guidance: guidance || TEMPO_TIER_META[validTier]?.desc || '',
            updatedAt: Date.now(),
        };
        saveState();
        this.emitChange('tempo_updated');
        return { ...de.tempoState };
    },

    setPeachDiceChance(val) {
        const de = getDesireState();
        de.peachDiceChance = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
        saveState();
        this.emitChange('peach_chance');
        return de.peachDiceChance;
    },

    onWorldInfoActivated(activatedList = []) {
        this.lastActivatedWorldInfo = Array.isArray(activatedList)
            ? activatedList.map(it => ({
                uid: Number(it?.uid),
                comment: String(it?.comment || ''),
                world: String(it?.world || ''),
                constant: Boolean(it?.constant),
                position: it?.position ?? null,
                depth: it?.depth ?? null,
                keys: Array.isArray(it?.key) ? it.key.slice(0, 6) : [],
            }))
            : [];
        const de = getDesireState();
        if (!de.enabledSystems?.C2_flirt_643_router || !Array.isArray(activatedList)) return;
        const wantedUids = this.resolveFlirt643ActiveUids();
        if (wantedUids.length === 0) return;
        const present = new Set(activatedList.map(it => Number(it?.uid)));
        const missing = wantedUids.filter(u => !present.has(u));
        if (missing.length > 0 && !de._activeFlirt643ResolvedText) {
            de._activeFlirt643ResolvedText = resolveEntriesSummaryByUidsSync(missing, { maxChars: 760, forPrompt: true });
            syncPromptsSafely();
        }
    },

    // ==================== Paradox Simulation, Target Scope, Anchor & Persistent Darkweb Items ====================

    setTargetScope(scope, focusedChar = '') {
        const de = getDesireState();
        de.targetScope = scope === 'focused' ? 'focused' : 'all';
        if (focusedChar !== undefined && focusedChar !== null) {
            de.focusedCharacter = stripExcl(focusedChar);
        }
        saveState();
        syncPromptsSafely();
        this.emitChange('target_scope');
        return { targetScope: de.targetScope, focusedCharacter: de.focusedCharacter };
    },

    setPromptAnchorMode(mode) {
        const de = getDesireState();
        de.promptAnchorMode = mode === 'post_history' ? 'post_history' : 'chat_tail';
        saveState();
        syncPromptsSafely();
        this.emitChange('anchor_mode');
        return de.promptAnchorMode;
    },

    setAutoSyncOptionPack(enabled) {
        const de = getDesireState();
        de.autoSyncSystemOptionPack = Boolean(enabled);
        saveState();
        this.emitChange('auto_opt_pack');
        return de.autoSyncSystemOptionPack;
    },

    setParadoxSim({ enabled, mode } = {}) {
        const de = getDesireState();
        if (enabled !== undefined) {
            de.paradoxSim.enabled = Boolean(enabled);
            if (de.paradoxSim.enabled) {
                de.paradoxSim.pendingDismissNotice = false;
                const chatLen = (getSTContext()?.chat || []).length;
                if (de.paradoxSim.preSimFloorId === null) {
                    de.paradoxSim.preSimFloorId = Math.max(0, chatLen - 1);
                }
            }
        }
        if (mode === 'common_sense_override' || mode === 'lucid_anomaly_cage') {
            de.paradoxSim.mode = mode;
        }
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('paradox_sim');
        return { ...de.paradoxSim };
    },

    async startParadoxSimulationBranch() {
        const ctx = getSTContext();
        const de = getDesireState();
        const chatLen = (ctx?.chat || []).length;
        de.paradoxSim.enabled = true;
        de.paradoxSim.pendingDismissNotice = false;
        de.paradoxSim.preSimFloorId = Math.max(0, chatLen - 1);
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('paradox_sim');
        try {
            if (typeof ctx?.executeSlashCommandsWithOptions === 'function') {
                await ctx.executeSlashCommandsWithOptions('/branch-create');
                return { ok: true, branched: true };
            }
            if (typeof ctx?.executeSlashCommands === 'function') {
                await ctx.executeSlashCommands('/branch-create');
                return { ok: true, branched: true };
            }
        } catch {
            // Fall back to graceful status notice
        }
        return { ok: true, branched: false, hint: '已启用悖论模拟覆写；若需独立试玩支线，可在酒馆顶栏手动新建聊天分支' };
    },

    dismissParadoxSimulation({ immediateSync = false } = {}) {
        const de = getDesireState();
        const updates = {};
        const b5wUids = SYSTEM_SUITES_14.B5_worldviews_802c?.allUids || [];
        const hadActiveSim = Boolean(de.paradoxSim?.enabled)
            || Object.entries(SYSTEM_SUITES_14).some(([id, suite]) => suite.tabCategory === 'simulation' && Boolean(de.enabledSystems?.[id]))
            || b5wUids.some(u => Boolean(de.uidStates?.[String(u)]));

        for (const [id, suite] of Object.entries(SYSTEM_SUITES_14)) {
            if (suite.tabCategory === 'simulation' && de.enabledSystems[id]) {
                const res = this.toggleSystemSuite(id, false, { immediateSync });
                if (res?.updates) Object.assign(updates, res.updates);
            }
        }
        const b5OffUpdates = {};
        for (const u of b5wUids) {
            if (de.uidStates?.[String(u)]) {
                de.uidStates[String(u)] = false;
                b5OffUpdates[String(u)] = false;
                updates[String(u)] = false;
            }
        }
        if (Object.keys(b5OffUpdates).length > 0) {
            markUserUidMutation();
            batchSetUidsEnabled(b5OffUpdates, { immediate: Boolean(immediateSync) }).catch(() => {});
        }
        de.paradoxSim.enabled = false;
        de.paradoxSim.pendingDismissNotice = hadActiveSim;
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('paradox_dismiss');
        return { ok: true, pendingDismissNotice: hadActiveSim, hadActiveSim, updates };
    },

    closeAllSimulations(opts = {}) {
        return this.dismissParadoxSimulation(opts);
    },

    equipPersistentItem({ id = '', name = '', target = '', effect = '', source = 'darkweb' } = {}) {
        const cleanName = stripExcl(name);
        if (!cleanName) return { ok: false, error: '奇物名称不能为空' };
        const de = getDesireState();
        const list = Array.isArray(de.persistentItems) ? [...de.persistentItems] : [];
        const itemId = String(id || `pitem_${Date.now().toString(36)}`);
        const rec = {
            id: itemId,
            name: cleanName,
            target: stripExcl(target || getActiveCharacterName() || '当前焦点角色'),
            effect: stripExcl(effect || '按奇物规则持续生效').slice(0, 320),
            source: String(source || 'darkweb'),
        };
        const existingIdx = list.findIndex(x => x.id === itemId || x.name === cleanName);
        if (existingIdx >= 0) {
            list[existingIdx] = rec;
        } else {
            if (list.length >= 4) {
                return { ok: false, full: true, error: '持续生效奇物槽位上限为 4 件，请先卸下其中一件' };
            }
            list.push(rec);
        }
        de.persistentItems = list;
        bumpChatStatCounter('darkwebUsedCount', 1);
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('persistent_items');
        return { ok: true, item: rec, count: list.length };
    },

    unequipPersistentItem(idOrName) {
        const de = getDesireState();
        const before = (de.persistentItems || []).length;
        de.persistentItems = (de.persistentItems || []).filter(x => x.id !== idOrName && x.name !== idOrName);
        if (de.persistentItems.length !== before) {
            persistChatDesireState();
            syncPromptsSafely();
            this.emitChange('persistent_items');
            return true;
        }
        return false;
    },

    createCustomDarkwebItem({ name = '', target = '', effect = '', equipNow = false } = {}) {
        const cleanName = stripExcl(name);
        if (!cleanName) return { ok: false, error: '请输入奇物或符咒名称' };
        const cleanEffect = stripExcl(effect || '按玩家约定法则在场景中生效').slice(0, 320);
        const cleanTarget = stripExcl(target || getActiveCharacterName() || '全场适用');
        const id = `custom_dw_${Date.now().toString(36)}`;
        if (!Array.isArray(userState.gachaInventory)) userState.gachaInventory = [];
        const bagItem = {
            id,
            name: cleanName,
            tier: 'custom_darkweb',
            source: 'darkweb_forge',
            target: cleanTarget,
            desc: cleanEffect,
            summary: cleanEffect,
            createdAt: Date.now(),
        };
        userState.gachaInventory.push(bagItem);
        saveState();
        if (equipNow) {
            const eq = this.equipPersistentItem({ id, name: cleanName, target: cleanTarget, effect: cleanEffect, source: 'darkweb_forge' });
            return { ok: true, item: bagItem, equipped: eq.ok, equipError: eq.error || '' };
        }
        this.emitChange('darkweb_bag');
        return { ok: true, item: bagItem, equipped: false };
    },

    // ==================== Layer 1: Desire System Presets (v9_default + Custom) ====================

    getAllDesirePresets() {
        const de = getDesireState();
        const customs = Array.isArray(de.savedDesirePresets) ? de.savedDesirePresets : [];
        return [
            {
                id: 'v9_default',
                name: '🌟 V9 默认预设（欲望系统基准）',
                builtin: true,
                desc: '仅启用官方 V9 核心 56 项基础词条，关闭全部系统与架空模拟，性向双灭（0 注入），清空微操、持续奇物与反差轴。',
            },
            ...customs,
        ];
    },

    saveCustomDesirePreset(rawName) {
        const name = stripExcl(rawName);
        if (!name) return { ok: false, error: '请输入欲望预设名称' };
        const de = getDesireState();
        const explicitRedLockUids = [...RED_LOCK_UID_SET].filter(u => Boolean(de.uidStates?.[String(u)]));
        const snap = {
            uidStates: deepClone(de.uidStates || {}),
            explicitRedLockUids,
            enabledSystems: deepClone(de.enabledSystems || {}),
            paradoxSim: deepClone(de.paradoxSim || {}),
            contrastAxes: deepClone(de.contrastAxes || {}),
            flirt643State: deepClone(de.flirt643State || {}),
            corruptionState: deepClone(de.corruptionState || {}),
            persistentItems: deepClone(de.persistentItems || []),
            targetScope: de.targetScope || 'all',
            focusedCharacter: de.focusedCharacter || '',
            promptAnchorMode: de.promptAnchorMode || 'chat_tail',
        };
        const list = Array.isArray(de.savedDesirePresets) ? [...de.savedDesirePresets] : [];
        const existingIdx = list.findIndex(p => p && p.name === name);
        const rec = {
            id: existingIdx >= 0 ? list[existingIdx].id : `vde_preset_${Date.now().toString(36)}`,
            name,
            builtin: false,
            savedAt: Date.now(),
            snapshot: snap,
        };
        if (existingIdx >= 0) list[existingIdx] = rec;
        else list.push(rec);
        de.savedDesirePresets = list.slice(-24);
        de.activeDesirePresetId = rec.id;
        saveState();
        this.emitChange('desire_preset');
        return { ok: true, preset: rec };
    },

    deleteCustomDesirePreset(presetId) {
        if (!presetId || presetId === 'v9_default') {
            return { ok: false, error: '内置 V9 默认预设不可删除' };
        }
        const de = getDesireState();
        const prev = Array.isArray(de.savedDesirePresets) ? de.savedDesirePresets : [];
        const next = prev.filter(p => p && p.id !== presetId);
        if (next.length === prev.length) return { ok: false, error: '未找到指定预设' };
        de.savedDesirePresets = next;
        if (de.activeDesirePresetId === presetId) de.activeDesirePresetId = 'v9_default';
        saveState();
        this.emitChange('desire_preset');
        return { ok: true };
    },

    applyDesirePreset(presetIdOrSnapshot, { immediateSync = false } = {}) {
        if (presetIdOrSnapshot === 'v9_default') {
            return this.resetToV9Baseline({ immediateSync });
        }
        const de = getDesireState();
        let snap = null;
        let presetId = 'custom';
        if (typeof presetIdOrSnapshot === 'string') {
            const found = (de.savedDesirePresets || []).find(p => p && p.id === presetIdOrSnapshot);
            if (!found || !found.snapshot) return { ok: false, error: `未找到欲望预设 ${presetIdOrSnapshot}` };
            snap = found.snapshot;
            presetId = found.id;
        } else if (presetIdOrSnapshot && typeof presetIdOrSnapshot === 'object') {
            snap = presetIdOrSnapshot;
        }
        if (!snap) return { ok: false, error: '预设数据为空' };

        const prevKeys = new Set(Object.keys(de.uidStates || {}));
        for (const k of Object.keys(snap.uidStates || {})) prevKeys.add(k);
        const nextUidStates = deepClone(snap.uidStates || createV9BaselineUidStates());
        // Anti-revival protection for legacy presets that did not explicitly track red-lock consent
        if (!Array.isArray(snap.explicitRedLockUids)) {
            const linkedRedUids = new Set();
            for (const [sysId, isOn] of Object.entries(snap.enabledSystems || {})) {
                if (!isOn) continue;
                const suite = SYSTEM_SUITES_14[sysId];
                if (suite && (suite.redLock || suite.tabCategory === 'simulation') && Array.isArray(suite.linkedGateUids)) {
                    for (const g of suite.linkedGateUids) linkedRedUids.add(Number(g));
                }
            }
            for (const redUid of [...RED_LOCK_UID_SET, 9400]) {
                const k = String(redUid);
                if (nextUidStates[k] === true && !linkedRedUids.has(redUid) && de.uidStates?.[k] !== true) {
                    nextUidStates[k] = false;
                }
            }
        }
        const syncMap = {};
        for (const k of prevKeys) {
            syncMap[k] = Boolean(nextUidStates[k]);
        }

        de.uidStates = nextUidStates;
        de.enabledSystems = { ...createDefaultDesireEngineState().enabledSystems, ...deepClone(snap.enabledSystems || {}) };
        de.paradoxSim = { ...createDefaultChatParadoxSim(), ...deepClone(snap.paradoxSim || {}) };
        de.contrastAxes = { ...createDefaultDesireEngineState().contrastAxes, ...deepClone(snap.contrastAxes || {}) };
        if (snap.flirt643State) de.flirt643State = { ...de.flirt643State, ...deepClone(snap.flirt643State) };
        if (snap.corruptionState) de.corruptionState = { ...de.corruptionState, ...deepClone(snap.corruptionState) };
        de.persistentItems = Array.isArray(snap.persistentItems) ? deepClone(snap.persistentItems).slice(0, 4) : [];
        de.targetScope = snap.targetScope === 'focused' ? 'focused' : 'all';
        de.focusedCharacter = typeof snap.focusedCharacter === 'string' ? snap.focusedCharacter : '';
        de.promptAnchorMode = snap.promptAnchorMode === 'post_history' ? 'post_history' : 'chat_tail';
        de.activeDesirePresetId = presetId;
        markUserUidMutation();
        persistChatDesireState();
        syncPromptsSafely();
        this.emitChange('desire_preset');

        const syncPromise = batchSetUidsEnabled(syncMap, { immediate: Boolean(immediateSync) })
            .catch(() => ({ ok: false, saved: false, changed: 0 }));
        return { ok: true, presetId, syncPromise };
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
                markUserUidMutation();
                batchSetUidsEnabled(updates, { immediate: false }).catch(() => {});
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
        const protagonistName = stripExcl(ctx?.name1 || '');
        const activeChar = stripExcl(ctx?.characters?.[ctx?.characterId]?.name || ctx?.name2 || '');
        if (activeChar && !isGenericWorldCardName(activeChar)) names.add(activeChar);

        const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
        for (const msg of chat.slice(-12)) {
            if (!msg || msg.is_user || msg.is_system) continue;
            const nm = stripExcl(msg.name || '');
            if (nm && !isGenericWorldCardName(nm)) names.add(nm);
            const swipeKey = String(msg.swipe_id ?? 0);
            const spans = Array.isArray(msg.extra?.sigeaWorld?.fastChannel?.[swipeKey]?.spans)
                ? msg.extra.sigeaWorld.fastChannel[swipeKey].spans
                : [];
            for (const sp of spans) {
                const r = stripExcl(sp?.roleName || sp?.role || '');
                if (!isIgnorableExtractedRole(r, protagonistName)) names.add(r);
            }
            const extracted = extractRealSpeakerFromFloor(msg, protagonistName);
            if (extracted) names.add(extracted);
            // Dynamic third-party group-card speaker detection from narrative dialogue attribution
            const dynSpk = this.extractThirdPartySpeakersFromProse(String(msg.mes || ''), protagonistName);
            for (const dName of dynSpk) names.add(dName);
        }
        for (const k of Object.keys(de.roleGuardrails || {})) {
            const clean = stripExcl(k);
            if (clean && !isGenericWorldCardName(clean)) names.add(clean);
        }
        for (const c of (de.customRoles || [])) {
            const clean = stripExcl(c);
            if (clean && !isGenericWorldCardName(clean)) names.add(clean);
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
        persistChatDesireState();
        this.emitChange('pin_outfit');
        return true;
    },

    unpinOuterOutfit() {
        const de = getDesireState();
        de.pinnedOuterOutfit = null;
        persistChatDesireState();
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
        persistChatDesireState();
        this.emitChange('pin_accessory');
        return { ok: true, count: list.length };
    },

    unpinAccessoryItem(idOrTitle) {
        const de = getDesireState();
        de.pinnedAccessories = (de.pinnedAccessories || []).filter(x => x.id !== idOrTitle && x.title !== idOrTitle);
        persistChatDesireState();
        this.emitChange('pin_accessory');
    },

    // ==================== Single-Turn Micro Queue (Burn After Send) ====================

    setMicroField(field, val) {
        const de = getDesireState();
        if (!['flow', 'speed', 'attitude', 'ejacSite'].includes(field)) return;
        const nextVal = String(val || '');
        de.microQueue[field] = de.microQueue[field] === nextVal ? '' : nextVal;
        persistChatDesireState();
        this.emitChange('micro');
    },

    queuePlayCard(card, { coupleRoleplay = false } = {}) {
        if (!card || !card.title) return false;
        const de = getDesireState();
        de.microQueue.playCard = {
            uid: card.uid,
            title: stripExcl(card.title),
            category: stripExcl(card.category || ''),
            content: stripExcl(card.content || '').slice(0, 900),
            coupleRoleplay: Boolean(coupleRoleplay),
        };
        de.achievementCounters.play_cards_used = (Number(de.achievementCounters.play_cards_used) || 0) + 1;
        persistChatDesireState();
        syncPromptsSafely();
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
        persistChatDesireState();
        this.emitChange('micro');
        return true;
    },

    clearMicroQueue() {
        const de = getDesireState();
        const hypno = getChatDesireState().chatHypnoState;
        const hadAny = Boolean(
            de.microQueue.flow ||
            de.microQueue.speed ||
            de.microQueue.attitude ||
            de.microQueue.ejacSite ||
            de.microQueue.playCard ||
            de.microQueue.itemInject ||
            de.lastPeachRoll?.hit ||
            de.paradoxSim?.pendingDismissNotice ||
            hypno?.pendingDollOffAmnesia
        );
        de.microQueue = createDefaultChatMicroQueue();
        if (de.lastPeachRoll) de.lastPeachRoll.consumed = true;
        if (de.paradoxSim?.pendingDismissNotice) {
            de.paradoxSim.pendingDismissNotice = false;
        }
        if (hypno?.pendingDollOffAmnesia) {
            hypno.pendingDollOffAmnesia = false;
        }
        if (hadAny) {
            persistChatDesireState();
            this.emitChange('micro_clear');
        }
        return hadAny;
    },

    // ==================== Reset to V9 Baseline (v9_default) ====================

    resetToV9Baseline({ immediateSync = false } = {}) {
        const de = getDesireState();
        const prevUidKeys = new Set(Object.keys(de.uidStates || {}));
        for (const suite of Object.values(SYSTEM_SUITES_14)) {
            for (const u of (suite.allUids || [])) prevUidKeys.add(String(u));
            for (const g of (suite.linkedGateUids || [])) prevUidKeys.add(String(g));
        }
        for (const p of PROSE_STYLES) prevUidKeys.add(String(p.uid));
        for (const gz of GAZE_UIDS) prevUidKeys.add(String(gz));

        const baseline = createV9BaselineUidStates();
        for (const gz of GAZE_UIDS) baseline[String(gz)] = false;
        const syncMap = {};
        for (const k of prevUidKeys) {
            syncMap[k] = Boolean(baseline[k]);
        }
        for (const k of Object.keys(baseline)) {
            syncMap[k] = Boolean(baseline[k]);
        }

        de.uidStates = baseline;
        de.proseSelectionOrder = [];
        de.stageGate = '';
        de.postCumLock = false;
        for (const id of Object.keys(de.enabledSystems)) de.enabledSystems[id] = false;
        for (const k of Object.keys(de.contrastAxes)) de.contrastAxes[k] = 0;
        de.autoOpenedGatesBySuite = {};
        de.paradoxSim = { enabled: false, mode: 'common_sense_override', preSimFloorId: null, pendingDismissNotice: false };
        de.persistentItems = [];
        de._activeFlirt643ResolvedText = '';
        de.activeDesirePresetId = 'v9_default';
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
        return { ok: true, presetId: 'v9_default', syncPromise };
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

    extractThirdPartySpeakersFromProse(rawProse = '', protagonistName = '') {
        const prose = String(rawProse || '')
            .replace(/<!--[\s\S]*?-->/g, ' ')
            .replace(/<(?:thinking|think|thought)\b[^>]*>[\s\S]*?<\/(?:thinking|think|thought)>/gi, ' ')
            .replace(/<details\b[^>]*>[\s\S]*?<\/details>/gi, ' ');
        if (prose.length < 16) return [];
        const STOP = new Set([
            '但是', '然而', '虽然', '因为', '所以', '可是', '而且', '如果', '不过', '只是', '于是', '然后',
            '此时', '此刻', '这时', '突然', '忽然', '接着', '随后', '最后', '其实', '仿佛', '似乎', '好像',
            '觉得', '感到', '知道', '看着', '听到', '看见', '发现', '这里', '那里', '什么', '怎么', '为什么',
            '我们', '你们', '他们', '她们', '自己', '大家', '众人', '旁白', '系统', '男人', '女人', '少年',
            '少女', '老师', '老板', '医生', '护士', '同学', '朋友', '同事', '声音', '身影', '目光', '眼神',
            '表情', '手指', '双手', '嘴角', '身体', '呼吸', '心跳', '空气', '房间', '卧室', '走廊', '客厅',
            '沙发', '窗外', '门口', '片刻', '半晌', '终于', '立刻', '马上', '刚才', '现在', '已经', '还是',
            '不会', '没有', '不是', '这个', '那个', '这样', '那样', '一边', '一面', '缓缓', '轻轻', '微微',
            '低声', '轻声', '冷声', '笑着', '冷笑', '淡淡', '抬头', '转头', '咬唇', '嗔道', '问道', '说道',
        ]);
        const counts = new Map();
        const addHit = (raw) => {
            const nm = stripExcl(raw || '');
            if (!nm || nm.length < 2 || nm.length > 5) return;
            if (STOP.has(nm) || isIgnorableExtractedRole(nm, protagonistName)) return;
            if (/^[的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系军很情者最立代想已通并提直题党程展五果料象员革位入常文总次品式活设及管特件长求老头基资边流路级少图山统接知较将组见计别她手角期根论运农指几九区强放决西被干做必战先回则任取据处队南给色光门即保治北造百规热领七海口东导器压志世金增争济阶油思术极交受联什认六共权收证改清己美再采转更单风切打白教速花带安场身车例真务具万每目至达走积示议声报斗完类八离华名确才科张信马节话米整空元况今集温传土许步群广石记需段研界拉林律叫且究观越织装影算低持音众书布复容儿须际商非验连断深难近矿千周委素技备半办青省列习响约支般史感劳便团往酸历市克何除消构府称太准精值号率族维划选标写存候毛亲快效斯院查江型眼王按格养易置派层片始却专状育厂京识适属圆包火住调满县局照参红细引听该铁价严]/.test(nm) && nm.length === 2 && /着|了|的|地|得|道|说|问|笑|叹|看|听|走|站|坐|躺|伸|抬|低|转|红|白/.test(nm[1])) return;
            counts.set(nm, (counts.get(nm) || 0) + 1);
        };
        const patterns = [
            /(?:^|[。\uFF01？\n\r\s])([\u4e00-\u9fff]{2,4})(?:(?:轻轻|缓缓|微微|淡淡|冷冷|轻声|低声|冷声|笑着|冷笑|咬着唇|红着脸|抬起头|转过头|抿了抿唇|叹了口气|垂下眼)?(?:说道|问道|笑道|低语|轻哼|嗔道|喊道|开口道|回应道|回答道|解释道|喃喃道|说|问|道|喊))[：:,，\s]*[“"「『]/g,
            /(?:^|[。\uFF01？\n\r])([\u4e00-\u9fff]{2,4})[：:]\s*[“"「『]/g,
        ];
        for (const re of patterns) {
            let m;
            while ((m = re.exec(prose)) !== null) {
                addHit(m[1]);
            }
        }
        return [...counts.entries()]
            .filter(([nm, hit]) => hit >= 1 && (prose.split(nm).length - 1) >= 2)
            .sort((a, b) => b[1] - a[1])
            .map(([nm]) => nm);
    },

    detectFloorFeaturedCharacter(cleanProse = '') {
        const prose = String(cleanProse || '').trim();
        if (!prose) return '';
        const ctx = getSTContext();
        const bucket = getChatDesireState();
        const de = getDesireState();
        const protagName = stripExcl(ctx?.name1 || '');
        const protagSet = new Set([
            protagName,
            '希恩',
            '玩家',
            '主角',
            '旁白',
            '当前出场角色',
        ].filter(Boolean));

        const candidates = new Set();
        const addCand = (rawNm) => {
            const nm = stripExcl(rawNm || '');
            if (!nm || nm.length < 2 || protagSet.has(nm) || isGenericWorldCardName(nm)) return;
            candidates.add(nm);
        };

        for (const k of Object.keys(bucket.dossiers || {})) addCand(k);
        for (const c of (de.customRoles || [])) addCand(c);
        for (const r of this.scanPresentRoles()) addCand(r);
        for (const dSpk of this.extractThirdPartySpeakersFromProse(prose, protagName)) addCand(dSpk);
        try {
            const paletteEntries = getAllPaletteEntries();
            if (Array.isArray(paletteEntries)) {
                for (const p of paletteEntries) {
                    if (p?.name) addCand(p.name);
                }
            }
        } catch { /* ignore */ }

        let bestName = '';
        let bestCount = 0;
        for (const nm of candidates) {
            const cnt = prose.split(nm).length - 1;
            if (cnt < 2) continue;
            if (
                cnt > bestCount ||
                (cnt === bestCount && nm.length > bestName.length)
            ) {
                bestCount = cnt;
                bestName = nm;
            }
        }
        return bestName;
    },

    scanProseForLocalUpdates(rawText = '', charName = '', floorSwipeKey = '') {
        // Strip IDE pre-check comments & thinking blocks so negative-rule prechecks never pollute intimate stats
        const text = String(rawText || '')
            .replace(/<!--[\s\S]*?-->/g, ' ')
            .replace(/<(?:thinking|think|thought)\b[^>]*>[\s\S]*?<\/(?:thinking|think|thought)>/gi, ' ')
            .replace(/<\/?(?:content|hidden)\b[^>]*>/gi, ' ')
            .trim();
        const de = getDesireState();
        const unlockedNow = [];
        const flags = { sex: false, creampie: false, orgasm: false };
        let resolvedCharName = stripExcl(charName || '');

        if (text.length > 20) {
            const stats = getChatStatCounters();
            if (!resolvedCharName) {
                const detected = this.detectFloorFeaturedCharacter(text);
                if (detected) {
                    resolvedCharName = detected;
                    if (de.targetScope !== 'focused') {
                        const bucket = getChatDesireState();
                        bucket.activeCharName = detected;
                        de.activeCharName = detected;
                    }
                }
            }
            const dossier = ensureCharacterDossier(resolvedCharName);
            resolvedCharName = dossier.name;
            const intimateHit = /高潮|抽插|喘息|射精|内射|湿润|腿间|呻吟|揉捏|丝袜|舌尖|含住/.test(text);
            const orgasmHit = /高潮|潮吹|失神痉挛|泄身/.test(text);
            const creampieHit = /内射|灌满|子宫口|射在里面/.test(text);

            if (intimateHit) {
                flags.sex = true;
                de.achievementCounters.intimate_floors = (Number(de.achievementCounters.intimate_floors) || 0) + 1;
                de.achievementCounters.energy_gained = (Number(de.achievementCounters.energy_gained) || 0) + 25;
                stats.sexCount = (Number(stats.sexCount) || 0) + 1;
                dossier.purity.intimateCount = (Number(dossier.purity.intimateCount) || 0) + 1;

                // Zero-API lightweight hotzone micro-progression (+2 per mentioned body part, capped at 100)
                const partScanPatterns = [
                    { id: 'chest', re: /胸|乳/ },
                    { id: 'oral', re: /唇|舌|口交|深喉/ },
                    { id: 'earNeck', re: /耳垂|耳廓|耳根|后颈|脖颈|颈侧/ },
                    { id: 'clavicle', re: /锁骨|肩窝/ },
                    { id: 'waistBelly', re: /腰肢|细腰|腰腹|小腹/ },
                    { id: 'hips', re: /臀|翘臀|屁股|股沟/ },
                    { id: 'clit', re: /阴蒂|花蒂|蒂|敏感核/ },
                    { id: 'vagina', re: /前穴|甬道|小穴|阴唇|私处|花穴/ },
                    { id: 'womb', re: /宫颈|子宫|宫口|最深处/ },
                    { id: 'anal', re: /后庭|肛门|菊穴|后穴/ },
                    { id: 'thighFoot', re: /大腿|腿根|脚踝|足心|脚趾|丝袜/ },
                ];
                for (const ps of partScanPatterns) {
                    const m = text.match(ps.re);
                    if (!m) continue;
                    const hzId = mapChinesePartToHotzoneId(m[0]) || ps.id;
                    const rec = dossier.hotzones?.[hzId];
                    if (!rec) continue;
                    const nextInfo = getHotzoneStageInfo(Math.min(100, (Number(rec.dev) || 0) + 2));
                    rec.dev = nextInfo.dev;
                    rec.level = nextInfo.level;
                    const meta = getHotzoneDetailSpec(hzId, dossier.anatomyType || 'female');
                    if (meta?.reactions?.[nextInfo.level]) rec.currentNote = meta.reactions[nextInfo.level];
                }
            }
            if (orgasmHit) {
                flags.orgasm = true;
                stats.orgasmCount = (Number(stats.orgasmCount) || 0) + 1;
                dossier.purity.orgasmCount = (Number(dossier.purity.orgasmCount) || 0) + 1;
            }
            if (creampieHit) {
                flags.creampie = true;
                de.achievementCounters.creampie_count = (Number(de.achievementCounters.creampie_count) || 0) + 1;
                stats.creampieCount = (Number(stats.creampieCount) || 0) + 1;
                dossier.purity.creampieCount = (Number(dossier.purity.creampieCount) || 0) + 1;
            }
            if (floorSwipeKey) {
                countedStatSwipeMap.set(String(floorSwipeKey), { ...flags });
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

        // Lewd Crest V2 auto-pleasure accumulation from floor glow cues
        const crestState = getChatDesireState().chatCrestState;
        if (crestState?.active && text.length > 0) {
            let crestDelta = 0;
            if (text.includes('明亮的紫光')) crestDelta += 20;
            else if (text.includes('微弱的幽光')) crestDelta += 10;
            if (crestDelta > 0) {
                crestState.pleasure = Math.max(0, Math.min(120, Math.round((Number(crestState.pleasure) || 0) + crestDelta)));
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

        persistChatDesireState();
        if (unlockedNow.length > 0 || peachRoll || flags.sex || flags.orgasm || flags.creampie) {
            this.emitChange('local_scan');
        }
        return { unlockedNow, peachRoll, countedFlags: flags, resolvedCharName };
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
        if (de.engineMasterEnabled === false) return false;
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
当前开启的追踪系统：${activeList}。请依据 <target_floor> 真实正文（及若有 <behind_the_scenes_for_state_patch_only> 幕后块），输出一段极紧凑单行 JSON 包裹在 <vde_state_patch>...</vde_state_patch> 内，严禁输出空字符串覆盖旧值，未变化的字段直接省略：
<vde_state_patch>{"character":"本楼焦点女主名","mood":"情绪","defenseDelta":0,"ntrStage":null,"ntrWaveringDelta":0,"silentTrace":"","behindNote":"幕后暗线动向摘要","stealthStage":null,"stealthDepravityDelta":0,"evilWoman":{"enemyName":"对手名","opponentFavor":30,"pressureState":"势均力敌"},"hotzoneDelta":{},"ntlStep":null,"hadSex":false,"creampie":false,"contraception":"","tempoTier":"lurk|interlude|push","tempoGuidance":"30字内下一轮节奏建议"}</vde_state_patch>`;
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

    applyStatePatch(arg1, arg2, arg3) {
        let mesId = null;
        let swipeId = 0;
        let patch = null;
        let explicitFloorSwipeKey = '';
        if (arg1 && typeof arg1 === 'object' && !Array.isArray(arg1)) {
            // Object-first overload: applyStatePatch(patchObj, source = 'fast_channel', floorSwipeKey = '')
            patch = arg1;
            explicitFloorSwipeKey = typeof arg3 === 'string' ? arg3.trim() : '';
            const m = explicitFloorSwipeKey.match(/:(\d+):([^:]+)$/);
            if (m) {
                mesId = parseInt(m[1], 10);
                swipeId = m[2];
            } else {
                const chat = getSTContext()?.chat || [];
                mesId = Math.max(0, chat.length - 1);
                swipeId = chat[mesId]?.swipe_id ?? 0;
            }
        } else {
            // Positional overload: applyStatePatch(mesId, swipeId, patch)
            mesId = arg1;
            swipeId = arg2;
            patch = arg3;
        }
        if (!patch || typeof patch !== 'object') return false;

        prepareFloorMutationBaseline(mesId, swipeId, { isFullFloorRun: false });
        const de = getDesireState();
        const bucket = getChatDesireState();
        const explicitChar = stripExcl(patch.character || '');
        const charName = (explicitChar && !isGenericWorldCardName(explicitChar)) ? explicitChar : getActiveCharacterName();
        const dossier = ensureCharacterDossier(charName);
        if (explicitChar && !isGenericWorldCardName(explicitChar)) {
            const ctx = getSTContext();
            const cardName = stripExcl(ctx?.characters?.[ctx?.characterId]?.name || ctx?.name2 || '');
            if (!bucket.activeCharName || bucket.activeCharName === cardName || bucket.dossiers?.[explicitChar]) {
                bucket.activeCharName = explicitChar;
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

        // Anti-double-count reconciliation against zero-API local scan for the exact same chatKey:mesId:swipeId
        const chatKey = getCurrentDesireChatKey();
        const idxNum = parseInt(mesId, 10);
        const swStr = String(swipeId ?? 0);
        const floorSwipeKey = explicitFloorSwipeKey || (Number.isFinite(idxNum) ? `${chatKey}:${idxNum}:${swStr}` : '');
        const prevCounted = floorSwipeKey
            ? { ...(countedStatSwipeMap.get(floorSwipeKey) || { sex: false, creampie: false, orgasm: false }) }
            : { sex: false, creampie: false, orgasm: false };

        const rawSexDelta = (typeof patch.sexCountDelta === 'number' && Number.isFinite(patch.sexCountDelta))
            ? Math.max(0, Math.round(patch.sexCountDelta))
            : (patch.hadSex === true ? 1 : 0);
        const rawCreampieDelta = (typeof patch.creampieDelta === 'number' && Number.isFinite(patch.creampieDelta))
            ? Math.max(0, Math.round(patch.creampieDelta))
            : (patch.creampie === true ? 1 : 0);
        const rawOrgasmDelta = (typeof patch.orgasmDelta === 'number' && Number.isFinite(patch.orgasmDelta))
            ? Math.max(0, Math.round(patch.orgasmDelta))
            : (patch.orgasm === true ? 1 : 0);

        const effSexDelta = Math.max(0, rawSexDelta - (prevCounted.sex ? 1 : 0));
        const effCreampieDelta = Math.max(0, rawCreampieDelta - (prevCounted.creampie ? 1 : 0));
        const effOrgasmDelta = Math.max(0, rawOrgasmDelta - (prevCounted.orgasm ? 1 : 0));

        const stats = getChatStatCounters();
        if (effSexDelta > 0) {
            dossier.purity.intimateCount = (Number(dossier.purity.intimateCount) || 0) + effSexDelta;
            stats.sexCount = (Number(stats.sexCount) || 0) + effSexDelta;
            prevCounted.sex = true;
        }
        if (effCreampieDelta > 0) {
            dossier.purity.creampieCount = (Number(dossier.purity.creampieCount) || 0) + effCreampieDelta;
            stats.creampieCount = (Number(stats.creampieCount) || 0) + effCreampieDelta;
            prevCounted.creampie = true;
        }
        if (effOrgasmDelta > 0) {
            dossier.purity.orgasmCount = (Number(dossier.purity.orgasmCount) || 0) + effOrgasmDelta;
            stats.orgasmCount = (Number(stats.orgasmCount) || 0) + effOrgasmDelta;
            prevCounted.orgasm = true;
        }
        if (floorSwipeKey) {
            countedStatSwipeMap.set(floorSwipeKey, prevCounted);
        }

        if (['lurk', 'interlude', 'push'].includes(patch.tempoTier)) {
            de.tempoState = {
                tier: patch.tempoTier,
                guidance: stripExcl(patch.tempoGuidance || '') || TEMPO_TIER_META[patch.tempoTier].desc,
                updatedAt: Date.now(),
            };
        }
        const bNote = stripExcl(patch.behindNote || trace || '');
        if (bNote) {
            dossier.stealthCuckold.behindNote = bNote;
        }
        if (typeof patch.stealthStage === 'number' && Number.isFinite(patch.stealthStage)) {
            dossier.stealthCuckold.stage = Math.max(1, Math.min(7, Math.round(patch.stealthStage)));
        }
        if (typeof patch.stealthDepravityDelta === 'number' && Number.isFinite(patch.stealthDepravityDelta)) {
            dossier.stealthCuckold.hiddenDepravity = Math.max(0, Math.min(100, Math.round((Number(dossier.stealthCuckold.hiddenDepravity) || 0) + patch.stealthDepravityDelta)));
        }
        if (dossier.evilWoman && (!dossier.evilWoman.enemyName || dossier.evilWoman.enemyName === '当前对手') && charName && charName !== '当前出场角色') {
            dossier.evilWoman.enemyName = charName;
        }
        if (patch.hotzoneDelta && typeof patch.hotzoneDelta === 'object') {
            for (const [hzId, delta] of Object.entries(patch.hotzoneDelta)) {
                const rec = dossier.hotzones?.[hzId];
                const dNum = Number(delta);
                if (!rec || !Number.isFinite(dNum) || dNum === 0) continue;
                const nextInfo = getHotzoneStageInfo((Number(rec.dev) || 0) + dNum);
                rec.dev = nextInfo.dev;
                rec.level = nextInfo.level;
                const meta = getHotzoneDetailSpec(hzId, dossier.anatomyType || 'female');
                if (meta?.reactions?.[nextInfo.level]) rec.currentNote = meta.reactions[nextInfo.level];
            }
        }
        if (patch.evilWoman && typeof patch.evilWoman === 'object') {
            if (patch.evilWoman.enemyName && !isGenericWorldCardName(patch.evilWoman.enemyName)) {
                dossier.evilWoman.enemyName = stripExcl(patch.evilWoman.enemyName);
            }
            for (const k of ['playerLv', 'playerHp', 'playerMp', 'drainedCount', 'opponentFavor']) {
                if (typeof patch.evilWoman[k] === 'number' && Number.isFinite(patch.evilWoman[k])) {
                    dossier.evilWoman[k] = patch.evilWoman[k];
                }
            }
            if (patch.evilWoman.pressureState && stripExcl(patch.evilWoman.pressureState)) {
                dossier.evilWoman.pressureState = stripExcl(patch.evilWoman.pressureState);
            }
        }

        const ctxNow = getSTContext();
        const targetMsg = Number.isFinite(idxNum) && Array.isArray(ctxNow?.chat) ? ctxNow.chat[idxNum] : null;
        if (targetMsg) {
            if (!targetMsg.extra || typeof targetMsg.extra !== 'object') targetMsg.extra = {};
            targetMsg.extra.vdeLastPatchSwipe = swipeId;
            if (!targetMsg.extra.vdePatchedSwipes || typeof targetMsg.extra.vdePatchedSwipes !== 'object') {
                targetMsg.extra.vdePatchedSwipes = {};
            }
            targetMsg.extra.vdePatchedSwipes[String(swipeId)] = true;
        }

        persistChatDesireState();
        commitFloorSwipeSnapshot(mesId, swipeId);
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

    _standalonePatchInFlightPromise: null,

    async callStandaloneStatePatchApi(rawProse, cfgOverride = null) {
        if (this._standalonePatchInFlightPromise) {
            return this._standalonePatchInFlightPromise;
        }
        const run = (async () => {
            return this._executeStandaloneStatePatchApi(rawProse, cfgOverride);
        })();
        this._standalonePatchInFlightPromise = run;
        try {
            return await run;
        } finally {
            if (this._standalonePatchInFlightPromise === run) {
                this._standalonePatchInFlightPromise = null;
            }
        }
    },

    async _executeStandaloneStatePatchApi(rawProse, cfgOverride = null) {
        const cfg = cfgOverride ? { ...this.resolveStandaloneApiConfig(), ...cfgOverride } : this.resolveStandaloneApiConfig();
        const apiKey = String(cfg.apiKey || '').trim();
        const rawBase = String(cfg.baseUrl || '').trim().replace(/\/+$/, '');
        const baseUrl = rawBase || (cfg.apiType === 'native' ? 'https://generativelanguage.googleapis.com' : '');
        const model = String(cfg.model || '').trim();

        const cleanBody = purifyMessage(String(rawProse || ''), userState) || String(rawProse || '');
        const sanitizedTarget = sanitizeCompanionContextText(cleanBody.slice(-4200));
        const useKunlun = shouldUseKunlunHandshake();

        const baseSys = [
            '你是虚构文学文稿的结构化状态增量提取器。仅依据 <manuscript_context> 中的 <target_floor> 提取单行紧凑 JSON 并包裹在 <vde_state_patch>...</vde_state_patch> 内，不得输出多余说明或感叹号。',
            '输出格式示例：<vde_state_patch>{"character":"本楼焦点女主名","mood":"情绪","defenseDelta":0,"ntrStage":null,"ntrWaveringDelta":0,"silentTrace":"","ntlStep":null,"hadSex":false,"creampie":false,"contraception":"","tempoTier":"lurk|interlude|push","tempoGuidance":"30字内下一轮节奏建议"}</vde_state_patch>',
        ].join('\n\n');

        const systemPrompt = useKunlun
            ? [KUNLUN_LITERARY_WORKBENCH_CALIBRATION, baseSys].join('\n\n')
            : baseSys;

        const manuscriptText = `<manuscript_context>\n<target_floor>\n${sanitizedTarget}\n</target_floor>\n</manuscript_context>`;
        const userTurn1 = useKunlun ? [generateKunlunRollBlock(2, 12), manuscriptText].join('\n\n') : manuscriptText;
        const triggerText = '请针对上方 <manuscript_context> 中的 <target_floor> 直接输出闭合标签块 <vde_state_patch>...</vde_state_patch>（严禁复述原正文，不加任何前缀说明或 Markdown 代码块）：';
        const userTurn2 = useKunlun ? `${triggerText}\n${generateKunlunRollBlock(4, 16)}` : triggerText;

        // Zero-config fallback: reuse SillyTavern main connection when standalone creds are incomplete
        const ctx = getSTContext();
        const preferMainConn = Boolean(userState.useTavernMainConnection) && (!apiKey || !baseUrl || !model);
        if (preferMainConn && (typeof ctx?.generateQuietPrompt === 'function' || typeof ctx?.generateRaw === 'function')) {
            const combinedPrompt = `${systemPrompt}\n\n${userTurn1}\n\n${userTurn2}`;
            try {
                let rawOut = '';
                if (typeof ctx.generateQuietPrompt === 'function') {
                    rawOut = await ctx.generateQuietPrompt({ quietPrompt: combinedPrompt, quietToLoud: false, skipWIAN: true });
                } else if (typeof ctx.generateRaw === 'function') {
                    rawOut = await ctx.generateRaw({ prompt: `${userTurn1}\n\n${userTurn2}`, systemPrompt });
                }
                const text = extractAndStripModelOutput('openai', { choices: [{ message: { content: String(rawOut || '') } }] });
                const { patch } = this.extractAndStripStatePatch(text);
                if (patch || text) {
                    return { ok: Boolean(patch), text, patch, viaMainConnection: true };
                }
            } catch (mainErr) {
                if (!apiKey || !baseUrl || !model) {
                    return { ok: false, error: mainErr?.message || String(mainErr) };
                }
            }
        }

        if (!apiKey || !baseUrl || !model || typeof fetch !== 'function') {
            return { ok: false, error: '未配置完整的后台 API 参数' };
        }

        const rawEffort = String(userState.fastChannelReasoningEffort || 'none').trim().toLowerCase();
        const norm = normalizeModelAndEffort(model, rawEffort === 'none' ? '' : rawEffort, { baseUrl });
        const buildRequest = (targetModel, targetEffort) => {
            const headers = { 'Content-Type': 'application/json' };
            if (cfg.apiType === 'openai') {
                const root = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`;
                headers.Authorization = `Bearer ${apiKey}`;
                const messages = useKunlun
                    ? [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: userTurn1 },
                        { role: 'assistant', content: KUNLUN_MANUSCRIPT_ACK },
                        { role: 'user', content: userTurn2 },
                    ]
                    : [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: `${userTurn1}\n\n${userTurn2}` },
                    ];
                const body = {
                    model: targetModel,
                    messages,
                    temperature: cfg.temperature,
                    max_tokens: 4096,
                    stream: false,
                };
                if (useKunlun && targetEffort && targetEffort !== 'none') {
                    body.reasoning_effort = targetEffort;
                }
                return { fetchUrl: `${root}/chat/completions`, headers, body };
            }
            const modelId = targetModel.startsWith('models/') ? targetModel : `models/${targetModel}`;
            const root = baseUrl.replace(/\/v1beta$/i, '');
            const contents = useKunlun
                ? [
                    { role: 'user', parts: [{ text: userTurn1 }] },
                    { role: 'model', parts: [{ text: KUNLUN_MANUSCRIPT_ACK }] },
                    { role: 'user', parts: [{ text: userTurn2 }] },
                ]
                : [
                    { role: 'user', parts: [{ text: `${userTurn1}\n\n${userTurn2}` }] },
                ];
            const generationConfig = { temperature: cfg.temperature, maxOutputTokens: 4096 };
            const thinkingCfg = buildNativeThinkingConfig(targetEffort);
            if (thinkingCfg) generationConfig.thinkingConfig = thinkingCfg;
            return {
                fetchUrl: `${root}/v1beta/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`,
                headers,
                body: {
                    systemInstruction: { parts: [{ text: systemPrompt }] },
                    contents,
                    generationConfig,
                    safetySettings: GOOGLE_SAFETY_FULL,
                },
            };
        };

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const abortTimer = controller ? setTimeout(() => controller.abort(), 75000) : null;
        if (userState.enableTopStatusPopup !== false) {
            setTopStatusSlot('desire_state', {
                order: 4,
                theme: 'lilith',
                fullText: '正在同步欲望状态',
                mediumText: '同步欲望状态',
                compactText: '同步状态',
                timeoutMs: 95000,
                onCancel: () => {
                    try { controller?.abort(); } catch { /* ignore */ }
                    clearTopStatusSlot('desire_state');
                },
            });
        }

        const postOnce = async (reqObj) => {
            try {
                return await fetch(reqObj.fetchUrl, {
                    method: 'POST',
                    headers: reqObj.headers,
                    body: JSON.stringify(reqObj.body),
                    ...(controller ? { signal: controller.signal } : {}),
                });
            } catch (fetchErr) {
                if (isCorsOrNetworkFetchError(fetchErr)) {
                    const fallback = await tryTavernBackendFallback({
                        apiType: cfg.apiType,
                        baseUrl,
                        apiKey,
                        model: reqObj.body?.model || norm.model,
                        payload: reqObj.body,
                        signal: controller?.signal,
                    });
                    if (fallback.ok) {
                        return { ok: true, status: 200, _viaFallbackText: fallback.text };
                    }
                }
                throw fetchErr;
            }
        };

        try {
            return await enqueueProxyRequest(baseUrl, async () => {
                let reqObj = buildRequest(norm.model, norm.effort);
                let resp = await postOnce(reqObj);
                if (resp?._viaFallbackText !== undefined) {
                    const text = extractAndStripModelOutput('openai', { choices: [{ message: { content: resp._viaFallbackText } }] });
                    const { patch } = this.extractAndStripStatePatch(text);
                    return { ok: Boolean(patch), text, patch, viaBackendFallback: true };
                }
                if (!resp.ok && (resp.status === 400 || resp.status === 404 || resp.status === 503)) {
                    const errInfo = await extractUpstreamHttpError(resp);
                    // Suffix split retry if upstream rejected a suffixed model name (model-not-found / no-available-channel)
                    if (!norm.wasSplit && MODEL_NOT_FOUND_RETRY_RE.test(errInfo.detail || '')) {
                        const forced = normalizeModelAndEffort(model, rawEffort === 'none' ? '' : rawEffort, { forceSplit: true });
                        if (forced.wasSplit) {
                            reqObj = buildRequest(forced.model, forced.effort);
                            resp = await postOnce(reqObj);
                            if (resp?._viaFallbackText !== undefined) {
                                const text = extractAndStripModelOutput('openai', { choices: [{ message: { content: resp._viaFallbackText } }] });
                                const { patch } = this.extractAndStripStatePatch(text);
                                return { ok: Boolean(patch), text, patch, viaBackendFallback: true };
                            }
                        }
                    } else if (cfg.apiType === 'openai' && resp.status === 400 && reqObj.body.reasoning_effort && /reasoning_effort|unknown|unrecognized|extra_forbidden/i.test(errInfo.detail || '')) {
                        const retryBody = { ...reqObj.body };
                        delete retryBody.reasoning_effort;
                        resp = await postOnce({ ...reqObj, body: retryBody });
                    } else if (cfg.apiType === 'native' && resp.status === 400) {
                        const retryBody = { ...reqObj.body, safetySettings: GOOGLE_SAFETY_CORE4 };
                        if (/thinkingConfig|thinkingBudget/i.test(errInfo.detail || '') && retryBody.generationConfig?.thinkingConfig) {
                            retryBody.generationConfig = { ...retryBody.generationConfig };
                            delete retryBody.generationConfig.thinkingConfig;
                        }
                        resp = await postOnce({ ...reqObj, body: retryBody });
                    } else {
                        return { ok: false, error: errInfo.formatted };
                    }
                }
                if (!resp.ok) {
                    const errInfo = await extractUpstreamHttpError(resp);
                    return { ok: false, error: errInfo.formatted };
                }
                const data = cfg.apiType === 'openai'
                    ? await parseOpenAiStreamOrJsonResponse(resp)
                    : await resp.json();
                const text = extractAndStripModelOutput(cfg.apiType, data);
                const { patch } = this.extractAndStripStatePatch(text);
                return { ok: Boolean(patch), text, patch };
            }, { signal: controller?.signal });
        } catch (err) {
            return { ok: false, error: err?.message || String(err) };
        } finally {
            if (abortTimer) clearTimeout(abortTimer);
            clearTopStatusSlot('desire_state');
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

    setActiveCharacter(charName) {
        const clean = stripExcl(charName);
        if (!clean || isGenericWorldCardName(clean)) return '';
        const bucket = getChatDesireState();
        const de = getDesireState();
        bucket.activeCharName = clean;
        de.activeCharName = clean;
        de.focusedCharacter = clean;
        ensureCharacterDossier(clean);
        persistChatDesireState();
        saveState();
        syncPromptsSafely();
        this.emitChange('dossier');
        return clean;
    },

    getChatStatCounters() {
        return getChatStatCounters();
    },

    resetCurrentChatStats() {
        const res = resetCurrentChatStats();
        this.emitChange('chat_stats');
        return res;
    },

    setCharacterAnatomyType(charName, anatomyType) {
        const res = setCharacterAnatomyType(charName, anatomyType);
        syncPromptsSafely();
        this.emitChange('dossier');
        return res;
    },

    getAnatomyTemplate(anatomyType) {
        return getAnatomyTemplate(anatomyType);
    },

    doesCharacterSupportPregnancy(charName) {
        return doesCharacterSupportPregnancy(charName);
    },

    isGenericWorldCardName(name) {
        return isGenericWorldCardName(name);
    },

    async onFloorGenerated(mesId, swipeId, rawProse) {
        const de = getDesireState();
        if (de.engineMasterEnabled === false) {
            return { mode: de.apiMode, skipped: true, reason: 'master_disabled', localRes: null, apiPatch: null };
        }
        const originChatKey = getCurrentDesireChatKey();
        const originSwipeKey = String(swipeId ?? 0);
        // Capture pre-floor baseline once & restore before re-applying on re-roll/swipe so counters NEVER stack
        prepareFloorMutationBaseline(mesId, swipeId, { isFullFloorRun: true });
        // Step 1: Run zero-API local scan FIRST so newly featured heroine becomes activeCharName
        const floorSwipeKey = `${originChatKey}:${parseInt(mesId, 10)}:${originSwipeKey}`;
        const localRes = this.scanProseForLocalUpdates(rawProse, '', floorSwipeKey);
        // Step 2: Run live status parser AFTER featured character switch so Evil Woman / Stealth Cuckold / V2.11 wear writes to the active heroine
        this.parseFloorLiveStatus(rawProse);
        commitFloorSwipeSnapshot(mesId, swipeId);

        if (!this.needsDynamicStateUpdate()) {
            return { mode: de.apiMode, localRes, apiPatch: null };
        }

        if (de.apiMode === 'companion' || de.apiMode === 'dedicated') {
            const apiRes = await this.callStandaloneStatePatchApi(rawProse);
            // Cross-chat & cross-swipe anti-contamination write guard
            const curChatKey = getCurrentDesireChatKey();
            const curMsg = getSTContext()?.chat?.[parseInt(mesId, 10)];
            const curSwipeKey = String(curMsg?.swipe_id ?? 0);
            if (curChatKey !== originChatKey || (curMsg && curSwipeKey !== originSwipeKey)) {
                return { mode: de.apiMode, localRes, apiPatch: null, discardedStale: true };
            }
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
registerDesirePresetApplier((presetIdOrSnap) => DesireEngine.applyDesirePreset(presetIdOrSnap));
