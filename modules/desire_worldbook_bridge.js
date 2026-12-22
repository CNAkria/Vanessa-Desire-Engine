// modules/desire_worldbook_bridge.js — Live bidirectional V10.4 worldbook reader/writer with unknown-field preservation

import { getSTContext, getRequestHeadersSafe, userState, saveState } from './storage.js';
import { discoverWorldbooks, ensureWorldNamesLoaded, normalizeBookName } from './worldbook_bridge.js';
import { V10_4_META } from './desire_data/v10_4_registry.js';

const CACHE_TTL_MS = 60 * 1000;
const DEBOUNCE_WRITE_MS = 180;

const bookCache = new Map(); // bookName -> { ts, data }
const pendingDisablePatches = new Map(); // bookName -> Map<number, boolean>
const pendingFlushTimers = new Map(); // bookName -> timeoutId
const pendingFlushResolvers = new Map(); // bookName -> Array<resolve>

let detectedBookName = '';
let verifiedBookLoaded = false;

export const BOOK_NAME_SCORE_RULES = Object.freeze([
    { re: /终极五骨架重构版_v10|NSFW世界书_终极五骨架/i, score: 100 },
    { re: /色情指导世界书_通用全量版_v10/i, score: 95 },
    { re: /(?:NSFW世界书|色情指导世界书|五骨架|欲望引擎)/i, score: 80 },
    { re: /(?:色情指导|色情总库|🔞.*(?:色情|指导|总库)|\bNSFW\b)/i, score: 55 },
]);

export function scoreDesireWorldbookName(rawName) {
    const raw = String(rawName || '').trim();
    const norm = normalizeBookName(raw);
    if (!raw && !norm) return 0;
    const metaNames = Array.isArray(V10_4_META?.worldbookNames) ? V10_4_META.worldbookNames : [];
    for (const mn of metaNames) {
        const lowerM = String(mn || '').toLowerCase();
        if (lowerM && (raw.toLowerCase().includes(lowerM) || norm.toLowerCase().includes(lowerM))) {
            return 100;
        }
    }
    let best = 0;
    for (const rule of BOOK_NAME_SCORE_RULES) {
        if (rule.re.test(raw) || rule.re.test(norm)) {
            if (rule.score > best) best = rule.score;
        }
    }
    return best;
}

export function isV10DesireWorldbookName(rawName) {
    return scoreDesireWorldbookName(rawName) > 0;
}

/**
 * Structural fingerprint check for V10 NSFW worldbook: requires UID 0, UID 9397, and > 500 entries
 * so renamed books like "[A1221_4]🔞 Sigea — 色情指导总库" auto-bind accurately without matching ordinary lorebooks.
 */
export function isLikelyV10Book(data) {
    if (!data || typeof data !== 'object' || !data.entries || typeof data.entries !== 'object') {
        return false;
    }
    const entries = data.entries;
    const keys = Object.keys(entries);
    if (keys.length <= 500) return false;
    const hasUid0 = Boolean(findRawEntryRecord(entries, 0));
    const hasUid9397 = Boolean(findRawEntryRecord(entries, 9397));
    return hasUid0 && hasUid9397;
}

function getActiveWorldbookCandidates() {
    const out = [];
    const seen = new Set();
    const push = (val) => {
        const clean = String(val || '').trim();
        if (!clean || clean === '--- None ---' || clean === 'None' || seen.has(clean)) return;
        seen.add(clean);
        out.push(clean);
    };

    if (typeof document !== 'undefined') {
        document.querySelectorAll('#world_info option:checked').forEach(opt => {
            push(opt.textContent || opt.value);
        });
    }

    const ctx = getSTContext();
    if (ctx) {
        const activeChar = ctx.characters?.[ctx.characterId];
        if (activeChar?.data?.extensions?.world) push(activeChar.data.extensions.world);
        if (activeChar?.world_info_id) push(activeChar.world_info_id);
        if (ctx.chatMetadata?.world_info) push(ctx.chatMetadata.world_info);
        const wiGlobal = ctx.extensionSettings?.world_info?.globalSelect;
        if (Array.isArray(wiGlobal)) wiGlobal.forEach(push);
    }

    return out;
}

