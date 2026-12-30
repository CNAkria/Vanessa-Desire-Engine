// modules/desire_worldbook_bridge.js — Built-in 22,769-entry worldbook auto-provisioning, cross-host mount, recursive inspector & offline catalog fallback

import { getSTContext, getRequestHeadersSafe, userState, saveState } from './storage.js';
import { discoverWorldbooks, ensureWorldNamesLoaded, normalizeBookName } from './worldbook_bridge.js';
import {
    V10_4_META,
    BUILTIN_OFFLINE_CATALOG,
    V10_4_UID_LABELS,
    SYSTEM_SUITES_14,
} from './desire_data/v10_4_registry.js';
import {
    NON_BG_DEFAULT_OFF_UIDS,
    getLocalEntryContentSync,
    getFastIndexEntryMeta,
    isFastIndexReady,
    isContentStoreReady,
    setLocalEntryContentCache,
    updateLocalIndexEntryMeta,
    ensureLocalScannerFullyReady,
    queryLocalLexiconEntries,
} from './desire_local_scanner.js';

export const BUILTIN_WORLDBOOK_NAME = V10_4_META.builtinBookName || '梵妮莎的欲望引擎_内置主世界书';
export const BUILTIN_VERSION_TAG = '1.4.5';
export const BUILTIN_MIN_ENTRIES = 22500;
const BUILTIN_FALLBACK_GZ_URL = '/scripts/extensions/third-party/Vanessa-Desire-Engine/assets/vanessa_builtin_worldbook_v1_1.json.gz';

const CACHE_TTL_MS = 60 * 1000;
const DEBOUNCE_WRITE_MS = 180;
const OFFLINE_PLACEHOLDER_RE = /该词条已集成于内置主世界书（UID #\d+），在实机酒馆中自动挂载并同步完整正文。/;

const bookCache = new Map(); // bookName -> { ts, data }
const pendingDisablePatches = new Map(); // bookName -> Map<number, boolean>
const pendingDirtyCounts = new Map(); // bookName -> number of 0ms memory flips awaiting disk flush
const pendingFlushTimers = new Map(); // bookName -> timeoutId
const pendingFlushResolvers = new Map(); // bookName -> Array<resolve>

let detectedBookName = '';
let verifiedBookLoaded = false;
let offlineBuiltinMode = false;
let initialPullCompleted = false;
let userMutatedUidInSession = false;

export function markUserUidMutation() {
    userMutatedUidInSession = true;
}

export function resetWorldbookPullGuardForTest() {
    initialPullCompleted = false;
    userMutatedUidInSession = false;
}

function resolveBuiltinAssetGzUrl() {
    const verSuffix = `?v=${encodeURIComponent(BUILTIN_VERSION_TAG)}`;
    try {
        const metaUrl = import.meta && import.meta.url;
        if (metaUrl) {
            const resolved = new URL('../assets/vanessa_builtin_worldbook_v1_1.json.gz', metaUrl);
            resolved.searchParams.set('v', BUILTIN_VERSION_TAG);
            return resolved.href;
        }
    } catch {
        // IIFE / srcdoc sandbox safe fallback
    }
    return `${BUILTIN_FALLBACK_GZ_URL}${verSuffix}`;
}

export const BOOK_NAME_SCORE_RULES = Object.freeze([
    { re: /梵妮莎的欲望引擎_内置主世界书|终极五骨架重构版_v10|NSFW世界书_终极五骨架/i, score: 100 },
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
        if (typeof ctx.getCharaAuxWorlds === 'function') {
            try {
                const fileName = typeof ctx.getCharaFilename === 'function'
                    ? ctx.getCharaFilename(ctx.characterId)
                    : String(activeChar?.avatar || '').replace(/\.[^.]+$/, '');
                const aux = ctx.getCharaAuxWorlds(fileName);
                if (Array.isArray(aux)) aux.forEach(push);
            } catch { /* ignore */ }
        }
        const liveGlobal = ctx.chatWorldInfo?.globalSelection;
        if (Array.isArray(liveGlobal)) liveGlobal.forEach(push);
        const wiGlobal = ctx.extensionSettings?.world_info?.globalSelect;
        if (Array.isArray(wiGlobal)) wiGlobal.forEach(push);
    }

    return out;
}

export function clearDesireWorldbookCache({ resetBinding = false } = {}) {
    if (resetBinding) {
        bookCache.clear();
        verifiedBookLoaded = false;
        return;
    }
    const keepBooks = new Set([
        BUILTIN_WORLDBOOK_NAME,
        String(userState.desireEngine?.boundWorldbookName || '').trim(),
        String(detectedBookName || '').trim(),
    ].filter(Boolean));
    const now = Date.now();
    for (const [k, rec] of [...bookCache.entries()]) {
        if (keepBooks.has(k) && rec?.data?.entries) {
            rec.ts = now;
        } else {
            bookCache.delete(k);
        }
    }
}

export function hasCachedDesireWorldbook(bookName = '') {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || BUILTIN_WORLDBOOK_NAME).trim();
    if (!target) return false;
    return Boolean(bookCache.get(target)?.data?.entries);
}

