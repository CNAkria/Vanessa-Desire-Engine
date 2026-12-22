// modules/api_director.js — Secondary API Tempo Baton (NTR/NTL 3-tier) & Post-Generation Zero-Pollution Dossier Extractor

import { getSTContext, getSettings, getChatState, saveChatState, getCurrentCharacterName, ensureCharacterDossier } from './storage.js';
import { applyStatusUpdatePayload, scanTextForAchievements, getMenstrualPhase } from './desire_statusbar.js';

const EXCL_STRIP_RE = /[\uFF01\u0021]/g;

export function buildRecentChatDigest(limit = 6) {
    const ctx = getSTContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    const slice = chat.slice(-Math.max(1, limit));
    return slice
        .filter(m => m && !m.is_system && typeof m.mes === 'string')
        .map(m => {
            const speaker = m.is_user ? (ctx?.name1 || '{{user}}') : (m.name || getCurrentCharacterName());
            const clean = m.mes
                .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
                .replace(/<parallel_world>[\s\S]*?<\/parallel_world>/gi, '')
                .trim()
                .slice(0, 600);
            return `${speaker}：${clean}`;
        })
        .join('\n\n');
}

/**
 * Unified secondary LLM call:
 * - Uses dedicated OpenAI-compatible endpoint when apiConfig.mode === 'openai' and baseUrl/apiKey/model are filled.
 * - Falls back safely to SillyTavern native generateQuietPrompt when no dedicated endpoint is configured.
 */
