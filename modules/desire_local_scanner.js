// modules/desire_local_scanner.js — Vanessa Desire Engine v1.4.5 Ultra-Fast Local Worldbook Engine
// 0-API, 2~5ms in-memory scanning over all 22,769 entries with deduplicated secondary regex evaluation,
// L1/L2 relay gate resolution, row[15] reqGateUid red-lock firewall, tiered latest-user boost (×45/×18/×3.5),
// local {{random}}/{{user}}/{{char}} macro expansion with non-BG branch scrubbing, V9 core priority,
// global per-turn entry/char caps, and rich hit-report telemetry.

import { getSTContext } from './storage.js';
import { expandLocalPromptMacros } from './local_proxy_adapter.js';

export const FAST_INDEX_VERSION = '1.4.5';
const FAST_INDEX_FALLBACK_URL = '/scripts/extensions/third-party/Vanessa-Desire-Engine/assets/vde_fast_index.json.gz';
const FULL_BOOK_FALLBACK_URL = '/scripts/extensions/third-party/Vanessa-Desire-Engine/assets/vanessa_builtin_worldbook_v1_1.json.gz';

// Defense-in-depth default-OFF gate/lock UIDs (brake lock 9400 + non-BG/red-lock master & sub gates)
export const NON_BG_DEFAULT_OFF_UIDS = new Set([
    9400, 4074, 4489, 4507,
    4908, 4909, 4916, 4917,
    4941, 4942, 4943, 4944, 4945, 4946, 4947, 4948, 4951, 4960,
]);

// Friendly Chinese display labels for ALL Inclusion Groups (0 raw English keys in 本轮命中明细 / 词库浏览)
export const GROUP_DISPLAY_LABELS = Object.freeze({
    FULL_REFERENCE_ARCHIVE: '全量参考档案',
    FULL_REFERENCE_ARCHIVE_QUARANTINE: '隔离参考档案',
    HUM_METHOD_MENU: '羞辱技法菜单',
    HUM_METHOD_SELECTED_ONLY: '羞辱技法精选',
    PG_FORCE_SWITCH: '强制推进开关',
    PLAY_CLASS_SELECTED_ONLY: '玩法分类精选',
    PLAY_MENU_V40: '玩法总菜单',
    PLAY_TYPE_SELECTED: '选定玩法类型',
    content_pool_equip_misc: '杂项道具与装备池',
    outfit_single_lock: '服装穿搭（互斥）',
    outfit_femboy_lock: '男娘穿搭（互斥）',
    outfit_futa_lock: '扶她穿搭（互斥）',
    outfit_qos_lock: '黑桃穿搭（互斥）',
    outfit_extreme_lock: '极端着装（互斥）',
    position_detail_lock: '体位力学（互斥）',
    voice_moan_archetype: '呻吟声线（互斥）',
    voice_moan_general: '通用呻吟（互斥）',
    voice_dirtytalk_archetype: '骚话人设（互斥）',
    voice_dirtytalk_general: '通用骚话（互斥）',
    pool_symbol_emoji_rules: '对白符号（互斥）',
    detail_sensory_anatomy: '五感与解剖微距',
    detail_psychology_rebound: '心理滑坡与回弹',
    detail_spatial_theater: '空间与隔断微剧场',
    detail_dressing_ritual: '穿脱与半脱卡位',
    mid_core_bdsm_control: '核心总纲·束缚与控制（互斥）',
    mid_core_climax_fluid_anal: '核心总纲·高潮体液与后庭（互斥）',
    mid_core_persona_multi_ntr: '核心总纲·人设多人与绿帽（互斥）',
    mid_core_service_foot_space: '核心总纲·侍奉足部与空间（互斥）',
    mid_outline_fetish_dom_ntr: '导览提纲·恋物支配与暗流（互斥）',
    mid_outline_foot_outfit: '导览提纲·足部与穿搭（互斥）',
    mid_outline_scent_physio: '导览提纲·气味与生理（互斥）',
    mid_outline_sex_voice: '导览提纲·体位与声线（互斥）',
    optional_cot_mode: '可选思维链模式',
    optional_pov_mode: '可选视角镜头模式',
    optional_prose_style: '可选文风底色',
    play_combo_deck_lock: '四槽随机组合牌组（互斥）',
    play_task_organ_lock: '玩法任务与器官联动（互斥）',
    pool_fetish_accessories: '恋物单品与配饰',
    pool_oral_service: '口舌侍奉技法',
    pool_foot_worship_lick: '足部崇拜与压制',
    pool_foot_sock_material: '丝袜与鞋靴恋物',
    pool_shoe_sock_odor: '鞋袜气味细节',
    pool_underwear_scent_trace: '内衣气味与残留痕迹',
    pool_climax_fluid_physio: '高潮体液与生理',
    pool_anal_prostate: '后庭与前列腺开发',
    pool_latex_shibari_restraint: '绳缚与乳胶束缚',
    pool_edging_chastity: '寸止控射与锁精',
    pool_mind_pua_hypnosis: '催眠洗脑与心理博弈',
    pool_femdom_queen_mommy: '女尊支配与上位压制',
    pool_pet_slur_objectify: '物化驯养与称呼',
    pool_ntr_cuckold_stealth: '绿帽与隐奸暗流',
    pool_novel_bdsm_theater: '长篇调教剧场',
    pool_erotic_social_laws: '色情社会法则',
    pool_bodymod_fantasy_prop: '器物道具与改造',
    pool_multi_group: '多人几何互动',
    pool_persona_behavior_archetype: '性格原型与微动作',
    pool_writing_discipline: '分镜与生物力学纪律',
    pool_size_body_ruler: '身材尺寸与汗光色谱',
    pool_body_proportion: '身材比例与曲线微距',
    pool_cut_bust_diff: '身材剪裁与胸型反差',
    pool_skin_light_spectrum: '肤质汗光与色谱',
    pool_bbc_qos: '跨文化与黑桃玩法',
    pool_black_futa_mommy: '黑人扶她与母系特化',
    pool_kr_jp_white: '跨国气质反差',
    racial_fetish_card: '跨文化气质与恋物卡',
    pool_futa_giant: '扶她特化',
    pool_femboy_sissy: '男娘特化',
    pool_wlw_yuri: '百合互动',
    pool_mlm_bl: '男同与双男互动',
    pool_supernatural_element_sex: '超凡元素互动',
    pool_xiuse_cooking: '秀色特化',
    pool_r18g_extreme: '极端重口',
    vde_gaze_lens: '欲望视角镜头（互斥）',
    vde_prose_style: '精选文风底色',
    xiuse_deck_lock: '秀色牌组（互斥）',
    xiuse_outline_lock: '秀色提纲（互斥）',
});

let fastIndexData = null;
let fastIndexPromise = null;
let compiledIndex = null;
let contentByUid = null;
let contentLoadPromise = null;
let lastLocalScanReport = null;

function resolveAssetHref(relPath, fallbackUrl) {
    const ver = encodeURIComponent(FAST_INDEX_VERSION);
    try {
        if (import.meta && import.meta.url) {
            const url = new URL(relPath, import.meta.url);
            url.searchParams.set('v', FAST_INDEX_VERSION);
            return url.href;
        }
    } catch {
        // Fallback below
    }
    return `${fallbackUrl}?v=${ver}`;
}

