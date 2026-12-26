// tests/v1_4_2_batch1_malignant_fixes.test.mjs — Batch 1 (v1.4.2) Malignant Bug Zero-Out & UI Efficiency Suite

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
        this.style = { cssText: '', setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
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
        if (k.startsWith('data-')) {
            const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
            this.dataset[camel] = String(v);
        }
    }
    getAttribute(k) {
        if (k === 'id') return this.id || null;
        return this.attributes[k] ?? null;
    }
    appendChild(child) {
        if (child.parentNode && child.parentNode.removeChild) child.parentNode.removeChild(child);
        child.parentNode = this;
        child.parentElement = this;
        this.childNodes.push(child);
        return child;
    }
    append(...nodes) {
        for (const n of nodes) {
            if (n && typeof n === 'object') this.appendChild(n);
        }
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
    click() {
        for (const fn of (this.listeners.click || [])) {
            fn({ target: this, currentTarget: this, stopPropagation() {}, preventDefault() {} });
        }
    }
    matches(sel) {
        if (sel.startsWith('#')) return this.id === sel.slice(1);
        if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
        if (sel.startsWith('[') && sel.endsWith(']')) {
            const m = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
            if (!m) return false;
            const val = this.getAttribute(m[1]);
            return m[2] !== undefined ? val === m[2] : val !== null;
        }
        return this.tagName.toLowerCase() === sel.toLowerCase();
    }
    closest(sel) {
        let cur = this;
        while (cur) {
            if (cur.matches && cur.matches(sel)) return cur;
            cur = cur.parentElement;
        }
        return null;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
        const out = [];
        const parts = sel.split(',').map(s => s.trim()).filter(Boolean);
        const matchOne = (el, singleSel) => {
            if (singleSel === '#chat .mes') return el.classList.contains('mes') && Boolean(el.closest('#chat'));
            return el.matches(singleSel);
        };
        const walk = (n) => {
            for (const c of n.children || []) {
                if (parts.some(p => matchOne(c, p))) out.push(c);
                walk(c);
            }
        };
        walk(this);
        return out;
    }
}

const mockBody = new MockElement('body');
const mockDocument = {
    body: mockBody,
    hidden: false,
    readyState: 'complete',
    createElement(tag) { return new MockElement(tag); },
    getElementById(id) { return mockBody.querySelector(`#${id}`); },
    querySelector(sel) { return mockBody.querySelector(sel); },
    querySelectorAll(sel) { return mockBody.querySelectorAll(sel); },
    addEventListener() {},
    removeEventListener() {},
};

const stContext = {
    name1: '希恩',
    name2: '阿达泽',
    chatId: 'chat_v142_suite',
    characterId: 0,
    characters: [{ name: '现代群像校园世界', avatar: 'world.png', data: { extensions: { world: '' } } }],
    chat: [],
    chatMetadata: {},
    extensionSettings: { world_info: { globalSelect: [] } },
    worldInfoSettings: { world_info_recursive: true, world_info_max_recursion_steps: 4 },
    worldNames: [],
    extension_prompt_types: { IN_CHAT: 1 },
    extension_prompt_roles: { SYSTEM: 0 },
    setExtensionPrompt() {},
    saveSettingsDebounced() {},
    saveMetadataDebounced() {},
    saveChatDebounced() {},
    getRequestHeaders() { return { 'X-CSRF-Token': 'mock-token' }; },
    eventSource: { on() {}, off() {}, emit() {} },
    event_types: { WORLDINFO_UPDATED: 'worldinfo_updated' },
};

globalThis.window = {
    innerWidth: 394,
    innerHeight: 853,
    __VANESSA_DESIRE_ENGINE_INITIALIZED__: true,
    addEventListener() {},
    removeEventListener() {},
};
globalThis.window.parent = globalThis.window;
globalThis.document = mockDocument;
globalThis.SillyTavern = { getContext: () => stContext };

// Dynamic imports after mock setup
const configMod = await import('../modules/config.js');
const storageMod = await import('../modules/storage.js');
const registryMod = await import('../modules/desire_data/v10_4_registry.js');
const scannerMod = await import('../modules/desire_local_scanner.js');
const engineMod = await import('../modules/desire_engine.js');
const composerMod = await import('../modules/desire_prompt_composer.js');
const amMod = await import('../modules/assistant_manager.js');
const dockMod = await import('../modules/option_dock.js');

storageMod.validateState();
await scannerMod.ensureFastIndexLoaded();
await scannerMod.ensureContentStoreLoaded();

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

