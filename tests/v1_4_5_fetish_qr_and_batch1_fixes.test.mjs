// tests/v1_4_5_fetish_qr_and_batch1_fixes.test.mjs — Comprehensive Acceptance Suite for Vanessa Desire Engine v1.4.5
// Covers:
//   Gate 01: Master toggle placed ABOVE Desire Preset Layer 1 + 100% power-off leak cut + 7-tab & meme-skin isolation CSS
//   Gate 02: Primary tab 性癖 (#page-fetish), 3,074 deterministic non-random fetish engine, benign vs erotic/self-tag hits, per-chat pin isolation
//   Gate 03: Unique QR item.label fix (0 duplicate titles), 29-pack QR (Hypnotism V2, Lewd Crest V2, Weird Props 18, Femlead 108, 634 Scenes, 142-ch 7,908 V7 Vault, conditional BL)
//   Gate 04: Local macro expansion ({{random::...}} + non-BG branch scrubbing), row[15] reqGateUid firewall, tiered latest-user boost (x45 vs x3.5), 9000/30000 authority budget & safe sanitizer
//   Gate 05: Uncapped 11x50 L2 browsing (UID > 20000), 100% Chinese group labels, V1.2 4,628+ dual-slot outfit/accessory search, local_fast zero native mount, Stealth Cuckold 3 anti-spoiler fixes
//   Gate 06: 127.0.0.1:18080 serial proxy queue, -high/-xhigh suffix split, Native thinkingConfig, 403 upstream reason passthrough, top_status_bus v2 cancel, cross-chat write-guard, zero origProseSnapshot bloat, per-chat isolation & lean settings.json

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
        this.scrollTop = 0;
        this.hidden = false;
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
        return child;
    }
    replaceChildren(...nodes) {
        this.childNodes = [];
        for (const n of nodes) if (n && typeof n === 'object') this.appendChild(n);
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
    removeEventListener(ev, fn) {
        if (!this.listeners[ev]) return;
        this.listeners[ev] = this.listeners[ev].filter(f => f !== fn);
    }
    dispatchEvent(ev) {
        const list = this.listeners[ev.type] || [];
        for (const fn of list) fn(ev);
        return true;
    }
    click() {
        this.dispatchEvent({ type: 'click', target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} });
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
        const walk = (n) => {
            for (const c of n.children || []) {
                if (parts.some(p => c.matches(p))) out.push(c);
                walk(c);
            }
        };
        walk(this);
        return out;
    }
}

const mockHead = new MockElement('head');
const mockBody = new MockElement('body');
const mockTextarea = new MockElement('textarea');
mockTextarea.id = 'send_textarea';
mockBody.appendChild(mockTextarea);
const mockDrawerPill = new MockElement('span');
mockDrawerPill.id = 'sw-st-drawer-pill';
mockBody.appendChild(mockDrawerPill);

const mockDocument = {
    head: mockHead,
    body: mockBody,
    documentElement: mockBody,
    hidden: false,
    readyState: 'complete',
    createElement(tag) { return new MockElement(tag); },
    createTextNode(txt) { return { nodeType: 3, nodeValue: String(txt || ''), textContent: String(txt || ''), parentNode: null }; },
    getElementById(id) {
        if (id === 'send_textarea') return mockTextarea;
        if (id === 'sw-st-drawer-pill') return mockDrawerPill;
        return mockBody.querySelector(`#${id}`) || mockHead.querySelector(`#${id}`);
    },
    querySelector(sel) { return mockBody.querySelector(sel) || mockHead.querySelector(sel); },
    querySelectorAll(sel) { return [...mockHead.querySelectorAll(sel), ...mockBody.querySelectorAll(sel)]; },
    addEventListener() {},
    removeEventListener() {},
};

const promptStore = new Map();
const eventHandlers = new Map();
const stEventSource = {
    on(ev, fn) {
        if (!eventHandlers.has(ev)) eventHandlers.set(ev, new Set());
        eventHandlers.get(ev).add(fn);
    },
    off(ev, fn) { eventHandlers.get(ev)?.delete(fn); },
    async emit(ev, ...args) {
        for (const fn of [...(eventHandlers.get(ev) || [])]) await fn(...args);
    },
};

const stContext = {
    chatId: 'v145_chat_main',
    characterId: 0,
    name1: '希恩',
    name2: '艾薇尔',
    characters: [{ name: '艾薇尔', avatar: 'ivere.png', data: { extensions: { world: '' } } }],
    chat: [
        { name: '艾薇尔', is_user: false, is_system: false, swipe_id: 0, mes: '艾薇尔轻轻合上书本，抬眸看着你。', extra: {} },
    ],
    chatMetadata: {},
    extensionSettings: {
        world_info: { globalSelect: [] },
    },
    worldInfoSettings: {
        world_info_recursive: true,
        world_info_max_recursion_steps: 4,
    },
    extension_prompt_types: { IN_CHAT: 1 },
    extension_prompt_roles: { SYSTEM: 0 },
    setExtensionPrompt(key, val, pos, depth, scan) { promptStore.set(key, { val, pos, depth, scan }); },
    saveSettingsDebounced() {},
    saveMetadataDebounced() {},
    saveChatDebounced() {},
    saveChat: async () => {},
    getRequestHeaders() { return { 'X-CSRF-Token': 'mock-csrf' }; },
    eventSource: stEventSource,
    event_types: {
        GENERATION_ENDED: 'generation_ended',
        CHAT_CHANGED: 'chat_changed',
        CHARACTER_MESSAGE_RENDERED: 'character_message_rendered',
        MESSAGE_SWIPED: 'message_swiped',
        MESSAGE_DELETED: 'message_deleted',
        CHAT_COMPLETION_PROMPT_READY: 'chat_completion_prompt_ready',
    },
};

globalThis.window = {
    innerWidth: 394,
    innerHeight: 853,
    __VANESSA_DESIRE_ENGINE_INITIALIZED__: true,
    SillyTavern: { getContext: () => stContext },
    addEventListener() {},
    removeEventListener() {},
};
globalThis.window.parent = globalThis.window;
globalThis.document = mockDocument;
globalThis.SillyTavern = globalThis.window.SillyTavern;

// Default fetch serves local gzipped assets cleanly
const defaultAssetFetch = async (url) => {
    const u = String(url || '');
    if (u.includes('vde_fast_index.json.gz')) {
        return new Response(fs.readFileSync(path.join(rootDir, 'assets', 'vde_fast_index.json.gz')), { status: 200 });
    }
    if (u.includes('vanessa_builtin_worldbook_v1_1.json.gz')) {
        return new Response(fs.readFileSync(path.join(rootDir, 'assets', 'vanessa_builtin_worldbook_v1_1.json.gz')), { status: 200 });
    }
    if (u.includes('vde_fetish_encyclopedia.json.gz')) {
        return new Response(fs.readFileSync(path.join(rootDir, 'assets', 'vde_fetish_encyclopedia.json.gz')), { status: 200 });
    }
    if (u.includes('vde_qr_scenes.json.gz')) {
        return new Response(fs.readFileSync(path.join(rootDir, 'assets', 'vde_qr_scenes.json.gz')), { status: 200 });
    }
    return { ok: false, status: 404, text: async () => 'Not Found' };
};
globalThis.fetch = defaultAssetFetch;

// ==================== Dynamic Module Imports ====================

const configMod = await import('../modules/config.js');
const storageMod = await import('../modules/storage.js');
const qrFullMod = await import('../modules/desire_data/quick_replies_full_data.js');
const proxyMod = await import('../modules/local_proxy_adapter.js');
const busMod = await import('../modules/top_status_bus.js');
const scannerMod = await import('../modules/desire_local_scanner.js');
const fetishMod = await import('../modules/desire_fetish_engine.js');
const wbBridgeMod = await import('../modules/desire_worldbook_bridge.js');
const engineMod = await import('../modules/desire_engine.js');
const composerMod = await import('../modules/desire_prompt_composer.js');
const workspaceMod = await import('../modules/desire_workspace_ui.js');
const uiMod = await import('../modules/ui_manager.js');
const fcMod = await import('../modules/fast_channel.js');
const jailbreakMod = await import('../modules/jailbreak.js');
const eventsMod = await import('../modules/events.js');
const colorizerMod = await import('../modules/prose_colorizer.js');

storageMod.validateState();
await scannerMod.ensureLocalScannerFullyReady();
await fetishMod.ensureFetishEncyclopediaLoaded();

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

console.log('=== Vanessa Desire Engine v1.4.5 (Fetish Engine + 29-Pack QR + Batch 1 & Local Proxy) Acceptance Suite ===');

