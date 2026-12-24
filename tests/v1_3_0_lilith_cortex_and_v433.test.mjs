// tests/v1_3_0_lilith_cortex_and_v433.test.mjs — Comprehensive regression suite for Vanessa Desire Engine v1.3.0
// Covers: Sigea-world v4.3.3 hard fixes, unified Lilith cyber panel & chat bubble/race fixes,
// dual-track Lilith prompt pipeline & true multi-turn chat, panelChatScope selector,
// chat x persona Dynamic Cortex isolation & anti-loop, 3-strike API error fuse, and multi-preset regex manager.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// ==================== Lightweight DOM & SillyTavern Mock ====================

class MockClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...cls) { cls.forEach(c => c && this.set.add(c)); this.el._syncClass(); }
    remove(...cls) { cls.forEach(c => c && this.set.delete(c)); this.el._syncClass(); }
    contains(c) { return this.set.has(c); }
    toggle(c, force) {
        const next = force !== undefined ? Boolean(force) : !this.set.has(c);
        if (next) this.set.add(c); else this.set.delete(c);
        this.el._syncClass();
        return next;
    }
}

class MockElement {
    constructor(tag = 'div') {
        this.tagName = tag.toUpperCase();
        this.nodeType = 1;
        this.id = '';
        this._className = '';
        this.classList = new MockClassList(this);
        this.childNodes = [];
        this.parentNode = null;
        this.parentElement = null;
        this.dataset = {};
        this.attributes = {};
        this.listeners = {};
        this._innerHTML = '';
        this._textContent = '';
        this.value = '';
        this.checked = false;
        this.scrollTop = 0;
        this.scrollHeight = 0;
        this.style = {
            cssText: '',
            setProperty(k, v) { this[k] = v; },
            removeProperty(k) { delete this[k]; },
        };
    }
    _syncClass() { this._className = [...this.classList.set].join(' '); }
    get className() { return this._className; }
    set className(v) {
        this._className = String(v || '');
        this.classList.set = new Set(this._className.split(/\s+/).filter(Boolean));
    }
    get children() { return this.childNodes.filter(n => n.nodeType === 1); }
    get innerHTML() { return this._innerHTML; }
    set innerHTML(v) { this._innerHTML = String(v || ''); }
    get textContent() {
        if (this.childNodes.length > 0) return this.childNodes.map(c => c.textContent).join('');
        return this._textContent;
    }
    set textContent(v) { this._textContent = String(v ?? ''); this.childNodes = []; }
    setAttribute(k, v) {
        this.attributes[k] = String(v);
        if (k === 'id') this.id = String(v);
        if (k === 'class') this.className = String(v);
    }
    getAttribute(k) { return k === 'id' ? (this.id || null) : (this.attributes[k] ?? null); }
    appendChild(child) {
        if (child.parentNode && child.parentNode.removeChild) child.parentNode.removeChild(child);
        child.parentNode = this;
        child.parentElement = this;
        this.childNodes.push(child);
        return child;
    }
    removeChild(child) {
        const idx = this.childNodes.indexOf(child);
        if (idx >= 0) this.childNodes.splice(idx, 1);
        child.parentNode = null;
        child.parentElement = null;
        return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    addEventListener(ev, fn) {
        if (!this.listeners[ev]) this.listeners[ev] = [];
        this.listeners[ev].push(fn);
    }
    querySelectorAll(sel) {
        const out = [];
        const match = (el) => {
            if (sel.startsWith('#')) return el.id === sel.slice(1);
            if (sel.startsWith('.')) return el.classList.contains(sel.slice(1));
            return el.tagName.toLowerCase() === sel.toLowerCase();
        };
        const walk = (node) => {
            for (const c of node.children) {
                if (match(c)) out.push(c);
                walk(c);
            }
        };
        walk(this);
        return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

const mockBody = new MockElement('body');
const mockDocument = {
    body: mockBody,
    hidden: false,
    visibilityState: 'visible',
    createElement: (tag) => new MockElement(tag),
    getElementById: (id) => mockBody.querySelector(`#${id}`),
    querySelector: (sel) => mockBody.querySelector(sel),
    querySelectorAll: (sel) => mockBody.querySelectorAll(sel),
    addEventListener: () => {},
};

const stContext = {
    chatId: 'chat_alpha_01',
    characterId: 0,
    name1: '希恩',
    name2: '艾薇尔',
    characters: [{ name: '艾薇尔', description: '学院首席魔女' }],
    chat: [
        { is_user: true, is_system: false, name: '希恩', mes: '今晚月色不错，顺路送你回去。' },
        { is_user: false, is_system: false, name: '艾薇尔', swipe_id: 0, mes: '艾薇尔轻哼一声，“别自作多情。”', extra: {} },
    ],
    chatMetadata: {},
    extensionSettings: {},
    saveSettingsDebounced: () => {},
    saveMetadataDebounced: () => {},
    saveChat: async () => {},
    setExtensionPrompt: () => {},
    generateQuietPrompt: async () => '[{"type":"dialogue","text":"主连接生成测试","emotion":"mockery","deltaF":0,"deltaS":0}]',
};

globalThis.document = mockDocument;
globalThis.window = {
    innerWidth: 390,
    innerHeight: 844,
    addEventListener: () => {},
    SillyTavern: { getContext: () => stContext },
};
globalThis.SillyTavern = globalThis.window.SillyTavern;
globalThis.fetch = async (url) => {
    const u = String(url || '');
    if (u.includes('sigea_seed.json')) {
        const raw = fs.readFileSync(path.join(rootDir, 'assets', 'sigea_seed.json'), 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(raw), text: async () => raw };
    }
    return { ok: false, status: 404, text: async () => 'Not Found' };
};

// ==================== Module Imports ====================

const configMod = await import('../modules/config.js');
const storageMod = await import('../modules/storage.js');
const personaMod = await import('../modules/persona.js');
const paletteMod = await import('../modules/palette_registry.js');
const tagMod = await import('../modules/tag_projector.js');
const colorizerMod = await import('../modules/prose_colorizer.js');
const fcMod = await import('../modules/fast_channel.js');
const jbMod = await import('../modules/jailbreak.js');
const amMod = await import('../modules/assistant_manager.js');
const uiMod = await import('../modules/ui_manager.js');
const desireMod = await import('../modules/desire_engine.js');

await personaMod.loadSigeaSeed();
storageMod.validateState();

// ==================== Test Runner ====================

const results = [];
async function runGate(idx, title, fn) {
    try {
        await fn();
        results.push({ idx, title, ok: true });
        console.log(`[PASS ${String(idx).padStart(2, '0')}] ${title}`);
    } catch (err) {
        results.push({ idx, title, ok: false, err });
        console.error(`[FAIL ${String(idx).padStart(2, '0')}] ${title}`);
        console.error(err);
    }
}

console.log('=== Vanessa Desire Engine v1.3.0 (Lilith + Cortex + Sigea v4.3.3) Regression Suite ===');

// Gate 01: Sigea v4.3.3 Chinese compound collision guard & 25 common-word exemptions
await runGate(1, 'v4.3.3 中文复合词防误染边界 (isChineseCompoundCollision) 与 25 项常用词豁免', () => {
    storageMod.userState.enableSigeaBuiltinPack = true;
    assert.equal(configMod.EXTENSION_VERSION, '1.3.0');
    assert.equal(configMod.CORE_SHELL_VERSION, '4.3.3');
    assert.equal(paletteMod.COMMON_WORD_EXEMPT_NAMES.size, 25);

    for (const w of ['白金', '扳机', '跃跃', '极光', '黄泉', '夜莺', '铃兰', '北斗']) {
        assert.equal(paletteMod.COMMON_WORD_EXEMPT_NAMES.has(w), true, `Expected ${w} in COMMON_WORD_EXEMPT_NAMES`);
    }

    assert.equal(paletteMod.isChineseCompoundCollision('她嘴巴里含着糖。', '巴里', 2), true, '嘴巴里 must collide');
    assert.equal(paletteMod.isChineseCompoundCollision('一缕白金色的长发。', '白金', 2), true, '白金色 must collide');
    assert.equal(paletteMod.isChineseCompoundCollision('手指轻扣扳机。', '扳机', 4), true, '扣扳机 must collide');
    assert.equal(paletteMod.isChineseCompoundCollision('众人跃跃欲试。', '跃跃', 2), true, '跃跃欲试 must collide');
    assert.equal(paletteMod.isChineseCompoundCollision('夜空的北极光。', '极光', 4), true, '北极光 must collide');
    assert.equal(paletteMod.isChineseCompoundCollision('莉安娜转过头。', '安娜', 1), true, '莉安娜 must collide for 安娜');
    assert.equal(paletteMod.isChineseCompoundCollision('巴里站在门边点头。', '巴里', 0), false, 'Standalone 巴里 must NOT collide');

    const compoundText = '她嘴巴里含着糖，白金色的长发被北极光照亮，手指轻扣扳机跃跃欲试，莉安娜安静地看着。';
    const prepass = colorizerMod.computeSafeLocalPrepassSpans(compoundText, { ctxUserName: '希恩' });
    assert.equal(prepass.length, 0, `Expected 0 false positives on compound words, got: ${JSON.stringify(prepass)}`);

    // searchFrom = idx + 1 skips 嘴巴里 and accurately colors the real standalone 巴里 right after
    const mixedOrig = '她嘴巴里嘟囔着，巴里推开了房门。';
    const built = tagMod.buildIndexedProseForFastChannel(mixedOrig);
    const proj = tagMod.projectIndexedRolesToSpans(mixedOrig, built.items, new Map(), [], {
        ctxUserName: '希恩',
        extraConfirmedRoles: ['巴里'],
    });
    const barrySpans = proj.spans.filter(s => s.roleName === '巴里');
    assert.equal(barrySpans.length, 1, 'Must match strictly the standalone 巴里 once');
    assert.equal(barrySpans[0].start, mixedOrig.indexOf('巴里推'), 'Must skip 嘴巴里 and land on standalone 巴里');
});

// Gate 02: Dynamic NPC ROLE: parsing, cross-floor memory, protagonist cue, adaptive_scene_four default & rescue skipVdePiggyback
await runGate(2, 'v4.3.3 动态NPC ROLE:跨楼着色、主控处境提取、adaptive_scene_four默认四选项与救援跳过VDE补丁', () => {
    const rawFc = `<sigea_choices>
1. 顺着陆晚晴的话继续试探
2. 转移话题询问林知秋的来历
3. 沉默观察桌面上的旧怀表
4. 直接摊牌提出合作条件
</sigea_choices>
<sigea_roles>
ROLE: 陆晚晴
NPC: 林知秋
D1: 陆晚晴
</sigea_roles>`;
    const parsed = tagMod.parseFastChannelResponse(rawFc);
    assert.equal(parsed.choices.length, 4);
    assert.ok(parsed.mentionedRoles.includes('陆晚晴'), 'Must parse ROLE: 陆晚晴');
    assert.ok(parsed.mentionedRoles.includes('林知秋'), 'Must parse NPC: 林知秋');

    // Dynamic NPC coloring via extraConfirmedRoles across floors (not in Sigea seed)
    const npcFloor = '陆晚晴放下茶杯，“今晚的事到此为止。”林知秋轻轻点头。';
    const builtNpc = tagMod.buildIndexedProseForFastChannel(npcFloor);
    const projNpc = tagMod.projectIndexedRolesToSpans(npcFloor, builtNpc.items, new Map([['D1', '陆晚晴']]), [], {
        extraConfirmedRoles: ['陆晚晴', '林知秋'],
        ctxUserName: '希恩',
    });
    assert.ok(projNpc.spans.some(s => s.roleName === '陆晚晴' && s.kind === 'dialogue'), 'Dynamic NPC dialogue must color');
    assert.ok(projNpc.spans.some(s => s.roleName === '林知秋' && s.kind === 'mention'), 'Cross-floor dynamic NPC mention must color');

    // Protagonist situation cue extracts <pose> & IDE_AST_TRACE while ignoring behind-scenes <details>
    const cue = tagMod.extractProtagonistSituationCue(
        '<!-- [IDE_AST_TRACE]\n- 主角处境：双手被缚于木椅后背，难以起身\n-->\n<pose>半跪在冰冷石砖上，右肩轻微擦伤</pose>\n<details><summary>幕后</summary>隐藏剧情</details>\n正文内容。'
    );
    assert.ok(cue.includes('半跪在冰冷石砖上'), 'Must extract <pose> protagonist physical cue');
    assert.equal(cue.includes('隐藏剧情'), false, 'Must NOT leak behind-scenes <details> into cue');

    // adaptive_scene_four promoted to default while balanced_default & VDE packs retained
    assert.equal(fcMod.OPTION_PRESET_PACKS[0].id, 'adaptive_scene_four');
    assert.equal(fcMod.DEFAULT_OPTION_SLOTS[0].templateId, 'strategy_probe');
    assert.equal(fcMod.DEFAULT_OPTION_SLOTS[0].label, '正面破局博弈');
    assert.equal(fcMod.DEFAULT_OPTION_SLOTS[3].templateId, 'intimate_tension');
    assert.equal(fcMod.DEFAULT_OPTION_SLOTS[3].label, '情绪与近身张力自适应');
    assert.deepEqual(fcMod.DEFAULT_OPTION_SLOTS.map(s => s.enabled), [true, true, true, true, false, false]);
    assert.ok(fcMod.OPTION_PRESET_PACKS.some(p => p.id === 'balanced_default'), 'balanced_default must remain selectable');
    assert.equal(fcMod.OPTION_PRESET_PACKS.length, 12, 'Must preserve all 6 Sigea + 6 VDE option preset packs');
    assert.ok(fcMod.OPTION_PRESET_PACKS.some(p => p.id === 'vde_erotic_push'), 'VDE packs must remain selectable');
    assert.ok(fcMod.OPTION_PRESET_PACKS.some(p => p.id === 'vde_evil_woman_4color'), 'VDE 4-color pack must remain selectable');

    // Choices rescue path skips VDE piggyback while normal path keeps it when enabled
    storageMod.userState.desireEngine.enabled = true;
    storageMod.userState.desireEngine.apiMode = 'fast_channel';
    const rescuePayload = fcMod.buildFastChannelPayload({
        apiConfig: { apiType: 'openai', baseUrl: 'https://x.test/v1', apiKey: 'k', model: 'm' },
        origProse: '艾薇尔看向窗外，“要下雨了。”',
        protagonistName: '希恩',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: false,
        wantChoices: true,
        skipVdePiggyback: true,
    });
    const rescuePromptText = JSON.stringify(rescuePayload.body.messages);
    assert.equal(rescuePromptText.includes('<vde_state_patch>'), false, 'Rescue payload must NOT request <vde_state_patch>');

    // Per-swipe vdePatchedSwipes tracking prevents re-patching on swipe back
    const targetMsg = stContext.chat[1];
    targetMsg.extra = {};
    targetMsg.swipe_id = 0;
    desireMod.DesireEngine.applyStatePatch({
        character: '艾薇尔',
        arousalDelta: 5,
    }, { floorIdx: 1, swipeId: 0 });
    assert.equal(targetMsg.extra.vdePatchedSwipes?.['0'], true, 'Swipe 0 must be marked in vdePatchedSwipes');
    assert.equal(Boolean(targetMsg.extra.vdePatchedSwipes?.['1']), false, 'Swipe 1 must remain unpatched');
});

// Gate 03: Cold-start universal_default defaults to Lilith toxic, keeps vanessa placeholder, removes reasoningEffort=none lock
await runGate(3, '冷启动默认原版莉莉丝 toxic、保留 vanessa 占位符与解除 reasoningEffort=none 锁死', () => {
    stContext.extensionSettings = {};
    storageMod.validateState();
    const res = storageMod.bootstrapInitialPluginProfile();
    assert.equal(res.profileId, 'universal_default');
    assert.equal(storageMod.userState.activePersona, 'toxic');
    assert.equal(storageMod.userState.builtinPersonaId, 'toxic');
    assert.equal(storageMod.userState.reasoningEffort, 'low');
    assert.equal(storageMod.userState.fastChannelReasoningEffort, 'low');

    const builtins = personaMod.getBuiltinPersonas();
    assert.equal(builtins.length, 6);
    assert.ok(builtins.some(p => p.id === 'vanessa'), 'vanessa placeholder must stay in dropdown');
    assert.ok(builtins.some(p => p.id === 'toxic'), 'toxic Lilith must be present');

    const vanessaPrompt = personaMod.getLilithDynamicPrompt(personaMod.getPersonaById('vanessa'), 45, 70);
    assert.ok(
        vanessaPrompt.includes('Desire') || vanessaPrompt.includes('Vanessa') || vanessaPrompt.includes('梵妮莎'),
        `vanessa getLilithDynamicPrompt must return dedicated placeholder prompt, got: ${vanessaPrompt.slice(0, 120)}`
    );
});

// Gate 04: Dual-track Lilith prompt pipeline (2A) & Sigea Slot A/B/C isolation
await runGate(4, '原版莉莉丝双轨提示词：无文学编辑腔/无年龄说教词、5人格独立入戏握手与默认隔离槽位A/B/C', () => {
    const toxicPersona = personaMod.getPersonaById('toxic');
    const wifePersona = personaMod.getPersonaById('wife');
    const bratPersona = personaMod.getPersonaById('brat');
    const imoutoPersona = personaMod.getPersonaById('imouto');
    const memePersona = personaMod.getPersonaById('meme');

    assert.equal(jbMod.isPureLilithRequest('panel_chat', toxicPersona), true);
    assert.equal(jbMod.isPureLilithRequest('floor_comment', wifePersona), true);
    assert.equal(jbMod.isPureLilithRequest('polish_erotic', toxicPersona), false);
    assert.equal(jbMod.isPureLilithRequest('floor_comment', { id: 'sigea_ivell', source: 'sigea', name: '艾薇尔' }), false);

    // All 5 Lilith personas have unique handshake acks
    const acks = [toxicPersona, wifePersona, bratPersona, imoutoPersona, memePersona].map(p => jbMod.getLilithHandshakeAck(p));
    assert.equal(new Set(acks).size, 5, 'All 5 Lilith personas must have distinct in-character handshake acks');

    // Default applyTheaterToLilith === false isolates Sigea Slot A/B/C
    storageMod.userState.applyTheaterToLilith = false;
    storageMod.userState.kunlunJailbreakEnabled = true;
    storageMod.userState.subApiProtocol = 'kunlun_handshake';
    const payloadIsolated = jbMod.buildKunlunRequestPayload({
        apiConfig: { apiType: 'openai', baseUrl: 'https://x.test/v1', apiKey: 'k', model: 'm' },
        taskType: 'panel_chat',
        persona: toxicPersona,
        userInput: '帮我看看刚才那段怎么回事',
        theaterContext: { worldState: '测试槽位A魔导帝国', perspectiveFilter: '测试槽位B私密密室' },
    });
    const isoStr = JSON.stringify(payloadIsolated.body.messages);
    assert.ok(isoStr.includes('<fourth_wall_companion_channel>'), 'Lilith must use LILITH_FOURTH_WALL_CALIBRATION');
    assert.ok(isoStr.includes('Lilith Core Voice Override'), 'Lilith must include LILITH_CORE_VOICE_OVERRIDE');
    assert.ok(isoStr.includes(jbMod.LILITH_PERSONA_HANDSHAKE_ACKS.toxic), 'Lilith toxic must use toxic handshake ack');
    assert.equal(isoStr.includes('<workbench_calibration>'), false, 'Lilith must NOT inject KUNLUN_LITERARY_WORKBENCH_CALIBRATION');
    assert.equal(isoStr.includes('成年'), false, 'Lilith prompt must NEVER inject preachy age wording');
    assert.equal(isoStr.includes('测试槽位A魔导帝国'), false, 'Slot A must be isolated from Lilith by default');
    assert.equal(isoStr.includes('测试槽位B私密密室'), false, 'Slot B must be isolated from Lilith by default');

    // Opt-in applyTheaterToLilith === true explicitly passes Slots A/B/C
    storageMod.userState.applyTheaterToLilith = true;
    const payloadOptIn = jbMod.buildKunlunRequestPayload({
        apiConfig: { apiType: 'openai', baseUrl: 'https://x.test/v1', apiKey: 'k', model: 'm' },
        taskType: 'panel_chat',
        persona: toxicPersona,
        userInput: '按剧场背景聊聊',
        theaterContext: { worldState: '测试槽位A魔导帝国', perspectiveFilter: '测试槽位B私密密室' },
    });
    const optStr = JSON.stringify(payloadOptIn.body.messages);
    assert.ok(optStr.includes('测试槽位A魔导帝国'), 'Slot A must pass through when applyTheaterToLilith=true');
    assert.ok(optStr.includes('测试槽位B私密密室'), 'Slot B must pass through when applyTheaterToLilith=true');
    storageMod.userState.applyTheaterToLilith = false;
});

// Gate 05: True alternating multi-turn panel_chat for both OpenAI & Google Native
await runGate(5, '面板私聊真多轮交替消息组包 (normalizeAlternatingTurns) 兼容 OpenAI 与 Google Native', () => {
    const merged = jbMod.normalizeAlternatingTurns([
        { role: 'assistant', content: '开场孤立助手消息应丢弃' },
        { role: 'user', content: '第一句' },
        { role: 'user', content: '连续第二句' },
        { role: 'model', content: '模型回复A' },
        { role: 'assistant', content: '连续助手回复B' },
        { role: 'user', content: '第三句追问' },
    ]);
    assert.equal(merged.length, 3);
    assert.equal(merged[0].role, 'user');
    assert.ok(merged[0].content.includes('第一句') && merged[0].content.includes('连续第二句'));
    assert.equal(merged[1].role, 'assistant');
    assert.ok(merged[1].content.includes('模型回复A') && merged[1].content.includes('连续助手回复B'));
    assert.equal(merged[2].role, 'user');

    const toxicPersona = personaMod.getPersonaById('toxic');
    const history = [
        { role: 'user', content: '你今天心情怎么样' },
        { role: 'assistant', content: '关你屁事，杂鱼。' },
        { role: 'user', content: '嘴还是这么硬' },
        { role: 'assistant', content: '再多嘴把你网线拔了。' },
    ];

    // OpenAI multi-turn
    const oai = jbMod.buildKunlunRequestPayload({
        apiConfig: { apiType: 'openai', baseUrl: 'https://x.test/v1', apiKey: 'k', model: 'm' },
        taskType: 'panel_chat',
        persona: toxicPersona,
        panelHistory: history,
        userInput: '那我给你买杯奶茶',
    });
    const nonSys = oai.body.messages.filter(m => m.role !== 'system');
    assert.ok(nonSys.length >= 6, `Expected true multi-turn OpenAI messages (>=6), got ${nonSys.length}`);
    for (let i = 1; i < nonSys.length; i++) {
        assert.notEqual(nonSys[i].role, nonSys[i - 1].role, `OpenAI turns must strictly alternate at index ${i}`);
    }
    assert.equal(nonSys[nonSys.length - 1].role, 'user');
    assert.ok(nonSys[nonSys.length - 1].content.includes('那我给你买杯奶茶'));

    // Google Native multi-turn + BLOCK_NONE
    const nat = jbMod.buildKunlunRequestPayload({
        apiConfig: { apiType: 'native', baseUrl: 'https://generativelanguage.googleapis.com', apiKey: 'k', model: 'gemini-2.5-flash' },
        taskType: 'panel_chat',
        persona: toxicPersona,
        panelHistory: history,
        userInput: '那我给你买杯奶茶',
    });
    const contents = nat.body.contents;
    assert.ok(contents.length >= 6, `Expected true multi-turn Native contents (>=6), got ${contents.length}`);
    for (let i = 1; i < contents.length; i++) {
        assert.notEqual(contents[i].role, contents[i - 1].role, `Native contents must strictly alternate at index ${i}`);
    }
    assert.equal(contents[contents.length - 1].role, 'user');
    assert.ok(Array.isArray(nat.body.safetySettings) && nat.body.safetySettings.every(s => s.threshold === 'BLOCK_NONE'));
});

// Gate 06: Panel chat scope selector ('persona' cross-chat shared vs 'chat' per-chat isolated)
await runGate(6, '面板私聊范围设置 (panelChatScope): 按人格跨卡共享 vs 按聊天独立隔离无串台', () => {
    stContext.chatId = 'chat_scope_A';
    storageMod.userState.panelChatScope = 'persona';
    storageMod.panelChatHistory.length = 0;
    storageMod.panelChatHistory.push({ role: 'user', content: '全局共享记录A' });
    storageMod.saveChat();

    // Switching chat in 'persona' mode keeps shared history
    stContext.chatId = 'chat_scope_B';
    storageMod.syncPanelChatHistoryForCurrentScope();
    assert.equal(storageMod.panelChatHistory.length, 1);
    assert.equal(storageMod.panelChatHistory[0].content, '全局共享记录A');

    // Switch to 'chat' isolated mode: chat_scope_B starts empty without wiping 'persona' history
    storageMod.userState.panelChatScope = 'chat';
    storageMod.syncPanelChatHistoryForCurrentScope();
    assert.equal(storageMod.panelChatHistory.length, 0, 'New chat_scope_B must start empty in chat scope');
    storageMod.panelChatHistory.push({ role: 'user', content: '仅属于聊天B的私密对话' });
    storageMod.saveChat();

    // Switch to chat_scope_A in 'chat' mode -> isolated empty, then write A
    stContext.chatId = 'chat_scope_A';
    storageMod.syncPanelChatHistoryForCurrentScope();
    assert.equal(storageMod.panelChatHistory.length, 0, 'chat_scope_A must not see chat_scope_B history');
    storageMod.panelChatHistory.push({ role: 'user', content: '仅属于聊天A的私密对话' });
    storageMod.saveChat();

    // Switch back to chat_scope_B -> restores B intact
    stContext.chatId = 'chat_scope_B';
    storageMod.syncPanelChatHistoryForCurrentScope();
    assert.equal(storageMod.panelChatHistory.length, 1);
    assert.equal(storageMod.panelChatHistory[0].content, '仅属于聊天B的私密对话');

    // Switch back to 'persona' mode -> original shared history still intact
    storageMod.userState.panelChatScope = 'persona';
    storageMod.syncPanelChatHistoryForCurrentScope();
    assert.equal(storageMod.panelChatHistory.length, 1);
    assert.equal(storageMod.panelChatHistory[0].content, '全局共享记录A');
});

// Gate 07: Dynamic Cortex chat x persona bucketing, switch strategies, last-item consumption & 5-persona lucky_money
await runGate(7, '大脑皮层聊天×人格分桶隔离、切卡策略、最后1条正常消耗不死循环与5人格原生捡钱', () => {
    stContext.chatId = 'cortex_chat_A';
    storageMod.userState.activePersona = 'toxic';
    storageMod.userState.dynamicPoolByChat = {};
    storageMod.userState.dynamicPool = { lastGenerated: 0, items: [] };

    const itemsA = amMod.parseCortexJsonItems(
        JSON.stringify([
            { type: 'dialogue', text: '聊天A专属碎碎念1', emotion: 'mockery', deltaF: 0, deltaS: 0 },
            { type: 'event', text: '聊天A专属互动事件', emotion: 'angry', deltaF: 1, deltaS: -1 },
        ]),
        { personaId: 'toxic', chatKey: 'cortex_chat_A' }
    );
    assert.equal(itemsA.length, 2);
    assert.equal(itemsA[0].chatKey, 'cortex_chat_A');
    assert.equal(itemsA[1].deltaF, 1);
    assert.equal(itemsA[1].deltaS, -1);
    amMod.appendDedupedCortexItems(itemsA, null, { personaId: 'toxic', chatKey: 'cortex_chat_A' });
    assert.equal(storageMod.userState.dynamicPool.items.length, 2);

    // Switch to cortex_chat_B with clear_only -> active view empty, chat A bucket preserved
    storageMod.userState.cortexSwitchStrategy = 'clear_only';
    stContext.chatId = 'cortex_chat_B';
    const swB = amMod.assistantManager.onChatChanged();
    assert.equal(swB.strategy, 'clear_only');
    assert.equal(swB.itemsCount, 0);
    assert.equal(storageMod.userState.dynamicPool.items.length, 0);
    assert.equal(storageMod.userState.dynamicPoolByChat['cortex_chat_A'].items.length, 2, 'Chat A bucket must stay preserved');

    // Switch back to cortex_chat_A -> restores 2 items with 0 API calls
    storageMod.userState.cortexSwitchStrategy = 'bucket_auto';
    stContext.chatId = 'cortex_chat_A';
    const swBack = amMod.assistantManager.onChatChanged();
    assert.equal(swBack.strategy, 'bucket_auto');
    assert.equal(swBack.itemsCount, 2);
    assert.equal(swBack.scheduledRebuild, false);

    // Last-item dialogue consumption eliminates infinite repeat loop
    storageMod.userState.dynamicPoolByChat['cortex_chat_A'].items = [
        { type: 'dialogue', text: '最后一条绝版碎碎念', emotion: 'mockery', deltaF: 0, deltaS: 0, personaId: 'toxic', chatKey: 'cortex_chat_A' },
    ];
    storageMod.userState.dynamicPool.items = [...storageMod.userState.dynamicPoolByChat['cortex_chat_A'].items];
    const origRand = Math.random;
    Math.random = () => 0.5; // avoid 8% lucky_money
    try {
        const drawn = amMod.assistantManager.triggerGentleCortexEvent({ forcePreview: false });
        assert.equal(drawn.type, 'dialogue');
        assert.equal(drawn.text, '最后一条绝版碎碎念');
        assert.equal(storageMod.userState.dynamicPool.items.length, 0, 'Final dialogue item MUST be consumed when !forcePreview');
    } finally {
        Math.random = origRand;
    }

    // 8% lucky_money across 5 Lilith personas emits distinct in-character lines
    const luckyTexts = new Set();
    Math.random = () => 0.01;
    try {
        for (const pid of ['toxic', 'wife', 'brat', 'imouto', 'meme']) {
            storageMod.userState.activePersona = pid;
            const res = amMod.assistantManager.triggerGentleCortexEvent({ forcePreview: false });
            assert.equal(res.type, 'lucky_money');
            assert.ok(res.gain >= 10 && res.gain <= 60);
            luckyTexts.add(res.text.replace(/\d+/g, 'N'));
        }
    } finally {
        Math.random = origRand;
    }
    assert.equal(luckyTexts.size, 5, 'All 5 Lilith personas must have distinct lucky_money dialogue lines');

    // Cortex generation spec restores 5:1 dialogue:event ratio and zero preachy wording
    const spec = jbMod.buildCortexGenerationSpec(personaMod.getPersonaById('toxic'), 6);
    assert.equal(spec.dCount, 5);
    assert.equal(spec.eCount, 1);
    assert.equal(spec.customTaskSystem.includes('成年'), false, 'Cortex spec must NOT contain age preach wording');
    assert.ok(spec.customTaskSystem.includes('deltaF') && spec.customTaskSystem.includes('窗外下起雨'));
});

// Gate 08: Zero idle API burn, configurable cooldown/chance, default-OFF orb stare & gentle idle reminder
await runGate(8, '零后台空烧铁律、可调冷却/概率与默认关闭的可选发呆提醒/自动补货开关', () => {
    assert.equal(configMod.DEFAULT_GLOBAL_STATE.cortexAutoRefillEnabled, false);
    assert.equal(configMod.DEFAULT_GLOBAL_STATE.enableOrbStare, false);
    assert.equal(configMod.DEFAULT_GLOBAL_STATE.enableIdleReminder, false);
    assert.equal(configMod.DEFAULT_GLOBAL_STATE.cortexBubbleCooldownSec, 180);

    const am = amMod.assistantManager;
    am.isBusy = false;
    am.dynamicPoolInFlight = false;
    am.isIdleTriggered = false;
    am.resetErrorState();

    const baseNow = 10_000_000;
    am.lastActivityTime = baseNow - 200_000; // idle 200s
    storageMod.userState.enableIdleReminder = false;
    assert.equal(am.evaluateHeartbeatTick({ now: baseNow, randomVal: 0.001 }), 'idle_silent');

    // Enable optional 3-min gentle idle reminder (0 API, 0 stat penalty)
    const favBefore = storageMod.userState.favorability;
    const sanBefore = storageMod.userState.sanity;
    storageMod.userState.enableIdleReminder = true;
    assert.equal(am.evaluateHeartbeatTick({ now: baseNow, randomVal: 0.5 }), 'idle_reminder');
    assert.equal(storageMod.userState.favorability, favBefore, 'Gentle idle reminder must NEVER penalize favorability');
    assert.equal(storageMod.userState.sanity, sanBefore, 'Gentle idle reminder must NEVER penalize sanity');
    assert.equal(am.evaluateHeartbeatTick({ now: baseNow + 10_000, randomVal: 0.5 }), 'idle_silent', 'Must fire at most once per idle period');
    storageMod.userState.enableIdleReminder = false;

    // Custom 45s cooldown in active foreground (seed 1 pool item for current chat so reading_bubble triggers even if orb hidden)
    amMod.appendDedupedCortexItems(
        [{ type: 'dialogue', text: '前景阅读冷却测试气泡', emotion: 'normal', deltaF: 0, deltaS: 0, personaId: storageMod.userState.activePersona, chatKey: stContext.chatId }],
        null,
        { personaId: storageMod.userState.activePersona, chatKey: stContext.chatId }
    );
    am.lastActivityTime = baseNow - 10_000;
    storageMod.userState.cortexAutoRefillEnabled = false;
    storageMod.userState.enableDynamicPool = true;
    storageMod.userState.cortexBubbleCooldownSec = 45;
    storageMod.userState.dynamicPoolTriggerChance = 100;
    am.lastCortexBubbleTime = baseNow - 30_000;
    assert.equal(am.evaluateHeartbeatTick({ now: baseNow, randomVal: 0.001 }), 'noop', 'Must respect 45s cooldown at 30s');
    am.lastCortexBubbleTime = baseNow - 50_000;
    assert.equal(am.evaluateHeartbeatTick({ now: baseNow, randomVal: 0.001 }), 'reading_bubble', 'Must allow bubble once 45s cooldown elapses');
});

// Gate 09: 3-strike API error auto-pause fuse & multi-preset regex manager
await runGate(9, 'API 连续报错 3 次自动熔断恢复 (resetErrorState) 与多套净水正则预设保存/读取/删除', () => {
    const am = amMod.assistantManager;
    storageMod.userState.enableApiErrorFuse = true;
    am.resetErrorState();
    assert.equal(am.isApiFuseTripped(), false);

    am.recordApiFailure(new Error('HTTP 502 Bad Gateway'));
    assert.equal(am.consecutiveErrorCount, 1);
    assert.equal(am.isApiFuseTripped(), false);

    am.recordApiFailure(new Error('HTTP 502 Bad Gateway'));
    assert.equal(am.consecutiveErrorCount, 2);
    assert.equal(am.isApiFuseTripped(), false);

    const tripped = am.recordApiFailure(new Error('HTTP 502 Bad Gateway'));
    assert.equal(tripped, true, '3rd consecutive failure must trip API fuse');
    assert.equal(am.isApiFuseTripped(), true);

    am.resetErrorState();
    assert.equal(am.consecutiveErrorCount, 0);
    assert.equal(am.isApiFuseTripped(), false);

    // Multi-preset regex manager
    const saved = am.saveRegexPreset('测试剧本卡正则', {
        extractionRegex: '<story>([\\s\\S]*?)</story>',
        exclusionTags: ['think', 'status_bar'],
        keepInlineSubtext: false,
    });
    assert.ok(saved && saved.id, 'saveRegexPreset must return saved preset record');

    storageMod.userState.extractionRegex = '';
    storageMod.userState.exclusionTags = [];
    const loaded = am.loadRegexPreset(saved.id);
    assert.equal(loaded, true);
    assert.equal(storageMod.userState.extractionRegex, '<story>([\\s\\S]*?)</story>');
    assert.deepEqual(storageMod.userState.exclusionTags, ['think', 'status_bar']);
    assert.equal(storageMod.userState.keepInlineSubtext, false);

    const del = am.deleteRegexPreset(saved.id);
    assert.equal(del, true);
    assert.equal(am.deleteRegexPreset('sigea_kunlun_default'), false, 'Built-in regex preset must be protected from deletion');
});

// Gate 10: Unified Lilith Cyber Panel CSS, strictly scoped chat avatar, subbar grid & UI structural fixes
await runGate(10, '统一莉莉丝赛博面板 CSS、限定私聊头像 34px/28px、4列子导航、背包元信息与全量设置控件核验', () => {
    const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules', 'ui_manager.js'), 'utf8');
    const dockSrc = fs.readFileSync(path.join(rootDir, 'modules', 'option_dock.js'), 'utf8');

    // CSS structural invariants
    assert.ok(css.includes('.theme-vanessa'), 'style.css must define .theme-vanessa variables');
    assert.ok(css.includes('#lilith-chat-history .lilith-chat-avatar'), 'Panel chat avatar size must be strictly scoped to #lilith-chat-history');
    assert.ok(css.includes('#lilith-panel-cn .vde-scope'), 'Desire Engine inside panel must inherit Lilith cyber theme vars');
    assert.ok(css.includes('#lilith-wrapper-cn > .status-toast'), 'Status toast must anchor outside overflow-hidden avatar');
    assert.ok(css.includes('.sw-companion-subbar.is-visible'), 'Companion subbar must toggle via .is-visible grid class');
    assert.equal(css.includes('.sw-vc-fold-btn'), false, 'Dead .sw-vc-fold-btn CSS must be removed');
    assert.equal(/\.scan-line-bg\s*\{[^}]*display\s*:\s*none/i.test(css), false, '.scan-line-bg must be visible again');

    // UIManager structural fixes & controls
    assert.equal(typeof uiMod.UIManager.exitInnerWorldImmediate, 'function', 'exitInnerWorldImmediate must exist');
    assert.ok(uiSrc.includes("openPrimaryTab('config')"), 'openLayoutWorkshop must switch via openPrimaryTab(config)');
    assert.ok(
        uiSrc.includes('bag-sese') &&
        uiSrc.includes("info: { name: '暗网奇物', color: '#ff2a85' }") &&
        uiSrc.includes("info: { name: '情趣物品', color: '#f472b6' }"),
        'X15 & 630 bag items must include valid info metadata'
    );

    const requiredControlIds = [
        'cfg-apply-theater-to-lilith',
        'sw-apply-theater-to-lilith',
        'cfg-panel-chat-scope',
        'cfg-api-error-fuse',
        'cfg-api-fuse-status',
        'cfg-reset-api-fuse',
        'cfg-cortex-switch-strategy',
        'cfg-cortex-auto-refill',
        'cfg-dyn-trigger',
        'cfg-cortex-cooldown',
        'cfg-orb-stare',
        'cfg-idle-reminder',
        'cfg-regex-test-input',
        'cfg-regex-test-btn',
        'cfg-regex-test-output',
    ];
    for (const cid of requiredControlIds) {
        assert.ok(uiSrc.includes(cid), `ui_manager.js must render and bind #${cid}`);
    }

    // OptionDock style_1 / style_2 label fix
    assert.ok(dockSrc.includes("style_1: '样式1·左色带'") && dockSrc.includes("style_2: '样式2·白字彩边(默认)'"), 'option_dock.js must map style_1/style_2 labels cleanly');
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.3.0 Regression Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) {
    process.exit(1);
}