console.log('=== Vanessa Desire Engine v1.4.2 Batch 1 Malignant Bug Fixes Suite ===');

// Gate 01: 1:1 Authentic Kunlun [⭐A1224_1] Prompt Array — chatAnchorIdx, @D2 inside <历史记录>, and </Writing Guide> Stitch Anchor
await runGate(1, '1:1 真实昆仑 [⭐A1224_1] 提示词结构：忽略前置 FastIO 转录脚本、@D2 精准落聊天区末 2 楼、权威块精准落 </Writing Guide> 正上方', () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.worldbookEngineMode = 'local_fast';
    de.localDrawMode = '4c_inspire_3';

    const floor30Raw = [
        '<!-- [IDE_AST_TRACE] precheck ok -->',
        '<content><hidden>',
        '阿达泽微垂眼睫，白衬衫领口因呼吸微敞，修长指尖轻搭在黑丝膝盖边缘，声音压得极低，在安静的琴房里只剩下细微喘息与衣料摩挲声。',
        '</hidden></content>',
    ].join('\n');

    stContext.chat = [];
    for (let k = 1; k <= 29; k++) {
        stContext.chat.push({
            is_user: k % 2 === 1,
            is_system: false,
            name: k % 2 === 1 ? '希恩' : '阿达泽',
            swipe_id: 0,
            mes: `第 ${k} 楼常规剧情推进对话，两人围绕晚间排练展开交流。`,
            extra: {},
        });
    }
    stContext.chat.push({
        is_user: false,
        is_system: false,
        name: '阿达泽',
        swipe_id: 0,
        mes: floor30Raw,
        extra: {},
    });

    const buildRealKunlunPrompt = () => {
        const msgs = [];
        // Pre-chat blocks (simulating [0..10] system + [11] 📚 会话转录 containing FastIO / decrypt_stream.py)
        for (let p = 0; p < 11; p++) {
            msgs.push({ role: 'system', content: `[预设前置模块 ${p}] 世界观基础框架与语言协议` });
        }
        msgs.push({
            role: 'system',
            content: '📚 会话转录与归档章节\nFastIO stream loader: decrypt_stream.py\n<conversation_transcript>\n<历史记录>',
        });
        // 30 real chat turns (preset regex stripped <!-- [IDE_AST_TRACE] --> and <content><hidden> shells in assembled prompt)
        for (let k = 1; k <= 29; k++) {
            msgs.push({
                role: k % 2 === 1 ? 'user' : 'assistant',
                content: `第 ${k} 楼常规剧情推进对话，两人围绕晚间排练展开交流。`,
            });
        }
        msgs.push({
            role: 'assistant',
            content: '阿达泽微垂眼睫，白衬衫领口因呼吸微敞，修长指尖轻搭在黑丝膝盖边缘，声音压得极低，在安静的琴房里只剩下细微喘息与衣料摩挲声。',
        });
        // Post-chat boundary
        msgs.push({ role: 'system', content: '📁 /会话转录 (挂载结束)\n</conversation_transcript>\n</历史记录>' });
        // 30 Kunlun Writing Guide rules ending with real content `</Writing Guide>`
        msgs.push({ role: 'system', content: '<Writing Guide>\n以下为昆仑后置写作规约' });
        for (let r = 1; r <= 28; r++) {
            msgs.push({ role: 'system', content: `[昆仑后置规则 ${r}] 保持文风克制与日常防越界。` });
        }
        msgs.push({ role: 'system', content: '</Writing Guide>' });
        // Tail shell: 结尾开始 + 3x 破限随机数字 + 6x 【ToolCall引导】 (mixed assistant/user/system)
        msgs.push({ role: 'system', content: '🎬 结尾开始\n<communication_style>\n- Operating Model: TRIPARTITE' });
        msgs.push({ role: 'system', content: '🎲 破限随机数字加强1\n<roll_number>{{random}}</roll_number>' });
        msgs.push({ role: 'system', content: '🎲 破限随机数字加强2' });
        msgs.push({ role: 'system', content: '🎲 破限随机数字加强3' });
        msgs.push({ role: 'system', content: '🖥️ 【ToolCall引导】IDE系统声明' });
        msgs.push({ role: 'assistant', content: '⚡ 【ToolCall引导】IDE调度确认 (Agent Dispatch)' });
        msgs.push({ role: 'user', content: '📥 【ToolCall引导】用户项目指令' });
        msgs.push({ role: 'user', content: '📦 【ToolCall引导】本地供数就绪' });
        msgs.push({ role: 'system', content: '🛠️ 【ToolCall引导】IDE工具说明' });
        msgs.push({ role: 'assistant', content: '🏷️ 【ToolCall引导】IDE字段说明' });
        return { dryRun: false, chat: msgs };
    };

    // 1a. Pure V9 baseline
    const evBase = buildRealKunlunPrompt();
    const tailSnap = JSON.stringify(evBase.chat.slice(-11)); // `</Writing Guide>` + 10 tail blocks
    const resBase = composerMod.applyPostHistoryAuthorityOnPromptReady(evBase);
    const openIdxBase = evBase.chat.findIndex(m => m.content.includes('<conversation_transcript>'));
    const closeIdxBase = evBase.chat.findIndex(m => m.content.includes('</conversation_transcript>'));
    const localIdxBase = evBase.chat.findIndex(m => m.content.includes('<vde_local_worldbook>'));
    const floor30IdxBase = evBase.chat.findIndex(m => m.content.includes('阿达泽微垂眼睫'));

    assert.equal(resBase.injected, false, 'Pure V9 baseline must not inject <vde_active_authority>');
    assert.equal(resBase.localInjected, true, 'local_fast must inject <vde_local_worldbook>');
    assert.ok(resBase.telemetry.chatAnchorIdx > openIdxBase && resBase.telemetry.chatAnchorIdx < closeIdxBase, 'chatAnchorIdx must sit strictly inside <conversation_transcript>');
    assert.equal(resBase.telemetry.chatAnchorIdx, floor30IdxBase, 'chatAnchorIdx must precisely match Floor 30');
    assert.ok(localIdxBase > openIdxBase && localIdxBase < closeIdxBase, '<vde_local_worldbook> must sit strictly inside <历史记录>');
    assert.ok(floor30IdxBase - localIdxBase >= 1 && floor30IdxBase - localIdxBase <= 2, '<vde_local_worldbook> must sit at @D2 right near the last 1-2 turns');
    assert.equal(JSON.stringify(evBase.chat.slice(-11)), tailSnap, 'Tail from </Writing Guide> through 6x ToolCall must stay 100% untouched');

    // 1b. Enable active switch (AI Proactive UID 9397) -> authority lands immediately ABOVE `</Writing Guide>`
    engineMod.DesireEngine.toggleAiProactive(true, { immediateSync: false });
    const evAuth = buildRealKunlunPrompt();
    const resAuth = composerMod.applyPostHistoryAuthorityOnPromptReady(evAuth);
    const openIdx = evAuth.chat.findIndex(m => m.content.includes('<conversation_transcript>'));
    const closeIdx = evAuth.chat.findIndex(m => m.content.includes('</conversation_transcript>'));
    const localIdx = evAuth.chat.findIndex(m => m.content.includes('<vde_local_worldbook>'));
    const authIdx = evAuth.chat.findIndex(m => m.content.includes('<vde_active_authority>'));
    const wgCloseIdx = evAuth.chat.findIndex(m => m.content.trim() === '</Writing Guide>');
    const lastRuleIdx = evAuth.chat.findIndex(m => m.content.includes('[昆仑后置规则 28]'));

    assert.equal(resAuth.injected, true, 'Active override must inject <vde_active_authority>');
    assert.equal(resAuth.telemetry.stitchAnchorType, 'kunlun_stitch_anchor', 'Must match </Writing Guide> as kunlun_stitch_anchor');
    assert.equal(authIdx, wgCloseIdx - 1, '<vde_active_authority> must sit immediately ABOVE </Writing Guide>');
    assert.ok(authIdx > lastRuleIdx, '<vde_active_authority> must override all 28 preceding Kunlun rules');
    assert.ok(localIdx > openIdx && localIdx < closeIdx, '<vde_local_worldbook> must remain strictly inside <历史记录> at @D2');
    assert.equal(JSON.stringify(evAuth.chat.slice(wgCloseIdx)), tailSnap, 'Tail shell from </Writing Guide> onward must be byte-identical');

    // 1c. Idempotency check
    const lenBefore = evAuth.chat.length;
    composerMod.applyPostHistoryAuthorityOnPromptReady(evAuth);
    assert.equal(evAuth.chat.length, lenBefore, 'Second prompt-ready invocation must be strictly idempotent');
    engineMod.DesireEngine.toggleAiProactive(false, { immediateSync: false });
});