// ==================== Gate 01 ====================
await runGate(1, '预设上方总开关独立置顶 + 关闭后全链路零漏电 + 7 页签导航与 meme 皮肤隔离契约', async () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.setEngineMasterEnabled(true);
    de.uiState.engineTab = 'control';
    de.uiState.engineLeft.control = 'preset';

    // 1a. Hero master card MUST appear ABOVE preset card, and preset card must have 0 duplicate toggle-master buttons
    const htmlOn = workspaceMod.renderDesireWorkspaceHtml('panel');
    const heroPos = htmlOn.indexOf('vde-master-hero-card');
    const presetPos = htmlOn.indexOf('vde-preset-hero-card');
    assert.ok(heroPos > 0 && presetPos > heroPos, 'Master hero card must render strictly ABOVE preset hero card');
    assert.ok(htmlOn.includes('🦋 启用欲望引擎'), 'Master hero card must render 🦋 启用欲望引擎 title');
    const afterPreset = htmlOn.slice(presetPos);
    const nextCardPos = afterPreset.indexOf('<div class="vde-sec-card">', 20);
    const presetCardSlice = nextCardPos > 0 ? afterPreset.slice(0, nextCardPos) : afterPreset;
    assert.equal(presetCardSlice.includes('data-vde-act="toggle-master"'), false, 'Old duplicate toggle-master row inside preset card MUST be deleted');

    // 1b. Master OFF cuts prompt stack, local worldbook, fetish encyclopedia, FastChannel piggyback & background scan 100%
    de.apiMode = 'fast_channel';
    de.enabledSystems.A3_ntr_progression = true;
    engineMod.DesireEngine.pinFetish({ uid: 60001, title: '现实世界', vol: 'A' });
    engineMod.DesireEngine.setEngineMasterEnabled(false);

    const htmlOff = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.ok(htmlOff.includes('已完全停用：零提示词注入 · 零后台扫描 · 零成就弹窗'), 'OFF state hero subtext must clearly notify full cutoff');

    const syncRes = composerMod.syncDesirePrompts();
    assert.equal(syncRes.d0, '');
    assert.equal(syncRes.d2, '');

    const promptEvt = {
        dryRun: false,
        chat: [
            { role: 'system', content: '基础规则' },
            { role: 'assistant', content: '她在卧室床上娇喘呻吟，穿着黑丝女仆装。' },
            { role: 'user', content: '<user_input>性癖卧室 继续抽插黑丝</user_input>' },
            { role: 'system', content: '</Writing Guide>' },
        ],
    };
    const authRes = composerMod.applyPostHistoryAuthorityOnPromptReady(promptEvt);
    assert.equal(authRes.injected, false);
    assert.equal(authRes.localInjected, false);
    assert.equal(authRes.fetishInjected, false);
    assert.equal(promptEvt.chat.some(m => String(m.content).includes('<vde_')), false, 'Master OFF must inject ZERO <vde_*> blocks');

    assert.equal(engineMod.DesireEngine.shouldPiggybackFastChannel(), false, 'Master OFF must disable FastChannel <vde_state_patch> piggyback');
    const fcPayload = fcMod.buildFastChannelPayload({
        apiConfig: { apiType: 'openai', baseUrl: 'http://127.0.0.1:18080/v1', apiKey: 'k', model: 'm' },
        origProse: '艾薇尔低声应答。',
        protagonistName: '希恩',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: true,
        wantChoices: true,
    });
    assert.equal(fcPayload.body.messages[0].content.includes('<vde_state_patch>'), false, 'Master OFF FastChannel prompt must NOT include <vde_state_patch>');

    const floorRes = await engineMod.DesireEngine.onFloorGenerated(0, 0, '她高潮痉挛内射潮吹。');
    assert.equal(floorRes.skipped, true);
    assert.equal(floorRes.reason, 'master_disabled');

    uiMod.UIManager.syncDrawerSummaryPill();
    assert.equal(mockDrawerPill.classList.contains('is-paused'), true);
    assert.equal(mockDrawerPill.textContent, '已暂停 · v1.4.7');
    assert.equal(fetishMod.FETISH_INDEX_VERSION, '1.4.7');

    // Restore master ON
    engineMod.DesireEngine.setEngineMasterEnabled(true);
    engineMod.DesireEngine.unpinFetish(60001);

    // 1c. Verify 7 primary tabs & CSS visual contracts
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules', 'ui_manager.js'), 'utf8');
    for (const target of ['desire', 'fetish', 'achievements', 'gacha', 'worldbook', 'chat', 'config']) {
        assert.ok(uiSrc.includes(`data-target="${target}"`), `ui_manager.js must include primary tab data-target="${target}"`);
    }
    assert.ok(uiSrc.includes('id="page-fetish"'), 'ui_manager.js must mount #page-fetish container');

    const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.ok(css.includes('.theme-meme #lilith-panel-cn .vde-scope') && css.includes('#lilith-panel-cn.p-meme .vde-scope'), 'style.css must isolate meme skin green from .vde-scope');
    assert.ok(css.includes('body.vde-panel-open #luker-top-status-dock'), 'style.css must lower top status dock when panel is open');
    assert.ok(css.includes('.vde-hz-chip.is-on'), 'style.css must highlight .vde-hz-chip.is-on');
    assert.ok(css.includes('#page-chat:has(.sw-theater-bar.expanded) #lilith-chat-history'), 'style.css must relieve #lilith-chat-history min-height when theater expands');
});