async function gunzipBytesToJson(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.length >= 2 && !(u8[0] === 0x1f && u8[1] === 0x8b)) {
        return JSON.parse(new TextDecoder('utf-8').decode(u8));
    }
    if (typeof DecompressionStream === 'function') {
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([u8]).stream().pipeThrough(ds);
        const text = await new Response(stream).text();
        return JSON.parse(text);
    }
    // Node.js fallback for deterministic offline regression tests
    const zlib = await import('node:zlib');
    const buf = zlib.gunzipSync(Buffer.from(u8));
    return JSON.parse(buf.toString('utf8'));
}

async function fetchGzAssetJson(relPath, fallbackUrl) {
    const url = resolveAssetHref(relPath, fallbackUrl);
    if (typeof fetch === 'function') {
        try {
            const resp = await fetch(url);
            if (resp && resp.ok) {
                const arr = new Uint8Array(await resp.arrayBuffer());
                return await gunzipBytesToJson(arr);
            }
        } catch {
            // Fall through to Node fs fallback when running offline tests
        }
    }
    // Node.js direct disk fallback for local unit tests
    try {
        const fs = await import('node:fs');
        const path = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const here = path.dirname(fileURLToPath(import.meta.url));
        const diskPath = path.resolve(here, relPath);
        if (fs.existsSync(diskPath)) {
            return await gunzipBytesToJson(fs.readFileSync(diskPath));
        }
    } catch {
        // Browser environment without node:fs
    }
    return null;
}

function parseRegexString(raw) {
    const s = String(raw || '').trim();
    if (!s || s[0] !== '/') return null;
    const lastSlash = s.lastIndexOf('/');
    if (lastSlash <= 0) return null;
    const pattern = s.slice(1, lastSlash);
    const flags = s.slice(lastSlash + 1);
    if (!/^[dgimsuvy]*$/.test(flags)) return null;
    try {
        // Strip global/sticky flags so .test() stays stateless across repeated evaluations
        const safeFlags = flags.replace(/[gy]/g, '');
        return new RegExp(pattern, safeFlags);
    } catch {
        return null;
    }
}

/**
 * Compile fast index once into high-speed matcher structures:
 * 1. Deduplicates identical giant secondary regexes into ONE compiled base regex + O(1) L2 token check;
 * 2. Builds an inverted 2-char prefix index for primary substring keys so scanning 22,769 entries
 *    takes ~2-5ms (O(corpusLen) instead of O(60,000 * corpusLen)).
 */
function buildCompiledIndex(rawIdx) {
    const mutexSet = new Set(Array.isArray(rawIdx.mutexGroups) ? rawIdx.mutexGroups : []);
    // Structural outline / core summary / mega-deck groups always pick strictly 1
    for (const g of [
        'mid_core_bdsm_control',
        'mid_core_service_foot_space',
        'mid_core_climax_fluid_anal',
        'mid_core_persona_multi_ntr',
        'mid_outline_fetish_dom_ntr',
        'mid_outline_foot_outfit',
        'mid_outline_sex_voice',
        'mid_outline_scent_physio',
        'play_combo_deck_lock',
        'play_task_organ_lock',
    ]) {
        mutexSet.add(g);
    }

    const secTable = Array.isArray(rawIdx.sharedSecondaryTable) ? rawIdx.sharedSecondaryTable : [];
    const gateEmits = rawIdx.gateEmits && typeof rawIdx.gateEmits === 'object' ? rawIdx.gateEmits : {};

    // Extract common giant prefix+lookahead pattern: "/(BASE)(?=[\\s\\S]*⟦L2_X_Y⟧)/i"
    const baseRegexByPattern = new Map();
    const compiledSec = secTable.map((raw) => {
        const s = String(raw || '');
        const lookaheadMatch = s.match(/^\/(.+)\(\?=\\?\[\\s\\S\]\*(⟦L[12]_[0-9_]+⟧)\)\/([a-z]*)$/i);
        if (lookaheadMatch) {
            const basePat = lookaheadMatch[1];
            const reqTok = lookaheadMatch[2];
            const flags = (lookaheadMatch[3] || 'i').replace(/[gy]/g, '');
            const cacheKey = `${basePat}__${flags}`;
            if (!baseRegexByPattern.has(cacheKey)) {
                try {
                    baseRegexByPattern.set(cacheKey, { id: baseRegexByPattern.size, re: new RegExp(basePat, flags) });
                } catch {
                    baseRegexByPattern.set(cacheKey, null);
                }
            }
            const baseRec = baseRegexByPattern.get(cacheKey);
            if (baseRec) {
                return { kind: 'shared_base_token', baseId: baseRec.id, reqTok };
            }
        }
        if (/^⟦L[12]_[0-9_]+⟧$/.test(s)) {
            return { kind: 'token', tok: s };
        }
        const re = parseRegexString(s);
        if (re) return { kind: 'regex', re };
        return { kind: 'substr', low: s.toLowerCase() };
    });

    const sharedBaseRegexes = [];
    for (const rec of baseRegexByPattern.values()) {
        if (rec) sharedBaseRegexes[rec.id] = rec.re;
    }

    const entries = [];
    const entryByUid = new Map();
    const relayEntries = [];
    const constantEntries = [];

    // Inverted primary key lookup structures (built once at load)
    const tokenKeyToEntries = new Map();   // '⟦L2_x_y⟧' -> entry[]
    const singleCharToEntries = new Map(); // 1-char low key -> entry[]
    const prefix2KeyMap = new Map();       // 2-char prefix -> Map<fullLowKey, entry[]>
    const regexPrimaryEntries = [];        // entries that have at least 1 regex primary key
    const keyDocFreq = new Map();          // normalized term -> number of entries tagged with it

    const addToMapList = (map, k, item) => {
        let arr = map.get(k);
        if (!arr) { arr = []; map.set(k, arr); }
        arr.push(item);
    };

    const GATE_TOK_SCAN_RE = /⟦L([12])_(\d+)(?:_(\d+))?⟧/g;
    const collectGateTokens = (str, outSet) => {
        if (!str) return;
        GATE_TOK_SCAN_RE.lastIndex = 0;
        let m;
        while ((m = GATE_TOK_SCAN_RE.exec(String(str))) !== null) {
            outSet.add(m[0]);
            if (m[1] === '2' && m[2]) {
                outSet.add(`⟦L1_${m[2]}⟧`);
            }
        }
    };

    const bumpDocFreqFromPattern = (pat, seenTerms) => {
        const cleaned = String(pat || '').replace(/^\(\?:/, '').replace(/\)$/, '');
        if (!cleaned) return;
        for (const seg of cleaned.split('|')) {
            const lit = seg.trim().toLowerCase();
            if (!lit || lit.length > 24 || /[\\^$*+?.()[\]{}]/.test(lit)) continue;
            if (!seenTerms.has(lit)) {
                seenTerms.add(lit);
                keyDocFreq.set(lit, (keyDocFreq.get(lit) || 0) + 1);
            }
        }
    };

    for (const row of Array.isArray(rawIdx.entries) ? rawIdx.entries : []) {
        if (!Array.isArray(row) || row.length < 15) continue;
        const uid = Number(row[0]);
        const keys = Array.isArray(row[11]) ? row[11] : [];
        const compiledKeys = [];
        const regexKeys = [];
        const gateTokens = new Set();
        const secIds = Array.isArray(row[12]) ? row[12] : [];
        const reqGateUid = row.length >= 16 ? Number(row[15] || 0) : 0;

        for (const sid of secIds) {
            collectGateTokens(secTable[sid], gateTokens);
        }

        const isRelay = Boolean(gateEmits[String(uid)]) && Number(row[14]) <= 120;
        const item = {
            idxPos: entries.length,
            uid,
            comment: String(row[1] || ''),
            defaultDisable: row[2] === 1 || NON_BG_DEFAULT_OFF_UIDS.has(uid),
            constant: row[3] === 1,
            position: Number(row[4] ?? 4),
            depth: Number(row[5] ?? 3),
            order: Number(row[6] ?? 100),
            group: String(row[7] || ''),
            groupWeight: Math.max(1, Number(row[8] ?? 100)),
            selective: row[9] === 1,
            selectiveLogic: Number(row[10] ?? 0),
            keys,
            compiledKeys,
            regexKeys,
            secIds,
            v9Core: row[13] === 1,
            charLen: Number(row[14] || 0),
            reqGateUid: Number.isFinite(reqGateUid) ? reqGateUid : 0,
            gateTokens,
            isRelay,
            emits: gateEmits[String(uid)] || null,
        };

        const seenFreqTerms = new Set();
        for (const k of keys) {
            const ks = String(k || '').trim();
            if (!ks) continue;
            collectGateTokens(ks, gateTokens);
            if (/^⟦L[12]_[0-9_]+⟧$/.test(ks)) {
                compiledKeys.push({ kind: 'token', tok: ks });
                if (!isRelay && !item.constant) addToMapList(tokenKeyToEntries, ks, item);
            } else {
                const lookMatch = ks.match(/^\/(.+)\(\?=\\?\[\\s\\S\]\*(⟦L[12]_[0-9_]+⟧)\)\/([a-z]*)$/i);
                if (lookMatch) {
                    try {
                        const baseRe = new RegExp(lookMatch[1], (lookMatch[3] || 'i').replace(/[gy]/g, ''));
                        const rec = { kind: 'regex_token', re: baseRe, reqTok: lookMatch[2] };
                        compiledKeys.push(rec);
                        regexKeys.push(rec);
                        if (!isRelay && !item.constant) bumpDocFreqFromPattern(lookMatch[1], seenFreqTerms);
                    } catch { /* ignore invalid regex */ }
                } else {
                    const re = parseRegexString(ks);
                    if (re) {
                        const rec = { kind: 'regex', re };
                        compiledKeys.push(rec);
                        regexKeys.push(rec);
                        if (!isRelay && !item.constant) bumpDocFreqFromPattern(re.source, seenFreqTerms);
                    } else {
                        const low = ks.toLowerCase();
                        compiledKeys.push({ kind: 'substr', low });
                        if (!isRelay && !item.constant) {
                            if (!seenFreqTerms.has(low)) {
                                seenFreqTerms.add(low);
                                keyDocFreq.set(low, (keyDocFreq.get(low) || 0) + 1);
                            }
                            if (low.length === 1) {
                                addToMapList(singleCharToEntries, low, item);
                            } else {
                                const p2 = low.slice(0, 2);
                                let sub = prefix2KeyMap.get(p2);
                                if (!sub) { sub = new Map(); prefix2KeyMap.set(p2, sub); }
                                addToMapList(sub, low, item);
                            }
                        }
                    }
                }
            }
        }

        entries.push(item);
        entryByUid.set(uid, item);
        if (isRelay) relayEntries.push(item);
        else if (item.constant) constantEntries.push(item);
        else if (regexKeys.length > 0) regexPrimaryEntries.push(item);
    }

    // Freeze prefix2KeyMap inner maps into flat arrays for ultra-fast tight loop
    const prefix2Buckets = new Map();
    for (const [p2, subMap] of prefix2KeyMap.entries()) {
        const list = [];
        for (const [lowKey, entryList] of subMap.entries()) {
            list.push({ lowKey, len: lowKey.length, entries: entryList });
        }
        prefix2Buckets.set(p2, list);
    }

    return {
        version: rawIdx.version || FAST_INDEX_VERSION,
        mutexSet,
        compiledSec,
        sharedBaseRegexes,
        entries,
        entryByUid,
        relayEntries,
        constantEntries,
        tokenKeyToEntries,
        singleCharToEntries,
        prefix2Buckets,
        regexPrimaryEntries,
        keyDocFreq,
    };
}