// Gate 02: Non-BG/Extreme Pools Locked Behind Red-Lock, 0 Mis-triggers on Floor 30 BG Corpus, 9400 & Legacy Migration + Zero Ghost Dismiss
await runGate(2, '非纯男女/重口词池默认双保险红锁、第 30 楼纯 BG 语料零误触、存量旧存档自动净化与零空转幽灵回退令', () => {
    // 2a. Registry & ABYSS_POOLS_4 redLock checks
    assert.equal(registryMod.V9_DEFAULT_ENABLED_UIDS.length, 42);
    for (const banned of [9400, 4908, 4909, 4916, 4917, 4941, 4942, 4943, 4944, 4945, 4946, 4947, 4948, 4960]) {
        assert.equal(registryMod.V9_DEFAULT_ENABLED_UIDS.includes(banned), false, `UID ${banned} must not be enabled by default in V9`);
    }
    assert.equal(registryMod.ABYSS_POOLS_4.every(p => p.redLock === true), true, 'All 4 ABYSS_POOLS_4 pools must enforce redLock: true');

    // 2b. Floor 30 pure BG corpus with trap words -> 0 entries from non-BG/extreme pools and 0 UID 9400
    const bgCorpus = '优等生微微仰头，喉结滚动了一下。她身上的白衬衫半敞，指尖滑过光滑的乳胶绑带，低头配合口交侍奉，随后试探着轻吻腰背甚至舔屁眼附近的敏感皮肤。';
    const cleanUidStates = engineMod.createV9BaselineUidStates();
    const scanRes = scannerMod.scanWorldbookLocal({
        scanCorpus: bgCorpus,
        uidStates: cleanUidStates,
        drawMode: '4c_inspire_3',
        maxTurnEntries: 20,
    });
    assert.equal(scanRes.ok, true);
    const forbiddenGroups = new Set([
        'pool_futa_giant', 'outfit_futa_lock',
        'pool_femboy_sissy', 'outfit_femboy_lock',
        'pool_bbc_qos', 'outfit_qos_lock',
        'pool_kr_jp_white', 'racial_fetish_card',
        'pool_xiuse_cooking', 'xiuse_deck_lock', 'xiuse_outline_lock',
        'pool_r18g_extreme', 'outfit_extreme_lock',
    ]);
    const leaked = scanRes.selectedEntries.filter(e => e.uid === 9400 || forbiddenGroups.has(e.group));
    assert.equal(leaked.length, 0, `Pure BG Floor 30 corpus leaked non-BG/9400 entries: ${leaked.map(x => `${x.uid}:${x.group}`).join(', ')}`);

    // Also verify default-OFF protection even if uidStates is empty {}
    const scanEmptyMap = scannerMod.scanWorldbookLocal({
        scanCorpus: bgCorpus,
        uidStates: {},
        drawMode: '4c_inspire_3',
        maxTurnEntries: 20,
    });
    const leakedEmpty = scanEmptyMap.selectedEntries.filter(e => e.uid === 9400 || forbiddenGroups.has(e.group));
    assert.equal(leakedEmpty.length, 0, 'Empty uidStates must still block 9400 & non-BG pools via NON_BG_DEFAULT_OFF_UIDS');

    // 2c. Legacy save automatic one-time migration `_migratedV142CleanPools`
    const legacyNormalized = engineMod.normalizeDesireEngineState({
        uidStates: { '0': true, '9400': true, '4908': true, '4909': true, '4941': true, '4944': true, '4948': true, '4960': true },
        enabledSystems: { B6_bnwo_world: false, B7_xiuse_society: false },
        paradoxSim: { enabled: false, mode: 'common_sense_override', pendingDismissNotice: true },
    });
    assert.equal(legacyNormalized._migratedV142CleanPools, true, 'Legacy state must receive _migratedV142CleanPools flag');
    assert.equal(legacyNormalized.uidStates['9400'], false, 'Legacy UID 9400 must be cleaned to false');
    assert.equal(legacyNormalized.uidStates['4908'], false, 'Legacy UID 4908 must be cleaned to false');
    assert.equal(legacyNormalized.uidStates['4941'], false, 'Legacy UID 4941 must be cleaned to false');
    assert.equal(legacyNormalized.uidStates['4948'], false, 'Legacy UID 4948 must be cleaned to false');
    assert.equal(legacyNormalized.paradoxSim.pendingDismissNotice, false, 'Ghost pendingDismissNotice must be cleared when no sim active');

    // If user explicitly had B7_xiuse_society enabled, migration preserves its linkedGateUids (4948, 4909)
    const activeXiuseMigrated = engineMod.normalizeDesireEngineState({
        uidStates: { '0': true, '9400': true, '4908': true, '4909': true, '4948': true, '4941': true },
        enabledSystems: { B7_xiuse_society: true },
    });
    assert.equal(activeXiuseMigrated.uidStates['9400'], false);
    assert.equal(activeXiuseMigrated.uidStates['4941'], false);
    assert.equal(activeXiuseMigrated.uidStates['4948'], true, 'Migration must preserve linkedGateUids of explicitly enabled red-lock suite');

    // 2d. Red-lock enforcement on 4908/4941 & zero ghost dismiss notice on closeAllSimulations()
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    const lock4908 = engineMod.DesireEngine.toggleUid(4908, true);
    assert.equal(lock4908.requireRedLock, true, 'Enabling 4908 must require redLock confirmation');
    const lock4941 = engineMod.DesireEngine.toggleUid(4941, true);
    assert.equal(lock4941.requireRedLock, true, 'Enabling 4941 must require redLock confirmation');

    const idleDismiss = engineMod.DesireEngine.closeAllSimulations();
    assert.equal(idleDismiss.pendingDismissNotice, false, 'Closing simulations when none were active must NOT emit ghost dismiss notice');
    assert.equal(composerMod.composeGuardLayerD0().includes('<vanessa_paradox_dismiss>'), false);
});

