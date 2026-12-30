// modules/desire_fetish_engine.js — Vanessa Desire Engine v1.4.7
// 1:1 Deterministic Non-Random Fetish Encyclopedia Engine (3,074 entries across 26 A~Z volumes).
// Zero Math.random(): pinned entries 100% injected; keyword-triggered entries deterministically injected
// with erotic-context secondary gate & self-contained "性癖..." tag bypass; <3ms 2-char inverted index scan.

import { expandLocalPromptMacros } from './local_proxy_adapter.js';

export const FETISH_INDEX_VERSION = '1.4.7';
const FETISH_FALLBACK_URL = '/scripts/extensions/third-party/Vanessa-Desire-Engine/assets/vde_fetish_encyclopedia.json.gz';

let fetishCompiled = null;
let fetishLoadPromise = null;
let lastFetishHits = [];

function resolveFetishAssetHref() {
    const ver = encodeURIComponent(FETISH_INDEX_VERSION);
    try {
        if (import.meta && import.meta.url) {
            const url = new URL('../assets/vde_fetish_encyclopedia.json.gz', import.meta.url);
            url.searchParams.set('v', FETISH_INDEX_VERSION);
            return url.href;
        }
    } catch { /* fallback */ }
    return `${FETISH_FALLBACK_URL}?v=${ver}`;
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
    const zlib = await import('node:zlib');
    const buf = zlib.gunzipSync(Buffer.from(u8));
    return JSON.parse(buf.toString('utf8'));
}

async function fetchFetishGzJson() {
    const url = resolveFetishAssetHref();
    if (typeof fetch === 'function') {
        try {
            const resp = await fetch(url);
            if (resp && resp.ok) {
                const arr = new Uint8Array(await resp.arrayBuffer());
                return await gunzipBytesToJson(arr);
            }
        } catch {
            // Fall through to Node fs fallback in offline tests
        }
    }
    try {
        const fs = await import('node:fs');
        const path = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const here = path.dirname(fileURLToPath(import.meta.url));
        const diskPath = path.resolve(here, '../assets/vde_fetish_encyclopedia.json.gz');
        if (fs.existsSync(diskPath)) {
            return await gunzipBytesToJson(fs.readFileSync(diskPath));
        }
    } catch { /* browser environment */ }
    return null;
}

function buildFetishIndex(raw) {
    const entries = [];
    const entryByUid = new Map();
    const volumes = Array.isArray(raw.volumes) ? raw.volumes.map(v => ({ ...v })) : [];
    const eroticSecondary = (Array.isArray(raw.eroticContextSecondary) ? raw.eroticContextSecondary : [])
        .map(s => String(s || '').trim().toLowerCase())
        .filter(s => Boolean(s) && s !== '性癖');

    const singleCharMap = new Map(); // 1-char -> entry[]
    const prefix2KeyMap = new Map(); // 2-char -> Map<lowKey, { lowKey, rawKey, len, isSelfTag, entries }>

    const add1 = (ch, item) => {
        let arr = singleCharMap.get(ch);
        if (!arr) { arr = []; singleCharMap.set(ch, arr); }
        arr.push(item);
    };

    for (const src of Array.isArray(raw.entries) ? raw.entries : []) {
        if (!src || typeof src !== 'object') continue;
        const uid = Number(src.uid);
        if (!Number.isFinite(uid)) continue;
        const rawKeys = Array.isArray(src.keys) ? src.keys.map(k => String(k || '').trim()).filter(Boolean) : [];
        const lowKeys = [];
        const item = {
            idxPos: entries.length,
            uid,
            vol: String(src.vol || '').trim().toUpperCase(),
            volName: String(src.volName || '').trim(),
            title: String(src.title || '').trim(),
            keys: rawKeys,
            lowKeys,
            selective: src.selective !== false,
            guard: String(src.guard || '').trim(),
            defaultOn: Boolean(src.defaultOn),
            sources: Array.isArray(src.sources) ? [...src.sources] : [],
            content: String(src.content || ''),
            summary: extractEntrySummary(String(src.content || '')),
        };

        for (const rk of rawKeys) {
            const lk = rk.toLowerCase();
            if (!lk) continue;
            const isSelfTag = rk.startsWith('性癖');
            lowKeys.push({ raw: rk, low: lk, len: lk.length, isSelfTag });
            if (lk.length === 1) {
                add1(lk, item);
            } else {
                const p2 = lk.slice(0, 2);
                let sub = prefix2KeyMap.get(p2);
                if (!sub) { sub = new Map(); prefix2KeyMap.set(p2, sub); }
                let rec = sub.get(lk);
                if (!rec) {
                    rec = { lowKey: lk, rawKey: rk, len: lk.length, isSelfTag, entries: [] };
                    sub.set(lk, rec);
                }
                rec.entries.push(item);
            }
        }

        entries.push(item);
        entryByUid.set(uid, item);
    }

    const prefix2Buckets = new Map();
    for (const [p2, subMap] of prefix2KeyMap.entries()) {
        prefix2Buckets.set(p2, Array.from(subMap.values()));
    }

    return {
        version: String(raw.version || FETISH_INDEX_VERSION),
        totalEntries: entries.length,
        defaultOnCount: Number(raw.defaultOnCount) || entries.filter(e => e.defaultOn).length,
        volumes,
        eroticSecondary,
        entries,
        entryByUid,
        singleCharMap,
        prefix2Buckets,
    };
}