export async function ensureFastIndexLoaded({ force = false } = {}) {
    if (compiledIndex && !force) return compiledIndex;
    if (fastIndexPromise && !force) return fastIndexPromise;
    fastIndexPromise = (async () => {
        const raw = await fetchGzAssetJson('../assets/vde_fast_index.json.gz', FAST_INDEX_FALLBACK_URL);
        if (raw && Array.isArray(raw.entries)) {
            fastIndexData = raw;
            compiledIndex = buildCompiledIndex(raw);
            return compiledIndex;
        }
        return null;
    })();
    try {
        return await fastIndexPromise;
    } finally {
        fastIndexPromise = null;
    }
}

export async function ensureContentStoreLoaded({ force = false } = {}) {
    if (contentByUid && !force) return contentByUid;
    if (contentLoadPromise && !force) return contentLoadPromise;
    contentLoadPromise = (async () => {
        const raw = await fetchGzAssetJson('../assets/vanessa_builtin_worldbook_v1_1.json.gz', FULL_BOOK_FALLBACK_URL);
        if (raw && raw.entries && typeof raw.entries === 'object') {
            const map = new Map();
            for (const ent of Object.values(raw.entries)) {
                if (!ent || typeof ent !== 'object') continue;
                const uid = Number(ent.uid);
                if (!Number.isFinite(uid)) continue;
                map.set(uid, String(ent.content || ''));
            }
            contentByUid = map;
            return contentByUid;
        }
        return null;
    })();
    try {
        return await contentLoadPromise;
    } finally {
        contentLoadPromise = null;
    }
}

export async function ensureLocalScannerFullyReady({ force = false } = {}) {
    const [idx, store] = await Promise.all([
        ensureFastIndexLoaded({ force }),
        ensureContentStoreLoaded({ force }),
    ]);
    return Boolean(idx && store && store.size > 0);
}

export function isFastIndexReady() {
    return Boolean(compiledIndex);
}

export function isContentStoreReady() {
    return Boolean(contentByUid && contentByUid.size > 0);
}

export function getFastIndexEntryMeta(uid) {
    return compiledIndex?.entryByUid?.get(Number(uid)) || null;
}

export function getLocalEntryContentSync(uid, localOverrides = null) {
    const u = Number(uid);
    if (localOverrides && typeof localOverrides[String(u)]?.content === 'string') {
        return localOverrides[String(u)].content;
    }
    return contentByUid?.get(u) ?? null;
}

export function setLocalEntryContentCache(uid, content) {
    const u = Number(uid);
    if (!Number.isFinite(u)) return;
    if (!contentByUid) contentByUid = new Map();
    contentByUid.set(u, String(content || ''));
    const meta = compiledIndex?.entryByUid?.get(u);
    if (meta) meta.charLen = String(content || '').length;
}

/**
 * Update in-memory fast-index metadata (comment/keys/content) immediately after a local edit
 * so live scanning, lexicon search, and worldbook export all see the updated entry at 0ms.
 */