export function clearDesireWorldbookCache() {
    bookCache.clear();
    verifiedBookLoaded = false;
}

export function getDesireWorldbookStatus() {
    const manual = String(userState.desireEngine?.boundWorldbookName || '').trim();
    const activeName = manual || detectedBookName || '';
    const available = discoverWorldbooks().filter(b => !b.isEmbedded).map(b => b.rawName);
    return {
        linked: Boolean(activeName && verifiedBookLoaded),
        bookName: verifiedBookLoaded ? activeName : '',
        configuredBookName: activeName,
        manualBookName: manual,
        availableBooks: available,
    };
}

export async function fetchDesireWorldbook(bookName, { forceRefresh = false } = {}) {
    const target = String(bookName || '').trim();
    if (!target) return null;

    const now = Date.now();
    if (!forceRefresh && bookCache.has(target)) {
        const cached = bookCache.get(target);
        if (now - cached.ts < CACHE_TTL_MS && cached.data?.entries) {
            return cached.data;
        }
    }

    // Prefer HTTP POST /api/worldinfo/get so we always work on the full raw JSON object
    if (typeof fetch === 'function') {
        try {
            const resp = await fetch('/api/worldinfo/get', {
                method: 'POST',
                headers: getRequestHeadersSafe(),
                body: JSON.stringify({ name: target }),
            });
            if (resp.ok) {
                const data = await resp.json();
                if (data && typeof data === 'object' && data.entries && Object.keys(data.entries).length > 0) {
                    bookCache.set(target, { ts: now, data });
                    return data;
                }
            }
        } catch {
            // Fall through to ctx.loadWorldInfo if available
        }
    }

    const ctx = getSTContext();
    if (ctx && typeof ctx.loadWorldInfo === 'function') {
        try {
            const loaded = await ctx.loadWorldInfo(target);
            if (loaded && typeof loaded === 'object' && loaded.entries && Object.keys(loaded.entries).length > 0) {
                bookCache.set(target, { ts: now, data: loaded });
                return loaded;
            }
        } catch {
            // Ignore loader error
        }
    }

    return null;
}

async function emitWorldInfoRefresh(bookName, data) {
    try {
        const ctx = getSTContext();
        if (ctx?.eventSource?.emit) {
            const evtName = ctx.event_types?.WORLDINFO_UPDATED || 'worldinfo_updated';
            ctx.eventSource.emit(evtName, bookName, data);
        }
    } catch {
        // Ignore event emit error
    }
}

export async function saveDesireWorldbookData(bookName, data) {
    const target = String(bookName || '').trim();
    if (!target || !data || typeof data !== 'object' || !data.entries) return false;
    if (typeof fetch !== 'function') return false;

    try {
        const resp = await fetch('/api/worldinfo/edit', {
            method: 'POST',
            headers: getRequestHeadersSafe(),
            body: JSON.stringify({ name: target, data }),
        });
        if (!resp.ok) return false;
        bookCache.set(target, { ts: Date.now(), data });
        await emitWorldInfoRefresh(target, data);
        return true;
    } catch {
        return false;
    }
}

function findRawEntryRecord(entries, uid) {
    if (!entries || typeof entries !== 'object') return null;
    const strKey = String(uid);
    if (Object.prototype.hasOwnProperty.call(entries, strKey) && entries[strKey]) {
        return { key: strKey, entry: entries[strKey] };
    }
    const targetNum = Number(uid);
    for (const [k, rec] of Object.entries(entries)) {
        if (rec && Number(rec.uid) === targetNum) {
            return { key: k, entry: rec };
        }
    }
    return null;
}