// ==================== Gate 02 ====================
await runGate(2, '一级栏目性癖 (#page-fetish) + 3,074 条 1:1 非随机性癖引擎 + 日常零误触与跨聊天钉选隔离', async () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.setEngineMasterEnabled(true);
    engineMod.DesireEngine.applyFetishPreset('default22');

    // 2a. Verify 3,074 entries, 26 volumes, 2,771 default ON, O/W/X/Z protected default OFF
    const stats = fetishMod.getFetishSummaryStats(de);
    assert.equal(stats.ready, true);
    assert.equal(stats.totalEntries, 3074);
    assert.equal(stats.enabledCount, 2771);
    const vols = fetishMod.getFetishVolumes();
    assert.equal(vols.length, 26);
    for (const code of ['O', 'W', 'X', 'Z']) {
        assert.equal(stats.volumeCounts[code].enabled, 0, `Protected volume ${code} must default to 0 enabled`);
    }

    // 2b. Mount #page-fetish and assert 30/page pagination (no thousand-row DOM dump)
    const fetishEl = new MockElement('div');
    fetishEl.id = 'page-fetish';
    workspaceMod.DesireWorkspace.mountFetishPage(fetishEl);
    assert.ok(fetishEl.innerHTML.includes('3,074'), '#page-fetish must display 3,074 total');
    assert.ok(fetishEl.innerHTML.includes('常规22卷默认开') && fetishEl.innerHTML.includes('全开26卷'), '#page-fetish must show batch preset controls');
    const rowMatches = fetishEl.innerHTML.match(/class="vde-fetish-row(?:\s|")/g) || [];
    assert.equal(rowMatches.length, 30, 'First page of #page-fetish must strictly paginate to 30 rows');

    // 2c. Export to standard ST worldbook JSON
    const exportedFetishWb = await engineMod.DesireEngine.exportCleanedFetishWorldbook();
    assert.ok(exportedFetishWb && Object.keys(exportedFetishWb.entries).length === 3074, 'Exported fetish worldbook must contain all 3,074 entries');

    // 2d. Benign everyday sentence -> 0 false triggers
    const benign = fetishMod.scanFetishEncyclopediaLocal({
        scanCorpus: '她回到卧室说不要紧，泡了杯热茶坐下看书。',
        latestUserText: '她回到卧室说不要紧',
        de,
        pinnedFetishes: [],
        userName: '希恩',
        charName: '艾薇尔',
    });
    assert.equal(benign.ok, true);
    assert.equal(benign.hits.length, 0, `Benign sentence must trigger 0 fetishes, got: ${benign.hits.map(h => h.title).join(', ')}`);

    // 2e. Erotic context -> 100% deterministic non-random hit (0 Math.random calls)
    const origRand = Math.random;
    let randCalled = 0;
    Math.random = () => { randCalled++; return 0.5; };
    let erotic1, erotic2;
    try {
        erotic1 = fetishMod.scanFetishEncyclopediaLocal({
            scanCorpus: '在卧室床上他缓缓抽插她湿润的小穴，她咬唇娇喘。',
            latestUserText: '在卧室床上抽插小穴',
            de,
            pinnedFetishes: [],
            userName: '希恩',
            charName: '艾薇尔',
        });
        erotic2 = fetishMod.scanFetishEncyclopediaLocal({
            scanCorpus: '在卧室床上他缓缓抽插她湿润的小穴，她咬唇娇喘。',
            latestUserText: '在卧室床上抽插小穴',
            de,
            pinnedFetishes: [],
            userName: '希恩',
            charName: '艾薇尔',
        });
    } finally {
        Math.random = origRand;
    }
    assert.equal(randCalled, 0, 'Fetish encyclopedia scan MUST NEVER call Math.random()');
    assert.ok(erotic1.hits.some(h => h.title.includes('卧室')), `Erotic context must hit 卧室 fetish, got ${erotic1.hits.map(h => h.title).join(', ')}`);
    assert.deepEqual(erotic1.hits.map(h => h.uid), erotic2.hits.map(h => h.uid), 'Repeated fetish scans must be 100% identical');
    assert.ok(erotic1.elapsedMs < 35, `Fetish scan must be ultra-fast (<35ms), got ${erotic1.elapsedMs}ms`);

    // 2f. Self-contained tag ("性癖卧室") triggers 100% even without erotic secondary words
    const selfTagRes = fetishMod.scanFetishEncyclopediaLocal({
        scanCorpus: '今天试试性癖卧室。',
        latestUserText: '性癖卧室',
        de,
        pinnedFetishes: [],
    });
    assert.ok(selfTagRes.hits.some(h => h.title.includes('卧室')), 'Self-contained tag 性癖卧室 must trigger deterministically');

    // 2f-2 (v1.4.6 Fix 3): Self-closing tag "发动性癖时间停止" MUST NOT unlock global erotic secondary gate for unrelated "教室"
    const isolatedSelfTag = fetishMod.scanFetishEncyclopediaLocal({
        scanCorpus: '推开门走进教室。',
        latestUserText: '发动性癖时间停止',
        de,
        pinnedFetishes: [],
    });
    assert.equal(isolatedSelfTag.hits.length, 1, `Expected ONLY #61102 时间停止, got: ${isolatedSelfTag.hits.map(h => `${h.uid}:${h.title}`).join(', ')}`);
    assert.equal(isolatedSelfTag.hits[0].uid, 61102);
    assert.equal(isolatedSelfTag.hits[0].title, '时间停止');
    assert.equal(isolatedSelfTag.hits.some(h => h.uid === 60188 || h.title === '教室'), false, 'Must NOT misfire #60188 教室');

    // 2f-3 (v1.4.6 Fix 4): 0 Python dict shells across all 3,074 fetish entries + clean bullet expansion
    const fetishGzRaw = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(rootDir, 'assets', 'vde_fetish_encyclopedia.json.gz'))).toString('utf8'));
    assert.equal(fetishGzRaw.version, '1.4.7');
    assert.equal(fetishGzRaw.totalEntries, 3074);
    assert.equal(fetishGzRaw.defaultOnCount, 2771);
    assert.equal((fetishGzRaw.eroticContextSecondary || []).includes('性癖'), false, "Bare '性癖' must be absent from eroticContextSecondary");
    const dictShellHits = fetishGzRaw.entries.filter(e =>
        e.content.includes("{'") || e.content.includes('": {') || e.content.includes("': {") || /(?:Effect|Dynamic|Application):\s*\{(?!\{)/.test(e.content)
    );
    assert.equal(dictShellHits.length, 0, `Expected 0 Python dict shells across all 3,074 entries, found ${dictShellHits.length}`);
    const e60004 = fetishGzRaw.entries.find(e => e.uid === 60004);
    assert.ok(e60004 && e60004.content.includes('- 生理效果：') && e60004.content.includes('- 心理冲击：'), '#60004 must unpack Python dict into Chinese bullets');

    // 2g. Per-chat pinnedFetishes isolation across chats & integration into applyPostHistoryAuthorityOnPromptReady
    stContext.chatId = 'v145_fetish_chat_A';
    stContext.chatMetadata = {};
    engineMod.DesireEngine.pinFetish({ uid: 60001, title: '现实世界', vol: 'A' });
    assert.equal(engineMod.DesireEngine.getPinnedFetishes().length, 1);

    stContext.chat = [
        { is_user: false, is_system: false, name: '艾薇尔', mes: '在卧室床上她低声娇喘湿润。' },
        { is_user: true, is_system: false, name: '希恩', mes: '继续在卧室抽插小穴' },
    ];
    const evA = {
        dryRun: false,
        chat: [
            { role: 'system', content: '基础规则' },
            { role: 'assistant', content: '在卧室床上她低声娇喘湿润。' },
            { role: 'user', content: '<user_input>继续在卧室抽插小穴</user_input>' },
            { role: 'system', content: '</Writing Guide>' },
        ],
    };
    const outA = composerMod.applyPostHistoryAuthorityOnPromptReady(evA);
    assert.equal(outA.fetishInjected, true);
    assert.ok(outA.localReport.fetishHits.some(h => h.uid === 60001 && h.pinned === true), 'Chat A pinned fetish must appear in localReport.fetishHits');
    assert.ok(evA.chat.some(m => String(m.content).includes('<vde_fetish_encyclopedia>')), 'Chat A prompt must inject <vde_fetish_encyclopedia>');

    // Switch to Chat B -> pinnedFetishes must be 100% isolated (empty)
    stContext.chatId = 'v145_fetish_chat_B';
    stContext.chatMetadata = {};
    assert.equal(engineMod.DesireEngine.getPinnedFetishes().length, 0, 'Switching to Chat B must NOT inherit Chat A pinnedFetishes');

    // Restore chat main
    stContext.chatId = 'v145_chat_main';
    stContext.chatMetadata = {};
});

