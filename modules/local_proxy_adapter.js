// modules/local_proxy_adapter.js — Vanessa Desire Engine v1.4.5
// Shared local proxy (127.0.0.1:18080 / localhost / LAN / same Base URL) cross-channel serial queue,
// model reasoning suffix splitter (*-minimal/-low/-medium/-high/-xhigh), Google Native thinkingConfig builder,
// upstream HTTP 401/403/429 error extractor, CORS -> SillyTavern backend fallback, and local macro expander.

import { getSTContext } from './storage.js';

export const VALID_REASONING_EFFORTS = Object.freeze(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']);
export const MODEL_NOT_FOUND_RETRY_RE = /model.*not\s*found|unknown\s*model|invalid\s*model|does\s*not\s*exist|no\s*available\s*channel|model_not_found|未找到模型|无可用渠道/i;

const DEFAULT_PROXY_GAP_MS = 900;
let configuredProxyGapMs = DEFAULT_PROXY_GAP_MS;

const queueTailByBucket = new Map(); // bucketKey -> Promise<void>
const lastFinishByBucket = new Map(); // bucketKey -> timestamp ms
let activeQueueDebugCounter = 0;

export function setProxyQueueGapMsForTest(ms) {
    const n = Number(ms);
    configuredProxyGapMs = Number.isFinite(n) && n >= 0 ? n : DEFAULT_PROXY_GAP_MS;
}

export function resetProxyQueuesForTest() {
    queueTailByBucket.clear();
    lastFinishByBucket.clear();
    activeQueueDebugCounter = 0;
    configuredProxyGapMs = DEFAULT_PROXY_GAP_MS;
}

export function getProxyQueueActiveCountForTest() {
    return activeQueueDebugCounter;
}

function parseUrlSafe(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return null;
    try {
        return new URL(s);
    } catch {
        try {
            if (typeof window !== 'undefined' && window.location?.origin) {
                return new URL(s, window.location.origin);
            }
        } catch { /* ignore */ }
        return null;
    }
}

function isPrivateOrLocalHost(hostname) {
    const h = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!h) return false;
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0' || h.endsWith('.local')) {
        return true;
    }
    if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    const m172 = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
    const m100 = h.match(/^100\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
    if (m100 && Number(m100[1]) >= 64 && Number(m100[1]) <= 127) return true;
    return false;
}

/**
 * Return true when `baseUrl` points to localhost / 127.0.0.1 / LAN IP or current page's same origin.
 */
export function isLocalOrSameOriginProxy(baseUrl) {
    const parsed = parseUrlSafe(baseUrl);
    if (!parsed) return false;
    if (isPrivateOrLocalHost(parsed.hostname)) return true;
    try {
        if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
            if (parsed.origin === window.location.origin) return true;
        }
    } catch { /* ignore */ }
    return false;
}

/**
 * Compute normalized serial queue bucket key for any Base URL so all channels targeting
 * the same proxy origin / Base URL (especially 127.0.0.1:18080, localhost, LAN, or identical remote proxy)
 * share a single concurrency=1 queue with stagger gap.
 */
export function getProxyQueueBucketKey(baseUrl) {
    const s = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    const parsed = parseUrlSafe(s);
    if (!parsed) return s.toLowerCase();
    const hostPort = `${parsed.hostname.toLowerCase()}:${parsed.port || (parsed.protocol === 'https:' ? '443' : '80')}`;
    if (isPrivateOrLocalHost(parsed.hostname)) {
        return `local://${hostPort}`;
    }
    return `origin://${parsed.origin.toLowerCase()}`;
}

function waitWithSignal(ms, signal) {
    if (ms <= 0) return Promise.resolve();
    if (signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        return Promise.reject(err);
    }
    return new Promise((resolve, reject) => {
        const onAbort = () => {
            clearTimeout(timer);
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener?.('abort', onAbort);
            resolve();
        }, ms);
        signal?.addEventListener?.('abort', onAbort, { once: true });
    });
}

/**
 * Serialize cross-channel requests sharing the same Base URL / local proxy (`concurrency = 1` + `gapMs` stagger).
 * Supports immediate cancellation via AbortSignal both while queued and while running.
 */