export function updateLocalIndexEntryMeta(uid, patch = {}) {
    const u = Number(uid);
    if (!Number.isFinite(u) || !patch || typeof patch !== 'object') return false;
    if (patch.content !== undefined) {
        setLocalEntryContentCache(u, patch.content);
    }
    if (!compiledIndex) return false;
    const item = compiledIndex.entryByUid.get(u);
    if (!item) return false;

    if (patch.comment !== undefined) {
        item.comment = String(patch.comment);
    }
    if (patch.key !== undefined || patch.keys !== undefined) {
        const rawKeys = patch.key !== undefined ? patch.key : patch.keys;
        const nextKeys = Array.isArray(rawKeys)
            ? rawKeys.map(k => String(k).trim()).filter(Boolean)
            : String(rawKeys || '').split(/[,，\n]/).map(k => k.trim()).filter(Boolean);
        item.keys = [...nextKeys];
        item.compiledKeys = [];
        item.regexKeys = [];
        for (const ks of nextKeys) {
            if (/^⟦L[12]_[0-9_]+⟧$/.test(ks)) {
                item.compiledKeys.push({ kind: 'token', tok: ks });
                item.gateTokens?.add?.(ks);
            } else {
                const lookMatch = ks.match(/^\/(.+)\(\?=\\?\[\\s\\S\]\*(⟦L[12]_[0-9_]+⟧)\)\/([a-z]*)$/i);
                if (lookMatch) {
                    try {
                        const baseRe = new RegExp(lookMatch[1], (lookMatch[3] || 'i').replace(/[gy]/g, ''));
                        const rec = { kind: 'regex_token', re: baseRe, reqTok: lookMatch[2] };
                        item.compiledKeys.push(rec);
                        item.regexKeys.push(rec);
                    } catch { /* ignore */ }
                } else {
                    const re = parseRegexString(ks);
                    if (re) {
                        const rec = { kind: 'regex', re };
                        item.compiledKeys.push(rec);
                        item.regexKeys.push(rec);
                    } else {
                        const low = ks.toLowerCase();
                        item.compiledKeys.push({ kind: 'substr', low });
                        if (!item.isRelay && !item.constant) {
                            if (low.length === 1) {
                                let arr = compiledIndex.singleCharToEntries.get(low);
                                if (!arr) { arr = []; compiledIndex.singleCharToEntries.set(low, arr); }
                                if (!arr.includes(item)) arr.push(item);
                            } else if (low.length >= 2) {
                                const p2 = low.slice(0, 2);
                                let bucket = compiledIndex.prefix2Buckets.get(p2);
                                if (!bucket) { bucket = []; compiledIndex.prefix2Buckets.set(p2, bucket); }
                                let rec = bucket.find(b => b.lowKey === low);
                                if (!rec) { rec = { lowKey: low, len: low.length, entries: [] }; bucket.push(rec); }
                                if (!rec.entries.includes(item)) rec.entries.push(item);
                            }
                        }
                    }
                }
            }
        }
        if (item.regexKeys.length > 0 && !item.isRelay && !item.constant && !compiledIndex.regexPrimaryEntries.includes(item)) {
            compiledIndex.regexPrimaryEntries.push(item);
        }
    }
    return true;
}

export function getFastIndexSummaryStats() {
    if (!compiledIndex) return { ready: false, totalEntries: 0, contentReady: isContentStoreReady() };
    return {
        ready: true,
        version: compiledIndex.version,
        totalEntries: compiledIndex.entries.length,
        mutexGroupCount: compiledIndex.mutexSet.size,
        dedupedSecondaryCount: compiledIndex.compiledSec.length,
        contentReady: isContentStoreReady(),
    };
}

export function getLastLocalScanReport() {
    return lastLocalScanReport;
}

export function resetLocalScannerForTest() {
    lastLocalScanReport = null;
}

/**
 * Resolve effective enabled state for any UID against user's live `de.uidStates`.
 */
function isEntryEnabled(item, uidStates) {
    const key = String(item.uid);
    if (uidStates && Object.prototype.hasOwnProperty.call(uidStates, key)) {
        return Boolean(uidStates[key]);
    }
    return !item.defaultDisable;
}

/**
 * 2-pass L1 -> L2 gate token resolution (0.05ms, exact parity with SillyTavern recursive gates).
 */
function resolveActiveGateTokens(idx, uidStates) {
    const activeTokens = new Set();
    // Pass 1: Constant L1 relay gates (e.g. 4901..4909, 4950)
    for (const r of idx.relayEntries) {
        if (!r.constant || !isEntryEnabled(r, uidStates)) continue;
        if (Array.isArray(r.emits)) {
            for (const tok of r.emits) activeTokens.add(tok);
        }
    }
    // Pass 2: Keyword L2 relay gates (e.g. 4910..4961 triggered by ⟦L1_x⟧)
    for (const r of idx.relayEntries) {
        if (r.constant || !isEntryEnabled(r, uidStates)) continue;
        const hit = r.compiledKeys.some(k => k.kind === 'token' && activeTokens.has(k.tok));
        if (hit && Array.isArray(r.emits)) {
            for (const tok of r.emits) activeTokens.add(tok);
        }
    }
    return activeTokens;
}

function weightedPickWithoutReplacement(candidates, count, rng = Math.random, latestBoostByUid = null) {
    const picked = [];
    const target = Math.min(count, candidates.length);
    if (target <= 0) return picked;
    const getBoost = (uid) => {
        if (!latestBoostByUid) return 1.0;
        if (latestBoostByUid instanceof Map) return latestBoostByUid.get(uid) || 1.0;
        if (latestBoostByUid instanceof Set) return latestBoostByUid.has(uid) ? 18.0 : 1.0;
        return 1.0;
    };

    const drawFromPool = (subPool, need) => {
        const pool = [...subPool];
        const take = Math.min(need, pool.length);
        for (let k = 0; k < take; k++) {
            let totalW = 0;
            for (const c of pool) {
                const w = Math.max(1, c.groupWeight) * (c.v9Core ? 1.35 : 1.0) * getBoost(c.uid);
                totalW += w;
            }
            let r = rng() * totalW;
            let chosenIdx = pool.length - 1;
            for (let i = 0; i < pool.length; i++) {
                const w = Math.max(1, pool[i].groupWeight) * (pool[i].v9Core ? 1.35 : 1.0) * getBoost(pool[i].uid);
                r -= w;
                if (r <= 0) {
                    chosenIdx = i;
                    break;
                }
            }
            picked.push(pool[chosenIdx]);
            pool.splice(chosenIdx, 1);
        }
    };

    // Tiered priority draw: direct title hit (×45) > low-freq specific key (×18) > generic co-tag (×3.5) / baseline (×1)
    const tierTitle = [];
    const tierSpecific = [];
    const tierRest = [];
    for (const c of candidates) {
        const b = getBoost(c.uid);
        if (b >= 40) tierTitle.push(c);
        else if (b >= 15) tierSpecific.push(c);
        else tierRest.push(c);
    }

    if (tierTitle.length > 0 && picked.length < target) {
        drawFromPool(tierTitle, target - picked.length);
    }
    if (tierSpecific.length > 0 && picked.length < target) {
        drawFromPool(tierSpecific, target - picked.length);
    }
    if (tierRest.length > 0 && picked.length < target) {
        drawFromPool(tierRest, target - picked.length);
    }
    return picked;
}