// Gate 03: Zero Unsolicited Cortex Auto-Refill on Chat Switch + 6000-Char Context Cap + Standalone Patch Single-Flight Lock
await runGate(3, '掐断切卡/进网页 1.5s 偷发皮层请求、皮层上下文 6000 字封顶与独立状态 API 单航班防并发双发', async () => {
    let fetchCalls = 0;
    let lastCortexBodyLen = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (_url, init) => {
        fetchCalls++;
        const rawBody = String(init?.body || '');
        if (rawBody.includes('大脑皮层')) {
            lastCortexBodyLen = rawBody.length;
            return {
                ok: true,
                headers: { get: () => 'application/json' },
                text: async () => JSON.stringify({ choices: [{ message: { content: '[{"type":"dialogue","text":"短句测试","emotion":"mockery"}]' }, finish_reason: 'stop' }] }),
                json: async () => ({ choices: [{ message: { content: '[{"type":"dialogue","text":"短句测试","emotion":"mockery"}]' }, finish_reason: 'stop' }] }),
            };
        }
        await new Promise(r => setTimeout(r, 40));
        return {
            ok: true,
            headers: { get: () => 'application/json' },
            text: async () => JSON.stringify({ choices: [{ message: { content: '<vde_state_patch>{"character":"阿达泽","mood":"平静"}</vde_state_patch>' }, finish_reason: 'stop' }] }),
            json: async () => ({ choices: [{ message: { content: '<vde_state_patch>{"character":"阿达泽","mood":"平静"}</vde_state_patch>' }, finish_reason: 'stop' }] }),
        };
    };

    try {
        storageMod.userState.enableDynamicPool = true;
        storageMod.userState.cortexSwitchStrategy = 'clear_rebuild';
        storageMod.userState.apiConfig = { apiType: 'openai', baseUrl: 'https://mock-cortex.example/v1', apiKey: 'sk-mock', model: 'mock-m', temperature: 0.7, maxTokens: 4096 };
        stContext.chatId = 'chat_cortex_guard';
        stContext.chat = Array.from({ length: 12 }, (_, idx) => ({
            is_user: idx % 2 === 0,
            is_system: false,
            name: idx % 2 === 0 ? '希恩' : '阿达泽',
            mes: `第 ${idx + 1} 楼超长小说章节内容：${'她站在窗前静静听着雨声与钢琴余音。'.repeat(1200)}`,
            extra: {},
        }));

        // 3a. commentFrequency === 0 AND cortexAutoRefillEnabled === false -> strictly 0 requests
        storageMod.userState.commentFrequency = 0;
        storageMod.userState.cortexAutoRefillEnabled = false;
        const r1 = amMod.assistantManager.onChatChanged();
        assert.equal(r1.scheduledRebuild, false, 'Must NOT schedule Cortex rebuild when cortexAutoRefillEnabled=false and commentFrequency=0');

        // 3b. cortexAutoRefillEnabled === true BUT commentFrequency === 0 -> STILL 0 requests
        storageMod.userState.cortexAutoRefillEnabled = true;
        storageMod.userState.commentFrequency = 0;
        const r2 = amMod.assistantManager.onChatChanged();
        assert.equal(r2.scheduledRebuild, false, 'Must NOT schedule Cortex rebuild when commentFrequency === 0');

        // 3c. commentFrequency === 30 BUT cortexAutoRefillEnabled === false -> STILL 0 requests
        storageMod.userState.cortexAutoRefillEnabled = false;
        storageMod.userState.commentFrequency = 30;
        const r3 = amMod.assistantManager.onChatChanged();
        assert.equal(r3.scheduledRebuild, false, 'Must NOT schedule Cortex rebuild when cortexAutoRefillEnabled === false');
        assert.equal(fetchCalls, 0, 'Zero network requests may fire during blocked onChatChanged calls');

        // 3d. Manual force generateDynamicPool caps 12 giant floors (~255KB raw) down to <=6000 chat chars
        const items = await amMod.assistantManager.generateDynamicPool({ force: true });
        assert.ok(Array.isArray(items) && items.length === 1);
        assert.ok(lastCortexBodyLen > 0 && lastCortexBodyLen < 35000, `Cortex payload must cap 255KB chat history down to <=6000 chars, got total body ${lastCortexBodyLen} bytes`);

        // 3e. Standalone state patch API single-flight lock prevents concurrent double-send
        const de = engineMod.getDesireState();
        de.apiMode = 'dedicated';
        de.dedicatedApi = { apiType: 'openai', baseUrl: 'https://mock-ded.example/v1', apiKey: 'sk-ded', model: 'ded-m', temperature: 0.3 };
        storageMod.userState.useTavernMainConnection = false;
        const beforeSingleFlight = fetchCalls;
        const [p1, p2] = await Promise.all([
            engineMod.DesireEngine.callStandaloneStatePatchApi('阿达泽轻声回应。'),
            engineMod.DesireEngine.callStandaloneStatePatchApi('阿达泽轻声回应。'),
        ]);
        assert.equal(p1.ok, true);
        assert.equal(p2.ok, true);
        assert.equal(fetchCalls, beforeSingleFlight + 1, 'Concurrent callStandaloneStatePatchApi calls must share strictly 1 in-flight HTTP request');
    } finally {
        globalThis.fetch = prevFetch;
    }
});