export function enqueueProxyRequest(baseUrl, taskFn, { signal = null, gapMs = null } = {}) {
    const bucketKey = getProxyQueueBucketKey(baseUrl);
    if (!bucketKey) {
        return Promise.resolve().then(() => taskFn());
    }
    const effectiveGap = gapMs !== null && gapMs !== undefined && Number.isFinite(Number(gapMs))
        ? Math.max(0, Number(gapMs))
        : configuredProxyGapMs;

    const prevTail = queueTailByBucket.get(bucketKey) || Promise.resolve();
    let releaseTail;
    const myTail = new Promise((res) => { releaseTail = res; });
    queueTailByBucket.set(bucketKey, prevTail.then(() => myTail));

    return (async () => {
        try {
            await prevTail;
            if (signal?.aborted) {
                const err = new Error('Aborted');
                err.name = 'AbortError';
                throw err;
            }
            const lastEnd = lastFinishByBucket.get(bucketKey) || 0;
            if (lastEnd > 0 && effectiveGap > 0) {
                const waitMs = effectiveGap - (Date.now() - lastEnd);
                if (waitMs > 0) {
                    await waitWithSignal(waitMs, signal);
                }
            }
            if (signal?.aborted) {
                const err = new Error('Aborted');
                err.name = 'AbortError';
                throw err;
            }
            activeQueueDebugCounter += 1;
            try {
                return await taskFn();
            } finally {
                activeQueueDebugCounter = Math.max(0, activeQueueDebugCounter - 1);
                lastFinishByBucket.set(bucketKey, Date.now());
            }
        } finally {
            releaseTail();
            if (queueTailByBucket.get(bucketKey) === myTail) {
                queueTailByBucket.delete(bucketKey);
            }
        }
    })();
}

/**
 * Normalize model name & reasoning effort with lossless-first fidelity and explicit fallback splitting:
 * - Default first pass (`forceSplit: false`): preserves user-selected full model name (including suffixed proxy aliases
 *   such as `pg-gemini-4-carbon-high` on `127.0.0.1:18080`), while recording `suffixEffort` for automatic retry if
 *   upstream returns model-not-found / no-available-channel (400/404/503).
 * - Fallback split pass (`forceSplit: true`): strips `-(xhigh|high|medium|low|minimal)` suffix into base `model` + `effort`
 *   with `wasSplit: true`.
 */
export function normalizeModelAndEffort(modelName, reasoningEffort = null, baseUrlOrOpts = '', opts = {}) {
    let forceSplit = false;
    if (baseUrlOrOpts && typeof baseUrlOrOpts === 'object') {
        forceSplit = Boolean(baseUrlOrOpts.forceSplit);
    } else {
        forceSplit = Boolean(opts?.forceSplit);
    }
    const rawModel = String(modelName || '').trim();
    const rawEffort = reasoningEffort !== null && reasoningEffort !== undefined
        ? String(reasoningEffort).trim().toLowerCase()
        : '';
    const cleanEffort = (!rawEffort || rawEffort === 'auto' || rawEffort === 'none')
        ? null
        : (VALID_REASONING_EFFORTS.includes(rawEffort) ? rawEffort : null);

    if (!rawModel) {
        return { model: '', effort: cleanEffort, wasSplit: false, suffixEffort: null };
    }

    const suffixMatch = rawModel.match(/^(.+?)-(xhigh|high|medium|low|minimal)$/i);
    const suffixEffort = suffixMatch ? suffixMatch[2].toLowerCase() : null;
    if (suffixMatch && forceSplit) {
        const baseModel = suffixMatch[1].trim();
        if (baseModel) {
            return {
                model: baseModel,
                effort: suffixEffort,
                wasSplit: true,
                suffixEffort,
            };
        }
    }

    return {
        model: rawModel,
        effort: cleanEffort,
        wasSplit: false,
        suffixEffort,
    };
}

/**
 * Build Google Native v1beta `generationConfig.thinkingConfig` object from reasoningEffort.
 * Returns null when reasoningEffort is null/empty (non-thinking or omitted).
 */
export function buildNativeThinkingConfig(reasoningEffort) {
    const eff = String(reasoningEffort || '').trim().toLowerCase();
    if (!eff || eff === 'auto') return null;
    if (eff === 'none') return { thinkingBudget: 0 };
    if (eff === 'minimal') return { thinkingBudget: 512 };
    if (eff === 'low') return { thinkingBudget: 2048 };
    if (eff === 'medium') return { thinkingBudget: 8192 };
    if (eff === 'high') return { thinkingBudget: 16384 };
    if (eff === 'xhigh') return { thinkingBudget: 24576 };
    return null;
}