export async function detectAndBindDesireWorldbook({ forceRefresh = false } = {}) {
    await ensureWorldNamesLoaded(forceRefresh).catch(() => {});
    const allBooks = discoverWorldbooks().filter(b => !b.isEmbedded).map(b => b.rawName);
    const manual = String(userState.desireEngine?.boundWorldbookName || '').trim();

    if (manual) {
        const exact = allBooks.find(n => n === manual || normalizeBookName(n) === normalizeBookName(manual));
        detectedBookName = exact || manual;
        const data = await fetchDesireWorldbook(detectedBookName, { forceRefresh });
        verifiedBookLoaded = Boolean(data && data.entries);
        return getDesireWorldbookStatus();
    }

    const activeSet = new Set(getActiveWorldbookCandidates());
    const pool = [...new Set([...activeSet, ...allBooks])];
    const ranked = pool
        .map(name => ({
            name,
            score: scoreDesireWorldbookName(name) + (activeSet.has(name) ? 20 : 0),
            baseScore: scoreDesireWorldbookName(name),
        }))
        .filter(item => item.baseScore > 0)
        .sort((a, b) => b.score - a.score);

    detectedBookName = '';
    verifiedBookLoaded = false;

    for (const cand of ranked) {
        const data = await fetchDesireWorldbook(cand.name, { forceRefresh });
        if (isLikelyV10Book(data)) {
            detectedBookName = cand.name;
            verifiedBookLoaded = true;
            break;
        }
    }

    return getDesireWorldbookStatus();
}

export async function setManualDesireWorldbook(bookName) {
    if (!userState.desireEngine) return getDesireWorldbookStatus();
    userState.desireEngine.boundWorldbookName = String(bookName || '').trim();
    saveState();
    clearDesireWorldbookCache();
    return detectAndBindDesireWorldbook({ forceRefresh: true });
}

export async function pullEnabledStatesFromWorldbook(bookName = '') {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || '').trim();
    if (!target) {
        verifiedBookLoaded = false;
        return { ok: false, syncedCount: 0 };
    }
    const data = await fetchDesireWorldbook(target, { forceRefresh: true });
    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        return { ok: false, syncedCount: 0 };
    }
    verifiedBookLoaded = true;
    detectedBookName = target;

    const uidStates = userState.desireEngine?.uidStates;
    let syncedCount = 0;
    if (uidStates && typeof uidStates === 'object') {
        for (const uidStr of Object.keys(uidStates)) {
            const found = findRawEntryRecord(data.entries, Number(uidStr));
            if (found && found.entry) {
                uidStates[uidStr] = !Boolean(found.entry.disable);
                syncedCount++;
            }
        }
        saveState();
    }
    return { ok: true, syncedCount, bookName: target };
}

async function flushPendingDisableBatch(bookName) {
    const patchMap = pendingDisablePatches.get(bookName);
    const resolvers = pendingFlushResolvers.get(bookName) || [];
    pendingDisablePatches.delete(bookName);
    pendingFlushResolvers.delete(bookName);
    if (pendingFlushTimers.has(bookName)) {
        clearTimeout(pendingFlushTimers.get(bookName));
        pendingFlushTimers.delete(bookName);
    }

    if (!patchMap || patchMap.size === 0) {
        resolvers.forEach(r => r({ ok: true, saved: false, changed: 0 }));
        return { ok: true, saved: false, changed: 0 };
    }

    const data = await fetchDesireWorldbook(bookName, { forceRefresh: false });
    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        const res = { ok: false, saved: false, changed: 0 };
        resolvers.forEach(r => r(res));
        return res;
    }
    verifiedBookLoaded = true;

    let changed = 0;
    for (const [uid, wantDisable] of patchMap.entries()) {
        const found = findRawEntryRecord(data.entries, uid);
        if (!found || !found.entry) continue;
        // Preserve 100% of original entry keys (delayUntilRecursion, selectiveLogic, etc.)
        const nextDisable = Boolean(wantDisable);
        if (Boolean(found.entry.disable) !== nextDisable) {
            found.entry.disable = nextDisable;
            changed++;
        }
    }

    let saved = false;
    if (changed > 0) {
        saved = await saveDesireWorldbookData(bookName, data);
    }
    const result = { ok: changed === 0 || saved, saved, changed, bookName };
    resolvers.forEach(r => r(result));
    return result;
}