export function getDesireWorldbookStatus() {
    const manual = String(userState.desireEngine?.boundWorldbookName || '').trim();
    const activeName = manual || detectedBookName || '';
    const available = discoverWorldbooks().filter(b => !b.isEmbedded).map(b => b.rawName);
    const isOffline = Boolean(!verifiedBookLoaded && offlineBuiltinMode);
    return {
        linked: Boolean(activeName && verifiedBookLoaded),
        offlineBuiltin: isOffline,
        bookName: verifiedBookLoaded ? activeName : (isOffline ? BUILTIN_WORLDBOOK_NAME : ''),
        builtinBookName: BUILTIN_WORLDBOOK_NAME,
        totalEntries: Number(V10_4_META?.totalEntries) || 22769,
        configuredBookName: activeName || BUILTIN_WORLDBOOK_NAME,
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

    const ctx = getSTContext();
    const isRealHttpBrowser =
        typeof fetch === 'function' &&
        typeof window !== 'undefined' &&
        /^https?:$/i.test(window.location?.protocol || '');

    // In real HTTP browser hosts (PC ST / mobile browser / Luker WebView), POST /api/worldinfo/edit first to guarantee disk write, then sync host cache
    if (isRealHttpBrowser) {
        try {
            const resp = await fetch('/api/worldinfo/edit', {
                method: 'POST',
                headers: getRequestHeadersSafe(),
                body: JSON.stringify({ name: target, data }),
            });
            if (resp && resp.ok) {
                bookCache.set(target, { ts: Date.now(), data });
                try {
                    if (ctx?.worldInfoCache && typeof ctx.worldInfoCache.delete === 'function') {
                        ctx.worldInfoCache.delete(target);
                    }
                    if (ctx && typeof ctx.loadWorldInfo === 'function') {
                        await ctx.loadWorldInfo(target);
                    } else {
                        ctx?.worldInfoCache?.set?.(target, data);
                    }
                } catch { /* ignore */ }
                await emitWorldInfoRefresh(target, data);
                return true;
            }
        } catch {
            // Fall through to ctx.saveWorldInfo fallback
        }
    }

    if (ctx && typeof ctx.saveWorldInfo === 'function') {
        try {
            await ctx.saveWorldInfo(target, data, true);
            bookCache.set(target, { ts: Date.now(), data });
            try { ctx?.worldInfoCache?.set?.(target, data); } catch { /* ignore */ }
            await emitWorldInfoRefresh(target, data);
            return true;
        } catch {
            // Fall through to direct HTTP /api/worldinfo/edit
        }
    }

    if (typeof fetch !== 'function') return false;

    try {
        const resp = await fetch('/api/worldinfo/edit', {
            method: 'POST',
            headers: getRequestHeadersSafe(),
            body: JSON.stringify({ name: target, data }),
        });
        if (!resp.ok) return false;
        bookCache.set(target, { ts: Date.now(), data });
        try { ctx?.worldInfoCache?.set?.(target, data); } catch { /* ignore */ }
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

/**
 * Automatically provision or hot-upgrade the 22,769-entry built-in main worldbook into SillyTavern.
 * Preserves user custom disable states within official base UIDs (0..13795, excluding old collided suite range 12800..14500 when upgrading from < 15,500)
 * and gracefully falls back to offline catalog mode in headless sandboxes without throwing.
 */
export async function ensureBuiltinWorldbookProvisioned({ force = false } = {}) {
    const existingBuiltin = await fetchDesireWorldbook(BUILTIN_WORLDBOOK_NAME, { forceRefresh: force }).catch(() => null);
    const existingCount = existingBuiltin?.entries ? Object.keys(existingBuiltin.entries).length : 0;
    const existingVer = existingBuiltin?.extensions?.vde_builtin_version || '';
    const isUpgradingFromCollidedLegacy = existingCount > 0 && existingCount < 15500;
    const isUpgradingFromLegacyCount = existingCount > 0 && existingCount < BUILTIN_MIN_ENTRIES;
    const isHotUpgrade = existingCount > 0 && (isUpgradingFromLegacyCount || existingVer !== BUILTIN_VERSION_TAG);

    if (existingBuiltin && existingBuiltin.entries) {
        if (!force && existingVer === BUILTIN_VERSION_TAG && existingCount >= BUILTIN_MIN_ENTRIES) {
            detectedBookName = BUILTIN_WORLDBOOK_NAME;
            verifiedBookLoaded = true;
            offlineBuiltinMode = false;
            return { ok: true, provisioned: false, upgraded: false, offlineBuiltin: false, bookName: BUILTIN_WORLDBOOK_NAME, entryCount: existingCount };
        }
    }

    // Attempt to fetch & gunzip the bundled worldbook asset, then save to SillyTavern backend
    if (typeof fetch === 'function' && typeof DecompressionStream === 'function') {
        try {
            const gzUrl = resolveBuiltinAssetGzUrl();
            const resp = await fetch(gzUrl, { cache: 'no-store' });
            if (resp && resp.ok && typeof resp.arrayBuffer === 'function') {
                const u8 = new Uint8Array(await resp.arrayBuffer());
                let rawText;
                if (u8.length >= 2 && !(u8[0] === 0x1f && u8[1] === 0x8b)) {
                    rawText = new TextDecoder('utf-8').decode(u8);
                } else {
                    const decompressed = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
                    rawText = await new Response(decompressed).text();
                }
                const parsed = JSON.parse(rawText);
                if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
                    // 1. Preserve existing user custom disable flags in 0..13795 (cleaning collided 12800..14500 on legacy <15500 upgrade)
                    if (existingBuiltin?.entries) {
                        for (const [k, oldRec] of Object.entries(existingBuiltin.entries)) {
                            if (!oldRec || typeof oldRec !== 'object') continue;
                            const uidNum = Number.isFinite(Number(oldRec.uid)) ? Number(oldRec.uid) : Number(k);
                            if (!Number.isFinite(uidNum) || uidNum < 0 || uidNum > 13795) continue;
                            if (isUpgradingFromCollidedLegacy && uidNum >= 12800 && uidNum <= 14500) continue;
                            const found = findRawEntryRecord(parsed.entries, uidNum);
                            if (found && found.entry) {
                                found.entry.disable = Boolean(oldRec.disable);
                            }
                        }
                    }

                    // 2. Clean obsolete collided suite UIDs (12800..13999) from uidStates on legacy <15500 hot-upgrade, then sync uidStates
                    const uidStates = userState.desireEngine?.uidStates;
                    if (uidStates && typeof uidStates === 'object') {
                        if (isUpgradingFromCollidedLegacy) {
                            for (const uidStr of Object.keys(uidStates)) {
                                const u = Number(uidStr);
                                if (u >= 12800 && u <= 14500) {
                                    delete uidStates[uidStr];
                                }
                            }
                            saveState();
                        }
                        for (const [uidStr, enabled] of Object.entries(uidStates)) {
                            const uidNum = Number(uidStr);
                            if (isUpgradingFromCollidedLegacy && uidNum >= 12800 && uidNum <= 14500) continue;
                            const found = findRawEntryRecord(parsed.entries, uidNum);
                            if (found && found.entry) {
                                found.entry.disable = !Boolean(enabled);
                            }
                        }
                    }

                    // 3. Hot-upgrade active suite coreUids alignment (e.g. 1.2.1 -> 1.2.2) & disable newly demoted conflicting/NPC UIDs
                    if (isHotUpgrade && userState.desireEngine) {
                        const de = userState.desireEngine;
                        const es = de.enabledSystems || {};
                        const uidMap = (de.uidStates && typeof de.uidStates === 'object') ? de.uidStates : (de.uidStates = {});
                        const demotedUids = [15266, 15343, 15377, 15379, 15361, 15362, 15363, 15368, 15369, 15843];
                        for (const u of demotedUids) {
                            uidMap[String(u)] = false;
                            const found = findRawEntryRecord(parsed.entries, u);
                            if (found && found.entry) found.entry.disable = true;
                        }
                        for (const [sysId, isOn] of Object.entries(es)) {
                            if (!isOn) continue;
                            const suite = SYSTEM_SUITES_14[sysId];
                            if (!suite || suite.standaloneSubModes) continue;
                            const ntrKey = de.ntrVariant === 'inevitable' ? 'inevitable' : 'reversible';
                            const targetCore = (sysId === 'A3_ntr_progression' && suite.variants?.[ntrKey]?.uids)
                                ? suite.variants[ntrKey].uids
                                : (suite.coreUids || []);
                            for (const u of targetCore) {
                                uidMap[String(u)] = true;
                                const found = findRawEntryRecord(parsed.entries, u);
                                if (found && found.entry) found.entry.disable = false;
                            }
                            if (sysId === 'A3_ntr_progression' && suite.variants) {
                                const otherKey = ntrKey === 'inevitable' ? 'reversible' : 'inevitable';
                                const otherOnly = (suite.variants[otherKey]?.uids || []).filter(u => !targetCore.includes(u));
                                for (const u of otherOnly) {
                                    uidMap[String(u)] = false;
                                    const found = findRawEntryRecord(parsed.entries, u);
                                    if (found && found.entry) found.entry.disable = true;
                                }
                            }
                        }
                        saveState();
                    }

                    parsed.extensions = {
                        ...(parsed.extensions && typeof parsed.extensions === 'object' ? parsed.extensions : {}),
                        vde_builtin_version: BUILTIN_VERSION_TAG,
                    };
                    const saved = await saveDesireWorldbookData(BUILTIN_WORLDBOOK_NAME, parsed);
                    if (saved) {
                        detectedBookName = BUILTIN_WORLDBOOK_NAME;
                        verifiedBookLoaded = true;
                        offlineBuiltinMode = false;
                        return {
                            ok: true,
                            provisioned: true,
                            upgraded: Boolean(isHotUpgrade),
                            offlineBuiltin: false,
                            bookName: BUILTIN_WORLDBOOK_NAME,
                            entryCount: Object.keys(parsed.entries).length,
                        };
                    }
                }
            }
        } catch {
            // Sandbox / offline environment: silently fall through to offline built-in mode
        }
    }

    // Fallback: if an existing V10 book is bound and loaded in ST, keep it; otherwise enter offline built-in mode
    if (existingBuiltin && existingBuiltin.entries && existingCount > 500) {
        detectedBookName = BUILTIN_WORLDBOOK_NAME;
        verifiedBookLoaded = true;
        offlineBuiltinMode = false;
        return { ok: true, provisioned: false, upgraded: false, offlineBuiltin: false, bookName: BUILTIN_WORLDBOOK_NAME, entryCount: existingCount };
    }

    offlineBuiltinMode = true;
    return { ok: true, provisioned: false, upgraded: false, offlineBuiltin: true, bookName: BUILTIN_WORLDBOOK_NAME, entryCount: Number(V10_4_META?.totalEntries) || 22769 };
}

/**
 * Sync built-in worldbook global activation across both Standard SillyTavern (PC/Mobile/Cloud) and Luker Android.
 * Strictly toggles ONLY the built-in book (plus unchecks duplicate legacy V10 NSFW books when enabling),
 * preserving 100% of all other user-mounted global worldbooks untouched.
 */
export async function syncBuiltinWorldbookGlobalActivation(enabled = true) {
    if (!verifiedBookLoaded || !detectedBookName) return false;
    const targetName = detectedBookName;
    const wantOn = Boolean(enabled);
    let touched = false;

    const ctx = getSTContext();

    // Path 1: Luker native bridge (ctx.worldInfoEntry.setGlobalSelection)
    if (ctx?.worldInfoEntry && typeof ctx.worldInfoEntry.setGlobalSelection === 'function') {
        try {
            if (wantOn && targetName === BUILTIN_WORLDBOOK_NAME && Array.isArray(ctx.chatWorldInfo?.globalSelection)) {
                for (const gName of [...ctx.chatWorldInfo.globalSelection]) {
                    if (gName && gName !== targetName && scoreDesireWorldbookName(gName) >= 55) {
                        await ctx.worldInfoEntry.setGlobalSelection(gName, false, { save: false, refreshList: false });
                    }
                }
            }
            const changed = await ctx.worldInfoEntry.setGlobalSelection(targetName, wantOn, {
                save: true,
                refreshList: true,
            });
            if (changed) touched = true;
        } catch {
            // Continue to Standard ST path
        }
    }

    // Path 2: Standard SillyTavern extensionSettings.world_info.globalSelect + #world_info DOM + jQuery change
    if (ctx?.extensionSettings) {
        if (!ctx.extensionSettings.world_info || typeof ctx.extensionSettings.world_info !== 'object') {
            ctx.extensionSettings.world_info = { globalSelect: [] };
        }
        if (!Array.isArray(ctx.extensionSettings.world_info.globalSelect)) {
            ctx.extensionSettings.world_info.globalSelect = [];
        }
        const globalSelect = ctx.extensionSettings.world_info.globalSelect;
        if (wantOn && targetName === BUILTIN_WORLDBOOK_NAME) {
            for (let i = globalSelect.length - 1; i >= 0; i--) {
                const gName = globalSelect[i];
                if (gName && gName !== targetName && scoreDesireWorldbookName(gName) >= 55) {
                    globalSelect.splice(i, 1);
                    touched = true;
                }
            }
        }
        const idx = globalSelect.indexOf(targetName);
        if (wantOn && idx === -1) {
            globalSelect.push(targetName);
            touched = true;
        } else if (!wantOn && idx >= 0) {
            globalSelect.splice(idx, 1);
            touched = true;
        }
        if (touched) {
            try { ctx.saveSettingsDebounced?.(); } catch { /* ignore */ }
        }
    }

    if (typeof document !== 'undefined') {
        const selectEl = document.getElementById('world_info');
        const opts = selectEl ? selectEl.querySelectorAll('option') : document.querySelectorAll('#world_info option');
        let domTouched = false;
        opts.forEach(opt => {
            const label = String(opt.textContent || '').trim();
            const val = String(opt.value || '').trim();
            const bookId = label || val;
            if (label === targetName || val === targetName) {
                if (opt.selected !== wantOn) {
                    opt.selected = wantOn;
                    domTouched = true;
                    touched = true;
                }
            } else if (wantOn && targetName === BUILTIN_WORLDBOOK_NAME && bookId && scoreDesireWorldbookName(bookId) >= 55) {
                if (opt.selected) {
                    opt.selected = false;
                    domTouched = true;
                    touched = true;
                }
            }
        });
        if (domTouched) {
            try {
                const jq = typeof window !== 'undefined' ? (window.$ || window.jQuery) : null;
                if (typeof jq === 'function') {
                    jq('#world_info').trigger('change');
                } else if (selectEl && typeof Event === 'function') {
                    selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                }
            } catch { /* ignore */ }
        }
    }

    return touched || Boolean(Array.isArray(ctx?.chatWorldInfo?.globalSelection) && ctx.chatWorldInfo.globalSelection.includes(targetName) === wantOn);
}

/**
 * Cleanly uncheck ONLY the 70MB built-in worldbook from SillyTavern/Luker global selection
 * when running in v1.4.0 `local_fast` engine mode (preserves 100% of user's other global worldbooks).
 */
export async function unmountBuiltinGlobalWorldbookOnly() {
    const targetName = BUILTIN_WORLDBOOK_NAME;
    const ctx = getSTContext();
    let touched = false;

    if (ctx?.worldInfoEntry && typeof ctx.worldInfoEntry.setGlobalSelection === 'function') {
        try {
            const changed = await ctx.worldInfoEntry.setGlobalSelection(targetName, false, {
                save: true,
                refreshList: true,
            });
            if (changed) touched = true;
        } catch { /* ignore */ }
    }

    if (ctx?.extensionSettings?.world_info && Array.isArray(ctx.extensionSettings.world_info.globalSelect)) {
        const gs = ctx.extensionSettings.world_info.globalSelect;
        const idx = gs.indexOf(targetName);
        if (idx >= 0) {
            gs.splice(idx, 1);
            touched = true;
            try { ctx.saveSettingsDebounced?.(); } catch { /* ignore */ }
        }
    }

    if (typeof document !== 'undefined') {
        const selectEl = document.getElementById('world_info');
        const opts = selectEl ? selectEl.querySelectorAll('option') : document.querySelectorAll('#world_info option');
        let domTouched = false;
        opts.forEach(opt => {
            const label = String(opt.textContent || '').trim();
            const val = String(opt.value || '').trim();
            if ((label === targetName || val === targetName) && opt.selected) {
                opt.selected = false;
                domTouched = true;
                touched = true;
            }
        });
        if (domTouched) {
            try {
                const jq = typeof window !== 'undefined' ? (window.$ || window.jQuery) : null;
                if (typeof jq === 'function') jq('#world_info').trigger('change');
                else if (selectEl && typeof Event === 'function') selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            } catch { /* ignore */ }
        }
    }
    return touched;
}

/**
 * Inspect host SillyTavern / Luker World Info recursive scanning settings.
 * Detects when recursive scanning is disabled or max recursion steps < 3 (required for 11x50 & deep chains).
 */
export function inspectHostWorldInfoEngine() {
    const ctx = getSTContext();
    let recursive = null;
    let maxRecursionSteps = null;

    const wiSettings = ctx?.worldInfoSettings || ctx?.extensionSettings?.world_info || null;
    if (wiSettings && typeof wiSettings === 'object') {
        if (wiSettings.world_info_recursive !== undefined) {
            recursive = Boolean(wiSettings.world_info_recursive);
        } else if (wiSettings.recursive !== undefined) {
            recursive = Boolean(wiSettings.recursive);
        }
        const rawSteps = wiSettings.world_info_max_recursion_steps ?? wiSettings.max_recursion_steps;
        if (rawSteps !== undefined && rawSteps !== null && rawSteps !== '') {
            const n = Number(rawSteps);
            if (Number.isFinite(n)) maxRecursionSteps = n;
        }
    }

    if (typeof document !== 'undefined') {
        const recEl = document.getElementById('world_info_recursive');
        if (recEl && typeof recEl.checked === 'boolean') {
            recursive = recEl.checked;
        }
        const stepEl = document.getElementById('world_info_max_recursion_steps');
        if (stepEl && stepEl.value !== undefined && stepEl.value !== '') {
            const n = Number(stepEl.value);
            if (Number.isFinite(n)) maxRecursionSteps = n;
        }
    }

    const warnings = [];
    const recursiveDisabled = recursive === false;
    const lowSteps = maxRecursionSteps !== null && maxRecursionSteps > 0 && maxRecursionSteps < 3;
    if (recursiveDisabled) {
        warnings.push('检测到当前酒馆关闭了世界书「递归扫描」，多层词库触发链路将无法展开');
    }
    if (lowSteps) {
        warnings.push(`当前最大递归步数仅为 ${maxRecursionSteps}，建议调至 4 以上以保证深层词条正常激活`);
    }

    return {
        checked: true,
        recursive,
        maxRecursionSteps,
        recursiveDisabled,
        lowSteps,
        needsCalibration: recursiveDisabled || lowSteps,
        warnings,
    };
}

/**
 * One-click host World Info recursive scan calibration (enables recursive scanning & sets max recursion steps >= 4).
 */
export function calibrateHostWorldInfoEngine() {
    const ctx = getSTContext();
    let applied = false;

    const patchObj = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        if ('world_info_recursive' in obj || 'world_info_max_recursion_steps' in obj) {
            obj.world_info_recursive = true;
            const cur = Number(obj.world_info_max_recursion_steps);
            if (!Number.isFinite(cur) || (cur > 0 && cur < 4)) {
                obj.world_info_max_recursion_steps = 4;
            }
            applied = true;
        } else {
            obj.world_info_recursive = true;
            obj.world_info_max_recursion_steps = 4;
            applied = true;
        }
    };

    if (ctx?.worldInfoSettings && typeof ctx.worldInfoSettings === 'object') {
        patchObj(ctx.worldInfoSettings);
    }
    if (ctx?.extensionSettings?.world_info && typeof ctx.extensionSettings.world_info === 'object') {
        patchObj(ctx.extensionSettings.world_info);
    }

    if (typeof document !== 'undefined') {
        const recEl = document.getElementById('world_info_recursive');
        if (recEl) {
            recEl.checked = true;
            applied = true;
            try {
                if (typeof Event === 'function') recEl.dispatchEvent(new Event('change', { bubbles: true }));
                const jq = typeof window !== 'undefined' ? (window.$ || window.jQuery) : null;
                if (typeof jq === 'function') jq('#world_info_recursive').trigger('change');
            } catch { /* ignore */ }
        }
        const stepEl = document.getElementById('world_info_max_recursion_steps');
        if (stepEl) {
            const cur = Number(stepEl.value);
            if (!Number.isFinite(cur) || (cur > 0 && cur < 4)) {
                stepEl.value = '4';
                applied = true;
                try {
                    if (typeof Event === 'function') stepEl.dispatchEvent(new Event('input', { bubbles: true }));
                    if (typeof Event === 'function') stepEl.dispatchEvent(new Event('change', { bubbles: true }));
                } catch { /* ignore */ }
            }
        }
    }

    try { ctx?.saveSettingsDebounced?.(); } catch { /* ignore */ }
    const after = inspectHostWorldInfoEngine();
    return { ok: applied || !after.needsCalibration, ...after };
}

/**
 * Synchronous compact summary resolver for a list of UIDs (reads live cache & host worldInfoCache first, falls back to offline catalog).
 * When `forPrompt === true`, 4th-wall offline placeholder text is strictly filtered out.
 */
export function resolveEntriesSummaryByUidsSync(uids = [], { maxChars = 1600, perEntryChars = 220, bookName = '', forPrompt = false } = {}) {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || BUILTIN_WORLDBOOK_NAME).trim();
    let cached = bookCache.get(target)?.data?.entries || null;
    if (!cached && target) {
        const hostData = getSTContext()?.worldInfoCache?.get?.(target);
        if (hostData && typeof hostData === 'object' && hostData.entries && Object.keys(hostData.entries).length > 0) {
            bookCache.set(target, { ts: Date.now(), data: hostData });
            cached = hostData.entries;
        }
    }
    const entryCap = Math.max(60, Number(perEntryChars) || 220);
    const seen = new Set();
    const parts = [];
    let totalLen = 0;

    for (const rawUid of (Array.isArray(uids) ? uids : [])) {
        const uid = Number(rawUid);
        if (!Number.isFinite(uid) || seen.has(uid)) continue;
        seen.add(uid);

        let title = '';
        let snippet = '';
        const liveRec = cached ? findRawEntryRecord(cached, uid)?.entry : null;
        if (liveRec) {
            title = String(liveRec.comment || V10_4_UID_LABELS?.[String(uid)] || `#${uid}`).trim();
            snippet = String(liveRec.content || '').replace(/\s+/g, ' ').trim().slice(0, entryCap);
        } else {
            const localTxt = getLocalEntryContentSync(uid, userState.desireEngine?.localEntryOverrides);
            if (typeof localTxt === 'string' && localTxt.trim()) {
                const localMeta = getFastIndexEntryMeta(uid);
                title = String(localMeta?.comment || V10_4_UID_LABELS?.[String(uid)] || `#${uid}`).trim();
                snippet = localTxt.replace(/\s+/g, ' ').trim().slice(0, entryCap);
            } else {
                const off = buildOfflineCatalogEntry(uid);
                if (off) {
                    const rawOff = String(off.content || '').replace(/\s+/g, ' ').trim();
                    if (forPrompt && (!rawOff || OFFLINE_PLACEHOLDER_RE.test(rawOff))) {
                        continue;
                    }
                    title = String(off.comment || `#${uid}`).trim();
                    snippet = rawOff.slice(0, entryCap);
                }
            }
        }
        if (forPrompt && snippet && OFFLINE_PLACEHOLDER_RE.test(snippet)) continue;
        if (!title && !snippet) continue;
        if (forPrompt && !snippet) continue;
        const line = snippet ? `· ${title}：${snippet}` : `· ${title}`;
        if (totalLen + line.length > maxChars) {
            const remain = maxChars - totalLen;
            if (remain > 30) parts.push(`${line.slice(0, remain - 1)}…`);
            break;
        }
        parts.push(line);
        totalLen += line.length + 1;
    }

    return parts.join('\n');
}