function extractEntrySummary(content) {
    const clean = String(content || '')
        .replace(/^<[^>\n]{1,40}>\s*/m, '')
        .replace(/<\/[^>\n]{1,40}>\s*$/m, '')
        .replace(/^(?:Description|描述)\s*[:：]\s*/im, '')
        .replace(/\s+/g, ' ')
        .trim();
    return clean.slice(0, 120);
}

export async function ensureFetishEncyclopediaLoaded({ force = false } = {}) {
    if (fetishCompiled && !force) return fetishCompiled;
    if (fetishLoadPromise && !force) return fetishLoadPromise;
    fetishLoadPromise = (async () => {
        const raw = await fetchFetishGzJson();
        if (raw && Array.isArray(raw.entries)) {
            fetishCompiled = buildFetishIndex(raw);
            return fetishCompiled;
        }
        return null;
    })();
    try {
        return await fetishLoadPromise;
    } finally {
        fetishLoadPromise = null;
    }
}

export function isFetishEncyclopediaReady() {
    return Boolean(fetishCompiled);
}

export function getFetishVolumes() {
    return fetishCompiled?.volumes ? fetishCompiled.volumes.map(v => ({ ...v })) : [];
}

export function getFetishEntryByUid(uid) {
    return fetishCompiled?.entryByUid?.get(Number(uid)) || null;
}

export function getLastFetishScanHits() {
    return Array.isArray(lastFetishHits) ? [...lastFetishHits] : [];
}

export function resetFetishEngineForTest() {
    lastFetishHits = [];
}

/**
 * Determine whether a single fetish encyclopedia entry is enabled for current settings.
 */
export function isFetishEntryEnabled(entry, de) {
    if (!entry || !de) return false;
    if (de.engineMasterEnabled === false) return false;
    const fsState = de.fetishState || { enabled: true, volStates: {}, uidStates: {} };
    if (fsState.enabled === false) return false;

    const uidKey = String(entry.uid);
    if (fsState.uidStates && Object.prototype.hasOwnProperty.call(fsState.uidStates, uidKey)) {
        return Boolean(fsState.uidStates[uidKey]);
    }

    if (entry.guard === 'non_bg') {
        if (fsState.volStates && Object.prototype.hasOwnProperty.call(fsState.volStates, 'NON_BG')) {
            return Boolean(fsState.volStates.NON_BG);
        }
        const u = de.uidStates || {};
        return Boolean(u['4941'] === true || u['4944'] === true || u['4908'] === true);
    }

    if (fsState.volStates && Object.prototype.hasOwnProperty.call(fsState.volStates, entry.vol)) {
        return Boolean(fsState.volStates[entry.vol]);
    }
    return Boolean(entry.defaultOn);
}