// ==================== Gate 03 ====================
await runGate(3, '快捷按钮唯一消重 + 29 套 QR 全量接入 (催眠淫纹 V2 / 奇葩秘器 / 女方主动 / 634 幕剧情 / 142 章 7,908 调教 / 条件 BL)', async () => {
    const de = engineMod.getDesireState();
    const qr = qrFullMod.VDE_FULL_QUICK_REPLIES;

    // 3a. Render category views & assert ZERO duplicate button titles (especially climax 54 / foreplay 68 / femlead 151)
    de.uiState.engineTab = 'quick';
    de.uiState.quickSection = 'reply';
    for (const [catId, expectedCount] of [['climax', 54], ['foreplay', 68], ['poses', 86], ['femlead', 151], ['push', 150], ['undress', 53], ['theaters', 32]]) {
        de.uiState.quickCat = catId;
        const html = workspaceMod.renderDesireWorkspaceHtml('panel');
        const titles = [...html.matchAll(/<span class="vde-qr-title">([^<]+)<\/span>/g)].map(m => m[1]);
        assert.equal(titles.length, expectedCount, `Category ${catId} must render ${expectedCount} unique buttons, got ${titles.length}`);
        const uniq = new Set(titles);
        assert.equal(uniq.size, titles.length, `Category ${catId} MUST have 0 duplicate .vde-qr-title labels`);
        assert.equal(titles.includes('射精与余韵'), false, `Category ${catId} must NOT render group name "射精与余韵" as button title`);
    }

    // 3a-2 (v1.4.6 Fix 1): Full QR hygiene audit — 0 STScript residuals, 0 getvar, 0 unclosed {{, 0 banned mobile emojis, 6 Ahui theaters intact, chastity_cage targets fixed
    const qrAuditIssues = [];
    const stScriptRe = /\/(?:setvar|send|trigger|echo|inject|input|buttons)\b/i;
    const bannedEmojis = ['🪄', '🫳', '🪙', '🪞', '🪢', '🪪', '🫗', '🫣', '🫧', '🩲'];
    const walkAudit = (p, node) => {
        if (typeof node === 'string') {
            if (stScriptRe.test(node)) qrAuditIssues.push(`st_cmd:${p}`);
            if (node.toLowerCase().includes('getvar')) qrAuditIssues.push(`getvar:${p}`);
            const openCnt = (node.match(/\{\{/g) || []).length;
            const closeCnt = (node.match(/\}\}/g) || []).length;
            if (openCnt !== closeCnt) qrAuditIssues.push(`unclosed_macro:${p}`);
            for (const em of bannedEmojis) {
                if (node.includes(em)) qrAuditIssues.push(`banned_emoji(${em}):${p}`);
            }
        } else if (Array.isArray(node)) {
            node.forEach((v, idx) => walkAudit(`${p}[${idx}]`, v));
        } else if (node && typeof node === 'object') {
            for (const [k, v] of Object.entries(node)) walkAudit(`${p}.${k}`, v);
        }
    };
    walkAudit('qr', qr);
    assert.equal(qrAuditIssues.length, 0, `QR hygiene audit MUST have 0 issues, got: ${qrAuditIssues.slice(0, 8).join(', ')}`);

    for (const ahuiLbl of ['小剧场·行李箱', '小剧场·NTL', '小剧场·窒息性爱', '小剧场·宠物游戏', '小剧场·虫交', '小剧场·子宫脱出']) {
        const found = qr.categories.theaters.items.find(it => it.label === ahuiLbl);
        assert.ok(found, `Missing restored Ahui 3000-word theater: ${ahuiLbl}`);
        assert.equal(found.prompt.trim().startsWith('|'), false, `Theater ${ahuiLbl} must NOT start with stray |`);
        assert.ok(found.prompt.includes('{{char}}') && found.prompt.includes('{{user}}'), `Theater ${ahuiLbl} must preserve intact {{char}} & {{user}} macros`);
    }

    const chastityGrp = qr.toyGroups.find(g => g.id === 'chastity_cage');
    assert.ok(chastityGrp, 'Expected chastity_cage toyGroup');
    assert.ok(chastityGrp.defaultPrompt.includes('为{{char}}戴上贞操带，封锁阴道入口'), `chastity_cage defaultPrompt must default to BG vaginal lock for {{char}}, got: ${chastityGrp.defaultPrompt}`);
    for (const v of chastityGrp.variants) {
        if (v.label === '锁阴茎' || v.label === '阴茎+尿道') {
            assert.ok(v.prompt.includes('{{user}}'), `Chastity variant ${v.label} must target {{user}}`);
        } else if (['锁阴道', '阴道+直肠', '锁尿道', '锁直肠', '尿道+直肠'].includes(v.label)) {
            assert.ok(v.prompt.includes('{{char}}'), `Chastity variant ${v.label} must target {{char}}`);
        }
    }

    // 3b. Conditional BL category hidden when UID 4947 OFF, shown when ON
    assert.equal(workspaceMod.getVisibleQuickCatRail().some(c => c.id === 'bl'), false, 'BL tab must be hidden when UID 4947 is OFF');
    engineMod.DesireEngine.toggleUid(4947, true, { redLockConfirmed: true, immediateSync: false });
    assert.equal(workspaceMod.getVisibleQuickCatRail().some(c => c.id === 'bl'), true, 'BL tab must appear when UID 4947 is ON');
    engineMod.DesireEngine.toggleUid(4947, false, { immediateSync: false });

    // 3c. Weird Props (3 groups / 18 items)
    assert.equal(qr.weirdPropGroups.length, 3);
    assert.equal(qr.weirdPropGroups.reduce((s, g) => s + g.variants.length, 0), 18);
    de.uiState.quickCat = 'weirdprops';
    const wpHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.ok(wpHtml.includes('奇葩百宝') && wpHtml.includes('催眠硬币') && wpHtml.includes('共感秘器'), 'weirdprops view must render all 3 groups');

    // 3d. Classic Hypnotism V2 (common-sense rules + mutex constrained/doll + doll-off amnesia)
    stContext.chatId = 'v145_hypno_chat';
    stContext.chatMetadata = {};
    engineMod.DesireEngine.resetHypnoState();
    engineMod.DesireEngine.setHypnoTarget('艾薇尔');
    engineMod.DesireEngine.addCommonSenseRule('在希恩面前不穿内衣裤是日常礼貌');
    engineMod.DesireEngine.toggleConstrainedMode(true);
    assert.equal(engineMod.DesireEngine.getChatHypnoState().constrainedMode, true);
    const dollOnRes = engineMod.DesireEngine.toggleDollMode(true);
    assert.equal(dollOnRes.enabled, true);
    assert.equal(engineMod.DesireEngine.getChatHypnoState().constrainedMode, false, 'Enabling dollMode must auto-disable mutex constrainedMode');

    const authHypno = composerMod.composeActiveAuthorityPromptWithMeta();
    assert.ok(authHypno.text.includes('洋娃娃模式') && authHypno.text.includes('不穿内衣裤'), 'Active hypnotism state must inject into post-history authority');

    const dollOffRes = engineMod.DesireEngine.toggleDollMode(false);
    assert.equal(dollOffRes.enabled, false);
    assert.ok(dollOffRes.amnesiaPrompt.includes('丧失洋娃娃模式开启期间的全部记忆'), 'Turning OFF dollMode must emit amnesia residual prompt');
    assert.equal(engineMod.DesireEngine.getChatHypnoState().pendingDollOffAmnesia, true);
    engineMod.DesireEngine.resetHypnoState();

    // 3e. Lewd Crest V2 (imprint + floor glow auto-accumulation + 4-tier detonation)
    engineMod.DesireEngine.imprintLewdCrest('艾薇尔');
    assert.equal(engineMod.DesireEngine.getChatCrestState().active, true);
    assert.equal(engineMod.DesireEngine.getChatCrestState().pleasure, 0);

    const authCrest = composerMod.composeActiveAuthorityPromptWithMeta();
    assert.ok(authCrest.text.includes('下腹部烙印的淫纹') && authCrest.text.includes('微弱的幽光'), 'Imprinted crest must inject active lock-pleasure rule');

    engineMod.DesireEngine.scanProseForLocalUpdates('*淫纹状态：艾薇尔的淫纹正散发着微弱的幽光*');
    assert.equal(engineMod.DesireEngine.getChatCrestState().pleasure, 10, '微弱的幽光 must auto-increment pleasure by +10');
    engineMod.DesireEngine.scanProseForLocalUpdates('*淫纹状态：艾薇尔的淫纹正散发着明亮的紫光*');
    assert.equal(engineMod.DesireEngine.getChatCrestState().pleasure, 30, '明亮的紫光 must auto-increment pleasure by +20');
    engineMod.DesireEngine.adjustLewdCrestPleasure(35);
    assert.equal(engineMod.DesireEngine.getChatCrestState().pleasure, 65);
    const det = engineMod.DesireEngine.detonateLewdCrest();
    assert.equal(det.ok, true);
    assert.equal(det.pleasure, 65);
    assert.ok(det.tier.label.includes('三阶') && det.prompt.includes('65'), `Detonation at 65 must match tier 3, got ${det.tier.label}`);
    assert.equal(engineMod.DesireEngine.getChatCrestState().active, false, 'Detonation must reset crest to inactive');
    assert.equal(engineMod.DesireEngine.getChatCrestState().pleasure, 0);

    // 3f. 634-Scene Story Library (assets/vde_qr_scenes.json.gz)
    const scenesData = await workspaceMod.ensureQrScenesLoaded({ force: true });
    assert.ok(scenesData && scenesData.totalScenes === 634 && scenesData.books.length === 24, 'vde_qr_scenes.json.gz must load 24 books / 634 scenes');
    const qScenes = workspaceMod.queryQrScenes({ keyword: '马车' });
    assert.ok(qScenes.ready && qScenes.totalMatched > 0, 'queryQrScenes must find matching scenes');

    // 3g. Uncapped V7 Vault (142 chapters, 7,908 items, template formatting)
    assert.equal(qr.v7TuningVolumes.length, 142);
    const totalV7Items = qr.v7TuningVolumes.reduce((s, v) => s + (v.items?.length || 0), 0);
    assert.equal(totalV7Items, 7908);
    assert.ok(qr.v7PromptTemplate.includes('{{item}}'), 'v7PromptTemplate must contain {{item}} placeholder');
    const deepChapter = qr.v7TuningVolumes[120];
    de.uiState.quickCat = 'v7vault';
    de.uiState.v7Search = deepChapter.items[0];
    const v7Html = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.ok(v7Html.includes(deepChapter.items[0]), 'Uncapped v7vault search must reach chapter 120+ past old 32-chapter cap');
    de.uiState.v7Search = '';
});

// ==================== Gate 04 ====================
await runGate(4, '本地宏展开与非 BG 分支剔除 + row[15] 红锁防火墙 + 分级最新输入加权 + 9000/30000 权威预算与安全清洗', async () => {
    // 4a. Local macro expansion + branch-level non-BG scrubbing
    const rawMacro = '{{user}}为{{char}}挑选了{{random::黑丝连裤袜::媚黑BBC巨根::蕾丝白丝}}，又换成{{pick::细跟高跟::扶她巨根::红底凉鞋}}。';
    for (let i = 0; i < 30; i++) {
        const out = proxyMod.expandLocalPromptMacros(rawMacro, {
            userName: '希恩',
            charName: '艾薇尔',
            uidStates: {}, // Pure BG default
        });
        assert.equal(out.includes('{{'), false, `All macros must expand cleanly: ${out}`);
        assert.ok(out.includes('希恩') && out.includes('艾薇尔'));
        assert.equal(out.includes('媚黑BBC'), false, `Pure BG must scrub non-BG branch: ${out}`);
        assert.equal(out.includes('扶她巨根'), false, `Pure BG must scrub futa branch: ${out}`);
    }

    // 4b. row[15] reqGateUid firewall (574 tagged entries blocked in pure BG)
    const fastIdxRaw = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(rootDir, 'assets', 'vde_fast_index.json.gz'))).toString('utf8'));
    const gatedCount = fastIdxRaw.entries.filter(r => Number(r[15] || 0) > 0).length;
    assert.ok(gatedCount >= 500, `Expected >=500 row[15] reqGateUid entries, got ${gatedCount}`);

    const cleanUidStates = engineMod.createV9BaselineUidStates();
    const attackRes = scannerMod.scanWorldbookLocal({
        scanCorpus: '客厅沙发上放着一束百合花，她穿着黑丝低声娇喘湿润抽插，脚边散落着男娘公牛黄金浴道具。',
        latestUserText: '沙发 百合花 黑丝',
        uidStates: cleanUidStates,
        drawMode: '4c_inspire_3',
        maxTurnEntries: 20,
    });
    assert.equal(attackRes.ok, true);
    const leakedGated = attackRes.selectedEntries.filter(e =>
        Number(e.reqGateUid || 0) > 0
        || ['pool_wlw_yuri', 'pool_mlm_bl', 'pool_black_futa_mommy', 'pool_bbc_qos', 'pool_futa_giant'].includes(e.group)
    );
    assert.equal(leakedGated.length, 0, `Pure BG must leak 0 reqGateUid/non-BG entries, got: ${leakedGated.map(x => `${x.uid}:${x.group}:${x.reqGateUid}`).join(', ')}`);

    // 4c. Tiered latest-user boost: title match ("女仆装") gets 45x boost vs generic co-tag 3.5x
    const maidScan = scannerMod.scanWorldbookLocal({
        scanCorpus: '她红着脸在房间里低声喘息湿润娇喘，换上精致荷叶边女仆装。',
        latestUserText: '换上女仆装',
        uidStates: cleanUidStates,
        drawMode: '4c_inspire_3',
        maxTurnEntries: 14,
    });
    assert.equal(maidScan.ok, true);
    const maidOutfitPick = maidScan.report.mutexPicks.find(p => p.group === 'outfit_single_lock');
    assert.ok(maidOutfitPick && maidOutfitPick.hitLatestUser === true, 'Expected outfit_single_lock to hit latest user input "女仆装"');
    assert.ok(maidOutfitPick.latestBoost >= 45 && maidOutfitPick.comment.includes('女仆'), `Expected real maid outfit with 45x title boost, got ${JSON.stringify(maidOutfitPick)}`);

    // 4d. Authority per-entry budget raised to 9000 & total 30000 + manual #9400/#9401/#9402 inclusion
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.uidStates['9400'] = true;
    const longProse = '风格规范：' + '细致刻画体温呼吸与布料摩擦质感。'.repeat(220); // ~3520 chars > old 1500 cap
    scannerMod.setLocalEntryContentCache(4, longProse);
    de.uidStates['4'] = true;
    const authRes = composerMod.composeActiveAuthorityPromptWithMeta();
    assert.ok(authRes.text.length > 2500, `Manual prose style > 2500 chars must NOT be sliced to 1500, got ${authRes.text.length}`);
    assert.ok(authRes.coveredUids.includes(9400), 'Manual #9400 must be honored in authority coveredUids');
    de.uidStates['9400'] = false;
    de.uidStates['4'] = false;

    // 4e. Hardened sanitizeHistoricalFloorForLocalScan: never swallows prose before late </thought>, strips trailing unclosed memo/trace
    const lateCloseSample = '第一章正文段落，她沿着长廊缓步走向花园，晚风吹起米色披肩。'.repeat(25) + '\n</thought>\n后续补充一句。';
    const cleanLate = composerMod.sanitizeHistoricalFloorForLocalScan(lateCloseSample);
    assert.ok(cleanLate.includes('她沿着长廊缓步走向花园'), 'Must NOT swallow long prose before an unexpected late </thought>');

    const truncTailSample = '她轻声微笑着端起茶杯。\n<details data-vde-memo="1"><summary>幕后</summary>乳胶手套 大理石隔断 截断未闭合';
    const cleanTail = composerMod.sanitizeHistoricalFloorForLocalScan(truncTailSample);
    assert.ok(cleanTail.includes('她轻声微笑着端起茶杯'));
    assert.equal(cleanTail.includes('乳胶手套'), false, 'Unclosed trailing <details data-vde-memo must be stripped');
});