/**
 * Async full summary resolver for a list of UIDs (fetches live worldbook if available, else falls back cleanly).
 */
export async function resolveEntriesSummaryByUids(uids = [], { maxChars = 1600, perEntryChars = 220, bookName = '', forPrompt = false } = {}) {
    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || BUILTIN_WORLDBOOK_NAME).trim();
    if (target && !bookCache.has(target)) {
        await fetchDesireWorldbook(target, { forceRefresh: false }).catch(() => null);
    }
    return resolveEntriesSummaryByUidsSync(uids, { maxChars, perEntryChars, bookName: target, forPrompt });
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
        if (verifiedBookLoaded) offlineBuiltinMode = false;
        return getDesireWorldbookStatus();
    }

    const activeSet = new Set(getActiveWorldbookCandidates());
    const pool = [...new Set([BUILTIN_WORLDBOOK_NAME, ...activeSet, ...allBooks])];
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
            offlineBuiltinMode = false;
            break;
        }
    }

    if (!verifiedBookLoaded) {
        offlineBuiltinMode = true;
    }

    return getDesireWorldbookStatus();
}

export async function setManualDesireWorldbook(bookName) {
    if (!userState.desireEngine) return getDesireWorldbookStatus();
    userState.desireEngine.boundWorldbookName = String(bookName || '').trim();
    saveState();
    clearDesireWorldbookCache({ resetBinding: true });
    return detectAndBindDesireWorldbook({ forceRefresh: true });
}

