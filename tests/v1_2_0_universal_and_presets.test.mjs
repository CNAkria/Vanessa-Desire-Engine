// tests/v1_2_0_universal_and_presets.test.mjs — Dedicated v1.2.0 Cross-Platform Universal & Dual-Preset Regression Suite

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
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
        this.selected = false;
        this.options = [];
        this.scrollTop = 0;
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
        if (this.tagName === 'SELECT' && child.tagName === 'OPTION') this.options.push(child);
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
    dispatchEvent(ev) {
        for (const fn of (this.listeners[ev.type] || [])) fn(ev);
    }
    matches(sel) {
        if (sel.startsWith('#')) return this.id === sel.slice(1);
        if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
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
        const walk = (n) => {
            for (const c of n.children || []) {
                if (c.matches(sel)) out.push(c);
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

const promptStore = new Map();
const slashCommandsRun = [];
let stQuietCalls = 0;

const eventListeners = new Map();
const stEventSource = {
    on(evt, fn) {
        if (!evt || typeof fn !== 'function') return;
        if (!eventListeners.has(evt)) eventListeners.set(evt, []);
        eventListeners.get(evt).push(fn);
    },
    off(evt, fn) {
        if (!eventListeners.has(evt)) return;
        eventListeners.set(evt, eventListeners.get(evt).filter(f => f !== fn));
    },
    removeListener(evt, fn) { this.off(evt, fn); },
    async emit(evt, ...args) {
        for (const fn of [...(eventListeners.get(evt) || [])]) {
            await fn(...args);
        }
    },
};

const stContext = {
    name1: '玩家主角',
    name2: '塞拉菲娜',
    chatId: 'chat_alpha_001',
    characterId: 0,
    characters: [
        { name: '塞拉菲娜', avatar: 'sera.png', data: { extensions: { world: '' } } },
    ],
    chat: [
        { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '塞拉菲娜端起茶杯，“今天怎么这么早。”', extra: {} },
    ],
    chatMetadata: {},
    extensionSettings: {
        world_info: { globalSelect: ['玩家自带世界书_A', 'Sigea — 色情指导总库'] },
    },
    worldInfoSettings: {
        world_info_recursive: false,
        world_info_max_recursion_steps: 1,
    },
    worldInfoCache: new Map(),
    worldNames: ['玩家自带世界书_A', 'Sigea — 色情指导总库'],
    extension_prompt_types: { IN_CHAT: 1, AFTER_MAIN: 2 },
    extension_prompt_roles: { SYSTEM: 0 },
    setExtensionPrompt(key, val, pos, depth, scan, role) {
        promptStore.set(key, { val, pos, depth, scan, role });
    },
    async generateQuietPrompt(arg) {
        stQuietCalls++;
        const prompt = typeof arg === 'string' ? arg : (arg?.quietPrompt || '');
        if (prompt.includes('<vde_state_patch>')) {
            return '<vde_state_patch>{"character":"塞拉菲娜","mood":"主连接同步微怔","defenseDelta":-3}</vde_state_patch>';
        }
        if (prompt.includes('<sigea_choices>')) {
            return '<sigea_choices>\n1. 顺势坐在她身旁。\n</sigea_choices>';
        }
        return '酒馆主连接返回内容';
    },
    async executeSlashCommandsWithOptions(cmd) {
        slashCommandsRun.push(cmd);
        return { ok: true };
    },
    saveSettingsDebounced() {},
    saveMetadataDebounced() {},
    saveChatDebounced() {},
    getRequestHeaders() { return { 'X-CSRF-Token': 'mock-token' }; },
    eventSource: stEventSource,
    event_types: {
        WORLDINFO_UPDATED: 'worldinfo_updated',
        CHAT_CHANGED: 'chat_changed',
        GENERATION_ENDED: 'generation_ended',
        GENERATE_BEFORE_COMBINE_PROMPTS: 'generate_before_combine_prompts',
        CHAT_COMPLETION_PROMPT_READY: 'chat_completion_prompt_ready',
    },
};

const jqueryTriggers = [];
globalThis.window = {
    innerWidth: 1280,
    innerHeight: 820,
    __VANESSA_DESIRE_ENGINE_INITIALIZED__: true,
    $(sel) {
        return {
            trigger(ev) { jqueryTriggers.push({ sel, ev }); },
        };
    },
    addEventListener() {},
    removeEventListener() {},
};
globalThis.window.parent = globalThis.window;
globalThis.document = mockDocument;
globalThis.SillyTavern = { getContext: () => stContext };

// Dynamic imports after mock setup
const storageMod = await import('../modules/storage.js');
const personaMod = await import('../modules/persona.js');
const paletteMod = await import('../modules/palette_registry.js');
const registryMod = await import('../modules/desire_data/v10_4_registry.js');
const playMod = await import('../modules/desire_data/play_cards_481_data.js');
const wbBridgeMod = await import('../modules/desire_worldbook_bridge.js');
const engineMod = await import('../modules/desire_engine.js');
const composerMod = await import('../modules/desire_prompt_composer.js');
const workspaceMod = await import('../modules/desire_workspace_ui.js');
const fcMod = await import('../modules/fast_channel.js');
const assistantMod = await import('../modules/assistant_manager.js');
const eventsMod = await import('../modules/events.js');

engineMod.registerOptionPackApplier((packId) => fcMod.applyOptionPresetPack(packId));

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

console.log('=== Vanessa Desire Engine v1.2.0 Universal & Dual-Preset Test Suite ===');

// Gate 01: Layer 1 Desire Engine Presets (V9 Default + Custom Save/Load/Delete)
await runGate(1, '第一层欲望系统预设：V9 默认基准 56 项复位与自定义欲望预设保存/加载/删除', async () => {
    storageMod.validateState();
    const de = engineMod.getDesireState();
    de.enabledSystems.A1_evil_woman = true;
    de.uidStates['9404'] = true;
    de.paradoxSim.enabled = true;
    de.persistentItems = [{ id: 'p1', name: '测试奇物', target: '塞拉菲娜', effect: '持续生效' }];
    de.contrastAxes.ax_01 = 3;

    const saved = engineMod.DesireEngine.saveCustomDesirePreset('夜间高张力模板');
    assert.equal(saved.ok, true);
    assert.ok(saved.preset && saved.preset.id);

    const resetRes = engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    assert.equal(resetRes.ok, true);
    const enabledUids = Object.entries(de.uidStates).filter(([, v]) => Boolean(v)).map(([k]) => Number(k));
    assert.equal(enabledUids.length, 42, 'V9 default preset must enable exact 42 clean BG baseline UIDs (non-BG/red-lock pools & UID 9400 excluded in v1.4.2)');
    assert.equal(de.uidStates['9404'], false, 'Orientation 9404 must be OFF after V9 reset');
    assert.equal(de.uidStates['9405'], false, 'Orientation 9405 must be OFF after V9 reset');
    assert.equal(de.paradoxSim.enabled, false, 'Paradox simulation must be OFF after V9 reset');
    assert.equal(de.persistentItems.length, 0, 'Persistent items must clear after V9 reset');
    assert.equal(Object.values(de.enabledSystems).some(Boolean), false, 'All systems must be OFF after V9 reset');

    const loaded = engineMod.DesireEngine.applyDesirePreset(saved.preset.id, { immediateSync: false });
    assert.equal(loaded.ok, true);
    assert.equal(de.enabledSystems.A1_evil_woman, true, 'Custom desire preset must restore enabledSystems');
    assert.equal(de.uidStates['9404'], true, 'Custom desire preset must restore orientation UID');
    assert.equal(de.paradoxSim.enabled, true, 'Custom desire preset must restore paradoxSim');
    assert.equal(de.persistentItems.length, 1, 'Custom desire preset must restore persistentItems');

    const del = engineMod.DesireEngine.deleteCustomDesirePreset(saved.preset.id);
    assert.equal(del.ok, true);
    assert.equal(engineMod.DesireEngine.getAllDesirePresets().some(p => p.id === saved.preset.id), false);
});

// Gate 02: Layer 2 Full Plugin Profiles (universal_default vs operator_sigea_kunlun + API secret preservation + ST main fallback)
await runGate(2, '第二层插件全体预设：通用标准默认与 Sigea×昆仑全套无损双向切换及密钥保护', async () => {
    storageMod.userState.profileBootstrapped = false;
    storageMod.userState.apiPresets = [];
    storageMod.userState.activePersona = 'meme';
    storageMod.userState.apiConfig = {
        apiType: 'openai',
        baseUrl: '',
        apiKey: '',
        model: '',
        temperature: 0.7,
        maxTokens: 16384,
    };

    // Fresh install bootstrap -> universal_default (v1.3.0: defaults to original Lilith 'toxic', keeps vanessa placeholder, removes reasoningEffort='none' lock)
    const bootRes = storageMod.bootstrapInitialPluginProfile();
    assert.equal(bootRes.profileId, 'universal_default', 'Fresh install must auto-activate universal_default');
    assert.equal(storageMod.userState.activePersona, 'toxic', 'universal_default must set activePersona to original Lilith toxic');
    assert.equal(storageMod.userState.reasoningEffort, 'low', 'universal_default must NOT lock reasoningEffort to none');
    assert.equal(storageMod.userState.fastChannelReasoningEffort, 'low', 'universal_default must NOT lock fastChannelReasoningEffort to none');
    assert.equal(storageMod.userState.enableSigeaBuiltinPack, false, 'universal_default must disable Sigea 423 seed pack');
    assert.equal(storageMod.userState.subApiProtocol, 'standard', 'universal_default must use standard sub-API protocol');
    assert.equal(storageMod.userState.containerCompatMode, 'auto', 'universal_default must use auto container sniffing');

    // Fill user API secrets AFTER fresh bootstrap to test secret preservation across profile switching
    storageMod.userState.apiConfig = {
        apiType: 'openai',
        baseUrl: 'https://user-secret.example/v1',
        apiKey: 'sk-keep-me-intact',
        model: 'gpt-4o-mini',
        temperature: 0.7,
        maxTokens: 16384,
    };
    storageMod.userState.fastChannelApiConfig = {
        apiType: 'openai',
        baseUrl: 'https://fc-secret.example/v1',
        apiKey: 'sk-fc-keep-me',
        model: 'deepseek-chat',
        temperature: 0.3,
        maxTokens: 16384,
    };

    // Persona & Palette isolation in universal mode: strictly 6 built-in personas (Vanessa + 5 Lilith), ZERO Sigea 423
    const builtinPersonas = personaMod.getBuiltinPersonas();
    assert.equal(builtinPersonas.length, 6, `Universal mode must expose strictly 6 built-in personas, got ${builtinPersonas.length}`);
    assert.equal(builtinPersonas[0].id, 'vanessa');
    assert.equal(builtinPersonas.some(p => p.id === 'sigea_ashen'), false, 'Sigea seed personas must be excluded in universal mode');
    const palEntries = paletteMod.getAllPaletteEntries();
    assert.equal(palEntries.some(e => e.name === '艾什'), false, 'Sigea palette entries must be excluded in universal mode');

    // Clean standard OpenAI payload (strictly 2 messages: system + user, ZERO Kunlun handshake, ZERO reasoning_effort)
    storageMod.userState.fastChannelReasoningEffort = 'none';
    const stdPayload = fcMod.buildFastChannelPayload({
        apiConfig: storageMod.userState.fastChannelApiConfig,
        origProse: '塞拉菲娜微微颔首，“坐吧。”',
        protagonistName: '玩家主角',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: true,
        wantChoices: true,
    });
    assert.equal(stdPayload.body.messages.length, 2, 'Standard sub-API protocol must emit strictly 2 messages (system + user)');
    assert.equal(stdPayload.body.reasoning_effort, undefined, 'Must NOT emit reasoning_effort when reasoningEffort=none');
    assert.equal(stdPayload.body.messages[0].content.includes('昆仑'), false, 'Standard prompt must NOT contain Kunlun handshake');

    // Zero-config fallback via SillyTavern main connection when useTavernMainConnection=true and apiKey is empty
    const savedApiKey = storageMod.userState.apiConfig.apiKey;
    storageMod.userState.apiConfig.apiKey = '';
    storageMod.userState.useTavernMainConnection = true;
    const beforeQuiet = stQuietCalls;
    const quietOut = await assistantMod.assistantManager.executeApiRequest('系统', '测试消息', { forceNoStream: true });
    assert.equal(stQuietCalls, beforeQuiet + 1, 'useTavernMainConnection must fall back to ctx.generateQuietPrompt');
    assert.ok(String(quietOut).includes('酒馆主连接'));
    storageMod.userState.apiConfig.apiKey = savedApiKey;
    storageMod.userState.useTavernMainConnection = false;

    // Switch to operator_sigea_kunlun -> Sigea 423 + Kunlun handshake restored while API secrets stay 100% intact
    const opRes = storageMod.applyPluginProfile('operator_sigea_kunlun', { preserveApiSecrets: true, applyDesireReset: false });
    assert.equal(opRes.ok, true);
    assert.equal(storageMod.userState.enableSigeaBuiltinPack, true);
    assert.equal(storageMod.userState.containerCompatMode, 'kunlun_content_hidden');
    assert.equal(storageMod.userState.subApiProtocol, 'kunlun_handshake');
    assert.equal(storageMod.userState.apiConfig.apiKey, 'sk-keep-me-intact', 'Switching profile MUST preserve user apiConfig.apiKey');
    assert.equal(storageMod.userState.fastChannelApiConfig.apiKey, 'sk-fc-keep-me', 'Switching profile MUST preserve fastChannelApiConfig.apiKey');
    const opPayload = fcMod.buildFastChannelPayload({
        apiConfig: storageMod.userState.fastChannelApiConfig,
        origProse: '塞拉菲娜微微颔首。',
        protagonistName: '玩家主角',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: true,
        wantChoices: true,
    });
    assert.ok(opPayload.body.messages.length >= 4, 'operator_sigea_kunlun must activate Kunlun calibration handshake');

    // Save, export & import custom plugin profile
    const savedProf = storageMod.saveCustomPluginProfile('测试自定义全体预设');
    assert.equal(savedProf.ok, true);
    const jsonStr = storageMod.exportPluginProfileJson(savedProf.profile.id);
    assert.ok(jsonStr.includes('vanessa_desire_plugin_profile_v1'));
    const imported = storageMod.importPluginProfileJson(jsonStr);
    assert.equal(imported.ok, true);
    storageMod.deleteCustomPluginProfile(savedProf.profile.id);
    storageMod.deleteCustomPluginProfile(imported.profile.id);

    // Return to universal_default for downstream gates
    storageMod.applyPluginProfile('universal_default', { preserveApiSecrets: true, applyDesireReset: true });
});

// Gate 03: Cross-Host Builtin Worldbook Hot-Upgrade (14,209 -> 15,677), Dual-Host Mount & Host Recursion Inspector
await runGate(3, '跨宿主内置世界书热升级 (14,209→15,677)、双路径无损全局挂载与宿主递归体检校准', async () => {
    const gzBytes = fs.readFileSync(path.join(rootDir, 'assets', 'vanessa_builtin_worldbook_v1_1.json.gz'));

    // Build mock old 14,209-entry host book with user custom disable state on UID 100 and collided old suite UID 12850
    const oldEntries = {};
    for (let i = 0; i < 14209; i++) {
        oldEntries[String(i)] = { uid: i, comment: `old_${i}`, disable: i !== 100 };
    }
    oldEntries['100'] = { uid: 100, comment: '用户自定义保留开', disable: false };
    oldEntries['12850'] = { uid: 12850, comment: '旧错位套件', disable: false };
    let hostBook = { entries: oldEntries };

    // Add mock #world_info DOM select with existing user worldbooks
    const wiSelect = mockDocument.createElement('select');
    wiSelect.id = 'world_info';
    for (const nm of ['玩家自带世界书_A', 'Sigea — 色情指导总库', wbBridgeMod.BUILTIN_WORLDBOOK_NAME]) {
        const opt = mockDocument.createElement('option');
        opt.value = nm;
        opt.textContent = nm;
        opt.selected = nm !== wbBridgeMod.BUILTIN_WORLDBOOK_NAME;
        wiSelect.appendChild(opt);
    }
    mockBody.appendChild(wiSelect);

    // Mock Luker worldInfoEntry 2-arg toggle API alongside standard ST extensionSettings
    let lukerGlobalSelection = ['玩家自带世界书_A', 'Sigea — 色情指导总库'];
    stContext.chatWorldInfo = { globalSelection: lukerGlobalSelection };
    stContext.worldInfoEntry = {
        async setGlobalSelection(bookName, selected) {
            const idx = lukerGlobalSelection.indexOf(bookName);
            if (selected && idx < 0) {
                lukerGlobalSelection.push(bookName);
                return true;
            }
            if (!selected && idx >= 0) {
                lukerGlobalSelection.splice(idx, 1);
                return true;
            }
            return false;
        },
    };

    const prevFetch = globalThis.fetch;
    let seenGzUrl = '';
    let seenGzCache = '';
    globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u.includes('vanessa_builtin_worldbook_v1_1.json.gz')) {
            seenGzUrl = u;
            seenGzCache = init?.cache || '';
            return new Response(gzBytes, { status: 200 });
        }
        if (u === '/api/worldinfo/get') {
            const { name } = JSON.parse(init?.body || '{}');
            if (name === wbBridgeMod.BUILTIN_WORLDBOOK_NAME) return { ok: true, json: async () => hostBook };
            return { ok: false, status: 404 };
        }
        if (u === '/api/worldinfo/edit') {
            const { data } = JSON.parse(init?.body || '{}');
            hostBook = data;
            return { ok: true, json: async () => ({ ok: true }) };
        }
        return { ok: false, status: 404 };
    };

    try {
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        const prov = await wbBridgeMod.ensureBuiltinWorldbookProvisioned({ force: true });
        assert.equal(prov.ok, true);
        assert.ok(seenGzUrl.includes('?v=1.4.0'), `Builtin gz URL must carry cache-busting ?v=1.4.0, got ${seenGzUrl}`);
        assert.equal(seenGzCache, 'no-store', 'Builtin gz fetch must specify cache: no-store');
        assert.equal(prov.upgraded, true, 'Old 14,209-entry book MUST trigger automatic hot-upgrade');
        assert.equal(Object.keys(hostBook.entries).length, 15677, 'Upgraded host book MUST contain exact 15,677 entries');
        assert.equal(hostBook.entries['100'].disable, false, 'Hot-upgrade MUST preserve user custom disable state inside 0..12799');
        assert.ok(hostBook.entries['14003'], 'Hot-upgrade MUST include re-indexed 14000+ suite entries');

        // Dual-host global mount: preserves 玩家自带世界书_A, removes duplicate V10 book, adds builtin book
        const mountRes = await wbBridgeMod.syncBuiltinWorldbookGlobalActivation(true);
        assert.equal(mountRes, true);
        assert.ok(lukerGlobalSelection.includes('玩家自带世界书_A'), 'Luker global mount must preserve unrelated user worldbooks');
        assert.ok(lukerGlobalSelection.includes(wbBridgeMod.BUILTIN_WORLDBOOK_NAME), 'Luker global mount must enable builtin worldbook');
        assert.equal(lukerGlobalSelection.includes('Sigea — 色情指导总库'), false, 'Global mount must unselect duplicate V10 book');
        assert.ok(stContext.extensionSettings.world_info.globalSelect.includes('玩家自带世界书_A'), 'Standard ST globalSelect must preserve user worldbooks');
        assert.ok(stContext.extensionSettings.world_info.globalSelect.includes(wbBridgeMod.BUILTIN_WORLDBOOK_NAME), 'Standard ST globalSelect must include builtin book');
        assert.ok(jqueryTriggers.some(t => t.sel === '#world_info' && t.ev === 'change'), 'Standard ST mount must trigger #world_info change');

        // Host WorldInfo recursive inspector & calibrator
        const reportBefore = wbBridgeMod.inspectHostWorldInfoEngine();
        assert.equal(reportBefore.needsCalibration, true, 'Inspector must detect disabled recursion / low max steps');
        const calRes = wbBridgeMod.calibrateHostWorldInfoEngine();
        assert.equal(calRes.ok, true);
        assert.equal(stContext.worldInfoSettings.world_info_recursive, true);
        assert.ok(stContext.worldInfoSettings.world_info_max_recursion_steps >= 4);
        const reportAfter = wbBridgeMod.inspectHostWorldInfoEngine();
        assert.equal(reportAfter.needsCalibration, false);
    } finally {
        globalThis.fetch = prevFetch;
        delete stContext.worldInfoEntry;
        delete stContext.chatWorldInfo;
        wiSelect.remove();
    }
});

// Gate 04: Smart linkedGateUids Auto-Open & Safe Auto-Restore
await runGate(4, '框架×知识智能联动闸门：自动代开、安全回收与手动开启零误关保护', () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });

    // Case A: #4948 turned OFF by user -> enabling B7_xiuse_society auto-opens #4948; closing B7 restores #4948 OFF
    engineMod.DesireEngine.toggleUid(4948, false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4948), false);
    const onB7 = engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', true, { redLockConfirmed: true, immediateSync: false });
    assert.equal(onB7.ok, true);
    assert.equal(engineMod.DesireEngine.isUidEnabled(4948), true, 'Opening B7_xiuse_society must auto-open linked gate #4948');
    assert.ok((de.autoOpenedGatesBySuite.B7_xiuse_society || []).includes(4948));

    engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4948), false, 'Closing B7_xiuse_society must restore auto-opened gate #4948 OFF');

    // Case B: User manually opens #4948 FIRST (with red-lock confirmation) -> enabling then disabling B7 MUST NOT close user-owned #4948
    engineMod.DesireEngine.toggleUid(4948, true, { redLockConfirmed: true, immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4948), true);
    engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', true, { redLockConfirmed: true, immediateSync: false });
    assert.equal((de.autoOpenedGatesBySuite.B7_xiuse_society || []).includes(4948), false, 'Must NOT record pre-opened gate as auto-opened');
    engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4948), true, 'Closing B7 MUST leave manually opened gate #4948 ON');

    // Case B2: #4951 starts OFF in V9 baseline -> B9_extreme_mod_238 auto-opens & auto-restores cleanly
    assert.equal(engineMod.DesireEngine.isUidEnabled(4951), false);
    engineMod.DesireEngine.toggleSystemSuite('B9_extreme_mod_238', true, { redLockConfirmed: true, immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4951), true);
    engineMod.DesireEngine.toggleSystemSuite('B9_extreme_mod_238', false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4951), false);

    // Case C: Shared gate #4903 between C3_foot_physics_v26 and C4_sock_scent_v76 stays ON while one remains active
    engineMod.DesireEngine.toggleUid(4903, false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4903), false);
    engineMod.DesireEngine.toggleSystemSuite('C3_foot_physics_v26', true, { immediateSync: false });
    engineMod.DesireEngine.toggleSystemSuite('C4_sock_scent_v76', true, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4903), true);
    engineMod.DesireEngine.toggleSystemSuite('C3_foot_physics_v26', false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4903), true, 'Shared gate #4903 must remain ON while C4_sock_scent_v76 is still enabled');
    engineMod.DesireEngine.toggleSystemSuite('C4_sock_scent_v76', false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(4903), false, 'Shared gate #4903 restores OFF once last dependent suite closes');
});