/**
 * Execute an ultra-fast 0-API local scan across all 22,769 entries against recent chat + active Sigea lore.
 *
 * @param {object} opts
 * @param {string} opts.scanCorpus - Recent chat floors + already-triggered Sigea character lorebook text
 * @param {string} [opts.latestUserText=''] - Isolated net text of the latest player message for top-pool priority & tiered boost (×45/×18/×3.5)
 * @param {object} opts.uidStates - DesireEngine uidStates map
 * @param {string} [opts.drawMode='4c_inspire_3'] - 'v9_stable_1' | '4c_inspire_3'
 * @param {number} [opts.maxTurnEntries=12] - Global hard cap on non-constant entries per turn
 * @param {number} [opts.maxTurnChars=15000] - Global hard cap on non-constant injected chars per turn
 * @param {Set<number>|number[]} [opts.excludeUids] - UIDs already handled by stitch-point authority block (anti-duplicate)
 * @param {object} [opts.localOverrides] - Optional per-UID user edited content overrides
 * @param {string} [opts.userName=''] - Active player name for local macro expansion
 * @param {string} [opts.charName=''] - Active character name for local macro expansion
 * @param {function} [opts.rng] - Optional deterministic RNG for unit testing
 */
export function scanWorldbookLocal({
    scanCorpus = '',
    latestUserText = '',
    uidStates = {},
    drawMode = '4c_inspire_3',
    maxTurnEntries = 12,
    maxTurnChars = 15000,
    excludeUids = null,
    localOverrides = null,
    userName = '',
    charName = '',
    rng = Math.random,
} = {}) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!compiledIndex) {
        return {
            ok: false,
            reason: 'index_not_loaded',
            elapsedMs: 0,
            constantBlock: '',
            knowledgeBlock: '',
            selectedEntries: [],
            report: null,
        };
    }

    const idx = compiledIndex;
    const stCtx = getSTContext();
    const resolvedUserName = String(userName || stCtx?.name1 || '').trim();
    const resolvedCharName = String(charName || stCtx?.characters?.[stCtx?.characterId]?.name || stCtx?.name2 || '').trim();
    const latestUserClean = String(latestUserText || '').trim();
    const latestUserLow = latestUserClean.toLowerCase();
    const rawCorpus = String(scanCorpus || '');
    const corpus = latestUserClean && !rawCorpus.includes(latestUserClean)
        ? (rawCorpus ? `${rawCorpus}\n\n${latestUserClean}` : latestUserClean)
        : rawCorpus;
    const corpusLow = corpus.toLowerCase();
    const excludeSet = new Set(Array.isArray(excludeUids) ? excludeUids.map(Number) : (excludeUids instanceof Set ? [...excludeUids].map(Number) : []));
    const activeTokens = resolveActiveGateTokens(idx, uidStates);
    const latestHitUids = new Set();
    const latestBoostByUid = new Map();

    const computeLatestUserBoost = (item) => {
        if (!latestUserClean) return 0;
        let matchedAny = false;
        let hasLowFreqKey = false;
        const matchedTerms = [];
        for (let k = 0; k < item.compiledKeys.length; k++) {
            const ck = item.compiledKeys[k];
            if (ck.kind === 'substr') {
                if (ck.low.length > 0 && latestUserLow.includes(ck.low)) {
                    matchedAny = true;
                    const df = idx.keyDocFreq?.get(ck.low) || 1;
                    if (df <= 300) hasLowFreqKey = true;
                    if (ck.low.length >= 2) matchedTerms.push(ck.low);
                }
            } else if (ck.kind === 'regex') {
                const m = ck.re.exec(latestUserClean);
                if (m) {
                    matchedAny = true;
                    const hitStr = String(m[0] || '').trim().toLowerCase();
                    const df = hitStr ? (idx.keyDocFreq?.get(hitStr) || 1) : 1;
                    if (df <= 300) hasLowFreqKey = true;
                    if (hitStr.length >= 2) matchedTerms.push(hitStr);
                }
            } else if (ck.kind === 'regex_token') {
                if (activeTokens.has(ck.reqTok)) {
                    const m = ck.re.exec(latestUserClean);
                    if (m) {
                        matchedAny = true;
                        const hitStr = String(m[0] || '').trim().toLowerCase();
                        const df = hitStr ? (idx.keyDocFreq?.get(hitStr) || 1) : 1;
                        if (df <= 300) hasLowFreqKey = true;
                        if (hitStr.length >= 2) matchedTerms.push(hitStr);
                    }
                }
            }
        }
        if (!matchedAny) return 0;
        const commentLow = String(item.comment || '').toLowerCase();
        if (commentLow && matchedTerms.some(t => commentLow.includes(t))) {
            return 45.0;
        }
        if (hasLowFreqKey) {
            return 18.0;
        }
        return 3.5;
    };

    // Per-turn memoization caches for shared base regexes & secondary matchers
    const baseEvalCache = new Int8Array(idx.sharedBaseRegexes.length).fill(-1);
    const secEvalCache = new Int8Array(idx.compiledSec.length).fill(-1);

    const evalBaseRegex = (baseId) => {
        if (baseEvalCache[baseId] !== -1) return baseEvalCache[baseId] === 1;
        const re = idx.sharedBaseRegexes[baseId];
        const hit = Boolean(re && re.test(corpus));
        baseEvalCache[baseId] = hit ? 1 : 0;
        return hit;
    };

    const evalSecondary = (secId) => {
        if (secEvalCache[secId] !== -1) return secEvalCache[secId] === 1;
        const m = idx.compiledSec[secId];
        let hit = false;
        if (m) {
            if (m.kind === 'shared_base_token') {
                hit = activeTokens.has(m.reqTok) && evalBaseRegex(m.baseId);
            } else if (m.kind === 'token') {
                hit = activeTokens.has(m.tok);
            } else if (m.kind === 'regex') {
                hit = m.re.test(corpus);
            } else if (m.kind === 'substr') {
                hit = m.low.length > 0 && corpusLow.includes(m.low);
            }
        }
        secEvalCache[secId] = hit ? 1 : 0;
        return hit;
    };

    const matchSecondaryRule = (item) => {
        if (!item.selective || item.secIds.length === 0) return true;
        const logic = item.selectiveLogic;
        if (logic === 0) {
            for (const sid of item.secIds) if (evalSecondary(sid)) return true;
            return false;
        }
        if (logic === 1) {
            for (const sid of item.secIds) if (!evalSecondary(sid)) return true;
            return false;
        }
        if (logic === 2) {
            for (const sid of item.secIds) if (evalSecondary(sid)) return false;
            return true;
        }
        if (logic === 3) {
            for (const sid of item.secIds) if (!evalSecondary(sid)) return false;
            return true;
        }
        return true;
    };

    const isGateExplicitlyOn = (u) => Boolean(uidStates && uidStates[String(u)] === true);
    const isGateExplicitlyOff = (u) => Boolean(uidStates && uidStates[String(u)] === false);
    const isReqGateAllowed = (reqGateUid) => {
        if (!reqGateUid || reqGateUid <= 0) return true;
        if (isGateExplicitlyOn(reqGateUid)) return true;
        if (isGateExplicitlyOff(reqGateUid)) return false;
        if (reqGateUid === 4941) {
            return isGateExplicitlyOn(4916) || isGateExplicitlyOn(4917) || isGateExplicitlyOn(4908);
        }
        if (reqGateUid === 4942 || reqGateUid === 4943 || reqGateUid === 4944) {
            return isGateExplicitlyOn(4908);
        }
        if (reqGateUid === 4948 || reqGateUid === 4951) {
            return isGateExplicitlyOn(4909);
        }
        return false;
    };
    const isGroupAllowedByMasterGates = (grp) => {
        if (!grp) return true;
        if (grp === 'pool_futa_giant' || grp === 'outfit_futa_lock') {
            return isGateExplicitlyOn(4941) || isGateExplicitlyOn(4916) || (!isGateExplicitlyOff(4941) && isGateExplicitlyOn(4908));
        }
        if (grp === 'pool_femboy_sissy' || grp === 'outfit_femboy_lock') {
            return isGateExplicitlyOn(4941) || isGateExplicitlyOn(4917) || (!isGateExplicitlyOff(4941) && isGateExplicitlyOn(4908));
        }
        if (grp === 'pool_bbc_qos' || grp === 'outfit_qos_lock' || grp === 'pool_black_futa_mommy') {
            return isGateExplicitlyOn(4944) || (!isGateExplicitlyOff(4944) && isGateExplicitlyOn(4908));
        }
        if (grp === 'pool_kr_jp_white' || grp === 'racial_fetish_card') {
            return isGateExplicitlyOn(4942) || isGateExplicitlyOn(4943) || isGateExplicitlyOn(4960) || (!isGateExplicitlyOff(4942) && isGateExplicitlyOn(4908));
        }
        if (grp === 'pool_wlw_yuri') {
            return isGateExplicitlyOn(4946);
        }
        if (grp === 'pool_mlm_bl') {
            return isGateExplicitlyOn(4947);
        }
        if (grp === 'pool_xiuse_cooking' || grp === 'xiuse_deck_lock' || grp === 'xiuse_outline_lock') {
            return isGateExplicitlyOn(4948) || (!isGateExplicitlyOff(4948) && isGateExplicitlyOn(4909));
        }
        if (grp === 'pool_r18g_extreme' || grp === 'outfit_extreme_lock') {
            return isGateExplicitlyOn(4951) || (!isGateExplicitlyOff(4951) && isGateExplicitlyOn(4909));
        }
        return true;
    };

    // 1. Constant entries (always checked in O(constantEntries.length) ~ 150 items)
    const constantHits = [];
    for (const item of idx.constantEntries) {
        if (excludeSet.has(item.uid)) continue;
        if (!isEntryEnabled(item, uidStates)) continue;
        if (!isReqGateAllowed(item.reqGateUid)) continue;
        if (!isGroupAllowedByMasterGates(item.group)) continue;
        constantHits.push(item);
    }
    constantHits.sort((a, b) => b.order - a.order);

    // 2. Inverted-index primary key scan in O(corpusLen) (~2-5ms across 22,769 entries!)
    const seenPrimary = new Uint8Array(idx.entries.length);
    const primaryHitEntries = [];
    const markPrimaryHit = (list) => {
        for (let j = 0; j < list.length; j++) {
            const it = list[j];
            if (seenPrimary[it.idxPos] === 0) {
                seenPrimary[it.idxPos] = 1;
                primaryHitEntries.push(it);
            }
        }
    };

    // 2a. Active L1/L2 token primary keys
    for (const tok of activeTokens) {
        const list = idx.tokenKeyToEntries.get(tok);
        if (list) markPrimaryHit(list);
    }

    // 2b. Single-char & 2-char prefix inverted scan over corpusLow (deduping checked prefixes/keys)
    const checkedP2 = new Set();
    const checkedC1 = new Set();
    const cLen = corpusLow.length;
    for (let i = 0; i < cLen; i++) {
        const ch = corpusLow[i];
        if (idx.singleCharToEntries.size > 0 && !checkedC1.has(ch)) {
            checkedC1.add(ch);
            const list1 = idx.singleCharToEntries.get(ch);
            if (list1) markPrimaryHit(list1);
        }
        if (i + 1 < cLen) {
            const p2 = corpusLow.slice(i, i + 2);
            if (!checkedP2.has(p2)) {
                checkedP2.add(p2);
                const bucket = idx.prefix2Buckets.get(p2);
                if (bucket) {
                    for (let b = 0; b < bucket.length; b++) {
                        const rec = bucket[b];
                        if (rec.len === 2 || corpusLow.includes(rec.lowKey)) {
                            markPrimaryHit(rec.entries);
                        }
                    }
                }
            }
        }
    }

    // 2c. Regex primary keys (only the small subset of entries with regex primary keys; O(1) gate-token short-circuit)
    for (let i = 0; i < idx.regexPrimaryEntries.length; i++) {
        const it = idx.regexPrimaryEntries[i];
        if (seenPrimary[it.idxPos] !== 0) continue;
        if (excludeSet.has(it.uid) || !isEntryEnabled(it, uidStates)) continue;
        for (let r = 0; r < it.regexKeys.length; r++) {
            const rk = it.regexKeys[r];
            if (rk.kind === 'regex_token') {
                if (activeTokens.has(rk.reqTok) && rk.re.test(corpus)) {
                    seenPrimary[it.idxPos] = 1;
                    primaryHitEntries.push(it);
                    break;
                }
            } else if (rk.re.test(corpus)) {
                seenPrimary[it.idxPos] = 1;
                primaryHitEntries.push(it);
                break;
            }
        }
    }

    // 3. Filter primary hits by enabled state, excludeSet, row[15] reqGateUid, non-BG master gates, and memoized secondary rules
    const matchedByGroup = new Map();
    let totalMatchedCandidates = 0;
    for (let i = 0; i < primaryHitEntries.length; i++) {
        const item = primaryHitEntries[i];
        if (excludeSet.has(item.uid)) continue;
        if (!isEntryEnabled(item, uidStates)) continue;
        if (!isReqGateAllowed(item.reqGateUid)) continue;
        if (!isGroupAllowedByMasterGates(item.group)) continue;
        if (!matchSecondaryRule(item)) continue;

        if (latestUserClean) {
            const boost = computeLatestUserBoost(item);
            if (boost > 0) {
                latestHitUids.add(item.uid);
                latestBoostByUid.set(item.uid, boost);
            }
        }

        totalMatchedCandidates++;
        const grpKey = item.group || `__ungrouped_${item.uid}`;
        let list = matchedByGroup.get(grpKey);
        if (!list) {
            list = [];
            matchedByGroup.set(grpKey, list);
        }
        list.push(item);
    }

    // 4. Stratified pool sampling: Mutex pools strictly 1, Inspire pools 1 (V9 stable) or 3-pick menu (4C inspire)
    const isInspireMode = drawMode === '4c_inspire_3';
    const hardEntryCap = Math.max(4, Math.min(24, parseInt(maxTurnEntries, 10) || (isInspireMode ? 14 : 10)));
    const hardCharCap = Math.max(4000, Math.min(36000, parseInt(maxTurnChars, 10) || (isInspireMode ? 22000 : 14000)));

    const PRIMARY_MUTEX_PRIORITY = new Set([
        'outfit_single_lock',
        'outfit_femboy_lock',
        'outfit_futa_lock',
        'outfit_qos_lock',
        'position_detail_lock',
        'voice_moan_archetype',
        'voice_dirtytalk_archetype',
    ]);

    const mutexBundles = [];
    const inspireBundles = [];
    for (const [grpName, cands] of matchedByGroup.entries()) {
        const isMutex = idx.mutexSet.has(grpName) || grpName.startsWith('__ungrouped_');
        let bestOrder = 0;
        let hasV9 = false;
        let latestHitCount = 0;
        let bestLatestBoost = 0;
        for (const c of cands) {
            if (c.order > bestOrder) bestOrder = c.order;
            if (c.v9Core) hasV9 = true;
            if (latestHitUids.has(c.uid)) {
                latestHitCount++;
                const bVal = latestBoostByUid.get(c.uid) || 0;
                if (bVal > bestLatestBoost) bestLatestBoost = bVal;
            }
        }
        const hasLatestUserHit = latestHitCount > 0;
        const isPrimaryMutex = PRIMARY_MUTEX_PRIORITY.has(grpName);
        const isOutline = grpName.startsWith('mid_outline_') || grpName.startsWith('mid_core_') || grpName.startsWith('__ungrouped_');
        const b = {
            grpName,
            isMutex,
            isPrimaryMutex,
            isOutline,
            hasLatestUserHit,
            latestHitCount,
            bestLatestBoost,
            cands,
            bestOrder,
            hasV9,
            tieBreak: rng(),
        };
        if (isMutex) mutexBundles.push(b);
        else inspireBundles.push(b);
    }

    mutexBundles.sort((a, b) => {
        if (a.isOutline !== b.isOutline) return a.isOutline ? 1 : -1;
        if (a.hasLatestUserHit !== b.hasLatestUserHit) return a.hasLatestUserHit ? -1 : 1;
        if (a.hasLatestUserHit && b.bestLatestBoost !== a.bestLatestBoost) return b.bestLatestBoost - a.bestLatestBoost;
        if (a.isPrimaryMutex !== b.isPrimaryMutex) return a.isPrimaryMutex ? -1 : 1;
        if (a.hasV9 !== b.hasV9) return a.hasV9 ? -1 : 1;
        if (b.bestOrder !== a.bestOrder) return b.bestOrder - a.bestOrder;
        if (b.latestHitCount !== a.latestHitCount) return b.latestHitCount - a.latestHitCount;
        return a.tieBreak - b.tieBreak;
    });
    inspireBundles.sort((a, b) => {
        if (a.hasLatestUserHit !== b.hasLatestUserHit) return a.hasLatestUserHit ? -1 : 1;
        if (a.hasLatestUserHit && b.bestLatestBoost !== a.bestLatestBoost) return b.bestLatestBoost - a.bestLatestBoost;
        if (a.hasV9 !== b.hasV9) return a.hasV9 ? -1 : 1;
        if (b.bestOrder !== a.bestOrder) return b.bestOrder - a.bestOrder;
        if (b.latestHitCount !== a.latestHitCount) return b.latestHitCount - a.latestHitCount;
        return a.tieBreak - b.tieBreak;
    });

    // Reserve dedicated entry + char budgets so mutex outlines NEVER starve 4C 3-pick inspire menus!
    const mutexEntryCap = isInspireMode
        ? Math.min(mutexBundles.length, Math.max(3, Math.floor(hardEntryCap * 0.4)))
        : Math.min(mutexBundles.length, Math.max(4, Math.floor(hardEntryCap * 0.6)));
    const mutexCharCap = isInspireMode ? Math.floor(hardCharCap * 0.45) : Math.floor(hardCharCap * 0.65);

    const mutexPicks = [];
    const inspirePicks = [];
    const selectedNonConst = [];
    let usedChars = 0;

    const expandEntryBody = (raw) => expandLocalPromptMacros(raw, {
        userName: resolvedUserName,
        charName: resolvedCharName,
        uidStates,
        rng,
    });

    // 4a. Pick strictly 1 from top mutex pools (latest user hits first, outfits/positions/voices next, outlines last)
    for (let i = 0; i < mutexBundles.length && mutexPicks.length < mutexEntryCap; i++) {
        const b = mutexBundles[i];
        if (selectedNonConst.length >= hardEntryCap || usedChars >= mutexCharCap) break;
        const chosen = weightedPickWithoutReplacement(b.cands, 1, rng, latestBoostByUid);
        const item = chosen[0];
        if (!item) continue;
        const rawTxt = getLocalEntryContentSync(item.uid, localOverrides);
        if (!rawTxt || !rawTxt.trim()) continue;
        const txt = expandEntryBody(rawTxt);
        if (!txt || !txt.trim()) continue;
        const len = txt.length;
        if (mutexPicks.length > 0 && usedChars + len > mutexCharCap) continue;
        usedChars += len;
        selectedNonConst.push({ ...item, content: txt });
        mutexPicks.push({
            group: b.grpName,
            groupLabel: GROUP_DISPLAY_LABELS[b.grpName] || b.grpName,
            poolSize: b.cands.length,
            uid: item.uid,
            comment: item.comment,
            charLen: len,
            v9Core: item.v9Core,
            hitLatestUser: latestHitUids.has(item.uid),
            latestBoost: latestBoostByUid.get(item.uid) || 1,
        });
    }

    // 4b. Pick from inspire/play/detail pools (3 candidates per pool in 4c_inspire_3; 1 per pool in v9_stable_1)
    const inspireQuota = isInspireMode ? 3 : 1;
    for (const b of inspireBundles) {
        if (selectedNonConst.length >= hardEntryCap || usedChars >= hardCharCap) break;
        const remainingSlots = hardEntryCap - selectedNonConst.length;
        const drawCount = Math.min(inspireQuota, remainingSlots, b.cands.length);
        if (drawCount <= 0) continue;
        const chosen = weightedPickWithoutReplacement(b.cands, drawCount, rng, latestBoostByUid);
        const acceptedForPool = [];
        for (const item of chosen) {
            const rawTxt = getLocalEntryContentSync(item.uid, localOverrides);
            if (!rawTxt || !rawTxt.trim()) continue;
            const txt = expandEntryBody(rawTxt);
            if (!txt || !txt.trim()) continue;
            const len = txt.length;
            if (selectedNonConst.length > 0 && usedChars + len > hardCharCap) continue;
            usedChars += len;
            selectedNonConst.push({ ...item, content: txt });
            acceptedForPool.push({
                uid: item.uid,
                comment: item.comment,
                charLen: len,
                v9Core: item.v9Core,
                hitLatestUser: latestHitUids.has(item.uid),
                latestBoost: latestBoostByUid.get(item.uid) || 1,
            });
        }
        if (acceptedForPool.length > 0) {
            inspirePicks.push({
                group: b.grpName,
                groupLabel: GROUP_DISPLAY_LABELS[b.grpName] || b.grpName,
                poolSize: b.cands.length,
                hasLatestUserHit: b.hasLatestUserHit,
                picked: acceptedForPool,
            });
        }
    }

    const groupBundles = [...mutexBundles, ...inspireBundles];

    // Format constant block (UID 0 etc.) with macro expansion
    const constantItemsReport = [];
    const constantParts = [];
    const expandedConstantEntries = [];
    for (const c of constantHits) {
        const rawTxt = getLocalEntryContentSync(c.uid, localOverrides);
        if (!rawTxt || !rawTxt.trim()) continue;
        const txt = expandEntryBody(rawTxt).trim();
        if (!txt) continue;
        constantParts.push(txt);
        expandedConstantEntries.push({ ...c, content: txt });
        constantItemsReport.push({ uid: c.uid, comment: c.comment, charLen: txt.length });
    }
    const constantBlock = constantParts.join('\n\n');

    // Format knowledge block (Mutex core + 4C Inspire candidate menus)
    const knowledgeSections = [];
    const mutexTextParts = [];
    const inspireGroupMap = new Map();

    for (const s of selectedNonConst) {
        const isMutex = idx.mutexSet.has(s.group) || !s.group || s.group.startsWith('__ungrouped_');
        if (isMutex || !isInspireMode) {
            mutexTextParts.push(`【${s.comment || `UID#${s.uid}`}】\n${s.content.trim()}`);
        } else {
            let arr = inspireGroupMap.get(s.group);
            if (!arr) {
                arr = [];
                inspireGroupMap.set(s.group, arr);
            }
            arr.push(s);
        }
    }

    if (mutexTextParts.length > 0) {
        knowledgeSections.push(mutexTextParts.join('\n\n'));
    }

    if (inspireGroupMap.size > 0) {
        const menuParts = [];
        for (const [grpName, items] of inspireGroupMap.entries()) {
            const label = GROUP_DISPLAY_LABELS[grpName] || grpName;
            if (items.length === 1) {
                menuParts.push(`【${items[0].comment || label}】\n${items[0].content.trim()}`);
            } else {
                const subLines = items.map((it, i) => `〔候选 ${i + 1} · ${it.comment || `UID#${it.uid}`}〕\n${it.content.trim()}`);
                menuParts.push(`### ${label}（${items.length} 选 1–2 候选灵感）\n${subLines.join('\n\n')}`);
            }
        }
        knowledgeSections.push(
            `<vde_inspire_candidates>\n【本轮玩法与细节灵感备选】：以下每个分类抽选了 2 至 3 条候选灵感；请结合当前角色性格、关系张力与现场空间环境，自然挑选其中最契合的 1 至 2 个点子有机融入本轮描写，其余直接忽略，严禁为交作业生硬全塞。\n\n${menuParts.join('\n\n')}\n</vde_inspire_candidates>`
        );
    }

    const knowledgeBlock = knowledgeSections.join('\n\n');
    const elapsedMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(2));
    const totalChars = constantBlock.length + knowledgeBlock.length;

    const report = {
        timestamp: Date.now(),
        elapsedMs,
        drawMode: isInspireMode ? '4c_inspire_3' : 'v9_stable_1',
        inspireQuotaUsed: isInspireMode ? inspireQuota : 1,
        totalScanned: idx.entries.length,
        matchedGroups: groupBundles.length,
        matchedCandidates: totalMatchedCandidates,
        constantCount: constantItemsReport.length,
        selectedCount: selectedNonConst.length,
        totalChars,
        constantItems: constantItemsReport,
        mutexPicks,
        inspirePicks,
        latestUserBoostedGroups: groupBundles.filter(b => b.hasLatestUserHit).map(b => b.grpName),
        anchorSummary: '',
    };
    lastLocalScanReport = report;

    return {
        ok: true,
        elapsedMs,
        constantBlock,
        knowledgeBlock,
        selectedEntries: [...expandedConstantEntries, ...selectedNonConst],
        report,
    };
}