function parseUpstreamErrorDetail(status, rawBodyText = '', statusText = '') {
    const code = Number(status) || 0;
    const raw = String(rawBodyText || '').trim();
    let detail = '';

    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            detail = String(
                parsed?.error?.message
                || parsed?.error?.detail
                || (typeof parsed?.error === 'string' ? parsed.error : '')
                || parsed?.message
                || parsed?.detail
                || parsed?.msg
                || ''
            ).trim();
        } catch {
            // Plain text or HTML error response
            detail = raw
                .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
                .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
        }
    }
    if (!detail && statusText) detail = String(statusText).trim();
    detail = detail.replace(/[\uFF01!]+/g, '').slice(0, 180).trim();
    const formatted = code > 0
        ? (detail ? `HTTP ${code}: ${detail}` : `HTTP ${code}`)
        : (detail || '上游接口请求失败');
    return { status: code, detail, formatted };
}

/**
 * Extract real human-readable upstream error details from HTTP 401/403/429/5xx response objects OR (status, bodyText).
 * - When given a Fetch Response object: returns Promise<{ status, detail, formatted }>.
 * - When given (statusNumber, rawBodyText, statusText): returns formatted string synchronously.
 */
export function extractUpstreamHttpError(statusOrResp, rawBodyText = '', statusText = '') {
    if (statusOrResp && typeof statusOrResp === 'object') {
        const code = Number(statusOrResp.status) || 0;
        const stText = String(statusOrResp.statusText || '');
        if (typeof statusOrResp.text === 'function') {
            return statusOrResp.text().catch(() => '').then((txt) => parseUpstreamErrorDetail(code, txt, stText));
        }
        return Promise.resolve(parseUpstreamErrorDetail(code, '', stText));
    }
    return parseUpstreamErrorDetail(statusOrResp, rawBodyText, statusText).formatted;
}

export function isCorsOrNetworkFetchError(err) {
    if (!err) return false;
    if (err.name === 'AbortError') return false;
    const msg = String(err.message || err || '').toLowerCase();
    return (
        err.name === 'TypeError' ||
        msg.includes('failed to fetch') ||
        msg.includes('networkerror') ||
        msg.includes('load failed') ||
        msg.includes('cors') ||
        msg.includes('err_failed') ||
        msg.includes('network request failed')
    );
}

function extractTextPairFromPayload(payload, apiType = 'openai') {
    if (!payload || typeof payload !== 'object') return { sys: '', usr: '' };
    if (apiType === 'native' || Array.isArray(payload.contents)) {
        const sysParts = Array.isArray(payload.systemInstruction?.parts)
            ? payload.systemInstruction.parts.map(p => String(p?.text || '')).filter(Boolean)
            : [];
        const usrParts = Array.isArray(payload.contents)
            ? payload.contents.flatMap(c => (Array.isArray(c?.parts) ? c.parts.map(p => String(p?.text || '')) : [])).filter(Boolean)
            : [];
        return { sys: sysParts.join('\n').trim(), usr: usrParts.join('\n\n').trim() };
    }
    const msgs = Array.isArray(payload.messages) ? payload.messages : [];
    const sys = msgs.filter(m => m?.role === 'system').map(m => String(m.content || '')).filter(Boolean).join('\n\n').trim();
    const usr = msgs.filter(m => m?.role !== 'system').map(m => String(m.content || '')).filter(Boolean).join('\n\n').trim();
    return { sys, usr };
}

/**
 * Attempt SillyTavern host backend fallback (`generateQuietPrompt` / `generateRaw`)
 * when direct browser fetch fails due to CORS/network isolation or when user enabled main connection reuse.
 */
export async function tryTavernBackendFallback({
    apiType = 'openai',
    payload = null,
    systemText = '',
    userText = '',
    extractOutputFn = null,
} = {}) {
    const ctx = getSTContext();
    if (!ctx) return { ok: false, text: '' };
    const fromPayload = extractTextPairFromPayload(payload, apiType);
    const sys = String(systemText || fromPayload.sys || '').trim();
    const usr = String(userText || fromPayload.usr || '').trim();
    const merged = sys ? `${sys}\n\n${usr}` : usr;
    if (!merged) return { ok: false, text: '' };

    let rawOut = '';
    try {
        if (typeof ctx.generateQuietPrompt === 'function') {
            try {
                rawOut = await ctx.generateQuietPrompt(merged, false, false);
            } catch {
                rawOut = await ctx.generateQuietPrompt({ quietPrompt: merged, quietToLoud: false, skipWIAN: true });
            }
        } else if (typeof ctx.generateRaw === 'function') {
            rawOut = await ctx.generateRaw({ prompt: usr || merged, systemPrompt: sys });
        } else {
            return { ok: false, text: '' };
        }
    } catch {
        return { ok: false, text: '' };
    }

    const rawStr = String(rawOut || '').trim();
    if (!rawStr) return { ok: false, text: '' };
    const text = typeof extractOutputFn === 'function'
        ? extractOutputFn('openai', { choices: [{ message: { content: rawStr } }] })
        : rawStr;
    return { ok: Boolean(text), text: String(text || '') };
}