// Gate 05: Flirt 6.4.3 Direct Backend Resolution & @D2 Injection
await runGate(5, '情话 6.4.3 FLIRT_643_TOKEN_UID_MAP 后端直推解析与 @D2 无递归直接生效', async () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    engineMod.DesireEngine.toggleSystemSuite('C2_flirt_643_router', true, { immediateSync: false });

    const uids = engineMod.DesireEngine.resolveFlirt643ActiveUids();
    assert.ok(uids.length >= 2, `Expected >=2 resolved Flirt 6.4.3 UIDs, got ${uids.length}`);

    const mockEntries = {};
    for (const u of uids) {
        mockEntries[String(u)] = { uid: u, comment: `情话细则_${u}`, content: `直推细则正文_${u}：用低沉贴耳节奏拉近心理距离。`, disable: false };
    }
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
        if (url === '/api/worldinfo/get') return { ok: true, json: async () => ({ entries: mockEntries }) };
        return { ok: false, status: 404 };
    };
    try {
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        wbBridgeMod.setDetectedBookForTest(wbBridgeMod.BUILTIN_WORLDBOOK_NAME, true);
        const resolved = await engineMod.DesireEngine.refreshActiveFlirt643Content();
        assert.equal(resolved.ok, true);
        assert.ok(resolved.text.includes('直推细则正文_'), 'refreshActiveFlirt643Content must resolve actual worldbook entry text');
        const d2 = composerMod.composeStyleLayerD2();
        assert.ok(d2.includes('情话 6.4.3 直推生效细则'), 'D2 must inject resolved Flirt 6.4.3 rules directly');
        assert.ok(d2.includes('直推细则正文_'), 'D2 must contain resolved entry content without relying on host recursion');
    } finally {
        globalThis.fetch = prevFetch;
    }
});