export async function callSecondaryLLM({ systemPrompt, userPrompt, maxTokens = 1024, temperature = 0.4 }) {
    const s = getSettings();
    const cfg = s.apiConfig || {};

    if (cfg.mode === 'openai' && cfg.baseUrl && cfg.apiKey && cfg.model && typeof fetch === 'function') {
        const cleanBase = cfg.baseUrl.trim().replace(/\/+$/, '');
        const url = cleanBase.endsWith('/chat/completions')
            ? cleanBase
            : (cleanBase.endsWith('/v1') ? `${cleanBase}/chat/completions` : `${cleanBase}/v1/chat/completions`);

        const resp = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${cfg.apiKey.trim()}`,
            },
            body: JSON.stringify({
                model: cfg.model.trim(),
                temperature: Number.isFinite(Number(temperature)) ? Number(temperature) : (Number(cfg.temperature) || 0.4),
                max_tokens: Number(maxTokens) || Number(cfg.maxTokens) || 1024,
                messages: [
                    { role: 'system', content: String(systemPrompt || '') },
                    { role: 'user', content: String(userPrompt || '') },
                ],
            }),
        });
        if (!resp.ok) {
            throw new Error(`HTTP ${resp.status}`);
        }
        const data = await resp.json();
        const content = data?.choices?.[0]?.message?.content;
        return typeof content === 'string' ? content.trim() : '';
    }

    const ctx = getSTContext();
    if (ctx && typeof ctx.generateQuietPrompt === 'function') {
        const combined = `${systemPrompt ? systemPrompt + '\n\n' : ''}${userPrompt || ''}`;
        const out = await ctx.generateQuietPrompt(combined, false, false);
        return typeof out === 'string' ? out.trim() : '';
    }

    return '';
}

export async function testSecondaryApiConnection() {
    try {
        const out = await callSecondaryLLM({
            systemPrompt: '你是连接检测助手，请只回复「连接正常」四个字。',
            userPrompt: '连通性校验',
            maxTokens: 32,
            temperature: 0.1,
        });
        if (out) {
            return { ok: true, message: `连接成功：${out.slice(0, 30)}` };
        }
        return { ok: false, message: '未检测到独立副 API 配置，也未检测到宿主 generateQuietPrompt 接口' };
    } catch (err) {
        return { ok: false, message: `连接失败：${err?.message || '未知网络错误'}` };
    }
}

export function extractJsonObjectSafe(rawText) {
    const str = String(rawText || '').trim();
    if (!str) return null;
    const fenced = str.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : str;
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try {
        return JSON.parse(candidate.slice(start, end + 1));
    } catch {
        return null;
    }
}

/**
 * 1. Pre-generation NTR/NTL 3-tier Tempo Baton.
 * Strictly emits ONLY the single matched tier guidance so all 3 tiers never pollute main prompt together.
 */
export async function evaluateTempoBaton(options = {}) {
    const s = getSettings();
    const cs = getChatState();
    const isNtr = Boolean(s.uidStates[9435] || s.uidStates[9436]);
    const isNtl = Boolean(s.uidStates[9437]);
    if (!isNtr && !isNtl) return null;
    if (s.runtimeMode === 'worldbook' && !options.force) return null;
    if (isNtr && s.systemParams.ntr.tempo !== 'smart_3tier' && !options.force) return null;

    const digest = buildRecentChatDigest(5);
    if (!digest) return null;

    const sysPrompt = [
        '你是幕后剧情节奏导演，负责为下一轮生成判定唯一一档 NTR/NTL 推进节奏。',
        '请严格返回 JSON 对象：{"tier":"lurk|interlude|push","guidance":"不超过65字的一句话单档导演指导"}。',
        '档位定义：lurk=暗流潜伏；interlude=调味穿插；push=强推进。严禁同时混写多档，严禁使用感叹号。',
    ].join('\n');

    try {
        const raw = await callSecondaryLLM({
            systemPrompt: sysPrompt,
            userPrompt: `当前激活系统：${isNtr ? 'NTR导流 ' : ''}${isNtl ? 'NTL猎艳' : ''}\n近期剧情：\n${digest}`,
            maxTokens: 256,
            temperature: 0.3,
        });
        const parsed = extractJsonObjectSafe(raw);
        if (parsed && ['lurk', 'interlude', 'push'].includes(parsed.tier) && parsed.guidance) {
            cs.lastTempoState = {
                tier: parsed.tier,
                guidance: String(parsed.guidance).replace(EXCL_STRIP_RE, '').trim().slice(0, 120),
                updatedAt: Date.now(),
            };
            saveChatState();
            return cs.lastTempoState;
        }
    } catch {
        // Silent fallback so main generation is never blocked
    }
    return null;
}

/**
 * 2. Post-generation zero-pollution incremental dossier & parallel-world extractor.
 */
export async function runPostGenDossierScan(lastFloorText, floorId = -1, options = {}) {
    const s = getSettings();
    const cs = getChatState();
    const cleanText = String(lastFloorText || '').trim();
    if (!cleanText) return { ok: false, reason: 'empty' };

    // Always run 0-cost local achievement keyword scanner first
    const localAchievements = scanTextForAchievements(cleanText);

    if (s.runtimeMode === 'worldbook' && !options.force) {
        return { ok: true, mode: 'local_only', localAchievements };
    }

    const activeChar = cs.activeDossierChar || getCurrentCharacterName();
    const dossier = ensureCharacterDossier(activeChar);
    const phase = getMenstrualPhase(dossier.cycle.day);

    const sysPrompt = [
        '你是旁路剧情档案记录官。请根据最新一楼剧情，增量提取角色状态变化并返回严格 JSON（无多余说明，禁用感叹号）：',
        '{"character":"角色名","sanityDelta":0,"surface":{"attitudeToUser":""},"inner":{"corruptionStage":"","secretDesire":""},"bodyParts":{},"advanceCycleDays":0,"calendar":{"place":"","summary":"","status":"done"},"parallelWorld":"","achievements":[]}',
        '仅填写本楼确实发生变化的字段，未变化的字段留空或省略。',
    ].join('\n');

    try {
        const raw = await callSecondaryLLM({
            systemPrompt: sysPrompt,
            userPrompt: `当前档案角色：${activeChar}（周期第${phase.day}天 ${phase.label}，理智防线 ${dossier.surface.sanityDefense}%）\n最新楼层内容：\n${cleanText.slice(0, 2200)}`,
            maxTokens: 600,
            temperature: 0.25,
        });
        const parsed = extractJsonObjectSafe(raw);
        if (parsed) {
            applyStatusUpdatePayload(parsed);
            if (parsed.parallelWorld && String(parsed.parallelWorld).trim()) {
                cs.parallelWorldLogs.unshift({
                    id: `pw_${Date.now()}`,
                    ts: Date.now(),
                    floorId,
                    content: String(parsed.parallelWorld).replace(EXCL_STRIP_RE, '').trim(),
                });
                if (cs.parallelWorldLogs.length > 30) cs.parallelWorldLogs.length = 30;
                saveChatState();
            }
            return { ok: true, mode: 'api_extracted', parsed, localAchievements };
        }
    } catch (err) {
        return { ok: false, error: err?.message || 'extract_failed', localAchievements };
    }
    return { ok: true, mode: 'local_only', localAchievements };
}