export function getFetishSummaryStats(de) {
    if (!fetishCompiled) {
        return { ready: false, totalEntries: 3074, enabledCount: 0, volumeCounts: {} };
    }
    let enabledCount = 0;
    const volumeCounts = {};
    for (const e of fetishCompiled.entries) {
        if (!volumeCounts[e.vol]) volumeCounts[e.vol] = { total: 0, enabled: 0 };
        volumeCounts[e.vol].total += 1;
        if (isFetishEntryEnabled(e, de)) {
            enabledCount += 1;
            volumeCounts[e.vol].enabled += 1;
        }
    }
    return {
        ready: true,
        version: fetishCompiled.version,
        totalEntries: fetishCompiled.totalEntries,
        enabledCount,
        volumeCounts,
    };
}

/**
 * Deterministic 1:1 non-random scan of all 3,074 fetish encyclopedia entries.
 * - Pinned entries (from per-chat chatMetadata) are ALWAYS injected 100% unconditionally.
 * - Keyword-triggered entries:
 *   * selective === false -> any key match triggers 100%;
 *   * selective === true -> triggers when a self-contained "性癖..." tag matched OR eroticContextSecondary matched.
 * - Never enters any random sampling pool (ZERO Math.random()).
 */
export function scanFetishEncyclopediaLocal({
    scanCorpus = '',
    latestUserText = '',
    de = null,
    pinnedFetishes = [],
    maxTurnEntries = 12,
    userName = '',
    charName = '',
} = {}) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!fetishCompiled) {
        return { ok: false, reason: 'fetish_not_loaded', text: '', hits: [], pinnedCount: 0, triggeredCount: 0, elapsedMs: 0 };
    }
    if (!de || de.engineMasterEnabled === false || de.fetishState?.enabled === false) {
        lastFetishHits = [];
        return { ok: true, skipped: true, text: '', hits: [], pinnedCount: 0, triggeredCount: 0, elapsedMs: 0 };
    }

    const idx = fetishCompiled;
    const latestClean = String(latestUserText || '').trim();
    const latestLow = latestClean.toLowerCase();
    const rawCorpus = String(scanCorpus || '');
    const corpus = latestClean && !rawCorpus.includes(latestClean)
        ? (rawCorpus ? `${rawCorpus}\n\n${latestClean}` : latestClean)
        : rawCorpus;
    const corpusLow = corpus.toLowerCase();

    // 1. Per-chat pinned fetishes (100% unconditional deterministic injection)
    const pinnedUidSet = new Set();
    const pinnedItems = [];
    for (const p of Array.isArray(pinnedFetishes) ? pinnedFetishes : []) {
        const uid = Number(p?.uid ?? p);
        if (!Number.isFinite(uid) || pinnedUidSet.has(uid)) continue;
        const entry = idx.entryByUid.get(uid);
        if (!entry) continue;
        pinnedUidSet.add(uid);
        pinnedItems.push({
            entry,
            pinned: true,
            hitLatestUser: false,
            matchedKey: '常驻钉选',
            maxKeyLen: 99,
        });
    }

    // 2. Check erotic context secondary gate once per turn (O(42 * corpusLen), <0.1ms)
    let hasEroticContext = false;
    if (corpusLow) {
        for (let i = 0; i < idx.eroticSecondary.length; i++) {
            if (corpusLow.includes(idx.eroticSecondary[i])) {
                hasEroticContext = true;
                break;
            }
        }
    }

    // 3. Inverted 2-char prefix scan across all 3,074 entries (<3ms)
    const hitStateByIdx = new Map(); // idxPos -> { entry, hitLatestUser, hasSelfTag, maxKeyLen, matchedKey }
    const recordHit = (entry, matchedRaw, keyLen, isSelfTag, hitLatest) => {
        if (pinnedUidSet.has(entry.uid)) return;
        const prev = hitStateByIdx.get(entry.idxPos);
        if (!prev) {
            hitStateByIdx.set(entry.idxPos, {
                entry,
                pinned: false,
                hitLatestUser: hitLatest,
                hasSelfTag: isSelfTag,
                maxKeyLen: keyLen,
                matchedKey: matchedRaw,
            });
        } else {
            if (hitLatest) prev.hitLatestUser = true;
            if (isSelfTag) prev.hasSelfTag = true;
            if (keyLen > prev.maxKeyLen) {
                prev.maxKeyLen = keyLen;
                prev.matchedKey = matchedRaw;
            }
        }
    };

    const checkedP2 = new Set();
    const checkedC1 = new Set();
    const cLen = corpusLow.length;
    for (let i = 0; i < cLen; i++) {
        const ch = corpusLow[i];
        if (idx.singleCharMap.size > 0 && !checkedC1.has(ch)) {
            checkedC1.add(ch);
            const list1 = idx.singleCharMap.get(ch);
            if (list1) {
                const hitLat = Boolean(latestLow && latestLow.includes(ch));
                for (let j = 0; j < list1.length; j++) {
                    recordHit(list1[j], ch, 1, false, hitLat);
                }
            }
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
                            const hitLat = Boolean(latestLow && latestLow.includes(rec.lowKey));
                            const list = rec.entries;
                            for (let j = 0; j < list.length; j++) {
                                recordHit(list[j], rec.rawKey, rec.len, rec.isSelfTag, hitLat);
                            }
                        }
                    }
                }
            }
        }
    }

    // 4. Filter by enabled state & selective secondary gate (deterministic, zero randomness)
    const triggered = [];
    for (const rec of hitStateByIdx.values()) {
        const e = rec.entry;
        if (!isFetishEntryEnabled(e, de)) continue;
        if (e.selective && !rec.hasSelfTag && !hasEroticContext) continue;
        triggered.push(rec);
    }

    // Deterministic safety cap (default 12 triggered entries): latestUserHit > key specificity > uid asc
    const cap = Math.max(1, Math.min(30, parseInt(maxTurnEntries, 10) || 12));
    triggered.sort((a, b) => {
        if (a.hitLatestUser !== b.hitLatestUser) return a.hitLatestUser ? -1 : 1;
        if (b.maxKeyLen !== a.maxKeyLen) return b.maxKeyLen - a.maxKeyLen;
        return a.entry.uid - b.entry.uid;
    });
    const acceptedTriggered = triggered.slice(0, cap);

    const allSelected = [...pinnedItems, ...acceptedTriggered];
    const blocks = [];
    const hits = [];

    for (const rec of allSelected) {
        const e = rec.entry;
        const expanded = expandLocalPromptMacros(e.content, {
            userName,
            charName,
            uidStates: de.uidStates || {},
        }).trim();
        if (!expanded) continue;
        blocks.push(`【性癖百科 · ${e.vol}卷 ${e.title}${rec.pinned ? '（本局常驻）' : ''}】\n${expanded}`);
        hits.push({
            uid: e.uid,
            vol: e.vol,
            volName: e.volName,
            title: e.title,
            pinned: rec.pinned,
            hitLatestUser: rec.hitLatestUser,
            matchedKey: rec.matchedKey,
            charLen: expanded.length,
        });
    }

    const text = blocks.length > 0
        ? `<vde_fetish_encyclopedia>\n【确定性性癖百科指导（1:1 精准命中，严禁忽略）】：以下性癖设定已由本局常驻钉选或当前语境精确触发，请在符合角色关系与自然叙事节奏的前提下完整呈现对应细节与心理张力。\n\n${blocks.join('\n\n')}\n</vde_fetish_encyclopedia>`
        : '';

    const elapsedMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(2));
    lastFetishHits = hits;

    return {
        ok: true,
        skipped: false,
        text,
        hits,
        pinnedCount: pinnedItems.length,
        triggeredCount: acceptedTriggered.length,
        totalMatchedBeforeCap: triggered.length,
        elapsedMs,
    };
}