// Gate 06: Evil Woman Linked Option Pack Auto-Sync & Stealth Cuckold Anti-Spoiler Dual-View Isolation
await runGate(6, '恶女自动联动四色选项包与隐奸系统苦主选项 <details> 防穿帮双视图隔离', () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.autoSyncSystemOptionPack = true;

    engineMod.DesireEngine.toggleSystemSuite('A1_evil_woman', true, { immediateSync: false });
    const ewSlots = fcMod.getOptionSlots();
    assert.ok(ewSlots.some(s => String(s.label).includes('堕落') || String(s.label).includes('白给')), 'Enabling A1_evil_woman must auto-switch optionSlots to vde_evil_woman_4color');

    engineMod.DesireEngine.toggleSystemSuite('A1_evil_woman', false, { immediateSync: false });
    engineMod.DesireEngine.toggleSystemSuite('A2_stealth_cuckold', true, { immediateSync: false });
    de.apiMode = 'fast_channel';

    const secretFloor = '塞拉菲娜微笑着递来热茶，“今晚有点累，早些休息吧。”\n<details><summary>幕后轨迹</summary>她其实刚和健身教练在更衣室约好了午夜密会。</details>';
    stContext.chat = [
        { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '前文普通对话。\n<details>前文隐藏密会记录</details>', extra: {} },
        { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: secretFloor, extra: {} },
    ];
    const behindScenes = fcMod.extractBehindScenesDetailsText(secretFloor);
    assert.ok(behindScenes.includes('健身教练'), 'extractBehindScenesDetailsText must isolate current floor <details>');

    const fcPayload = fcMod.buildFastChannelPayload({
        apiConfig: storageMod.userState.fastChannelApiConfig,
        origProse: '塞拉菲娜微笑着递来热茶，“今晚有点累，早些休息吧。”',
        recentFloors: [{ speaker: '塞拉菲娜', text: fcMod.stripDetailsBlocks(stContext.chat[0].mes) }],
        protagonistName: '玩家主角',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: true,
        wantChoices: true,
        behindScenesForPatchOnly: behindScenes,
    });
    const sysMsg = fcPayload.body.messages[0].content;
    const usrMsg = fcPayload.body.messages[1].content;
    assert.ok(sysMsg.includes('苦主限知感官过滤'), 'FastChannel system prompt must enforce anti-spoiler lock for Task 1 choices');
    assert.equal(usrMsg.includes('前文隐藏密会记录'), false, 'Recent floors fed to choices must strip <details>');
    assert.ok(usrMsg.includes('<behind_the_scenes_for_state_patch_only>'), 'User payload must isolate current <details> exclusively for Task 3 state patch');
    assert.ok(usrMsg.includes('健身教练'), 'Isolated state-patch block must retain current floor behind-the-scenes details');
    const targetFloorMatch = usrMsg.match(/<target_floor>[\s\S]*?<\/target_floor>/);
    assert.ok(targetFloorMatch && !targetFloorMatch[0].includes('健身教练'), '<target_floor> MUST NOT contain <details> behind-the-scenes secret');

    // UI anti-spoiler cover check in Status tab
    de.uiState.engineTab = 'status';
    de.uiState.expandedCards = { card_a2: true };
    de.uiState.stealthBehindRevealed = false;
    const statusHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.ok(statusHtml.includes('vde-spoiler-mask') && statusHtml.includes('偷看幕后'), 'A2 status card must default-cover behind-the-scenes log behind frosted blur');
});