// ==================== Gate 05 ====================
await runGate(5, '22,769 全量 11×50 浏览 (UID>20000 无截断) + 零英文分组 + V1.2 4,628+ 搜衣双槽 + 隐奸 3 处防穿帮', async () => {
    const de = engineMod.getDesireState();
    de.worldbookEngineMode = 'local_fast';
    wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
    wbBridgeMod.setDetectedBookForTest('', false);

    // 5a. 11x50 L2 browse returns >0 entries and reaches UID > 20000 without 20,000 cap
    const l2Page1 = await wbBridgeMod.listDesireWorldbookEntries({ l2Token: '⟦L2_2_1⟧', page: 1, pageSize: 25 });
    assert.equal(l2Page1.ok, true);
    assert.ok(l2Page1.total > 1000, `Expected >1000 entries under ⟦L2_2_1⟧, got ${l2Page1.total}`);
    const l2Last = await wbBridgeMod.listDesireWorldbookEntries({ l2Token: '⟦L2_2_1⟧', page: l2Page1.pageCount, pageSize: 25 });
    assert.ok(l2Last.items.some(it => it.uid > 20000), 'Uncapped L2 browse must reach UID > 20000 on tail page');

    // 5b. 0 raw English group keys left in GROUP_DISPLAY_LABELS across all fast index groups
    const allGroups = new Set();
    const allScanEntries = scannerMod.queryLocalLexiconEntries({ limit: 0 }).items;
    for (const e of allScanEntries) {
        if (e.group) allGroups.add(e.group);
    }
    const missingLabels = [...allGroups].filter(g => !scannerMod.GROUP_DISPLAY_LABELS[g]);
    assert.equal(missingLabels.length, 0, `All fast-index groups must have Chinese GROUP_DISPLAY_LABELS, missing: ${missingLabels.join(', ')}`);

    // 5c. V1.2 4,628+ outfit & accessory dual-slot search
    const outfitSearchAll = workspaceMod.searchAllOutfitsAndAccessories('', { limit: 30 });
    assert.ok(outfitSearchAll.v12Total >= 4628, `Expected >=4628 V1.2 outfits+accessories, got ${outfitSearchAll.v12Total}`);
    const maidSearch = workspaceMod.searchAllOutfitsAndAccessories('黑丝', { limit: 20 });
    assert.ok(maidSearch.items.length > 0, 'Outfit/accessory search for 黑丝 must return results');

    // 5d. local_fast CHAT_CHANGED must NEVER auto-mount 70MB native worldbook
    stContext.extensionSettings.world_info.globalSelect = ['用户自有书_A'];
    eventsMod.EventManager.init(null);
    await stEventSource.emit(stContext.event_types.CHAT_CHANGED);
    assert.equal(
        stContext.extensionSettings.world_info.globalSelect.includes(wbBridgeMod.BUILTIN_WORLDBOOK_NAME),
        false,
        'local_fast mode CHAT_CHANGED must NOT mount 70MB builtin native worldbook'
    );
    eventsMod.EventManager.destroy();

    // 5e. Stealth Cuckold 3 anti-spoiler fixes
    // Fix 1: .vde-spoiler-content wrapped INSIDE .vde-spoiler-mask when unrevealed
    de.enabledSystems.A2_stealth_cuckold = true;
    de.uiState.engineTab = 'status';
    de.uiState.stealthBehindRevealed = false;
    de.uiState.expandedCards = { card_a2: true };
    const statusHtml = workspaceMod.renderDesireWorkspaceHtml('panel');
    assert.match(statusHtml, /<div class="vde-spoiler-mask">\s*<div class="vde-spoiler-content">/, 'Unrevealed .vde-spoiler-content MUST be inside .vde-spoiler-mask');

    // Fix 2: prose_colorizer SKIP_TAG_NAMES includes DETAILS & SUMMARY
    const colSrc = fs.readFileSync(path.join(rootDir, 'modules', 'prose_colorizer.js'), 'utf8');
    assert.ok(colSrc.includes("'DETAILS'") && colSrc.includes("'SUMMARY'"), 'prose_colorizer SKIP_TAG_NAMES must include DETAILS and SUMMARY');

    // Fix 3: fast_channel strips <details> and IDE_AST_TRACE before generating player choices
    const fcPayload = fcMod.buildFastChannelPayload({
        apiConfig: { apiType: 'openai', baseUrl: 'http://127.0.0.1:18080/v1', apiKey: 'k', model: 'm' },
        origProse: '<!-- [IDE_AST_TRACE] 秘密线索X -->她微笑着端来红茶。<details><summary>幕后</summary>她其实刚和情夫在暗室密会完</details>',
        protagonistName: '希恩',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: false,
        wantChoices: true,
    });
    const combinedMsg = fcPayload.body.messages.map(m => String(m.content || '')).join('\n');
    assert.equal(combinedMsg.includes('和情夫在暗室密会'), false, 'FastChannel choices prompt must strip <details> behind-the-scenes spoiler');
    assert.equal(combinedMsg.includes('秘密线索X'), false, 'FastChannel choices prompt must strip IDE_AST_TRACE');
});