export async function pullEnabledStatesFromWorldbook(bookName = '', { force = false } = {}) {
    // Only pull on initial cold start before user manually toggles switches in this session;
    // never overwrite user's in-memory uidStates or native enabledSystems on later panel opens.
    if (!force && (initialPullCompleted || userMutatedUidInSession)) {
        return { ok: true, skipped: true, syncedCount: 0, bookName: detectedBookName || '' };
    }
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
    if (!force && userMutatedUidInSession) {
        return { ok: true, skipped: true, syncedCount: 0, bookName: target };
    }
    verifiedBookLoaded = true;
    offlineBuiltinMode = false;
    detectedBookName = target;
    initialPullCompleted = true;

    const uidStates = userState.desireEngine?.uidStates;
    let syncedCount = 0;
    if (uidStates && typeof uidStates === 'object') {
        for (const uidStr of Object.keys(uidStates)) {
            const uidNum = Number(uidStr);
            const found = findRawEntryRecord(data.entries, uidNum);
            if (found && found.entry) {
                const hostEnabled = !Boolean(found.entry.disable);
                // Anti-revival guard: NEVER allow host worldbook pull to silently turn ON red-lock / non-BG gates
                if (NON_BG_DEFAULT_OFF_UIDS.has(uidNum) && hostEnabled && uidStates[uidStr] !== true) {
                    continue;
                }
                uidStates[uidStr] = hostEnabled;
                syncedCount++;
            }
        }
        saveState();
    }
    return { ok: true, syncedCount, bookName: target };
}