// Gate 07: Per-Floor mesId + swipeId Snapshot Rollback & Global Achievements vs Per-Chat Stats Isolation
await runGate(7, '当楼重刷 / Swipe / 删楼快照精准回滚与全局成就墙 vs 单存档统计表物理隔离', async () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.apiMode = 'none';
    stContext.chatId = 'chat_iso_A';
    stContext.chatMetadata = {};
    stContext.chat = [
        { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '开场白。', extra: {} },
    ];
    engineMod.DesireEngine.resetCurrentChatStats();
    engineMod.ensureCharacterDossier('塞拉菲娜');

    // Unlock a global achievement
    engineMod.DesireEngine.toggleAchievement('ach_test_global_01', true);
    assert.ok(Boolean(de.unlockedAchievements['ach_test_global_01']), 'Global achievement must be unlocked');

    // Swipe 0 on floor 0 adds +1 sexCount, +1 creampieCount, +15 hotzone dev
    await engineMod.DesireEngine.onFloorGenerated(0, 0, '塞拉菲娜呼吸急促，在剧烈喘息与高潮痉挛中被炽热内射彻底灌满深处。');
    engineMod.DesireEngine.applyStatePatch(0, 0, { character: '塞拉菲娜', hotzoneDelta: { chest: 15 } });
    const statsS0 = engineMod.DesireEngine.getChatStatCounters();
    const chestS0 = engineMod.ensureCharacterDossier('塞拉菲娜').hotzones.chest.dev;
    assert.equal(statsS0.sexCount, 1);
    assert.equal(statsS0.creampieCount, 1);
    assert.equal(chestS0, 15);

    // Re-roll same floor 0 to Swipe 1 (peaceful text) -> MUST restore baseline (0) first, NEVER stack to 2
    await engineMod.DesireEngine.onFloorGenerated(0, 1, '她只是静静望向窗外飘落的细雨与街灯，神情平静而温和地泡了杯红茶。');
    assert.equal(engineMod.DesireEngine.getChatStatCounters().sexCount, 0, 'Re-rolling floor 0 to peaceful swipe 1 must NOT keep swipe 0 sexCount');
    assert.equal(engineMod.ensureCharacterDossier('塞拉菲娜').hotzones.chest.dev, 0, 'Re-rolling floor 0 must restore pre-floor hotzone baseline');

    // Swipe back to Swipe 0 -> restores exact Swipe 0 snapshot
    engineMod.DesireEngine.restoreFloorSwipeState(0, 0);
    assert.equal(engineMod.DesireEngine.getChatStatCounters().sexCount, 1, 'Swiping back to swipe 0 must restore exact snapshot');
    assert.equal(engineMod.ensureCharacterDossier('塞拉菲娜').hotzones.chest.dev, 15);

    // Delete floor 0 -> rolls back to pre-floor baseline
    engineMod.DesireEngine.handleFloorDeleted(0);
    assert.equal(engineMod.DesireEngine.getChatStatCounters().sexCount, 0, 'Deleting floor 0 must roll back stats to pre-floor baseline');

    // Re-apply on chat_iso_A then switch to chat_iso_B -> chat stats & dossier isolated, global achievement preserved
    await engineMod.DesireEngine.onFloorGenerated(0, 0, '她低声喘息着迎来高潮迭起与炽热内射，整个人瘫软在怀中。');
    assert.equal(engineMod.DesireEngine.getChatStatCounters().sexCount, 1);
    stContext.chatId = 'chat_iso_B';
    engineMod.DesireEngine.onChatChanged();
    assert.equal(engineMod.DesireEngine.getChatStatCounters().sexCount, 0, 'New chat_iso_B must start with clean 0 chat stats');
    assert.ok(Boolean(de.unlockedAchievements['ach_test_global_01']), 'Global achievements MUST persist across different chats');
});

// Gate 08: Cross-Gender Anatomy Templates (female / male / futa) & Generic/Emoji World Card Name Filter + Real Speaker Focus
await runGate(8, '跨性别躯体模板切换 (女性/男性/双性)、男性自动隐藏受孕卡与纯 Emoji 群像世界卡名过滤/女主聚焦', () => {
    assert.equal(engineMod.isGenericWorldCardName('西幻学园模拟器'), true, 'World simulator card name must be detected as generic');
    assert.equal(engineMod.isGenericWorldCardName('现代都市后宫RPG'), true);
    assert.equal(engineMod.isGenericWorldCardName('[A1221_4]🧛😼🐲🐺⛈️'), true, 'Pure emoji ensemble card name must be detected as generic');
    assert.equal(engineMod.isGenericWorldCardName('[v2.1] (测试) 🌙✨🔥'), true, 'Bracket-only + emoji card name must be detected as generic');
    assert.equal(engineMod.isGenericWorldCardName('塞拉菲娜'), false, 'Individual character name must NOT be filtered');

    // Pure emoji ensemble card: dirty dossier keys auto-purged & auto-focuses highest-frequency real character from FastChannel spans
    const prevName2 = stContext.name2;
    const prevChars = stContext.characters;
    const prevChat = stContext.chat;
    const prevChatId = stContext.chatId;
    try {
        const emojiCard = '[A1221_4]🧛😼🐲🐺⛈️';
        stContext.chatId = 'chat_emoji_ensemble';
        stContext.name2 = emojiCard;
        stContext.characters = [{ name: emojiCard, avatar: 'world.png', data: { extensions: { world: '' } } }];
        stContext.chat = [
            {
                name: emojiCard,
                is_user: false,
                is_system: false,
                swipe_id: 0,
                mes: '大厅烛火微晃，贝亚特丽斯停下脚步望向你。',
                extra: {
                    sigeaWorld: {
                        fastChannel: {
                            '0': {
                                spans: [
                                    { role: '玩家主角', text: '你先说。' },
                                    { role: '旁白', text: '厅内安静片刻。' },
                                    { role: '贝亚特丽斯', text: '“你来得正好。”' },
                                    { role: '艾琳娜', text: '“我先退下了。”' },
                                    { role: '贝亚特丽斯', text: '“把门带上吧。”' },
                                ],
                            },
                        },
                    },
                },
            },
        ];
        const bucket = engineMod.getChatDesireState();
        bucket.activeCharName = emojiCard;
        bucket.dossiers[emojiCard] = { name: emojiCard };
        const detectedFromSpans = engineMod.getActiveCharacterName();
        assert.equal(detectedFromSpans, '贝亚特丽斯', 'Emoji world card must auto-focus highest-frequency non-protagonist role from spans');
        const beaDossier = engineMod.ensureCharacterDossier();
        assert.equal(beaDossier.name, '贝亚特丽斯');
        assert.equal(Object.prototype.hasOwnProperty.call(bucket.dossiers, emojiCard), false, 'Dirty emoji card key must be purged from dossiers');

        // Fallback: [[角色名:: speaker tag extraction when spans absent
        stContext.chatId = 'chat_emoji_bracket_tag';
        stContext.chat = [
            {
                name: emojiCard,
                is_user: false,
                is_system: false,
                swipe_id: 0,
                mes: '[[克洛伊::“别站那么远，过来坐。”]]\n[[克洛伊::“茶快凉了。”]]',
                extra: {},
            },
        ];
        assert.equal(engineMod.getActiveCharacterName(), '克洛伊', 'Must fall back to [[角色名:: tag extraction when spans absent');
    } finally {
        stContext.name2 = prevName2;
        stContext.characters = prevChars;
        stContext.chat = prevChat;
        stContext.chatId = prevChatId;
    }

    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.enabledSystems.A5_fertility_cycle = true;
    de.focusedCharacter = '莱昂';
    engineMod.DesireEngine.setActiveCharacter('莱昂');
    engineMod.ensureCharacterDossier('莱昂');

    // Switch 莱昂 to male anatomy -> 12 male labels & hides A5 pregnancy card in both UI and @D2 prompt
    engineMod.DesireEngine.setCharacterAnatomyType('莱昂', 'male');
    assert.equal(engineMod.doesCharacterSupportPregnancy('莱昂'), false);
    const maleTpl = engineMod.getAnatomyTemplate('male');
    assert.equal(maleTpl.zones.length, 12);
    assert.ok(maleTpl.zones.some(z => z.label.includes('喉结') || z.label.includes('龟头') || z.label.includes('前列腺')));

    de.uiState.engineTab = 'status';
    const maleStatusHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.equal(maleStatusHtml.includes('A5 生理周期与受孕检定卡'), false, 'Male anatomy MUST hide A5 pregnancy card in Status UI');
    const maleD2 = composerMod.composeStyleLayerD2();
    assert.equal(maleD2.includes('生理周期背景状态'), false, 'Male anatomy MUST NOT inject A5 cycle prompt in @D2');

    // Switch to futa -> restores pregnancy support & A5 card
    engineMod.DesireEngine.setCharacterAnatomyType('莱昂', 'futa');
    assert.equal(engineMod.doesCharacterSupportPregnancy('莱昂'), true);
    const futaStatusHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.ok(futaStatusHtml.includes('A5 生理周期与受孕检定卡'), 'Futa anatomy must support and render A5 pregnancy card');
    const futaD2 = composerMod.composeStyleLayerD2();
    assert.ok(futaD2.includes('生理周期背景状态'), 'Futa anatomy must restore A5 cycle prompt in @D2');
});