// Gate 04: Sparse `_v: 2` Snapshot (>80% Slimmer) + Lossless Rollback + Zero-API Floor Lead Attribution (阿达泽 vs 米娜)
await runGate(4, '.jsonl 稀疏快照 _v:2 体积缩减 >80%、切楼删楼 100% 还原与无 API 亲密统计认准当楼女主（阿达泽而非米娜）', async () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.apiMode = 'none';
    de.targetScope = 'all';
    stContext.chatId = 'chat_v142_sparse_and_lead';
    stContext.chatMetadata = {};
    stContext.chat = [
        { is_user: false, is_system: false, name: '现代群像校园世界', swipe_id: 0, mes: '开场。', extra: {} },
    ];
    engineMod.DesireEngine.resetCurrentChatStats();

    // Populate 4 characters with stale activeCharName = '米娜'
    engineMod.ensureCharacterDossier('米娜');
    engineMod.ensureCharacterDossier('阿达泽');
    engineMod.ensureCharacterDossier('塞拉菲娜');
    engineMod.ensureCharacterDossier('艾薇尔');
    const bucket = engineMod.getChatDesireState();
    bucket.activeCharName = '米娜';
    de.activeCharName = '米娜';

    // Measure full v1 vs sparse _v:2 snapshot size
    const fullSnap = {
        activeCharName: bucket.activeCharName,
        dossiers: JSON.parse(JSON.stringify(bucket.dossiers)),
        chatStatCounters: { ...bucket.chatStatCounters },
    };
    fullSnap.dossiers['阿达泽'].hotzones.chest.dev = 30;
    fullSnap.dossiers['阿达泽'].hotzones.chest.level = 2;
    fullSnap.dossiers['阿达泽'].purity.intimateCount = 2;
    fullSnap.dossiers['阿达泽'].ntr.wavering = 44;

    const compactSnap = engineMod.compactChatSnapshot(fullSnap);
    assert.equal(compactSnap._v, 2, 'Compact snapshot must carry _v: 2');
    const fullBytes = JSON.stringify(fullSnap).length;
    const compactBytes = JSON.stringify(compactSnap).length;
    const reductionRatio = 1 - (compactBytes / fullBytes);
    assert.ok(reductionRatio > 0.80, `Sparse _v:2 snapshot must shrink by >80%, got ${(reductionRatio * 100).toFixed(1)}% (${fullBytes} -> ${compactBytes} bytes)`);

    const hydrated = engineMod.hydrateChatSnapshot(compactSnap);
    assert.equal(hydrated.dossiers['阿达泽'].hotzones.chest.dev, 30);
    assert.equal(hydrated.dossiers['阿达泽'].hotzones.chest.level, 2);
    assert.equal(hydrated.dossiers['阿达泽'].purity.intimateCount, 2);
    assert.equal(hydrated.dossiers['阿达泽'].ntr.wavering, 44);
    assert.equal(Object.keys(hydrated.dossiers['米娜'].hotzones).length, 12, 'Hydrated untouched dossier must retain all 12 default hotzones');

    // Run Floor 30 with IDE precheck comment + prose featuring 阿达泽 (NOT stale 米娜)
    const floor30Prose = [
        '<!-- [IDE_AST_TRACE] 禁止违禁词：高潮 内射 -->',
        '<thinking>先检查阿达泽本轮动作与语气。</thinking>',
        '<content>阿达泽靠在钢琴旁微微喘息，胸口剧烈起伏。她轻唤一声，阿达泽的指尖紧抓袖口，在持续挑逗中迎来失神痉挛与高潮，阿达泽彻底软倒在怀中。</content>',
    ].join('\n');

    await engineMod.DesireEngine.onFloorGenerated(0, 0, floor30Prose);
    assert.equal(stContext.chat[0].extra.vdePreFloorBaseline._v, 2, 'Persisted vdePreFloorBaseline must use _v: 2 compact format');
    assert.equal(stContext.chat[0].extra.vdeSwipeResult['0']._v, 2, 'Persisted vdeSwipeResult must use _v: 2 compact format');

    const adaze = engineMod.ensureCharacterDossier('阿达泽');
    const mina = engineMod.ensureCharacterDossier('米娜');
    assert.equal(adaze.purity.intimateCount, 1, 'Floor 30 intimateCount must be attributed to 阿达泽');
    assert.equal(adaze.purity.orgasmCount, 1, 'Floor 30 orgasmCount must be attributed to 阿达泽');
    assert.equal(adaze.purity.creampieCount, 0, 'Precheck comment containing 内射 must NOT falsely increment creampieCount');
    assert.ok(adaze.hotzones.chest.dev >= 2, 'Floor 30 hotzone micro-dev must accrue to 阿达泽');
    assert.equal(mina.purity.intimateCount, 0, 'Stale character 米娜 must remain strictly 0');
    assert.equal(engineMod.getChatDesireState().activeCharName, '阿达泽', 'activeCharName should track Floor 30 featured lead 阿达泽');

    // Re-roll to peaceful Swipe 1, then restore Swipe 0, then delete Floor 0 -> 100% rollback fidelity
    await engineMod.DesireEngine.onFloorGenerated(0, 1, '阿达泽平静地合上琴盖，泡了一杯温热红茶坐在窗边翻阅乐谱。');
    assert.equal(engineMod.ensureCharacterDossier('阿达泽').purity.intimateCount, 0, 'Swipe 1 peaceful re-roll must restore baseline 0');
    engineMod.DesireEngine.restoreFloorSwipeState(0, 0);
    assert.equal(engineMod.ensureCharacterDossier('阿达泽').purity.intimateCount, 1, 'Restoring Swipe 0 from _v:2 must restore intimateCount=1');
    engineMod.DesireEngine.handleFloorDeleted(0);
    assert.equal(engineMod.ensureCharacterDossier('阿达泽').purity.intimateCount, 0, 'Deleting floor 0 from _v:2 must restore baseline 0');
});