// ==================== Gate 06 ====================
await runGate(6, '本地 127.0.0.1:18080 反代 5 项兼容 + top_status_bus v2 + 切档防串写 + 零 origProseSnapshot + 按聊天隔离与瘦身存储', async () => {
    // 6a (v1.4.6 Fix 2). Default suffix fidelity on 127.0.0.1:18080 + explicit forceSplit fallback & Native thinkingConfig
    const keep1 = proxyMod.normalizeModelAndEffort('pg-gemini-4-carbon-high', 'auto', 'http://127.0.0.1:18080/v1');
    assert.equal(keep1.model, 'pg-gemini-4-carbon-high', 'Default first pass must preserve suffixed alias on local proxy');
    assert.equal(keep1.effort, null, 'Auto effort on suffixed alias must not inject conflicting reasoning_effort');
    assert.equal(keep1.wasSplit, false);
    assert.equal(keep1.suffixEffort, 'high');

    const split1 = proxyMod.normalizeModelAndEffort('pg-gemini-4-carbon-xhigh', 'low', { baseUrl: 'http://127.0.0.1:18080/v1', forceSplit: true });
    assert.equal(split1.model, 'pg-gemini-4-carbon');
    assert.equal(split1.effort, 'xhigh');
    assert.equal(split1.wasSplit, true);

    const split2 = proxyMod.normalizeModelAndEffort('pg-gemini-3-flash-high', 'medium', 'http://127.0.0.1:18080/v1', { forceSplit: true });
    assert.equal(split2.model, 'pg-gemini-3-flash');
    assert.equal(split2.effort, 'high');
    assert.equal(split2.wasSplit, true);

    const tc = proxyMod.buildNativeThinkingConfig('xhigh');
    assert.ok(tc && tc.thinkingBudget >= 16384, `Expected valid Native thinkingConfig for xhigh, got ${JSON.stringify(tc)}`);

    const nativeFc = fcMod.buildFastChannelPayload({
        apiConfig: { apiType: 'native', baseUrl: 'http://127.0.0.1:18080', apiKey: 'k', model: 'gemini-3-flash-high' },
        origProse: '艾薇尔微笑点头。',
        protagonistName: '希恩',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: true,
        wantChoices: true,
    });
    assert.ok(nativeFc.body?.generationConfig?.thinkingConfig, 'Google Native FastChannel payload must attach generationConfig.thinkingConfig');

    // 6b. Serial queue on 127.0.0.1:18080 (concurrency strictly 1 across channels)
    proxyMod.setProxyQueueGapMsForTest(20);
    let activeNow = 0;
    let maxObserved = 0;
    const order = [];
    await Promise.all([
        proxyMod.enqueueProxyRequest('http://127.0.0.1:18080/v1', async () => {
            activeNow++; maxObserved = Math.max(maxObserved, activeNow);
            order.push('A_start');
            await new Promise(r => setTimeout(r, 35));
            order.push('A_end');
            activeNow--;
        }),
        proxyMod.enqueueProxyRequest('http://127.0.0.1:18080/v1', async () => {
            activeNow++; maxObserved = Math.max(maxObserved, activeNow);
            order.push('B_start');
            await new Promise(r => setTimeout(r, 15));
            order.push('B_end');
            activeNow--;
        }),
    ]);
    proxyMod.setProxyQueueGapMsForTest(900);
    assert.equal(maxObserved, 1, 'Local 127.0.0.1:18080 proxy queue MUST enforce concurrency === 1');
    assert.deepEqual(order, ['A_start', 'A_end', 'B_start', 'B_end']);

    // 6c. Upstream 403 error real-reason passthrough
    const err403 = proxyMod.extractUpstreamHttpError(403, JSON.stringify({ error: { message: 'Model quota exceeded for local key' } }));
    assert.ok(err403.includes('403') && err403.includes('Model quota exceeded'), `Must pass through upstream 403 detail, got: ${err403}`);

    // 6d. top_status_bus v2 cancel button + watchdog
    assert.equal(busMod.BUS_VERSION, 2);
    let cancelTriggered = false;
    busMod.setTopStatusSlot('fast_channel', {
        state: 'running',
        text: '测试快通道',
        badge: '测试',
        timeoutMs: 95000,
        onCancel: () => { cancelTriggered = true; },
    });
    const cancelBtn = mockDocument.querySelector('.ltsb-cancel');
    assert.ok(cancelBtn, 'top_status_bus v2 must render .ltsb-cancel button when onCancel is provided');
    cancelBtn.click();
    assert.equal(cancelTriggered, true, 'Clicking .ltsb-cancel must invoke onCancel callback');

    // 6e. FastChannel zero origProseSnapshot bloat + cross-chat write-guard
    storageMod.userState.fastChannelApiMode = 'dedicated';
    storageMod.userState.fastChannelApiConfig = {
        apiType: 'openai',
        baseUrl: 'http://127.0.0.1:18080/v1',
        apiKey: 'sk-local',
        model: 'pg-gemini-4-carbon-high',
        temperature: 0.25,
    };
    proxyMod.setProxyQueueGapMsForTest(0);
    const prevFetch = globalThis.fetch;
    try {
        // Scenario A: Local proxy recognizes full suffixed alias -> 1st round sends exact `pg-gemini-4-carbon-high` and succeeds directly!
        stContext.chatId = 'v145_fc_guard_A';
        stContext.chatMetadata = {};
        stContext.chat = [{ name: '艾薇尔', is_user: false, is_system: false, swipe_id: 0, mes: '艾薇尔轻笑一声，“过来吧。”', extra: {} }];
        fcMod.FastChannel.clearCompletedFloors();
        fcMod.FastChannel.resetErrorFuse();
        let aliasCallCount = 0;
        globalThis.fetch = async (url, init) => {
            aliasCallCount += 1;
            const body = JSON.parse(init?.body || '{}');
            assert.equal(body.model, 'pg-gemini-4-carbon-high', 'Local proxy 1st pass must preserve suffixed model alias');
            return {
                ok: true,
                status: 200,
                headers: { get: () => 'application/json' },
                text: async () => JSON.stringify({
                    choices: [{ message: { content: '<sigea_choices>\n1. 希恩走近她。\n</sigea_choices>\n<sigea_roles>\nD1=艾薇尔\n</sigea_roles>' }, finish_reason: 'stop' }],
                }),
            };
        };
        const rec = await fcMod.FastChannel.runForFloor(0, { mode: 'both', force: true });
        assert.equal(aliasCallCount, 1, 'Alias-capable proxy must succeed in 1 roundtrip');
        assert.ok(rec && rec.choices.length === 1);
        const savedPatch = fcMod.getFastChannelRecord(0, 0);
        assert.ok(savedPatch, 'Expected saved FastChannel patch');
        assert.equal('origProseSnapshot' in savedPatch, false, 'FastChannel patch MUST NOT store bloated origProseSnapshot');
        assert.ok(typeof savedPatch.annotatedHash === 'string' && savedPatch.origProseLength > 0, 'FastChannel patch must store lightweight annotatedHash + origProseLength');

        // Scenario B: Local proxy only recognizes base model -> 1st round 404/503 no-available-channel -> auto-splits suffix + reasoning_effort and succeeds on retry!
        stContext.chatId = 'v146_fc_fallback_split';
        stContext.chatMetadata = {};
        stContext.chat = [{ name: '艾薇尔', is_user: false, is_system: false, swipe_id: 0, mes: '艾薇尔轻叹一声，“别发呆了。”', extra: {} }];
        fcMod.FastChannel.clearCompletedFloors();
        fcMod.FastChannel.resetErrorFuse();
        const seenAttempts = [];
        globalThis.fetch = async (url, init) => {
            const body = JSON.parse(init?.body || '{}');
            seenAttempts.push({ model: body.model, effort: body.reasoning_effort });
            if (body.model === 'pg-gemini-4-carbon-high') {
                return {
                    ok: false,
                    status: 503,
                    statusText: 'Service Unavailable',
                    headers: { get: () => 'application/json' },
                    text: async () => JSON.stringify({ error: { message: 'No available channel for model pg-gemini-4-carbon-high' } }),
                };
            }
            assert.equal(body.model, 'pg-gemini-4-carbon', 'Fallback retry must split -high suffix to base model');
            assert.equal(body.reasoning_effort, 'high', 'Fallback retry must inject split reasoning_effort=high');
            return {
                ok: true,
                status: 200,
                headers: { get: () => 'application/json' },
                text: async () => JSON.stringify({
                    choices: [{ message: { content: '<sigea_choices>\n1. 希恩握住她的手。\n</sigea_choices>' }, finish_reason: 'stop' }],
                }),
            };
        };
        const recFallback = await fcMod.FastChannel.runForFloor(0, { mode: 'choices', force: true });
        assert.ok(recFallback && recFallback.choices.length === 1, 'Fallback split retry must succeed transparently');
        assert.equal(seenAttempts.length, 2, 'Expected exactly 2 requests: suffixed alias -> split base model retry');
        assert.equal(seenAttempts[0].model, 'pg-gemini-4-carbon-high');
        assert.equal(seenAttempts[1].model, 'pg-gemini-4-carbon');
        assert.equal(seenAttempts[1].effort, 'high');

        // Scenario C: AssistantManager 404 model_not_found -> splits suffix + attaches reasoning_effort & succeeds!
        const asstMod = await import('../modules/assistant_manager.js');
        const asstAttempts = [];
        globalThis.fetch = async (url, init) => {
            const body = JSON.parse(init?.body || '{}');
            asstAttempts.push({ model: body.model, effort: body.reasoning_effort });
            if (body.model === 'pg-gemini-4-carbon-xhigh') {
                return {
                    ok: false,
                    status: 404,
                    statusText: 'Not Found',
                    headers: { get: () => 'application/json' },
                    text: async () => JSON.stringify({ error: { message: 'model_not_found: pg-gemini-4-carbon-xhigh' } }),
                };
            }
            return {
                ok: true,
                status: 200,
                headers: { get: () => 'application/json' },
                text: async () => JSON.stringify({ choices: [{ message: { content: '测试回复成功' }, finish_reason: 'stop' }] }),
            };
        };
        const asstOut = await asstMod.assistantManager.executeApiRequest(
            { apiType: 'openai', body: { model: 'pg-gemini-4-carbon-xhigh', messages: [{ role: 'user', content: 'hi' }] } },
            { apiConfigOverride: { apiType: 'openai', baseUrl: 'http://127.0.0.1:18080/v1', apiKey: 'sk-local', model: 'pg-gemini-4-carbon-xhigh' } }
        );
        assert.equal(asstOut, '测试回复成功');
        assert.equal(asstAttempts.length, 2);
        assert.equal(asstAttempts[0].model, 'pg-gemini-4-carbon-xhigh');
        assert.equal(asstAttempts[1].model, 'pg-gemini-4-carbon');
        assert.equal(asstAttempts[1].effort, 'xhigh');

        // Cross-chat switch mid-flight -> write MUST be discarded
        stContext.chatId = 'v145_fc_guard_B';
        stContext.chat = [{ name: '艾薇尔', is_user: false, is_system: false, swipe_id: 0, mes: 'B档正文。', extra: {} }];
        fcMod.FastChannel.clearCompletedFloors();
        globalThis.fetch = async () => {
            // Simulate user switching chat while request is in-flight
            stContext.chatId = 'v145_fc_guard_C';
            stContext.chat = [{ name: '莱娅', is_user: false, is_system: false, swipe_id: 0, mes: 'C档全新对话。', extra: {} }];
            return {
                ok: true,
                status: 200,
                headers: { get: () => 'application/json' },
                text: async () => JSON.stringify({
                    choices: [{ message: { content: '<sigea_choices>\n1. 脏选项。\n</sigea_choices>' }, finish_reason: 'stop' }],
                }),
            };
        };
        await fcMod.FastChannel.runForFloor(0, { mode: 'choices', force: true });
        assert.equal(fcMod.getFastChannelRecord(0, 0), null, 'In-flight FastChannel response MUST be discarded after chat switch');
    } finally {
        globalThis.fetch = prevFetch;
        proxyMod.setProxyQueueGapMsForTest(900);
    }

    // 6f. Per-chat isolation across chats & lean global settings.json
    const meta1 = {};
    const meta2 = {};
    stContext.chatId = 'v145_iso_chat_1';
    stContext.chatMetadata = meta1;
    engineMod.DesireEngine.pinOuterOutfit({ title: '蕾丝婚纱', content: '洁白长裙' });
    engineMod.DesireEngine.pinAccessoryItem({ id: 'acc_iso_1', title: '白色吊带丝袜', content: '过膝' });
    engineMod.DesireEngine.equipPersistentItem({ id: 'pitem_iso_1', name: '契约指环', effect: '持续生效' });
    engineMod.DesireEngine.setParadoxSim({ enabled: true, mode: 'lucid_anomaly_cage' });
    engineMod.DesireEngine.toggleDollMode(true);
    engineMod.DesireEngine.imprintLewdCrest('艾薇尔');
    engineMod.DesireEngine.adjustLewdCrestPleasure(55);
    engineMod.DesireEngine.pinFetish({ uid: 60001, title: '现实世界', vol: 'A' });
    storageMod.saveState();

    // Global settings.json must NOT contain any of the 10 chat-isolated keys
    const savedGlobalDe = stContext.extensionSettings.vanessa_desire_engine.global.desireEngine;
    for (const isolatedKey of ['dossiers', 'pinnedOuterOutfit', 'pinnedAccessories', 'persistentItems', 'paradoxSim', 'microQueue', 'pinnedFetishes', 'chatHypnoState', 'chatCrestState']) {
        assert.equal(isolatedKey in savedGlobalDe, false, `Global settings.json desireEngine MUST NOT bloat with per-chat key: ${isolatedKey}`);
    }

    // Switch to Chat 2 -> everything must be clean
    stContext.chatId = 'v145_iso_chat_2';
    stContext.chatMetadata = meta2;
    const de2 = engineMod.getDesireState();
    assert.equal(de2.pinnedOuterOutfit, null);
    assert.equal(de2.pinnedAccessories.length, 0);
    assert.equal(de2.persistentItems.length, 0);
    assert.equal(de2.paradoxSim.enabled, false);
    assert.equal(de2.chatHypnoState.dollMode, false);
    assert.equal(de2.chatCrestState.active, false);
    assert.equal(de2.pinnedFetishes.length, 0);

    // Switch back to Chat 1 -> everything intact
    stContext.chatId = 'v145_iso_chat_1';
    stContext.chatMetadata = meta1;
    const de1 = engineMod.getDesireState();
    assert.equal(de1.pinnedOuterOutfit?.title, '蕾丝婚纱');
    assert.equal(de1.pinnedAccessories.length, 1);
    assert.equal(de1.persistentItems.length, 1);
    assert.equal(de1.paradoxSim.enabled, true);
    assert.equal(de1.chatHypnoState.dollMode, true);
    assert.equal(de1.chatCrestState.pleasure, 55);
    assert.equal(de1.pinnedFetishes.length, 1);

    // 6g. onFloorGenerated execution order: new character focus switch BEFORE parseFloorLiveStatus
    stContext.chatId = 'v145_order_chat';
    stContext.chatMetadata = {};
    const deOrder = engineMod.getDesireState();
    deOrder.apiMode = 'none';
    deOrder.engineMasterEnabled = true;
    await engineMod.DesireEngine.onFloorGenerated(
        0,
        0,
        '莱娅推门走近床边，低声说道：“今晚换我来照顾你。”\n<nsfw_state_delta>STG: FOREPLAY\nWEAR[莱娅]: 外层=丝绸睡裙</nsfw_state_delta>'
    );
    const leiaDossier = engineMod.ensureCharacterDossier('莱娅');
    assert.equal(leiaDossier.wear.outer, '丝绸睡裙', 'parseFloorLiveStatus must record wear onto newly focused character 莱娅');
});