// Gate 09: Paradox Simulation (2 Modes + Branch + Dismiss) & Cross-Turn Persistent Darkweb Items (Cap 4) & Anchor Mode
await runGate(9, '梵妮莎悖论模拟双模式/分叉/散场回退、跨轮持续奇物槽(上限4)与后置锚点模式', async () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });

    // Enable Paradox Simulation + common_sense_override + B1_sex_currency
    engineMod.DesireEngine.setParadoxSim({ enabled: true, mode: 'common_sense_override' });
    engineMod.DesireEngine.toggleSystemSuite('B1_sex_currency', true, { immediateSync: false });
    const d0A = composerMod.composeGuardLayerD0();
    assert.ok(d0A.includes('<vanessa_paradox_simulation mode="common_sense_override">'), 'D0 must inject common_sense_override paradox block');
    assert.ok(d0A.includes('严禁在正文中召唤任何场外神明'), 'Paradox block must lock meta-entity off-screen');

    // Switch to lucid_anomaly_cage
    engineMod.DesireEngine.setParadoxSim({ mode: 'lucid_anomaly_cage' });
    const d0B = composerMod.composeGuardLayerD0();
    assert.ok(d0B.includes('<vanessa_paradox_simulation mode="lucid_anomaly_cage">'), 'D0 must switch to lucid_anomaly_cage mode');

    // Branch creation calls ST slash command
    const br = await engineMod.DesireEngine.startParadoxSimulationBranch();
    assert.equal(br.ok, true);
    assert.ok(slashCommandsRun.includes('/branch-create'), 'startParadoxSimulationBranch must invoke /branch-create');

    // Dismiss simulation -> turns off simulation suites & injects one-shot dismiss notice that burns on clearMicroQueue
    const dis = engineMod.DesireEngine.dismissParadoxSimulation();
    assert.equal(dis.ok, true);
    assert.equal(de.enabledSystems.B1_sex_currency, false, 'dismissParadoxSimulation must turn off simulation suites');
    assert.equal(de.paradoxSim.enabled, false);
    const d0Dismiss = composerMod.composeGuardLayerD0();
    assert.ok(d0Dismiss.includes('<vanessa_paradox_dismiss>'), 'D0 must inject one-shot paradox dismiss order');
    engineMod.DesireEngine.clearMicroQueue();
    assert.equal(composerMod.composeGuardLayerD0().includes('<vanessa_paradox_dismiss>'), false, 'Dismiss notice must burn after 1 turn');

    // Cross-turn persistent Darkweb items (strict cap 4) survive clearMicroQueue until unequipped
    for (let i = 1; i <= 4; i++) {
        const eq = engineMod.DesireEngine.equipPersistentItem({ id: `dw_${i}`, name: `奇物_${i}`, target: '塞拉菲娜', effect: `规则_${i}` });
        assert.equal(eq.ok, true);
    }
    const overCap = engineMod.DesireEngine.equipPersistentItem({ id: 'dw_5', name: '奇物_5', target: '塞拉菲娜', effect: '规则_5' });
    assert.equal(overCap.ok, false, '5th persistent item must be rejected when 4 slots are full');
    assert.equal(overCap.full, true);
    assert.equal(de.persistentItems.length, 4, 'Persistent Darkweb items must strictly cap at 4');
    engineMod.DesireEngine.clearMicroQueue();
    const d2Persist = composerMod.composeStyleLayerD2();
    assert.ok(d2Persist.includes('跨轮持续生效奇物与符咒') && d2Persist.includes('奇物_4'), 'Persistent items must remain injected in @D2 across turns');
    engineMod.DesireEngine.unequipPersistentItem('dw_4');
    assert.equal(de.persistentItems.some(x => x.id === 'dw_4'), false);

    // Target scope focused & post_history anchor mode
    engineMod.DesireEngine.setTargetScope('focused');
    de.focusedCharacter = '塞拉菲娜';
    engineMod.DesireEngine.toggleSystemSuite('A1_evil_woman', true, { immediateSync: false });
    const d2Focus = composerMod.composeStyleLayerD2();
    assert.ok(d2Focus.includes('<vde_canonical_state>') && d2Focus.includes('作用范围单点锁') && d2Focus.includes('塞拉菲娜'), 'D2 must emit canonical state & focused target lock');

    engineMod.DesireEngine.setPromptAnchorMode('post_history');
    composerMod.syncDesirePrompts();
    const d0Slot = promptStore.get(composerMod.VDE_PROMPT_KEY_GUARD_D0);
    assert.ok(d0Slot, 'D0 prompt slot must be registered');
    assert.equal(d0Slot.pos, stContext.extension_prompt_types.IN_CHAT, 'D0 must stay in IN_CHAT so assistant prefills are never broken');
    const postHistEvt = {
        chat: [
            { role: 'system', content: '基础系统设定' },
            { role: 'user', content: '塞拉菲娜端起茶杯，“今天怎么这么早。”' },
            { role: 'assistant', content: '<content>' },
        ],
    };
    const postHistRes = composerMod.applyPostHistoryAuthorityOnPromptReady(postHistEvt);
    assert.equal(postHistRes.injected, true, 'post_history anchor mode must inject <vde_active_authority> via CHAT_COMPLETION_PROMPT_READY');
    assert.equal(postHistEvt.chat.at(-1).role, 'assistant', 'Trailing assistant prefill must remain strictly at the end');
    engineMod.DesireEngine.setPromptAnchorMode('chat_tail');
});

// Gate 10: Darkweb vs Quick Decoupling, 23 Couple Roleplays Anti-OOC Wrap, Junk Marker Filter, 2-Only Orientation Mutex
await runGate(10, '暗网与快捷彻底物理分离、23种情侣扮演防OOC包装、4条垃圾残片过滤与性向双按钮互斥', () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });

    // Control tab: strictly 2 orientation buttons ([男性向] & [女性向]), ZERO 3rd balance button, ZERO stageGate
    de.uiState.engineTab = 'control';
    de.uiState.engineLeft.control = 'tone';
    const ctrlHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.ok(ctrlHtml.includes('data-vde-act="toggle-uid" data-uid="9404"'), 'Control must render 男性向 button');
    assert.ok(ctrlHtml.includes('data-vde-act="toggle-uid" data-uid="9405"'), 'Control must render 女性向 button');
    assert.equal(ctrlHtml.includes('自然平衡'), false, 'Control must remove 3rd 自然平衡 orientation button');
    assert.equal(ctrlHtml.includes('四阶场景门控'), false, 'Control must remove 四阶场景门控');
    assert.equal(ctrlHtml.includes('set-stage-gate'), false, 'Control must NOT render stage-gate buttons');

    // Orientation mutex: 9404 ON -> 9405 OFF -> clicking 9404 again -> both OFF
    engineMod.DesireEngine.toggleUid(9404, true, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(9404), true);
    engineMod.DesireEngine.toggleUid(9405, true, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(9405), true);
    assert.equal(engineMod.DesireEngine.isUidEnabled(9404), false, '9404 and 9405 must be mutually exclusive');
    engineMod.DesireEngine.toggleUid(9405, false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isUidEnabled(9404), false);
    assert.equal(engineMod.DesireEngine.isUidEnabled(9405), false);

    // Quick tab must NOT contain X15 darkweb items; Darkweb tab contains persistent slots + forge + X15
    de.uiState.engineTab = 'quick';
    de.uiState.quickSection = 'reply';
    de.uiState.quickCat = 'toys';
    const quickActionsHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.equal(quickActionsHtml.includes('x15-use'), false, 'Quick tab must NOT render X15 darkweb items');
    assert.ok(quickActionsHtml.includes('玩具道具 (20类)') && quickActionsHtml.includes('vde-toy-grid'), 'Quick tab must render 20-class real-world toy drawer');

    de.uiState.quickSection = 'cards';
    de.uiState.playSubMode = 'roleplay';
    const quickPlayHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.equal(quickPlayHtml.includes('---体位起---'), false, 'Junk marker ---体位起--- must be filtered out');
    assert.equal(quickPlayHtml.includes('---体位止---'), false, 'Junk marker ---体位止--- must be filtered out');
    assert.equal(quickPlayHtml.includes('物品使用ON--尾'), false, 'Junk marker 物品使用ON--尾 must be filtered out');
    assert.ok(quickPlayHtml.includes('情侣情趣角色扮演（23 种 Play）'), 'Must cleanly separate exact 23 couple roleplays');

    // Couple roleplay anti-OOC wrapper check
    const firstPlay = playMod.PLAY_CARDS_481.find(p => /Play|扮演/i.test(p.title));
    assert.ok(firstPlay);
    engineMod.DesireEngine.queuePlayCard(firstPlay, { coupleRoleplay: true });
    const d0Play = composerMod.composeGuardLayerD0();
    assert.ok(d0Play.includes('在不改变双方原有真实身份与性格记忆的前提下'), 'Couple roleplay must inject anti-OOC wrapper');

    de.uiState.engineTab = 'darkweb';
    const dwHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.ok(dwHtml.includes('已激活持续奇物 / 符咒槽（跨轮持续生效）'), 'Darkweb tab must render persistent slots without @D2 jargon');
    assert.ok(dwHtml.includes('暗网奇物目录') && !dwHtml.includes('X15 商城'), 'Darkweb tab must use player-friendly 暗网奇物目录 label');
    assert.ok(dwHtml.includes('随身奇物背包'), 'Darkweb tab must render shared backpack');
    assert.ok(dwHtml.includes('自定义奇物 / 符咒造物台'), 'Darkweb tab must render custom darkweb forge');
    assert.ok(dwHtml.includes('x15-inject') && dwHtml.includes('x15-equip'), 'Darkweb tab must render both single-turn & persistent buttons');
});