/**
 * Paginated search & volume/pin/hit filter across all 3,074 fetish entries (30 items/page, 0 DOM bloat).
 */
export function queryFetishEntries({
    keyword = '',
    vol = 'ALL',
    filterMode = 'all', // 'all' | 'pinned' | 'hits'
    pinnedUids = [],
    hitUids = null,
    de = null,
    page = 1,
    pageSize = 30,
} = {}) {
    if (!fetishCompiled) {
        return {
            ready: false,
            total: 0,
            page: 1,
            totalPages: 1,
            items: [],
            enabledCount: 0,
            totalEntries: 3074,
            volumes: [],
        };
    }

    const kw = String(keyword || '').trim().toLowerCase();
    const pinnedSet = new Set((Array.isArray(pinnedUids) ? pinnedUids : [...(pinnedUids || [])]).map(Number));
    const hitSet = hitUids
        ? new Set((Array.isArray(hitUids) ? hitUids : [...hitUids]).map(Number))
        : new Set(lastFetishHits.map(h => h.uid));

    let enabledCount = 0;
    const matched = [];
    for (const e of fetishCompiled.entries) {
        const enabled = isFetishEntryEnabled(e, de);
        if (enabled) enabledCount += 1;

        if (filterMode === 'pinned' && !pinnedSet.has(e.uid)) continue;
        if (filterMode === 'hits' && !hitSet.has(e.uid)) continue;
        if (vol && vol !== 'ALL' && e.vol !== vol) continue;

        if (kw) {
            const hit =
                String(e.uid) === kw ||
                e.title.toLowerCase().includes(kw) ||
                e.volName.toLowerCase().includes(kw) ||
                e.keys.some(k => k.toLowerCase().includes(kw)) ||
                e.content.toLowerCase().includes(kw);
            if (!hit) continue;
        }
        matched.push({
            uid: e.uid,
            vol: e.vol,
            volName: e.volName,
            title: e.title,
            keys: e.keys,
            selective: e.selective,
            guard: e.guard,
            defaultOn: e.defaultOn,
            enabled,
            pinned: pinnedSet.has(e.uid),
            hitThisTurn: hitSet.has(e.uid),
            summary: e.summary,
            content: e.content,
        });
    }

    const safeSize = Math.max(5, Math.min(60, Number(pageSize) || 30));
    const totalPages = Math.max(1, Math.ceil(matched.length / safeSize));
    const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
    const start = (safePage - 1) * safeSize;

    return {
        ready: true,
        total: matched.length,
        page: safePage,
        totalPages,
        items: matched.slice(start, start + safeSize),
        enabledCount,
        totalEntries: fetishCompiled.totalEntries,
        volumes: fetishCompiled.volumes,
    };
}