/**
 * Batch toggle disable flags in bound worldbook (debounced by default; pass immediate: true to flush immediately).
 * uidEnabledMap maps uid -> boolean (true = enabled => disable: false; false = disabled => disable: true).
 */
export function batchSetUidsEnabled(uidEnabledMap, { bookName = '', immediate = false } = {}) {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || '').trim();
    if (!target || !uidEnabledMap || typeof uidEnabledMap !== 'object') {
        return Promise.resolve({ ok: false, saved: false, changed: 0 });
    }

    if (!pendingDisablePatches.has(target)) {
        pendingDisablePatches.set(target, new Map());
    }
    const bucket = pendingDisablePatches.get(target);
    for (const [uidStr, enabled] of Object.entries(uidEnabledMap)) {
        const uid = Number(uidStr);
        if (!Number.isFinite(uid)) continue;
        bucket.set(uid, !Boolean(enabled));
    }

    if (immediate) {
        return flushPendingDisableBatch(target);
    }

    return new Promise((resolve) => {
        if (!pendingFlushResolvers.has(target)) {
            pendingFlushResolvers.set(target, []);
        }
        pendingFlushResolvers.get(target).push(resolve);

        if (pendingFlushTimers.has(target)) {
            clearTimeout(pendingFlushTimers.get(target));
        }
        const tid = setTimeout(() => {
            flushPendingDisableBatch(target);
        }, DEBOUNCE_WRITE_MS);
        pendingFlushTimers.set(target, tid);
    });
}

export async function readEntryByUid(uid, bookName = '') {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || '').trim();
    if (!target) return null;
    const data = await fetchDesireWorldbook(target, { forceRefresh: false });
    if (!data || !data.entries) return null;
    verifiedBookLoaded = true;
    const found = findRawEntryRecord(data.entries, uid);
    if (!found || !found.entry) return null;
    return {
        bookName: target,
        recordKey: found.key,
        entry: { ...found.entry },
    };
}

/**
 * In-place update of a worldbook entry preserving 100% of all unknown fields (e.g. delayUntilRecursion, preventRecursion).
 */
export async function updateEntryByUid(uid, patch = {}, bookName = '') {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || '').trim();
    if (!target || !patch || typeof patch !== 'object') {
        return { ok: false, error: '未绑定有效色情主世界书' };
    }
    const data = await fetchDesireWorldbook(target, { forceRefresh: false });
    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        return { ok: false, error: '无法读取目标世界书数据' };
    }
    verifiedBookLoaded = true;

    const found = findRawEntryRecord(data.entries, uid);
    if (!found || !found.entry) {
        return { ok: false, error: `世界书中未找到 UID ${uid}` };
    }

    const targetEntry = found.entry;
    if (patch.comment !== undefined) targetEntry.comment = String(patch.comment);
    if (patch.content !== undefined) targetEntry.content = String(patch.content);
    if (patch.disable !== undefined) targetEntry.disable = Boolean(patch.disable);
    if (patch.constant !== undefined) targetEntry.constant = Boolean(patch.constant);
    if (patch.key !== undefined) {
        targetEntry.key = Array.isArray(patch.key)
            ? patch.key.map(k => String(k).trim()).filter(Boolean)
            : String(patch.key).split(/[,，\n]/).map(k => k.trim()).filter(Boolean);
    }
    if (patch.keysecondary !== undefined) {
        targetEntry.keysecondary = Array.isArray(patch.keysecondary)
            ? patch.keysecondary.map(k => String(k).trim()).filter(Boolean)
            : String(patch.keysecondary).split(/[,，\n]/).map(k => k.trim()).filter(Boolean);
    }
    if (patch.position !== undefined && Number.isFinite(Number(patch.position))) {
        targetEntry.position = Number(patch.position);
    }
    if (patch.depth !== undefined && Number.isFinite(Number(patch.depth))) {
        targetEntry.depth = Number(patch.depth);
    }
    if (patch.order !== undefined && Number.isFinite(Number(patch.order))) {
        targetEntry.order = Number(patch.order);
    }

    const saved = await saveDesireWorldbookData(target, data);
    return {
        ok: saved,
        entry: { ...targetEntry },
        bookName: target,
        error: saved ? '' : '保存回世界书失败，请检查酒馆服务状态',
    };
}