// Gate 11: v1.2.1 Post-History Authority, Prefill Protection, Zero-Injection V9 Baseline, Auto-Recursion & Telemetry
await runGate(11, 'v1.2.1 后置权威覆盖与 Prefill 保护、V9 零额外注入、启动自动递归校准与遥测快照', async () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    engineMod.DesireEngine.setPromptAnchorMode('chat_tail');
    stContext.chat = [
        { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '塞拉菲娜微微侧过头，指尖轻敲桌面。', extra: {} },
    ];

    // 11a. WorldInfo telemetry records even when C2_flirt_643_router is OFF
    engineMod.DesireEngine.onWorldInfoActivated([
        { uid: 4901, comment: 'L1_总路由', world: wbBridgeMod.BUILTIN_WORLDBOOK_NAME, constant: true, position: 4, depth: 2, key: ['路由'] },
        { uid: 9575, comment: '隐奸双轨主规则', world: wbBridgeMod.BUILTIN_WORLDBOOK_NAME, constant: false, position: 4, depth: 0, key: ['隐奸'] },
    ]);
    assert.equal(engineMod.DesireEngine.lastActivatedWorldInfo.length, 2, 'Telemetry must record activated WorldInfo entries even when C2 is OFF');
    assert.deepEqual(engineMod.DesireEngine.lastActivatedWorldInfo.map(x => x.uid), [4901, 9575]);

    // 11b. Pure v9_default baseline MUST inject 0 extra messages even when preset has post-history rules & prefill
    const v9Event = {
        dryRun: false,
        chat: [
            { role: 'system', content: '预设主系统提示词' },
            { role: 'user', content: '我推开书房的门。' },
            { role: 'assistant', content: '塞拉菲娜微微侧过头，指尖轻敲桌面。' },
            { role: 'system', content: '后置默认文风：清淡克制，日常防发情。' },
            { role: 'assistant', content: '<content>' },
        ],
    };
    const v9BeforeLen = v9Event.chat.length;
    const v9Res = composerMod.applyPostHistoryAuthorityOnPromptReady(v9Event);
    assert.equal(v9Res.injected, false, 'Pure v9_default baseline must inject 0 authority messages');
    assert.equal(v9Event.chat.length, v9BeforeLen, 'Pure v9_default baseline must leave eventData.chat length untouched');
    assert.ok(engineMod.DesireEngine.lastPromptTelemetry && engineMod.DesireEngine.lastPromptTelemetry.authorityInjected === false);
    assert.deepEqual(engineMod.DesireEngine.lastPromptTelemetry.activatedUids, [4901, 9575]);

    // 11c. Enable explicit prose + orientation 9404 + A2_stealth_cuckold + B5_worldviews_802c sub-worldview (15267)
    const firstProseUid = registryMod.PROSE_STYLES[0].uid;
    engineMod.DesireEngine.toggleUid(firstProseUid, true, { immediateSync: false });
    engineMod.DesireEngine.toggleUid(9404, true, { immediateSync: false });
    engineMod.DesireEngine.toggleSystemSuite('A2_stealth_cuckold', true, { immediateSync: false });
    engineMod.DesireEngine.toggleUid(15267, true, { immediateSync: false });

    // Verify B5 sub-worldview alone triggers hasAnyActiveSimulationSuite -> Paradox Simulation block in D0
    const d0WithSubWv = composerMod.composeGuardLayerD0();
    assert.ok(d0WithSubWv.includes('<vanessa_paradox_simulation'), 'Enabling individual B5 sub-worldview UID 15267 must activate Paradox Simulation wrapper');

    // Preset WITH post-history system block + trailing assistant prefill -> inserts strictly AFTER post-history system & BEFORE assistant prefill
    const postEvent = {
        dryRun: false,
        chat: [
            { role: 'system', content: '预设主系统提示词' },
            { role: 'user', content: '我推开书房的门。' },
            { role: 'assistant', content: '塞拉菲娜微微侧过头，指尖轻敲桌面。' },
            { role: 'system', content: '<vde_guard_d0>\n常规护栏\n</vde_guard_d0>' },
            { role: 'system', content: '后置默认文风：清淡克制，日常防发情阈值。' },
            { role: 'assistant', content: '<content>' },
        ],
    };
    const postRes = composerMod.applyPostHistoryAuthorityOnPromptReady(postEvent);
    assert.equal(postRes.injected, true, 'Explicit overrides + post-history rules must inject <vde_active_authority>');
    assert.equal(postEvent.chat.at(-1).role, 'assistant', 'Trailing assistant prefill MUST stay strictly last');
    assert.equal(postEvent.chat.at(-1).content, '<content>');
    const authIdx = postEvent.chat.findIndex(m => String(m.content).includes('<vde_active_authority>'));
    const postRuleIdx = postEvent.chat.findIndex(m => String(m.content).includes('日常防发情阈值'));
    assert.ok(authIdx > postRuleIdx && authIdx === postEvent.chat.length - 2, 'Authority block must sit strictly after post-history rules and right before assistant prefill');
    assert.ok(postEvent.chat[authIdx].content.includes('隐奸苦主双轨铁律（9575 最高权威）'), 'A2 authority reinforcement must include 9575 dual-track rule');
    assert.ok(postEvent.chat[authIdx].content.includes('后置权威覆盖声明'), 'Authority block must declare override precedence');

    // Idempotency: invoking hook twice does not duplicate <vde_active_authority>
    const lenAfterFirst = postEvent.chat.length;
    composerMod.applyPostHistoryAuthorityOnPromptReady(postEvent);
    assert.equal(postEvent.chat.length, lenAfterFirst, 'Repeated prompt-ready calls must be strictly idempotent');

    // 11d. Plain Default preset (NO post-history system block after chatHistory) in chat_tail mode -> must NOT duplicate-inject
    const defaultEvent = {
        dryRun: false,
        chat: [
            { role: 'system', content: '基础角色设定' },
            { role: 'user', content: '我推开书房的门。' },
            { role: 'assistant', content: '塞拉菲娜微微侧过头，指尖轻敲桌面。' },
            { role: 'system', content: '<vde_guard_d0>\n常规护栏\n</vde_guard_d0>' },
        ],
    };
    const defRes = composerMod.applyPostHistoryAuthorityOnPromptReady(defaultEvent);
    assert.equal(defRes.injected, false, 'Plain Default message list without post-history blocks must NOT duplicate-inject in chat_tail mode');

    // 11e. DesireEngine.init() automatically calibrates disabled host world_info_recursive to true & max_recursion_steps >= 4
    stContext.worldInfoSettings = {
        world_info_recursive: false,
        world_info_max_recursion_steps: 1,
    };
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    try {
        await engineMod.DesireEngine.init();
        assert.equal(stContext.worldInfoSettings.world_info_recursive, true, 'DesireEngine.init() must auto-enable host world_info_recursive');
        assert.ok(stContext.worldInfoSettings.world_info_max_recursion_steps >= 4, 'DesireEngine.init() must auto-calibrate max_recursion_steps >= 4');
    } finally {
        globalThis.fetch = prevFetch;
    }
});