/**
 * Export all 3,074 fetish entries as a standard SillyTavern worldbook JSON object reflecting live enabled states.
 */
export function exportFetishWorldbookObject(de = null, pinnedFetishes = []) {
    if (!fetishCompiled) return null;
    const pinnedUidSet = new Set(
        (Array.isArray(pinnedFetishes) ? pinnedFetishes : [])
            .map((p) => Number(p?.uid ?? p))
            .filter((n) => Number.isFinite(n))
    );
    const entriesObj = {};
    for (const e of fetishCompiled.entries) {
        const enabled = isFetishEntryEnabled(e, de);
        const selfTags = e.keys.filter((k) => String(k).startsWith('性癖'));
        const secKeys = e.selective
            ? [...new Set([...selfTags, ...fetishCompiled.eroticSecondary])]
            : [];
        const isPinned = pinnedUidSet.has(e.uid);
        entriesObj[String(e.uid)] = {
            uid: e.uid,
            key: [...e.keys],
            keysecondary: secKeys,
            comment: `【性癖百科 · ${e.vol}卷】${e.title}`,
            content: e.content,
            constant: isPinned,
            vectorized: false,
            selective: Boolean(e.selective),
            selectiveLogic: 0,
            addMemo: true,
            order: 100,
            position: 4,
            depth: 2,
            disable: isPinned ? false : !enabled,
            excludeRecursion: false,
            preventRecursion: true,
            delayUntilRecursion: false,
            probability: 100,
            useProbability: true,
            group: '',
            groupOverride: false,
            groupWeight: 100,
        };
    }
    return {
        entries: entriesObj,
        extensions: {
            vde_fetish_version: fetishCompiled.version,
            totalEntries: fetishCompiled.totalEntries,
        },
    };
}
