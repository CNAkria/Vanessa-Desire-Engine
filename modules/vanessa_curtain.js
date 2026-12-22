// modules/vanessa_curtain.js — Module 5: <parallel_world> parser/stripper, Vanessa side-chat co-conspiracy & floor whisper

import { getChatState, saveChatState, getSettings, getCurrentCharacterName } from './storage.js';
import { getVanessaPersona } from './vanessa_persona.js';
import { callSecondaryLLM, buildRecentChatDigest } from './api_director.js';
import { unlockAchievement } from './desire_statusbar.js';
import { V10_UID_LABELS } from './v10_registry_data.js';

const PARALLEL_TAG_RE = /<parallel_world>([\s\S]*?)<\/parallel_world>/gi;
const EXCL_STRIP_RE = /[\uFF01\u0021]/g;

/**
 * Extract <parallel_world>...</parallel_world> blocks from raw prose without mutating chat[] unless caller strips display.
 */
export function parseParallelWorldBlocks(rawText) {
    const text = String(rawText || '');
    const blocks = [];
    let match;
    PARALLEL_TAG_RE.lastIndex = 0;
    while ((match = PARALLEL_TAG_RE.exec(text)) !== null) {
        const inner = String(match[1] || '').trim();
        if (inner) blocks.push(inner);
    }
    const strippedText = text.replace(PARALLEL_TAG_RE, '').replace(/\n{3,}/g, '\n\n').trim();
    return { blocks, strippedText, hasParallel: blocks.length > 0 };
}

export function captureParallelWorldFromFloor(rawText, floorId = -1) {
    const { blocks, strippedText, hasParallel } = parseParallelWorldBlocks(rawText);
    if (!hasParallel) return { captured: 0, strippedText };

    const cs = getChatState();
    let captured = 0;
    for (const content of blocks) {
        const exists = cs.parallelWorldLogs.some(x => x.floorId === floorId && x.content === content);
        if (!exists) {
            cs.parallelWorldLogs.unshift({
                id: `pw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                ts: Date.now(),
                floorId,
                content,
            });
            captured += 1;
        }
    }
    if (cs.parallelWorldLogs.length > 40) cs.parallelWorldLogs.length = 40;
    if (captured > 0) {
        unlockAchievement('ach_parallel_glimpse');
        saveChatState();
    }
    return { captured, strippedText };
}

/**
 * Parse [CHIP]... suggestion chips from Vanessa's reply text.
 */
export function parseVanessaChips(replyText) {
    const lines = String(replyText || '').split(/\r?\n/);
    const cleanLines = [];
    const chips = [];

    for (const line of lines) {
        const m = line.match(/^\s*\[CHIP\]\s*(.+)$/i);
        if (m) {
            const chip = m[1].replace(EXCL_STRIP_RE, '').trim();
            if (chip) chips.push(chip);
        } else {
            cleanLines.push(line);
        }
    }

    const text = cleanLines.join('\n').replace(EXCL_STRIP_RE, '').trim();
    return { text, chips: chips.slice(0, 3) };
}

function buildActiveEngineSummaryForVanessa() {
    const s = getSettings();
    const activeLabels = Object.entries(s.uidStates || {})
        .filter(([uid, on]) => on && Number(uid) !== 0 && Number(uid) < 9500 && Number(uid) >= 9397)
        .map(([uid]) => V10_UID_LABELS[uid] || `UID ${uid}`)
        .slice(0, 12);
    return activeLabels.length > 0 ? activeLabels.join('、') : '默认 V9 平衡基线';
}

/**
 * Send a side-chat message to Vanessa. Strictly saved inside chatMetadata.vanessa_desire_state.vanessaChat,
 * NEVER touches SillyTavern chat[] floors.
 */
export async function sendVanessaSideMessage(userMessage) {
    const cleanInput = String(userMessage || '').trim();
    if (!cleanInput) return null;

    const cs = getChatState();
    const persona = getVanessaPersona();
    cs.vanessaChat.push({
        role: 'user',
        text: cleanInput,
        chips: [],
        ts: Date.now(),
    });
    if (cs.vanessaChat.length > 50) cs.vanessaChat = cs.vanessaChat.slice(-50);
    saveChatState();

    const charName = getCurrentCharacterName();
    const recentStory = buildRecentChatDigest(6);
    const engineSummary = buildActiveEngineSummaryForVanessa();
    const historySnippet = cs.vanessaChat
        .slice(-6)
        .map(m => `${m.role === 'user' ? '玩家' : persona.name}：${m.text}`)
        .join('\n');

    let replyRaw = '';
    try {
        replyRaw = await callSecondaryLLM({
            systemPrompt: persona.systemPrompt,
            userPrompt: [
                `当前角色：${charName}`,
                `当前已开启欲望引擎核心项：${engineSummary}`,
                recentStory ? `近期主线剧情（最近6楼）：\n${recentStory}` : '当前尚未展开主线对话。',
                `帷幕侧窗对话上下文：\n${historySnippet}`,
            ].join('\n\n'),
            maxTokens: 700,
            temperature: 0.75,
        });
    } catch {
        replyRaw = '';
    }

    if (!replyRaw) {
        replyRaw = [
            `我听见你的盘算了。眼下围绕「${charName}」的防线刚好松动了一线，与其急着一步到位，不如先把呼吸和距离压近，看她自己先露破绽。`,
            '[CHIP]放慢节奏贴耳试探，逼出她嘴硬下的第一句失态',
            '[CHIP]顺势借身旁家具换姿，利用镜面或门外动静放大心跳',
            '[CHIP]临门一脚故意寸止停顿，等她自己忍不住拉住衣角索求',
        ].join('\n');
    }

    const parsed = parseVanessaChips(replyRaw);
    const entry = {
        role: 'assistant',
        text: parsed.text || replyRaw.replace(EXCL_STRIP_RE, '').trim(),
        chips: parsed.chips.length > 0 ? parsed.chips : ['放慢前戏节奏拉满反差', '顺势切入半公开隐秘试探'],
        ts: Date.now(),
    };

    cs.vanessaChat.push(entry);
    if (cs.vanessaChat.length > 50) cs.vanessaChat = cs.vanessaChat.slice(-50);
    unlockAchievement('ach_vanessa_plot');
    saveChatState();
    return entry;
}

/**
 * Generate a concise 4th-wall whisper for the latest AI floor (only when runtimeMode === 'vanessa' or manually triggered).
 */
export async function generateVanessaFloorWhisper(floorId, floorText, options = {}) {
    const s = getSettings();
    const cs = getChatState();
    if (!options.force && s.runtimeMode !== 'vanessa') return null;

    const prob = Math.max(0, Math.min(100, Number(s.vanessaWhisperProb) || 0));
    if (!options.force && Math.random() * 100 >= prob) {
        return null;
    }

    const persona = getVanessaPersona();
    let text = '';
    try {
        text = await callSecondaryLLM({
            systemPrompt: persona.whisperSystemPrompt,
            userPrompt: `最新楼层正文：\n${String(floorText || '').slice(0, 1500)}`,
            maxTokens: 180,
            temperature: 0.8,
        });
    } catch {
        text = '';
    }

    if (!text) {
        const list = persona.fallbackWhispers;
        text = list[Math.floor(Math.random() * list.length) % list.length];
    }

    const clean = String(text).replace(EXCL_STRIP_RE, '').trim().slice(0, 140);
    const record = { text: clean, ts: Date.now(), collapsed: false };
    cs.vanessaWhispers[String(floorId)] = record;
    saveChatState();
    return record;
}