// Gate 12: v1.2.2 Deep Backend & Built-in 15,677-Entry Worldbook Full Closure Gate (13 Invariants)
await runGate(12, 'v1.2.2 后端与世界书 13 项深水区回归门禁 (缓存保留/0ms写回/动态预算/短输入/断流护队/C2递归/防双计次/世界书校准)', async () => {
    const de = engineMod.getDesireState();
    const gzPath = path.join(rootDir, 'assets', 'vanessa_builtin_worldbook_v1_1.json.gz');
    const rawBook = JSON.parse(zlib.gunzipSync(fs.readFileSync(gzPath)).toString('utf8'));
    const entries = rawBook.entries;

    // 12.1 Built-in .json.gz & v10_4_registry.js compiled invariants
    assert.equal(registryMod.V10_4_META.schemaVersion, '1.2.2-vanessa-universal-builtin');
    const constWithDelay = Object.values(entries).filter(e => e && e.constant === true && e.delayUntilRecursion);
    assert.equal(constWithDelay.length, 0, 'Zero constant entries may retain truthy delayUntilRecursion');
    assert.equal(entries['4958'].delayUntilRecursion, false, 'UID 4958 must clear delayUntilRecursion');
    assert.equal(entries['4959'].delayUntilRecursion, false, 'UID 4959 must clear delayUntilRecursion');
    assert.equal(Boolean(entries['4958'].extensions?.delay_until_recursion), false);
    assert.equal(Boolean(entries['4959'].extensions?.delay_until_recursion), false);
    assert.ok(String(entries['6318'].content || '').includes('以此检验角色何时'), 'UID 6318 wording must be purified');
    assert.equal(String(entries['6318'].content || '').includes('以此测试角色何时'), false);

    // Suite calibrations: C1, C2, A3, A7, B5_foot_orifice, B6_beastmen_society, B8, B7, B6_bnwo_world
    assert.equal(registryMod.SYSTEM_SUITES_14.C1_v211_director_347.coreUids.includes(14920), true, 'C1 coreUids must include 14920');
    assert.equal(registryMod.SYSTEM_SUITES_14.C1_v211_director_347.coreUids.includes(15266), false, 'C1 coreUids must exclude 15266');
    assert.equal(registryMod.SYSTEM_SUITES_14.C2_flirt_643_router.coreUids.length, 706, 'C2 coreUids must include all 706 bracket-token entries');
    assert.deepEqual(registryMod.SYSTEM_SUITES_14.A7_peach_luck_dice.coreUids, [9438], 'A7 coreUids must be strictly [9438]');
    assert.equal(registryMod.SYSTEM_SUITES_14.B5_foot_orifice.coreUids.includes(4110), true, 'B5_foot_orifice coreUids must include 4110');
    assert.equal(registryMod.SYSTEM_SUITES_14.B6_beastmen_society.coreUids.includes(15343), false, 'B6_beastmen_society coreUids must exclude 15343');
    assert.equal((entries['15343'].key || []).includes('妈'), false, 'UID 15343 keys must exclude generic word 妈');
    assert.equal((entries['15343'].key || []).includes('妈妈'), false, 'UID 15343 keys must exclude generic word 妈妈');
    assert.equal(entries['15871'].constant, true, 'BNWO zero-key substantial sub-module 15871 must be constant: true');
    assert.equal(entries['15871'].disable, true, 'BNWO sub-module 15871 must stay disable: true by default');
    assert.equal(registryMod.SYSTEM_SUITES_14.B6_bnwo_world.coreUids.includes(15843), false, 'BNWO divider 15843 must not enter coreUids');
    assert.equal((entries['15994'].key || []).includes('混混'), false, 'UID 15994 must remove generic trigger 混混');
    assert.equal((entries['15994'].key || []).includes('流氓'), false, 'UID 15994 must remove generic trigger 流氓');
    assert.equal(registryMod.SYSTEM_SUITES_14.B8_horny_ghost_1130.coreUids.includes(15377), false, 'B8 coreUids must exclude 2nd-person 15377');
    assert.equal(registryMod.SYSTEM_SUITES_14.B7_xiuse_society.coreUids.includes(15361), false, 'B7 coreUids must exclude optional prose 15361');
    assert.ok(Array.isArray(registryMod.SYSTEM_SUITES_14.B8_horny_ghost_1130.mutexPairs) && registryMod.SYSTEM_SUITES_14.B8_horny_ghost_1130.mutexPairs.length >= 1);
    assert.ok(Array.isArray(registryMod.SYSTEM_SUITES_14.B7_xiuse_society.mutexPairs) && registryMod.SYSTEM_SUITES_14.B7_xiuse_society.mutexPairs.length >= 2);

    // 12.2 A3_ntr_progression inevitable variant switch -> [9578, 9579, 9580, 9581]
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    engineMod.DesireEngine.toggleSystemSuite('A3_ntr_progression', true, { immediateSync: false });
    engineMod.DesireEngine.switchNtrVariant('inevitable', { immediateSync: false });
    for (const u of [9578, 9579, 9580, 9581]) {
        assert.equal(engineMod.DesireEngine.isUidEnabled(u), true, `A3 inevitable variant must enable UID ${u}`);
    }
    assert.equal(engineMod.DesireEngine.isUidEnabled(9576), false, 'A3 inevitable must disable reversible UID 9576');
    assert.equal(engineMod.DesireEngine.isUidEnabled(9577), false, 'A3 inevitable must disable reversible UID 9577');

    // 12.3 CHAT_CHANGED preserves builtin bookCache + forPrompt:true NEVER leaks 4th-wall placeholder
    const clonedBook = JSON.parse(JSON.stringify(rawBook));
    const hostClonedBook = JSON.parse(JSON.stringify(rawBook));
    stContext.worldInfoCache = new Map([[wbBridgeMod.BUILTIN_WORLDBOOK_NAME, hostClonedBook]]);
    let diskEditCalls = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u === '/api/worldinfo/get') {
            const { name } = JSON.parse(init?.body || '{}');
            if (name === wbBridgeMod.BUILTIN_WORLDBOOK_NAME) return { ok: true, json: async () => clonedBook };
            return { ok: false, status: 404 };
        }
        if (u === '/api/worldinfo/edit') {
            diskEditCalls++;
            return { ok: true, json: async () => ({ ok: true }) };
        }
        if (u.includes('vanessa_builtin_worldbook_v1_1.json.gz')) {
            return new Response(fs.readFileSync(gzPath), { status: 200 });
        }
        return { ok: false, status: 404 };
    };

    try {
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        wbBridgeMod.setDetectedBookForTest(wbBridgeMod.BUILTIN_WORLDBOOK_NAME, true);
        await wbBridgeMod.fetchDesireWorldbook(wbBridgeMod.BUILTIN_WORLDBOOK_NAME, { forceRefresh: true });
        assert.equal(wbBridgeMod.hasCachedDesireWorldbook(wbBridgeMod.BUILTIN_WORLDBOOK_NAME), true);

        // CHAT_CHANGED calls clearDesireWorldbookCache() (default resetBinding=false) -> MUST preserve builtin bookCache
        wbBridgeMod.clearDesireWorldbookCache();
        assert.equal(wbBridgeMod.hasCachedDesireWorldbook(wbBridgeMod.BUILTIN_WORLDBOOK_NAME), true, 'CHAT_CHANGED cache clear must retain builtin bookCache');

        // 4th-wall offline placeholder must NEVER leak when forPrompt === true
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        stContext.worldInfoCache = new Map();
        const promptSafeSummary = wbBridgeMod.resolveEntriesSummaryByUidsSync([999999, 14003], { maxChars: 1200, forPrompt: true });
        assert.equal(promptSafeSummary.includes('该词条已集成于内置主世界书'), false, 'forPrompt:true must NEVER output 4th-wall placeholder text');

        // Re-load live bookCache & host worldInfoCache -> test 0ms synchronous .disable update + flushPendingWorldbookWrites
        stContext.worldInfoCache = new Map([[wbBridgeMod.BUILTIN_WORLDBOOK_NAME, hostClonedBook]]);
        wbBridgeMod.setDetectedBookForTest(wbBridgeMod.BUILTIN_WORLDBOOK_NAME, true);
        await wbBridgeMod.fetchDesireWorldbook(wbBridgeMod.BUILTIN_WORLDBOOK_NAME, { forceRefresh: true });
        clonedBook.entries['15268'].disable = true;
        hostClonedBook.entries['15268'].disable = true;
        const debouncedPromise = wbBridgeMod.batchSetUidsEnabled({ '15268': true }, { immediate: false });
        // 0ms BEFORE timer fires: both caches must ALREADY have disable === false
        assert.equal(clonedBook.entries['15268'].disable, false, 'batchSetUidsEnabled must update bookCache .disable synchronously at 0ms');
        assert.equal(hostClonedBook.entries['15268'].disable, false, 'batchSetUidsEnabled must update ctx.worldInfoCache .disable synchronously at 0ms');
        const beforeFlushCalls = diskEditCalls;
        await wbBridgeMod.flushPendingWorldbookWrites();
        await debouncedPromise;
        assert.ok(diskEditCalls > beforeFlushCalls, 'flushPendingWorldbookWrites must persist 0ms-flipped entries to disk');

        // 12.4 Dynamic budget expansion: 4 alternate worldviews (15268, 15269, 15271, 15272) complete without truncation
        engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
        for (const u of [15268, 15269, 15271, 15272]) {
            engineMod.DesireEngine.toggleUid(u, true, { immediateSync: false });
        }
        const auth4 = composerMod.composeActiveAuthorityPrompt();
        assert.ok(auth4.includes('新时代女德') && auth4.includes('</女德>'), 'Authority block must include full 15268');
        assert.ok(auth4.includes('母异兽') && auth4.includes('</母异兽>'), 'Authority block must include full 15269');
        assert.ok(auth4.includes('超高校级的帅气') && auth4.includes('</帅气>'), 'Authority block must include full 15271');
        assert.ok(auth4.includes('受精世界观') && auth4.includes('确保未来仍能怀上其正式丈夫的孩子'), '4th worldview 15272 must remain completely intact without truncation');

        // 12.5 Paradox lucid_anomaly_cage wording & conflict alerts (lucid + 15268 AND >=3 worldviews)
        engineMod.DesireEngine.setParadoxSim({ enabled: true, mode: 'lucid_anomaly_cage' });
        const d0Lucid = composerMod.composeGuardLayerD0();
        assert.ok(d0Lucid.includes('100% 即刻客观生效、不得被弱化或推迟'), 'lucid_anomaly_cage D0 must clarify immediate objective enactment');
        const conflicts = engineMod.DesireEngine.detectActiveConflicts();
        assert.ok(conflicts.some(c => c.text.includes('清醒规则囚笼态') && c.text.includes('无缝常识覆写态')), 'detectActiveConflicts must warn on lucid_anomaly_cage + 15268');
        assert.ok(conflicts.some(c => c.text.includes('独立架空世界观') && c.text.includes('自动扩容')), 'detectActiveConflicts must warn when >=3 worldviews active');

        // 12.6 Short user input "继续" + prior floor with stripped <!-- [IDE_AST_TRACE] + only 9404 enabled
        engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
        engineMod.DesireEngine.setPromptAnchorMode('chat_tail');
        engineMod.DesireEngine.toggleUid(9404, true, { immediateSync: false });
        stContext.chat = [
            { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '<!-- [IDE_AST_TRACE] raw header -->她端起红茶轻轻吹散热气。', extra: {} },
            { name: '玩家主角', is_user: true, is_system: false, swipe_id: 0, mes: '继续', extra: {} },
        ];
        const shortInputEvt = {
            dryRun: false,
            chat: [
                { role: 'system', content: '预设顶层系统设定' },
                { role: 'assistant', content: '她端起红茶轻轻吹散热气。' },
                { role: 'user', content: '<user_input>继续</user_input>' },
                { role: 'system', content: '后置默认文风：清淡克制防越界。' },
                { role: 'assistant', content: '<content>' },
            ],
        };
        const shortRes = composerMod.applyPostHistoryAuthorityOnPromptReady(shortInputEvt);
        assert.equal(shortRes.injected, true, 'Short user input "继续" with only 9404 enabled must still inject <vde_active_authority>');
        assert.equal(shortInputEvt.chat.at(-1).content, '<content>', 'Trailing prefill must remain untouched at tail');

        // 12.7 C2 updateFlirt643State real-time refresh + setExtensionPrompt scan === true
        engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
        engineMod.DesireEngine.toggleSystemSuite('C2_flirt_643_router', true, { immediateSync: false });
        await engineMod.DesireEngine.updateFlirt643State({ style: '坏撩' });
        assert.equal(de.flirt643State.style, '坏撩');
        assert.ok(de._activeFlirt643ResolvedText.includes('坏撩'), 'updateFlirt643State must refresh _activeFlirt643ResolvedText immediately for 坏撩');
        composerMod.syncDesirePrompts();
        const d2Slot = promptStore.get(composerMod.VDE_PROMPT_KEY_STYLE_D2);
        assert.equal(d2Slot?.scan, true, 'VDE_PROMPT_KEY_STYLE_D2 setExtensionPrompt must pass scan === true when C2 is active');

        // 12.8 GENERATION_ENDED guard: empty message or <!-- [IDE_AST_TRACE] residue must NOT clear microQueue
        eventsMod.EventManager.init(null);
        engineMod.DesireEngine.setMicroField('flow', 'push_nsfw');
        engineMod.DesireEngine.setMicroField('ejacSite', 'belly');
        stContext.chat = [
            { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '', extra: {} },
        ];
        await stEventSource.emit(stContext.event_types.GENERATION_ENDED);
        assert.equal(de.microQueue.flow, 'push_nsfw', 'Empty floor on GENERATION_ENDED must NOT burn microQueue');
        assert.equal(de.microQueue.ejacSite, 'belly');

        stContext.chat[0].mes = '<!-- [IDE_AST_TRACE] upstream 503 stream aborted before prose body -->';
        await stEventSource.emit(stContext.event_types.GENERATION_ENDED);
        assert.equal(de.microQueue.flow, 'push_nsfw', '<!-- [IDE_AST_TRACE] error floor on GENERATION_ENDED must NOT burn microQueue');
        eventsMod.EventManager.destroy();

        // 12.9 0-API purity/hotzone sync + applyStatePatch same-floor anti-double-count (NO +2 stacking)
        engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
        de.apiMode = 'none';
        stContext.chatId = 'chat_v122_dedupe';
        stContext.chatMetadata = {};
        stContext.chat = [
            { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '开场白。', extra: {} },
        ];
        engineMod.DesireEngine.resetCurrentChatStats();
        engineMod.ensureCharacterDossier('塞拉菲娜');
        await engineMod.DesireEngine.onFloorGenerated(0, 0, '塞拉菲娜胸口剧烈起伏，呼吸急促地在喘息与高潮痉挛中被炽热内射灌满最深处。');
        const dAfterLocal = engineMod.ensureCharacterDossier('塞拉菲娜');
        assert.equal(dAfterLocal.purity.intimateCount, 1, '0-API local scan must increment dossier.purity.intimateCount');
        assert.equal(dAfterLocal.purity.creampieCount, 1, '0-API local scan must increment dossier.purity.creampieCount');
        assert.equal(dAfterLocal.purity.orgasmCount, 1, '0-API local scan must increment dossier.purity.orgasmCount');
        assert.ok(dAfterLocal.hotzones.chest.dev >= 2, '0-API local scan must bump mentioned hotzone dev');

        // Calling applyStatePatch on the exact same floor+swipe MUST NOT double-count to 2
        engineMod.DesireEngine.applyStatePatch(0, 0, {
            character: '塞拉菲娜',
            hadSex: true,
            creampie: true,
            orgasm: true,
            mood: '余韵未歇',
        });
        assert.equal(engineMod.DesireEngine.getChatStatCounters().sexCount, 1, 'Same-floor applyStatePatch must NOT double-count sexCount to 2');
        assert.equal(engineMod.DesireEngine.getChatStatCounters().creampieCount, 1, 'Same-floor applyStatePatch must NOT double-count creampieCount to 2');
        assert.equal(dAfterLocal.purity.intimateCount, 1, 'Same-floor applyStatePatch must NOT double-count dossier.purity.intimateCount to 2');
        assert.equal(dAfterLocal.purity.creampieCount, 1, 'Same-floor applyStatePatch must NOT double-count dossier.purity.creampieCount to 2');
        assert.equal(stContext.chat[0].extra.vdeLastPatchSwipe, 0, 'applyStatePatch must mark vdeLastPatchSwipe for FastChannel dedupe');

        // 12.10 FastChannel VDE-only piggyback when both colorizer & choices are OFF + standalone main-connection fallback
        const prevFcMode = storageMod.userState.fastChannelApiMode;
        storageMod.userState.enableProseColorizer = false;
        storageMod.userState.enableActionChoices = false;
        storageMod.userState.useTavernMainConnection = true;
        storageMod.userState.fastChannelApiMode = 'dedicated';
        storageMod.userState.fastChannelApiConfig = { apiType: 'openai', baseUrl: '', apiKey: '', model: '', temperature: 0.25 };
        de.apiMode = 'fast_channel';
        de.enabledSystems.A3_ntr_progression = true;
        stContext.chat = [
            { name: '塞拉菲娜', is_user: false, is_system: false, swipe_id: 0, mes: '塞拉菲娜收起手机轻笑一声，眼神微微闪躲着避开了你的视线。', extra: {} },
        ];
        fcMod.FastChannel.clearCompletedFloors();
        const beforeFcQuiet = stQuietCalls;
        const fcRes = await fcMod.FastChannel.runForFloor(0, { mode: 'both', force: false });
        assert.ok(fcRes && stQuietCalls === beforeFcQuiet + 1, 'FastChannel must still run when colorizer & choices are OFF if VDE fast_channel piggyback is enabled');
        assert.equal(stContext.chat[0].extra.vdeLastPatchSwipe, 0, 'VDE-only FastChannel run must apply state patch & stamp vdeLastPatchSwipe');

        const standaloneMain = await engineMod.DesireEngine.callStandaloneStatePatchApi('她垂眸轻叹，指尖攥紧了裙摆。');
        assert.equal(standaloneMain.ok, true, 'callStandaloneStatePatchApi must support useTavernMainConnection fallback');
        assert.equal(standaloneMain.viaMainConnection, true);

        // Restore universal flags
        storageMod.userState.fastChannelApiMode = prevFcMode;
        storageMod.userState.enableProseColorizer = true;
        storageMod.userState.enableActionChoices = true;
        storageMod.userState.useTavernMainConnection = false;

        // 12.11 Hot-upgrade 1.2.1 -> 1.2.2 aligns enabled suites' coreUids & disables demoted UIDs
        clonedBook.extensions = { vde_builtin_version: '1.2.1' };
        de.enabledSystems.C1_v211_director_347 = true;
        de.uidStates['14920'] = false;
        de.uidStates['15266'] = true;
        de.uidStates['15343'] = true;
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        const hotRes = await wbBridgeMod.ensureBuiltinWorldbookProvisioned({ force: false });
        assert.equal(hotRes.ok, true);
        assert.equal(hotRes.upgraded, true, '1.2.1 -> 1.2.2 version bump must trigger hot-upgrade with upgraded: true');
        assert.equal(de.uidStates['14920'], true, 'Hot-upgrade must align active C1 core UID 14920 to enabled');
        assert.equal(de.uidStates['15266'], false, 'Hot-upgrade must disable newly demoted UID 15266');
        assert.equal(de.uidStates['15343'], false, 'Hot-upgrade must disable newly demoted UID 15343');
    } finally {
        globalThis.fetch = prevFetch;
        storageMod.userState.enableProseColorizer = true;
        storageMod.userState.enableActionChoices = true;
        storageMod.userState.useTavernMainConnection = false;
    }
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.2.2 Universal & Presets Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) process.exit(1);