/**
 * Search/browse all 22,769 entries instantly in memory via fastIndex + contentStore (0ms UI Lexicon).
 * Supports L1/L2 token filtering, suite UID filtering, group filtering, and uncapped pagination (no 20,000 cutoff).
 */
export function queryLocalLexiconEntries({
    keyword = '',
    uidFilter = null,
    onlyEnabled = false,
    l1Token = '',
    l2Token = '',
    suiteUids = null,
    groupFilter = '',
    excludeRelay = false,
    uidStates = {},
    localOverrides = null,
    limit = 60,
    offset = 0,
} = {}) {
    if (!compiledIndex) return { total: 0, items: [] };
    const kw = String(keyword || '').trim().toLowerCase();
    const l1List = Array.isArray(l1Token)
        ? l1Token.map(t => String(t || '').trim()).filter(Boolean)
        : (String(l1Token || '').trim() ? [String(l1Token).trim()] : []);
    const l2Clean = String(l2Token || '').trim();
    const suiteSet = suiteUids instanceof Set
        ? suiteUids
        : (Array.isArray(suiteUids) ? new Set(suiteUids.map(Number).filter(Number.isFinite)) : null);
    const groupSet = Array.isArray(groupFilter)
        ? new Set(groupFilter.map(g => String(g || '').trim()).filter(Boolean))
        : (String(groupFilter || '').trim() ? new Set([String(groupFilter).trim()]) : null);

    const out = [];
    for (const item of compiledIndex.entries) {
        if (excludeRelay && item.isRelay) continue;
        if (uidFilter !== null && uidFilter !== undefined && item.uid !== Number(uidFilter)) continue;
        if (suiteSet && !suiteSet.has(item.uid)) continue;
        if (groupSet && !groupSet.has(item.group)) continue;
        if (l2Clean && (!item.gateTokens || !item.gateTokens.has(l2Clean))) continue;
        if (l1List.length > 0 && (!item.gateTokens || !l1List.some(t => item.gateTokens.has(t)))) continue;

        const enabled = isEntryEnabled(item, uidStates);
        if (onlyEnabled && !enabled) continue;

        const ov = localOverrides?.[String(item.uid)] || null;
        const effectiveComment = typeof ov?.comment === 'string' ? ov.comment : item.comment;
        const effectiveKeys = Array.isArray(ov?.key) ? ov.key : item.keys;
        const contentStr = getLocalEntryContentSync(item.uid, localOverrides) || '';

        if (kw) {
            const matchUid = String(item.uid) === kw;
            const matchCm = effectiveComment.toLowerCase().includes(kw);
            const matchKey = effectiveKeys.some(k => String(k).toLowerCase().includes(kw));
            const matchGrp = item.group.toLowerCase().includes(kw)
                || String(GROUP_DISPLAY_LABELS[item.group] || '').toLowerCase().includes(kw);
            const matchBody = contentStr.length > 0 && contentStr.toLowerCase().includes(kw);
            if (!matchUid && !matchCm && !matchKey && !matchGrp && !matchBody) continue;
        }
        out.push({
            uid: item.uid,
            comment: effectiveComment,
            enabled,
            constant: item.constant,
            position: item.position,
            depth: item.depth,
            order: item.order,
            group: item.group,
            groupLabel: GROUP_DISPLAY_LABELS[item.group] || item.group || '',
            isMutex: compiledIndex.mutexSet.has(item.group),
            reqGateUid: item.reqGateUid || 0,
            keys: effectiveKeys,
            charLen: contentStr ? contentStr.length : item.charLen,
            v9Core: item.v9Core,
            contentPreview: contentStr.slice(0, 240),
        });
    }
    const safeOffset = Math.max(0, Number(offset) || 0);
    const useLimit = limit !== null && limit !== undefined && Number(limit) > 0;
    return {
        total: out.length,
        items: useLimit ? out.slice(safeOffset, safeOffset + Number(limit)) : out.slice(safeOffset),
    };
}

/**
 * Build a clean standard SillyTavern worldbook JSON object (reflecting user's active uidStates + local edits)
 * for one-click download/export.
 */
export async function exportCleanedWorldbookObject({ uidStates = {}, localOverrides = null } = {}) {
    const raw = await fetchGzAssetJson('../assets/vanessa_builtin_worldbook_v1_1.json.gz', FULL_BOOK_FALLBACK_URL);
    if (!raw || !raw.entries) return null;
    for (const ent of Object.values(raw.entries)) {
        if (!ent || typeof ent !== 'object') continue;
        const key = String(ent.uid);
        if (uidStates && Object.prototype.hasOwnProperty.call(uidStates, key)) {
            ent.disable = !Boolean(uidStates[key]);
        }
        const ov = localOverrides?.[key];
        if (ov && typeof ov === 'object') {
            if (typeof ov.comment === 'string') ent.comment = ov.comment;
            if (Array.isArray(ov.key)) ent.key = [...ov.key];
            if (typeof ov.content === 'string') ent.content = ov.content;
        }
    }
    return raw;
}
