// modules/worldbook_sync.js — Live SillyTavern/Luker V10 worldbook auto-detection & UID disable bidirectional sync

import { V10_WORLDBOOK_CANDIDATES, RED_LOCK_UIDS } from './config.js';
import { getSTContext, getRequestHeadersSafe, getSettings, saveSettings } from './storage.js';
import { PROSE_STYLES, FLIRT_TONES } from './v10_registry_data.js';

const bookDataCache = new Map(); // bookName -> { ts, data }
const CACHE_TTL_MS = 60 * 1000;

let detectedBookName = '';
let verifiedBookLoaded = false;
let knownWorldNames = [];
let worldbookSyncedUids = new Set();

export function normalizeBookName(name) {
    if (!name || typeof name !== 'string') return '';
    return name
        .trim()
        .replace(/^(?:【[^】]{1,32}】|\[[^\]]{1,32}\])\s*/g, '')
        .replace(/\.json$/i, '')
        .trim();
}

export function isV10WorldbookName(rawName) {
    const norm = normalizeBookName(rawName).toLowerCase();
    if (!norm) return false;
    for (const cand of V10_WORLDBOOK_CANDIDATES) {
        const cNorm = cand.toLowerCase();
        if (norm === cNorm || norm.includes(cNorm) || (norm.includes('nsfw世界书') && norm.includes('v10')) || (norm.includes('色情指导世界书') && norm.includes('v10'))) {
            return true;
        }
    }
    return false;
}

export function getBoundWorldbookStatus() {
    const s = getSettings();
    const bound = detectedBookName || s.boundWorldbookName || '';
    return {
        linked: Boolean(bound && verifiedBookLoaded),
        bookName: verifiedBookLoaded ? bound : '',
        configuredBookName: bound,
        knownWorldNames: [...knownWorldNames],
        syncedUidCount: verifiedBookLoaded ? worldbookSyncedUids.size : 0,
    };
}

export function isUidActiveInMountedWorldbook(uid) {
    return Boolean(detectedBookName && verifiedBookLoaded) && worldbookSyncedUids.has(Number(uid));
}

export function clearWorldbookSyncCache() {
    bookDataCache.clear();
    worldbookSyncedUids.clear();
    verifiedBookLoaded = false;
}

export async function discoverWorldbookNames(force = false) {
    if (!force && knownWorldNames.length > 0) return knownWorldNames;
    const names = new Set();
    const ctx = getSTContext();

    // 1. Collect from ST context arrays if present
    if (Array.isArray(ctx?.worldNames)) {
        ctx.worldNames.forEach(n => n && names.add(String(n)));
    }
    if (Array.isArray(ctx?.world_names)) {
        ctx.world_names.forEach(n => n && names.add(String(n)));
    }

    // 2. Collect from DOM #world_editor_select / #world_info if available
    if (typeof document !== 'undefined') {
        document.querySelectorAll('#world_editor_select option, #world_info option').forEach(opt => {
            const label = String(opt.textContent || opt.value || '').trim();
            if (label && label !== '--- None ---' && label !== 'None') {
                names.add(label);
            }
        });
    }

    // 3. Probe SillyTavern native /scripts/world-info.js when running in browser host
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        try {
            const mod = await import('/scripts/world-info.js');
            if (mod) {
                if (typeof mod.updateWorldInfoList === 'function' && (!Array.isArray(mod.world_names) || mod.world_names.length === 0)) {
                    await mod.updateWorldInfoList().catch(() => {});
                }
                if (Array.isArray(mod.world_names)) {
                    mod.world_names.forEach(n => n && names.add(String(n)));
                }
            }
        } catch {
            // Standalone / headless mode safely skips ST internal script import
        }
    }

    // 4. Probe /api/worldinfo/list or settings fallback if still empty
    if (names.size === 0 && typeof fetch === 'function' && typeof window !== 'undefined') {
        try {
            const resp = await fetch('/api/settings/get', {
                method: 'POST',
                headers: getRequestHeadersSafe(),
                body: JSON.stringify({}),
            });
            if (resp.ok) {
                const payload = await resp.json();
                if (Array.isArray(payload?.world_names)) {
                    payload.world_names.forEach(n => n && names.add(String(n)));
                }
            }
        } catch {
            // Ignore network probing error
        }
    }

    knownWorldNames = [...names];
    return knownWorldNames;
}

function discoverActiveWorldbookCandidates() {
    const active = [];
    const seen = new Set();
    const add = (raw) => {
        const clean = String(raw || '').trim();
        if (clean && clean !== '--- None ---' && clean !== 'None' && !seen.has(clean)) {
            seen.add(clean);
            active.push(clean);
        }
    };

    if (typeof document !== 'undefined') {
        document.querySelectorAll('#world_info option:checked').forEach(opt => {
            add(opt.textContent || opt.value);
        });
    }

    const ctx = getSTContext();
    if (ctx && Array.isArray(ctx.characters) && ctx.characterId !== undefined && ctx.characterId !== null) {
        const charBook = ctx.characters[ctx.characterId]?.data?.extensions?.world;
        if (charBook) add(charBook);
    }
    return active;
}