// ==================== Local Prompt Macro Expander (with branch-level non-BG filtering) ====================

const NON_BG_BRANCH_FUTA_FEMBOY_RE = /扶她|扶他|futa|巨根女|双性人|伪娘|男娘|女装大佬|锁笼|贞操笼|雌堕男/i;
const NON_BG_BRANCH_BBC_QOS_RE = /媚黑|黑桃|黑人|bbc|公牛|黑男|泥哥|qos|黑巨根/i;
const NON_BG_BRANCH_EXTREME_SCAT_RE = /黄金浴|黄金圣水|圣水浴|喝尿|饮尿|食粪|排泄|大便|屎|粪便|秀色|食人|烹食|截肢|猎奇|重度血腥|r18g/i;
const NON_BG_BRANCH_WLW_RE = /纯百合|女女磨豆腐|蕾丝边|女同性恋/i;
const NON_BG_BRANCH_BL_RE = /男同|耽美|基佬|纯bl|男男肛交/i;

function isBranchAllowedByUidStates(branchText, uidStates) {
    const s = String(branchText || '');
    if (!s) return true;
    const isOn = (u) => Boolean(uidStates && uidStates[String(u)] === true);
    const masterNonBg = isOn(4908);
    const masterExtreme = isOn(4909);

    if (!masterNonBg && !isOn(4941) && !isOn(4916) && !isOn(4917) && NON_BG_BRANCH_FUTA_FEMBOY_RE.test(s)) {
        return false;
    }
    if (!masterNonBg && !isOn(4944) && NON_BG_BRANCH_BBC_QOS_RE.test(s)) {
        return false;
    }
    if (!masterExtreme && !isOn(4948) && !isOn(4951) && NON_BG_BRANCH_EXTREME_SCAT_RE.test(s)) {
        return false;
    }
    if (!isOn(4946) && NON_BG_BRANCH_WLW_RE.test(s)) {
        return false;
    }
    if (!isOn(4947) && NON_BG_BRANCH_BL_RE.test(s)) {
        return false;
    }
    return true;
}

/**
 * Expand SillyTavern local macros (`{{random::...}}`, `{{pick::...}}`, `{{user}}`/`<USER>`, `{{char}}`/`<CHAR>`)
 * inside locally injected worldbook/fetish/authority blocks so raw macro syntax or unselected/non-BG branches
 * NEVER leak to the LLM.
 */
export function expandLocalPromptMacros(text, { userName = '', charName = '', uidStates = null, rng = Math.random } = {}) {
    if (!text || typeof text !== 'string') return '';
    const ctx = getSTContext();
    const uName = String(userName || ctx?.name1 || '你').trim() || '你';
    const cName = String(charName || ctx?.name2 || ctx?.characters?.[ctx?.characterId]?.name || '').trim();

    let out = text;

    // Strip SillyTavern comment macros {{// ...}}
    out = out.replace(/\{\{\/\/[\s\S]*?\}\}/g, '');

    // Expand {{random::a::b::...}} and {{pick::a::b::...}} (iterative to handle nested macros safely)
    const macroRe = /\{\{\s*(?:random|pick)::([^{}]+?)\}\}/gi;
    for (let pass = 0; pass < 4; pass++) {
        if (!macroRe.test(out)) break;
        macroRe.lastIndex = 0;
        out = out.replace(macroRe, (_m, body) => {
            const rawOpts = String(body || '').split('::').map(x => x.trim()).filter(Boolean);
            if (rawOpts.length === 0) return '';
            const safeOpts = rawOpts.filter(opt => isBranchAllowedByUidStates(opt, uidStates));
            const pool = safeOpts.length > 0 ? safeOpts : rawOpts;
            const r = typeof rng === 'function' ? Number(rng()) : Math.random();
            const idx = Math.max(0, Math.min(pool.length - 1, Math.floor((Number.isFinite(r) ? r : Math.random()) * pool.length)));
            return pool[idx];
        });
    }

    // Substitute {{user}} / <USER> and {{char}} / <CHAR>
    out = out.replace(/\{\{\s*user\s*\}\}|<USER>/gi, () => uName);
    if (cName) {
        out = out.replace(/\{\{\s*char\s*\}\}|<CHAR>/gi, () => cName);
    }

    return out;
}