function syncMemoryWorldbookDisable(bookName, uidDisablePairs) {
    if (!bookName || !Array.isArray(uidDisablePairs) || uidDisablePairs.length === 0) return 0;
    let memChanged = 0;
    const cachedEntries = bookCache.get(bookName)?.data?.entries || null;
    const hostEntries = getSTContext()?.worldInfoCache?.get?.(bookName)?.entries || null;
    const sameObj = Boolean(cachedEntries && hostEntries && cachedEntries === hostEntries);

    for (const [uid, wantDisable] of uidDisablePairs) {
        const nextDisable = Boolean(wantDisable);
        if (cachedEntries) {
            const found = findRawEntryRecord(cachedEntries, uid);
            if (found && found.entry && Boolean(found.entry.disable) !== nextDisable) {
                found.entry.disable = nextDisable;
                memChanged++;
            }
        }
        if (hostEntries && !sameObj) {
            const foundHost = findRawEntryRecord(hostEntries, uid);
            if (foundHost && foundHost.entry) {
                if (Boolean(foundHost.entry.disable) !== nextDisable) {
                    foundHost.entry.disable = nextDisable;
                    if (!cachedEntries) memChanged++;
                }
            }
        }
    }
    return memChanged;
}

async function flushPendingDisableBatch(bookName) {
    const patchMap = pendingDisablePatches.get(bookName);
    const resolvers = pendingFlushResolvers.get(bookName) || [];
    const priorMemChanged = pendingDirtyCounts.get(bookName) || 0;
    pendingDisablePatches.delete(bookName);
    pendingDirtyCounts.delete(bookName);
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

    let changed = priorMemChanged;
    const hostEntries = getSTContext()?.worldInfoCache?.get?.(bookName)?.entries || null;
    for (const [uid, wantDisable] of patchMap.entries()) {
        const found = findRawEntryRecord(data.entries, uid);
        if (!found || !found.entry) continue;
        // Preserve 100% of original entry keys (delayUntilRecursion, selectiveLogic, etc.)
        const nextDisable = Boolean(wantDisable);
        if (Boolean(found.entry.disable) !== nextDisable) {
            found.entry.disable = nextDisable;
            changed++;
        }
        if (hostEntries && hostEntries !== data.entries) {
            const foundHost = findRawEntryRecord(hostEntries, uid);
            if (foundHost && foundHost.entry) {
                foundHost.entry.disable = nextDisable;
            }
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
 * Flush all debounced UID disable writes immediately (called before SillyTavern combines prompts).
 */
export async function flushPendingWorldbookWrites() {
    const books = new Set([
        ...pendingDisablePatches.keys(),
        ...pendingFlushTimers.keys(),
    ]);
    if (books.size === 0) return { ok: true, flushed: 0, results: [] };
    const results = [];
    for (const bookName of books) {
        if (pendingFlushTimers.has(bookName)) {
            clearTimeout(pendingFlushTimers.get(bookName));
            pendingFlushTimers.delete(bookName);
        }
        const res = await flushPendingDisableBatch(bookName);
        results.push(res);
    }
    return { ok: results.every(r => r?.ok !== false), flushed: results.length, results };
}

/**
 * Batch toggle disable flags in bound worldbook:
 * 1. Immediately (0ms) synchronizes `.disable` in both `bookCache` and host `ctx.worldInfoCache` so instant sends see live flags.
 * 2. Persists to backend disk via 180ms debounce (or immediately when `immediate: true` / `flushPendingWorldbookWrites()`).
 */
export function batchSetUidsEnabled(uidEnabledMap, { bookName = '', immediate = false } = {}) {
    if (!uidEnabledMap || typeof uidEnabledMap !== 'object') {
        return Promise.resolve({ ok: false, saved: false, changed: 0 });
    }
    const isLocalFast = userState.desireEngine?.worldbookEngineMode !== 'native_worldbook';
    let target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || '').trim();
    if (!target && (bookCache.has(BUILTIN_WORLDBOOK_NAME) || getSTContext()?.worldInfoCache?.has?.(BUILTIN_WORLDBOOK_NAME))) {
        target = BUILTIN_WORLDBOOK_NAME;
    }
    // In v1.4.0 local_fast mode without an explicitly verified/bound native book cache, skip 70MB disk writes completely (0ms toggle!)
    if (isLocalFast && !bookName && !verifiedBookLoaded && !bookCache.has(target) && !getSTContext()?.worldInfoCache?.has?.(target)) {
        return Promise.resolve({ ok: true, saved: false, changed: Object.keys(uidEnabledMap).length, localFast: true });
    }
    if (!target) {
        return Promise.resolve({ ok: false, saved: false, changed: 0 });
    }

    if (!pendingDisablePatches.has(target)) {
        pendingDisablePatches.set(target, new Map());
    }
    const bucket = pendingDisablePatches.get(target);
    const syncPairs = [];
    for (const [uidStr, enabled] of Object.entries(uidEnabledMap)) {
        const uid = Number(uidStr);
        if (!Number.isFinite(uid)) continue;
        const wantDisable = !Boolean(enabled);
        bucket.set(uid, wantDisable);
        syncPairs.push([uid, wantDisable]);
    }

    // 0ms synchronous in-memory update across bookCache & host worldInfoCache
    const memChanged = syncMemoryWorldbookDisable(target, syncPairs);
    if (memChanged > 0) {
        pendingDirtyCounts.set(target, (pendingDirtyCounts.get(target) || 0) + memChanged);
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

export function setEntryEnabledByUid(uid, enabled, { bookName = '', immediate = false } = {}) {
    const numUid = Number(uid);
    if (!Number.isFinite(numUid)) return Promise.resolve({ ok: false, saved: false, changed: 0 });
    return batchSetUidsEnabled({ [String(numUid)]: Boolean(enabled) }, { bookName, immediate });
}

function buildOfflineCatalogEntry(uid) {
    const numUid = Number(uid);
    const uidStates = userState.desireEngine?.uidStates || {};
    const hit = Array.isArray(BUILTIN_OFFLINE_CATALOG)
        ? BUILTIN_OFFLINE_CATALOG.find(it => Number(it.uid) === numUid)
        : null;
    const label = V10_4_UID_LABELS?.[String(numUid)] || '';
    if (!hit && !label) return null;
    const comment = hit?.comment || label || `内置词条 #${numUid}`;
    const preview = hit?.preview || `该词条已集成于内置主世界书（UID #${numUid}），在实机酒馆中自动挂载并同步完整正文。`;
    return {
        uid: numUid,
        comment,
        key: Array.isArray(hit?.key) ? [...hit.key] : [],
        keysecondary: [],
        content: preview,
        disable: !Boolean(uidStates[String(numUid)]),
        constant: Boolean(hit?.constant),
        position: hit?.position ?? 4,
        depth: hit?.depth ?? 2,
        order: hit?.order ?? 100,
    };
}

export async function readEntryByUid(uid, bookName = '') {
    const de = userState.desireEngine || {};
    const target = String(bookName || de.boundWorldbookName || detectedBookName || '').trim();
    if (de.worldbookEngineMode !== 'native_worldbook' && isFastIndexReady()) {
        const meta = getFastIndexEntryMeta(uid);
        if (meta) {
            const ov = de.localEntryOverrides?.[String(meta.uid)] || {};
            const txt = getLocalEntryContentSync(meta.uid, de.localEntryOverrides);
            const uidEnabled = de.uidStates && Object.prototype.hasOwnProperty.call(de.uidStates, String(meta.uid))
                ? Boolean(de.uidStates[String(meta.uid)])
                : !meta.defaultDisable;
            return {
                bookName: BUILTIN_WORLDBOOK_NAME,
                offlineBuiltin: Boolean(offlineBuiltinMode || !verifiedBookLoaded),
                localFast: true,
                recordKey: String(meta.uid),
                entry: {
                    uid: meta.uid,
                    comment: ov.comment ?? meta.comment,
                    key: Array.isArray(ov.key) ? [...ov.key] : [...meta.keys],
                    keysecondary: [],
                    content: typeof txt === 'string' ? txt : '',
                    disable: !uidEnabled,
                    constant: meta.constant,
                    position: meta.position,
                    depth: meta.depth,
                    order: meta.order,
                    group: meta.group,
                },
            };
        }
    }

    if (target) {
        const data = await fetchDesireWorldbook(target, { forceRefresh: false });
        if (data && data.entries) {
            verifiedBookLoaded = true;
            offlineBuiltinMode = false;
            const found = findRawEntryRecord(data.entries, uid);
            if (found && found.entry) {
                return {
                    bookName: target,
                    offlineBuiltin: false,
                    recordKey: found.key,
                    entry: { ...found.entry },
                };
            }
        }
    }

    // Seamless fallback to built-in offline catalog
    const offlineEntry = buildOfflineCatalogEntry(uid);
    if (!offlineEntry) return null;
    offlineBuiltinMode = true;
    return {
        bookName: BUILTIN_WORLDBOOK_NAME,
        offlineBuiltin: true,
        recordKey: String(offlineEntry.uid),
        entry: offlineEntry,
    };
}

/**
 * In-place update of a worldbook entry preserving 100% of all unknown fields (e.g. delayUntilRecursion, preventRecursion).
 * In v1.4.0 `local_fast` mode, persists edits immediately into `de.localEntryOverrides` + memory cache (0ms, zero 70MB disk writes).
 */
export async function updateEntryByUid(uid, patch = {}, bookName = '') {
    const de = userState.desireEngine;
    if (de && de.worldbookEngineMode !== 'native_worldbook' && isFastIndexReady() && !bookName) {
        const meta = getFastIndexEntryMeta(uid);
        if (meta && patch && typeof patch === 'object') {
            if (!de.localEntryOverrides || typeof de.localEntryOverrides !== 'object') de.localEntryOverrides = {};
            const key = String(meta.uid);
            const cur = { ...(de.localEntryOverrides[key] || {}) };
            if (patch.comment !== undefined) { cur.comment = String(patch.comment); meta.comment = cur.comment; }
            if (patch.content !== undefined) {
                cur.content = String(patch.content);
                setLocalEntryContentCache(meta.uid, cur.content);
            }
            if (patch.key !== undefined) {
                cur.key = Array.isArray(patch.key)
                    ? patch.key.map(k => String(k).trim()).filter(Boolean)
                    : String(patch.key).split(/[,，\n]/).map(k => k.trim()).filter(Boolean);
                meta.keys = [...cur.key];
            }
            if (patch.disable !== undefined && de.uidStates) {
                de.uidStates[key] = !Boolean(patch.disable);
            }
            updateLocalIndexEntryMeta(meta.uid, {
                comment: patch.comment !== undefined ? cur.comment : undefined,
                key: patch.key !== undefined ? cur.key : undefined,
                content: patch.content !== undefined ? cur.content : undefined,
            });
            de.localEntryOverrides[key] = cur;
            saveState();
            const txt = getLocalEntryContentSync(meta.uid, de.localEntryOverrides) || '';
            return {
                ok: true,
                localFast: true,
                bookName: BUILTIN_WORLDBOOK_NAME,
                entry: {
                    uid: meta.uid,
                    comment: cur.comment ?? meta.comment,
                    content: txt,
                    key: cur.key ?? meta.keys,
                    disable: patch.disable !== undefined ? Boolean(patch.disable) : !Boolean(de.uidStates?.[key]),
                    constant: meta.constant,
                    position: meta.position,
                    depth: meta.depth,
                    order: meta.order,
                    group: meta.group,
                },
                error: '',
            };
        }
    }

    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || BUILTIN_WORLDBOOK_NAME).trim();
    if (!target || !patch || typeof patch !== 'object') {
        return { ok: false, error: '当前未连接到可写酒馆世界书服务' };
    }
    const data = await fetchDesireWorldbook(target, { forceRefresh: false });
    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        offlineBuiltinMode = true;
        return { ok: false, error: '当前处于内置离线直连模式，仅在真实酒馆中支持写回世界书正文' };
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
    if (patch.disable !== undefined) {
        syncMemoryWorldbookDisable(target, [[Number(uid), Boolean(patch.disable)]]);
    }

    const saved = await saveDesireWorldbookData(target, data);
    return {
        ok: saved,
        entry: { ...targetEntry },
        bookName: target,
        error: saved ? '' : '保存回世界书失败，请检查酒馆服务状态',
    };
}

function queryOfflineBuiltinCatalog({ l2Token = '', l1Token = '', suiteId = '', query = '', page = 1, pageSize = 25 } = {}) {
    const uidStates = userState.desireEngine?.uidStates || {};
    const qLower = String(query || '').trim().toLowerCase();
    const tok2 = String(l2Token || '').trim();
    const tok1 = String(l1Token || '').trim();
    const targetSuite = String(suiteId || '').trim();
    const suiteDef = targetSuite ? SYSTEM_SUITES_14[targetSuite] : null;
    const suiteUidSet = suiteDef ? new Set((suiteDef.allUids || []).map(Number)) : null;

    const poolMap = new Map();
    for (const it of (BUILTIN_OFFLINE_CATALOG || [])) {
        if (!it) continue;
        poolMap.set(Number(it.uid), it);
    }
    // Ensure every entry of a queried suite is represented even if outside the top 1,200 offline index
    if (suiteDef && Array.isArray(suiteDef.entries)) {
        for (const se of suiteDef.entries) {
            const u = Number(se.uid);
            if (!poolMap.has(u)) {
                poolMap.set(u, {
                    uid: u,
                    comment: se.label || V10_4_UID_LABELS?.[String(u)] || `词条 #${u}`,
                    constant: Boolean(se.core),
                    suiteId: targetSuite,
                    key: [],
                    position: 4,
                    depth: 2,
                    order: 100,
                    preview: `${suiteDef.title} · ${se.core ? '核心条目' : '可选扩展子条目'}（已内置集成）`,
                });
            }
        }
    }

    const matched = [];
    for (const it of poolMap.values()) {
        const uid = Number(it.uid);
        const comment = String(it.comment || V10_4_UID_LABELS?.[String(uid)] || '');
        const keys = Array.isArray(it.key) ? it.key.map(String) : [];
        const preview = String(it.preview || '');

        if (targetSuite) {
            const hitSuite = it.suiteId === targetSuite || (suiteUidSet && suiteUidSet.has(uid));
            if (!hitSuite) continue;
        }
        if (tok2) {
            const hasTok2 = keys.some(x => x.includes(tok2));
            if (!hasTok2) continue;
        } else if (tok1) {
            const hasTok1 = keys.some(x => x.includes(tok1));
            if (!hasTok1) continue;
        }
        if (qLower) {
            const hit = comment.toLowerCase().includes(qLower)
                || String(uid) === qLower
                || keys.some(x => x.toLowerCase().includes(qLower))
                || preview.toLowerCase().includes(qLower);
            if (!hit) continue;
        }

        matched.push({
            uid,
            comment,
            key: keys,
            keysecondary: [],
            disable: !Boolean(uidStates[String(uid)]),
            constant: Boolean(it.constant),
            position: it.position ?? 4,
            depth: it.depth ?? 2,
            order: it.order ?? 100,
            contentPreview: preview.slice(0, 140),
            contentLength: preview.length,
        });
    }

    matched.sort((a, b) => a.uid - b.uid);
    const safePageSize = Math.max(1, Math.min(50, Number(pageSize) || 25));
    const pageCount = Math.max(1, Math.ceil(matched.length / safePageSize));
    const safePage = Math.max(1, Math.min(pageCount, Number(page) || 1));
    const start = (safePage - 1) * safePageSize;

    offlineBuiltinMode = true;
    return {
        ok: true,
        offlineBuiltin: true,
        bookName: BUILTIN_WORLDBOOK_NAME,
        total: matched.length,
        page: safePage,
        pageCount,
        items: matched.slice(start, start + safePageSize),
    };
}

/**
 * List entries matching an L2 token (e.g. ⟦L2_2_1⟧), suiteId, or full-text search, paginated by 25 per page.
 * Automatically falls back to BUILTIN_OFFLINE_CATALOG when SillyTavern backend is unavailable.
 */
export async function listDesireWorldbookEntries({
    l2Token = '',
    l1Token = '',
    suiteId = '',
    query = '',
    page = 1,
    pageSize = 25,
    bookName = '',
    allowOfflineFallback = true,
} = {}) {
    const de = userState.desireEngine || {};
    const hasLinkedCustomHostBook = Boolean(bookName)
        || (verifiedBookLoaded && Boolean(detectedBookName) && detectedBookName !== BUILTIN_WORLDBOOK_NAME);
    const wantLocalFast = !hasLinkedCustomHostBook && (de.worldbookEngineMode !== 'native_worldbook' || !verifiedBookLoaded);
    if (wantLocalFast && !isFastIndexReady()) {
        await ensureLocalScannerFullyReady().catch(() => false);
    }
    if (wantLocalFast && isFastIndexReady()) {
        const targetSuite = String(suiteId || '').trim();
        const suiteUidSet = targetSuite && SYSTEM_SUITES_14[targetSuite]
            ? new Set((SYSTEM_SUITES_14[targetSuite].allUids || []).map(Number))
            : null;
        const safePageSize = Math.max(1, Math.min(50, Number(pageSize) || 25));
        const rawRes = queryLocalLexiconEntries({
            keyword: query,
            l1Token,
            l2Token,
            suiteUids: suiteUidSet,
            uidStates: de.uidStates || {},
            localOverrides: de.localEntryOverrides || {},
            limit: 0,
            offset: 0,
        });
        const filtered = rawRes.items;
        const pageCount = Math.max(1, Math.ceil(filtered.length / safePageSize));
        const safePage = Math.max(1, Math.min(pageCount, Number(page) || 1));
        const start = (safePage - 1) * safePageSize;
        return {
            ok: true,
            offlineBuiltin: Boolean(offlineBuiltinMode || !verifiedBookLoaded),
            localFast: true,
            bookName: BUILTIN_WORLDBOOK_NAME,
            total: filtered.length,
            page: safePage,
            pageCount,
            items: filtered.slice(start, start + safePageSize).map(it => ({
                uid: it.uid,
                comment: it.comment,
                key: it.keys,
                keysecondary: [],
                disable: !it.enabled,
                constant: it.constant,
                group: it.group,
                groupLabel: it.groupLabel,
                position: it.position ?? 4,
                depth: it.depth ?? 3,
                order: it.order ?? 100,
                contentPreview: it.contentPreview.slice(0, 140),
                contentLength: it.charLen,
            })),
        };
    }

    const target = String(bookName || userState.desireEngine?.boundWorldbookName || detectedBookName || '').trim();
    const data = target ? await fetchDesireWorldbook(target, { forceRefresh: false }) : null;

    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        if (allowOfflineFallback) {
            return queryOfflineBuiltinCatalog({ l2Token, l1Token, suiteId, query, page, pageSize });
        }
        return { ok: false, offlineBuiltin: false, bookName: target, total: 0, page: 1, pageCount: 1, items: [] };
    }
    verifiedBookLoaded = true;
    offlineBuiltinMode = false;

    const qLower = String(query || '').trim().toLowerCase();
    const tok2 = String(l2Token || '').trim();
    const tok1 = String(l1Token || '').trim();
    const targetSuite = String(suiteId || '').trim();
    const suiteUidSet = targetSuite && SYSTEM_SUITES_14[targetSuite]
        ? new Set((SYSTEM_SUITES_14[targetSuite].allUids || []).map(Number))
        : null;

    const matched = [];
    for (const [k, raw] of Object.entries(data.entries)) {
        if (!raw || typeof raw !== 'object') continue;
        const uid = Number.isFinite(Number(raw.uid)) ? Number(raw.uid) : Number(k);
        const comment = String(raw.comment || raw.name || '');
        const keys = Array.isArray(raw.key) ? raw.key.map(String) : [];
        const keys2 = Array.isArray(raw.keysecondary) ? raw.keysecondary.map(String) : [];
        const content = String(raw.content || '');

        if (suiteUidSet && !suiteUidSet.has(uid)) continue;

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
        offlineBuiltin: false,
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
    if (verifiedBookLoaded) offlineBuiltinMode = false;
}