export async function detectAndBindV10Worldbook(force = false) {
    const s = getSettings();
    const list = await discoverWorldbookNames(force);

    if (s.boundWorldbookName && s.boundWorldbookName.trim()) {
        const manual = s.boundWorldbookName.trim();
        const found = list.find(n => n === manual || normalizeBookName(n) === normalizeBookName(manual));
        detectedBookName = found || manual;
    } else {
        const activeCandidates = discoverActiveWorldbookCandidates();
        const activeMatch = activeCandidates.find(n => isV10WorldbookName(n));
        const fallbackMatch = list.find(n => isV10WorldbookName(n));
        detectedBookName = activeMatch || fallbackMatch || '';
    }

    if (detectedBookName) {
        const ok = await pullStatesFromWorldbook(detectedBookName, force).catch(() => false);
        if (!ok) {
            verifiedBookLoaded = false;
            worldbookSyncedUids.clear();
        }
    } else {
        verifiedBookLoaded = false;
        worldbookSyncedUids.clear();
    }
    return getBoundWorldbookStatus();
}

export async function fetchWorldbookData(bookName, force = false) {
    if (!bookName) return null;
    const cached = bookDataCache.get(bookName);
    if (!force && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.data;
    }
    if (typeof fetch !== 'function') return null;

    try {
        const resp = await fetch('/api/worldinfo/get', {
            method: 'POST',
            headers: getRequestHeadersSafe(),
            body: JSON.stringify({ name: bookName }),
        });
        if (!resp.ok) return null;
        const data = await resp.json();
        if (!data || typeof data !== 'object' || !data.entries || Object.keys(data.entries).length === 0) return null;
        bookDataCache.set(bookName, { ts: Date.now(), data });
        return data;
    } catch {
        return null;
    }
}

export async function saveWorldbookData(bookName, data) {
    if (!bookName || !data || typeof fetch !== 'function') return false;
    const resp = await fetch('/api/worldinfo/edit', {
        method: 'POST',
        headers: getRequestHeadersSafe(),
        body: JSON.stringify({ name: bookName, data }),
    });
    if (!resp.ok) return false;
    bookDataCache.set(bookName, { ts: Date.now(), data });

    // Notify SillyTavern memory worldbook cache if available
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        try {
            const mod = await import('/scripts/world-info.js');
            if (mod && typeof mod.saveWorldInfo === 'function') {
                await mod.saveWorldInfo(bookName, data, true).catch(() => {});
            }
        } catch {
            // Safe ignore in headless / non-ST hosts
        }
    }
    return true;
}

function findEntryRecord(entries, uid) {
    if (!entries) return null;
    const strKey = String(uid);
    if (entries[strKey] && typeof entries[strKey] === 'object') {
        return entries[strKey];
    }
    if (Array.isArray(entries)) {
        return entries.find(e => e && Number(e.uid) === Number(uid)) || null;
    }
    for (const val of Object.values(entries)) {
        if (val && Number(val.uid) === Number(uid)) return val;
    }
    return null;
}

export async function pullStatesFromWorldbook(bookName = detectedBookName, force = false) {
    if (!bookName) {
        verifiedBookLoaded = false;
        worldbookSyncedUids.clear();
        return false;
    }
    const data = await fetchWorldbookData(bookName, force);
    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        worldbookSyncedUids.clear();
        return false;
    }

    const s = getSettings();
    verifiedBookLoaded = true;
    worldbookSyncedUids.clear();
    for (const uidStr of Object.keys(s.uidStates)) {
        const uid = Number(uidStr);
        const entry = findEntryRecord(data.entries, uid);
        if (entry) {
            const isEnabled = !Boolean(entry.disable);
            s.uidStates[uid] = isEnabled;
            if (isEnabled) {
                worldbookSyncedUids.add(uid);
            }
        }
    }
    saveSettings();
    return true;
}

/**
 * Push a batch of { [uid]: enabledBoolean } updates to both local settings and mounted V10 worldbook.
 */