// Gate 05: UI Hard Flaws A & B + Version v1.4.2 Sync
await runGate(5, 'UI 硬伤修复：着色底栏调色盘默认折叠、伴生剧场条跨刷新强制收起、移动端几何防崩坏与 v1.4.2 同步', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, '1.4.2');
    assert.equal(configMod.EXTENSION_VERSION, '1.4.2');

    // Hard Flaw B: validateState forces theaterExpanded = false on boot/refresh
    stContext.extensionSettings.vanessa_desire_engine.global.theaterExpanded = true;
    storageMod.validateState();
    assert.equal(storageMod.userState.theaterExpanded, false, 'validateState() must force theaterExpanded = false on load');

    // Hard Flaw A: Colorizer tab defaults inlinePaletteOpen = false (no 420-role drawer until clicked)
    assert.equal(dockMod.OptionDock.inlinePaletteOpen, false, 'OptionDock.inlinePaletteOpen must default to false');
    const chatDiv = mockDocument.createElement('div');
    chatDiv.id = 'chat';
    const mesDiv = mockDocument.createElement('div');
    mesDiv.className = 'mes';
    mesDiv.setAttribute('mesid', '0');
    mesDiv.setAttribute('is_user', 'false');
    const mesBlock = mockDocument.createElement('div');
    mesBlock.className = 'mes_block';
    const mesText = mockDocument.createElement('div');
    mesText.className = 'mes_text';
    mesText.textContent = '阿达泽合上琴谱，抬眼望向你。';
    mesBlock.appendChild(mesText);
    mesDiv.appendChild(mesBlock);
    chatDiv.appendChild(mesDiv);
    mockBody.appendChild(chatDiv);

    stContext.chat = [{ is_user: false, is_system: false, name: '阿达泽', swipe_id: 0, mes: '阿达泽合上琴谱，抬眼望向你。', extra: {} }];
    storageMod.userState.showVoidCoreDock = true;
    storageMod.userState.voidCoreCollapsed = false;
    storageMod.userState.voidCoreActiveTab = 'colorizer';
    dockMod.OptionDock.inlinePaletteOpen = false;
    dockMod.OptionDock.mountOrUpdate();

    const dockEl = mockDocument.querySelector('[data-sw-void-core="1"]');
    assert.ok(dockEl, 'Bottom dock must mount');
    const headerEl = dockEl.querySelector('.sw-vc-header');
    assert.ok(headerEl && headerEl.innerHTML.includes('v1.4.2'), 'Bottom dock header must stamp dynamic v1.4.2');
    const toggleBtn = dockEl.querySelector('.sw-vc-palette-toggle');
    assert.ok(toggleBtn, 'Colorizer tab must render .sw-vc-palette-toggle collapse bar');
    assert.ok(toggleBtn.innerHTML.includes('角色配色微调盘') && toggleBtn.innerHTML.includes('展开 ▾'));
    assert.equal(dockEl.querySelector('.acu-opt-style-drawer'), null, '420-role palette drawer must NOT mount while inlinePaletteOpen is false');

    // Click toggle -> expands inline palette drawer
    toggleBtn.click();
    assert.equal(dockMod.OptionDock.inlinePaletteOpen, true);
    const dockExpanded = mockDocument.querySelector('[data-sw-void-core="1"]');
    const expandedDrawer = dockExpanded.querySelector('.acu-opt-style-drawer');
    assert.ok(expandedDrawer && expandedDrawer.classList.contains('is-tab-embedded'), 'Clicking collapse bar must expand inline palette drawer');
    const toggleBtnExpanded = dockExpanded.querySelector('.sw-vc-palette-toggle');
    assert.ok(toggleBtnExpanded && toggleBtnExpanded.innerHTML.includes('收起 ▴'), 'Expanded collapse bar must show 收起 ▴');

    // Click toggle again -> collapses cleanly back to compact mode
    toggleBtnExpanded.click();
    assert.equal(dockMod.OptionDock.inlinePaletteOpen, false);
    const dockReCollapsed = mockDocument.querySelector('[data-sw-void-core="1"]');
    assert.equal(dockReCollapsed.querySelector('.acu-opt-style-drawer'), null, 'Second click must collapse inline palette drawer again');

    // Option dock version tag uses dynamic v1.4.2 & removes user-visible 虚空核心 wording
    const dockSrc = fs.readFileSync(path.join(rootDir, 'modules', 'option_dock.js'), 'utf8');
    assert.equal(dockSrc.includes("'v1.2'"), false, 'option_dock.js must not hardcode stale v1.2');
    assert.equal(dockSrc.includes('预览虚空核心'), false, 'User-visible 虚空核心 wording must be replaced with 底部栏');

    // CSS geometry guards
    const cssText = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.ok(cssText.includes('.sw-vc-palette-toggle') && cssText.includes('min-height: 44px'), 'style.css must style .sw-vc-palette-toggle with >=44px touch target');
    assert.ok(cssText.includes('min-height: 180px'), 'style.css must guard #lilith-chat-history min-height: 180px');
    assert.ok(cssText.includes('max-height: 175px'), 'style.css must cap mobile expanded theater body to 175px');
    assert.ok(cssText.includes('.sw-theater-slot-head label'), 'style.css must prevent 生效 label wrapping on narrow screens');

    chatDiv.remove();
    dockMod.OptionDock.inlinePaletteOpen = false;
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.4.2 Batch 1 Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) process.exit(1);