/**
 * List entries matching an L2 token (e.g. ⟦L2_2_1⟧ in key/keysecondary) or full-text search, paginated by 25 per page.
 */
export async function listDesireWorldbookEntries({
    l2Token = '',
    l1Token = '',
    query = '',
    page = 1,
    pageSize = 25,
    bookName = '',
} = {}) {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || '').trim();
    if (!target) {
        return { ok: false, bookName: '', total: 0, page: 1, pageCount: 1, items: [] };
    }
    const data = await fetchDesireWorldbook(target, { forceRefresh: false });
    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        return { ok: false, bookName: target, total: 0, page: 1, pageCount: 1, items: [] };
    }
    verifiedBookLoaded = true;

    const qLower = String(query || '').trim().toLowerCase();
    const tok2 = String(l2Token || '').trim();
    const tok1 = String(l1Token || '').trim();

    const matched = [];
    for (const [k, raw] of Object.entries(data.entries)) {
        if (!raw || typeof raw !== 'object') continue;
        const uid = Number.isFinite(Number(raw.uid)) ? Number(raw.uid) : Number(k);
        const comment = String(raw.comment || raw.name || '');
        const keys = Array.isArray(raw.key) ? raw.key.map(String) : [];
        const keys2 = Array.isArray(raw.keysecondary) ? raw.keysecondary.map(String) : [];
        const content = String(raw.content || '');

        if (tok2) {
            const hasTok2 = keys.some(x => x.includes(tok2)) || keys2.some(x => x.includes(tok2));
            if (!hasTok2) continue;
        } else if (tok1) {
            const hasTok1 = keys.some(x => x.includes(tok1)) || keys2.some(x => x.includes(tok1));
            if (!hasTok1) continue;
        }

        if (qLower) {
            const hit = comment.toLowerCase().includes(qLower)
                || String(uid) === qLower
                || keys.some(x => x.toLowerCase().includes(qLower))
                || keys2.some(x => x.toLowerCase().includes(qLower))
                || content.toLowerCase().includes(qLower);
            if (!hit) continue;
        }

        matched.push({
            uid,
            comment,
            key: keys,
            keysecondary: keys2,
            disable: Boolean(raw.disable),
            constant: Boolean(raw.constant),
            position: raw.position ?? 0,
            depth: raw.depth ?? 4,
            order: raw.order ?? 100,
            contentPreview: content.slice(0, 140),
            contentLength: content.length,
        });
    }

    matched.sort((a, b) => a.uid - b.uid);
    const safePageSize = Math.max(1, Math.min(50, Number(pageSize) || 25));
    const pageCount = Math.max(1, Math.ceil(matched.length / safePageSize));
    const safePage = Math.max(1, Math.min(pageCount, Number(page) || 1));
    const start = (safePage - 1) * safePageSize;

    return {
        ok: true,
        bookName: target,
        total: matched.length,
        page: safePage,
        pageCount,
        items: matched.slice(start, start + safePageSize),
    };
}

export function setDetectedBookForTest(bookName, verified = false) {
    detectedBookName = String(bookName || '');
    verifiedBookLoaded = Boolean(detectedBookName && verified);
}