export async function applyUidUpdates(updatesMap, options = {}) {
    const s = getSettings();
    const { redLockConfirmed = false } = options;

    // Enforce red-lock guard on high-risk UIDs
    const safeUpdates = {};
    for (const [k, rawVal] of Object.entries(updatesMap || {})) {
        const uid = Number(k);
        const wantEnable = Boolean(rawVal);
        if (wantEnable && RED_LOCK_UIDS.includes(uid) && !redLockConfirmed) {
            return { ok: false, blockedByRedLock: true, uid };
        }
        safeUpdates[uid] = wantEnable;
    }

    // Apply local state updates
    for (const [k, wantEnable] of Object.entries(safeUpdates)) {
        const uid = Number(k);
        s.uidStates[uid] = wantEnable;
    }
    saveSettings();

    const targetBook = detectedBookName || s.boundWorldbookName;
    if (!targetBook) {
        verifiedBookLoaded = false;
        worldbookSyncedUids.clear();
        return { ok: true, syncedToWorldbook: false, updated: safeUpdates };
    }

    const data = await fetchWorldbookData(targetBook, false);
    if (!data || !data.entries) {
        verifiedBookLoaded = false;
        worldbookSyncedUids.clear();
        return { ok: true, syncedToWorldbook: false, updated: safeUpdates };
    }
    verifiedBookLoaded = true;

    let mutated = false;
    for (const [k, wantEnable] of Object.entries(safeUpdates)) {
        const uid = Number(k);
        const entry = findEntryRecord(data.entries, uid);
        if (entry) {
            const targetDisable = !wantEnable;
            if (Boolean(entry.disable) !== targetDisable) {
                entry.disable = targetDisable;
                mutated = true;
            }
            if (wantEnable) worldbookSyncedUids.add(uid);
            else worldbookSyncedUids.delete(uid);
        }
    }

    if (mutated) {
        await saveWorldbookData(targetBook, data);
    }

    return { ok: true, syncedToWorldbook: true, bookName: targetBook, updated: safeUpdates };
}

/**
 * High-level mutex & business rule toggle helper for all Tab1..Tab4 UID switches.
 */
export async function toggleManagedUid(uid, options = {}) {
    const s = getSettings();
    const numUid = Number(uid);
    const current = Boolean(s.uidStates[numUid]);
    const next = options.forceValue !== undefined ? Boolean(options.forceValue) : !current;
    const updates = { [numUid]: next };

    // 1. Gaze lens single-select cancelable (9404 <-> 9405)
    if (numUid === 9404 && next) updates[9405] = false;
    if (numUid === 9405 && next) updates[9404] = false;

    // 2. AI cautious defense (9407) mutex with proactive sex (9397) & unsatisfied demand (9402)
    if (numUid === 9407 && next) {
        updates[9397] = false;
        updates[9402] = false;
    }
    if ((numUid === 9397 || numUid === 9402) && next) {
        updates[9407] = false;
    }

    // 3. Prose style single-mutex vs dual-mix (max 2)
    const isProse = PROSE_STYLES.some(p => p.uid === numUid);
    if (isProse && next) {
        const activeProse = PROSE_STYLES.filter(p => p.uid !== numUid && s.uidStates[p.uid]).map(p => p.uid);
        if (!s.proseDualMode) {
            activeProse.forEach(oldUid => { updates[oldUid] = false; });
        } else if (activeProse.length >= 2) {
            updates[activeProse[0]] = false;
        }
    }

    // 4. Flirt tones max 2 mix
    const isFlirt = FLIRT_TONES.some(f => f.uid === numUid);
    if (isFlirt && next) {
        const activeFlirts = FLIRT_TONES.filter(f => f.uid !== numUid && s.uidStates[f.uid]).map(f => f.uid);
        const maxCount = s.flirtDualMode ? 2 : 1;
        while (activeFlirts.length >= maxCount) {
            const oldest = activeFlirts.shift();
            if (oldest !== undefined) updates[oldest] = false;
        }
    }

    // 5. Evil woman child widget auto-off if main (9398) turns off
    if (numUid === 9398 && !next) {
        updates[9399] = false;
    }
    if (numUid === 9399 && next) {
        updates[9398] = true;
    }

    // 6. NTR branches mutex (9435 <-> 9436)
    if (numUid === 9435 && next) {
        updates[9436] = false;
        s.systemParams.ntr.branch = 'reversible';
    }
    if (numUid === 9436 && next) {
        updates[9435] = false;
        s.systemParams.ntr.branch = 'inevitable';
    }

    // 7. Worldbook outfit rules 4-state mutex (2 / 4881 / 4882)
    if ([2, 4881, 4882].includes(numUid) && next) {
        [2, 4881, 4882].filter(u => u !== numUid).forEach(u => { updates[u] = false; });
    }

    // 8. Red-lock paired guro food (4948 + 4074)
    if (numUid === 4948 || numUid === 4074) {
        updates[4948] = next;
        updates[4074] = next;
    }

    return applyUidUpdates(updates, options);
}

export async function pushAllSettingsToWorldbook() {
    const s = getSettings();
    return applyUidUpdates(s.uidStates, { redLockConfirmed: true });
}

export function setDetectedBookForTest(bookName, verified = false) {
    detectedBookName = String(bookName || '');
    verifiedBookLoaded = Boolean(detectedBookName && verified);
    if (!verifiedBookLoaded) {
        worldbookSyncedUids.clear();
    }
}