// ==================== Gate 07 (v1.4.7 UX & 3-Layer Swipe Touch Isolation) ====================
await runGate(7, 'v1.4.7 楼层抽屉移除 📖/⤢ + 楼层抽屉/#qr--bar/第三方横滑条防误触 swipe 隔离 + .mes_text 正文划楼层放行', async () => {
    // 7a. Floor dock workspace header MUST NOT render vde-dock-quick-icons / open-worldbook-page / expand-to-panel / 📖 / ⤢
    const dockHtml = workspaceMod.renderDesireWorkspaceHtml('dock');
    assert.ok(dockHtml.includes('vde-subnav-track'), 'Dock header must keep .vde-subnav-track occupying full row');
    assert.equal(dockHtml.includes('vde-dock-quick-icons'), false, 'Dock header must remove .vde-dock-quick-icons');
    assert.equal(dockHtml.includes('open-worldbook-page'), false, 'Dock header must remove open-worldbook-page button');
    assert.equal(dockHtml.includes('expand-to-panel'), false, 'Dock header must remove expand-to-panel button');
    assert.equal(dockHtml.includes('⤢'), false, 'Dock header must remove ⤢ icon');

    // Verify CSS cleanup + Layer 3 horizontal touch-action & overscroll-behavior-x lock
    const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.equal(css.includes('.vde-dock-quick-icons'), false, 'style.css must clean up unused .vde-dock-quick-icons');
    assert.equal(css.includes('.vde-dock-expand-btn'), false, 'style.css must clean up unused .vde-dock-expand-btn');
    for (const sel of ['.vde-subnav-track', '.vde-qr-cat-rail', '.vde-dock-anchor-bar', '.vde-fetish-vol-strip', '.sw-vc-tabs', '#qr--bar']) {
        assert.ok(css.includes(sel), `style.css must retain/lock horizontal rail selector: ${sel}`);
    }
    assert.ok(css.includes('touch-action: pan-x pan-y;') && css.includes('overscroll-behavior-x: contain;'), 'style.css must apply touch-action: pan-x pan-y & overscroll-behavior-x: contain');

    // 7b. Verify Layer 1 direct container swipe-ignore attribute & listeners in option_dock.js source
    const dockSrc = fs.readFileSync(path.join(rootDir, 'modules', 'option_dock.js'), 'utf8');
    assert.ok(dockSrc.includes("container.setAttribute('data-swipe-ignore', 'true')"), 'OptionDock must stamp data-swipe-ignore="true" on container');
    assert.ok(dockSrc.includes('isolateDockTouch') && dockSrc.includes('blockDockSwipe'), 'OptionDock must bind passive touch & swipe isolation listeners');

    // 7c. Full 2-phase DOM capture/bubble propagation test for Layer 1 + Layer 2 (positive guards vs negative .mes_text control)
    const eventsMod = await import('../modules/events.js');
    assert.equal(typeof eventsMod.isSwipeGuardedTarget, 'function');
    assert.equal(typeof eventsMod.installSwipeIsolationGuards, 'function');

    class TouchDomNode {
        constructor(tagName, { id = '', classes = [], attrs = {}, scrollWidth = 100, clientWidth = 100, style = {} } = {}) {
            this.nodeType = 1;
            this.tagName = tagName.toUpperCase();
            this.id = id;
            this.parentElement = null;
            this.parentNode = null;
            this.children = [];
            this.attrs = new Map(Object.entries(attrs));
            this.classSet = new Set(classes);
            this.classList = {
                contains: (c) => this.classSet.has(c),
                add: (...cs) => cs.forEach(c => this.classSet.add(c)),
            };
            this.scrollWidth = scrollWidth;
            this.clientWidth = clientWidth;
            this.style = { ...style };
            this._listeners = [];
        }
        append(child) {
            child.parentElement = this;
            child.parentNode = this;
            this.children.push(child);
            return child;
        }
        getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
        setAttribute(k, v) { this.attrs.set(k, String(v)); }
        addEventListener(type, fn, opts = false) {
            const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
            this._listeners.push({ type, fn, capture });
        }
        removeEventListener(type, fn, opts = false) {
            const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
            this._listeners = this._listeners.filter(l => !(l.type === type && l.fn === fn && l.capture === capture));
        }
    }

    const dispatchTwoPhase = (docRoot, target, type) => {
        const chain = [];
        let cur = target;
        while (cur) { chain.push(cur); cur = cur.parentElement; }
        const pathTopDown = chain.reverse();
        const evt = {
            type,
            target,
            defaultPrevented: false,
            _stopped: false,
            _immediateStopped: false,
            preventDefault() { this.defaultPrevented = true; },
            stopPropagation() { this._stopped = true; },
            stopImmediatePropagation() { this._stopped = true; this._immediateStopped = true; },
        };
        // Capture phase (top-down excluding target, then target capture listeners)
        for (const node of pathTopDown) {
            const list = node._listeners.filter(l => l.type === type && l.capture);
            for (const l of list) {
                l.fn(evt);
                if (evt._immediateStopped) return evt;
            }
            if (evt._stopped) return evt;
        }
        // Bubble phase (bottom-up from target to docRoot)
        for (let i = pathTopDown.length - 1; i >= 0; i--) {
            const node = pathTopDown[i];
            const list = node._listeners.filter(l => l.type === type && !l.capture);
            for (const l of list) {
                l.fn(evt);
                if (evt._immediateStopped) return evt;
            }
            if (evt._stopped) return evt;
        }
        return evt;
    };

    const doc = new TouchDomNode('document');
    const htmlEl = doc.append(new TouchDomNode('html'));
    const bodyEl = htmlEl.append(new TouchDomNode('body'));
    const sheldEl = bodyEl.append(new TouchDomNode('div', { id: 'sheld' }));
    const chatEl = sheldEl.append(new TouchDomNode('div', { id: 'chat' }));
    const mesEl = chatEl.append(new TouchDomNode('div', { classes: ['mes'] }));

    // Negative control: normal novel prose paragraph inside .mes_text
    const mesTextEl = mesEl.append(new TouchDomNode('div', { classes: ['mes_text'] }));
    const proseP = mesTextEl.append(new TouchDomNode('p'));

    // Positive 1: floor dock inside .mes
    const dockContainer = mesEl.append(new TouchDomNode('div', { attrs: { 'data-sw-void-core': '1', 'data-swipe-ignore': 'true' } }));
    const dockRail = dockContainer.append(new TouchDomNode('div', { classes: ['vde-subnav-track'], scrollWidth: 520, clientWidth: 320, style: { overflowX: 'auto' } }));
    const dockBtn = dockRail.append(new TouchDomNode('button'));
    // Simulate Layer 1 bubble touch isolation attached by OptionDock
    for (const tEvt of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
        dockContainer.addEventListener(tEvt, (e) => {
            if (e.target && e.target.getAttribute('data-swipe-ignore') !== 'true') e.target.setAttribute('data-swipe-ignore', 'true');
            e.stopPropagation();
        }, { passive: true });
    }

    // Positive 2: native ST #qr--bar
    const qrBar = sheldEl.append(new TouchDomNode('div', { id: 'qr--bar', classes: ['qr--bar'] }));
    const qrBtns = qrBar.append(new TouchDomNode('div', { classes: ['qr--buttons'], scrollWidth: 700, clientWidth: 340, style: { overflowX: 'auto' } }));
    const qrBtn = qrBtns.append(new TouchDomNode('button', { classes: ['qr--button'] }));

    // Positive 3: third-party unknown horizontal scroll plugin bar inside .mes
    const thirdPartyBar = mesEl.append(new TouchDomNode('div', { classes: ['ext-custom-scroll-bar'], scrollWidth: 640, clientWidth: 300, style: { overflowX: 'auto' } }));
    const thirdPartyBtn = thirdPartyBar.append(new TouchDomNode('button'));

    // Install Layer 2 global capture guards on `doc`
    const uninstall = eventsMod.installSwipeIsolationGuards(doc);

    let stSwipedLeftCount = 0;
    let mesTouchMoveCount = 0;
    let sheldTouchMoveCount = 0;
    let qrClickCount = 0;
    doc.addEventListener('swiped-left', () => { stSwipedLeftCount += 1; }, false);
    mesEl.addEventListener('touchmove', () => { mesTouchMoveCount += 1; }, false);
    sheldEl.addEventListener('touchmove', () => { sheldTouchMoveCount += 1; }, false);
    qrBtn.addEventListener('click', () => { qrClickCount += 1; }, false);

    try {
        // Guard checks
        assert.equal(eventsMod.isSwipeGuardedTarget(dockBtn), true, 'Floor dock button must be swipe-guarded');
        assert.equal(eventsMod.isSwipeGuardedTarget(qrBtn), true, 'Native #qr--bar button must be swipe-guarded');
        assert.equal(eventsMod.isSwipeGuardedTarget(thirdPartyBtn), true, 'Third-party overflow-x:auto horizontal bar must be swipe-guarded');
        assert.equal(eventsMod.isSwipeGuardedTarget(proseP), false, 'Normal .mes_text prose paragraph MUST NOT be swipe-guarded');

        // Positive 1: floor dock touchstart -> touchmove -> touchend -> swiped-left
        const dockTs = dispatchTwoPhase(doc, dockBtn, 'touchstart');
        assert.equal(dockTs.defaultPrevented, false, 'touchstart on floor dock must NOT call preventDefault');
        assert.equal(dockBtn.getAttribute('data-swipe-ignore'), 'true', 'touchstart on floor dock must stamp data-swipe-ignore="true"');
        dispatchTwoPhase(doc, dockBtn, 'touchmove');
        assert.equal(mesTouchMoveCount, 0, 'touchmove inside floor dock must NOT bubble to parent .mes');
        dispatchTwoPhase(doc, dockBtn, 'touchend');
        const dockSw = dispatchTwoPhase(doc, dockBtn, 'swiped-left');
        assert.equal(dockSw.defaultPrevented, true, 'swiped-left from floor dock must be blocked');
        assert.equal(stSwipedLeftCount, 0, 'SillyTavern document swiped-left MUST NOT fire from floor dock');

        // Positive 2: native #qr--bar touchstart -> touchmove -> touchend -> swiped-left + click intact
        dispatchTwoPhase(doc, qrBtn, 'touchstart');
        assert.equal(qrBtn.getAttribute('data-swipe-ignore'), 'true', 'touchstart on #qr--bar must stamp data-swipe-ignore="true"');
        dispatchTwoPhase(doc, qrBtn, 'touchmove');
        assert.equal(sheldTouchMoveCount, 0, 'touchmove inside #qr--bar must NOT bubble to #sheld');
        dispatchTwoPhase(doc, qrBtn, 'touchend');
        dispatchTwoPhase(doc, qrBtn, 'swiped-left');
        assert.equal(stSwipedLeftCount, 0, 'SillyTavern document swiped-left MUST NOT fire from #qr--bar');
        dispatchTwoPhase(doc, qrBtn, 'click');
        assert.equal(qrClickCount, 1, 'Normal click on #qr--bar button must remain 100% functional');

        // Positive 3: third-party horizontal bar touchstart -> touchmove -> touchend -> swiped-left
        dispatchTwoPhase(doc, thirdPartyBtn, 'touchstart');
        assert.equal(thirdPartyBtn.getAttribute('data-swipe-ignore'), 'true', 'touchstart on third-party horizontal bar must stamp data-swipe-ignore="true"');
        dispatchTwoPhase(doc, thirdPartyBtn, 'touchmove');
        assert.equal(mesTouchMoveCount, 0, 'touchmove inside third-party horizontal bar must NOT bubble to .mes');
        dispatchTwoPhase(doc, thirdPartyBtn, 'touchend');
        dispatchTwoPhase(doc, thirdPartyBtn, 'swiped-left');
        assert.equal(stSwipedLeftCount, 0, 'SillyTavern document swiped-left MUST NOT fire from third-party horizontal bar');

        // Negative Control: normal prose inside .mes_text MUST pass through cleanly!
        dispatchTwoPhase(doc, proseP, 'touchstart');
        assert.equal(proseP.getAttribute('data-swipe-ignore'), null, 'Normal prose in .mes_text must NOT be stamped with data-swipe-ignore');
        dispatchTwoPhase(doc, proseP, 'touchmove');
        assert.equal(mesTouchMoveCount, 1, 'touchmove on .mes_text prose must bubble normally to .mes');
        dispatchTwoPhase(doc, proseP, 'touchend');
        const proseSw = dispatchTwoPhase(doc, proseP, 'swiped-left');
        assert.equal(proseSw.defaultPrevented, false, 'swiped-left on .mes_text prose must NOT be prevented');
        assert.equal(stSwipedLeftCount, 1, 'SillyTavern document swiped-left MUST fire normally on .mes_text prose');
    } finally {
        uninstall();
    }
    assert.equal(doc._listeners.filter(l => l.capture).length, 0, 'uninstallSwipeIsolationGuards must cleanly remove all capture listeners');
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.4.5 Acceptance Suite Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) process.exit(1);
