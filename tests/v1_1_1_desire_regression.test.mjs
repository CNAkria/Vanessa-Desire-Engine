// tests/v1_1_1_desire_regression.test.mjs — Comprehensive regression suite for Vanessa Desire Engine v1.2.2

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const SIGEA_READONLY_REPO = 'C:\\Users\\a1722\\.gemini\\antigravity\\scratch\\Sigea-world';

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
    append(...nodes) {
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

const promptStore = new Map();
const stContext = {
    name1: '希恩',
    name2: '艾薇尔',
    characterId: 0,
    characters: [{ name: '艾薇尔', avatar: 'ivere.png', data: { extensions: { world: 'NSFW世界书_终极五骨架重构版_v10' } } }],
    chat: [
        { name: '艾薇尔', is_user: false, is_system: false, swipe_id: 0, mes: '艾薇尔轻叹一声，“你今天怎么又来晚了。”', extra: {} },
    ],
    chatMetadata: {},
    extensionSettings: {},
    extension_prompt_types: { IN_CHAT: 1 },
    extension_prompt_roles: { SYSTEM: 0 },
    setExtensionPrompt(key, val, pos, depth) { promptStore.set(key, { val, pos, depth }); },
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
    visualViewport: {
        width: 394,
        height: 853,
        offsetTop: 0,
        addEventListener() {},
        removeEventListener() {},
    },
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
const qrFullMod = await import('../modules/desire_data/quick_replies_full_data.js');
const achMod = await import('../modules/desire_data/achievements_408_data.js');
const playMod = await import('../modules/desire_data/play_cards_481_data.js');
const x15Mod = await import('../modules/desire_data/x15_and_gacha_data.js');
const wbBridgeMod = await import('../modules/desire_worldbook_bridge.js');
const engineMod = await import('../modules/desire_engine.js');
const composerMod = await import('../modules/desire_prompt_composer.js');
const workspaceMod = await import('../modules/desire_workspace_ui.js');
const drawerMod = await import('../modules/desire_drawer_ui.js');
const modalMod = await import('../modules/desire_master_modal.js');
const dockMod = await import('../modules/option_dock.js');
const fcMod = await import('../modules/fast_channel.js');
const purifierMod = await import('../modules/purifier.js');
const projectorMod = await import('../modules/tag_projector.js');
const indexMod = await import('../index.js');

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

console.log('=== Vanessa Desire Engine v1.2.2 Comprehensive Regression Suite ===');

// Gate 01: Full JS syntax check
await runGate(1, '全仓所有 .js 文件 node --check 语法零报错校验', () => {
    const jsFiles = [];
    const walk = (dir) => {
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
            if (ent.name === '.git' || ent.name === 'node_modules') continue;
            const full = path.join(dir, ent.name);
            if (ent.isDirectory()) walk(full);
            else if (ent.isFile() && /\.(?:js|mjs)$/.test(ent.name)) jsFiles.push(full);
        }
    };
    walk(rootDir);
    assert.ok(jsFiles.length >= 25, `Expected >=25 js files, got ${jsFiles.length}`);
    for (const f of jsFiles) {
        execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    }
});

// Gate 02: Zero exclamation marks, zero age preach terms, zero forbidden slang & classical terms in authored UI/code files
await runGate(2, '全手写模块 UI 文案零感叹号、零年龄说教词、零禁用黑话与零古典艳情词全扫', () => {
    const targetFiles = [
        'manifest.json',
        'README.md',
        'index.js',
        'settings.html',
        'modules/config.js',
        'modules/storage.js',
        'modules/persona.js',
        'modules/palette_registry.js',
        'modules/fast_channel.js',
        'modules/option_dock.js',
        'modules/events.js',
        'modules/desire_worldbook_bridge.js',
        'modules/desire_local_scanner.js',
        'modules/desire_fetish_engine.js',
        'modules/local_proxy_adapter.js',
        'modules/top_status_bus.js',
        'modules/desire_engine.js',
        'modules/desire_prompt_composer.js',
        'modules/desire_workspace_ui.js',
        'modules/desire_drawer_ui.js',
        'modules/desire_master_modal.js',
        'tests/v1_2_0_universal_and_presets.test.mjs',
        'tests/v1_4_0_local_fast_engine_and_kunlun_stitch.test.mjs',
        'tests/v1_4_2_batch1_malignant_fixes.test.mjs',
    ];
    const metaDisclaimerPhrases = ['全员成年', '满18周岁', '满十八周岁', '仅限成年角色', '成年铁律', '18+基准', '全员锚定满18周岁'];
    const slangTerms = ['魔龙', '白水', '隐龙', '性典', '凝嘤嘤', 'Discord'];
    const classicalTerms = ['锁骨香肩', '香肩', '酥胸', '玉足', '娇躯', '云雨', '床笫'];

    // 正负双样本自检：正常现代汉语表达（含“成年”）必须放行，第四面墙免责套话短语必须拦截
    const hasMetaDisclaimer = (s) => metaDisclaimerPhrases.some((p) => s.includes(p));
    assert.equal(hasMetaDisclaimer('身材丰满的成年女性与成年角色制服扮演'), false, 'Normal Chinese usage of 成年 must be allowed');
    assert.equal(hasMetaDisclaimer('（全员锚定满18周岁成年角色适用）'), true, 'Fourth-wall meta disclaimer phrase must be caught');

    for (const rel of targetFiles) {
        const text = fs.readFileSync(path.join(rootDir, rel), 'utf8');
        assert.equal(text.includes('\uFF01'), false, `${rel} contains full-width exclamation mark`);
        const textExclRe = /[\u4e00-\u9fff]!/;
        assert.equal(textExclRe.test(text), false, `${rel} contains exclamation after Chinese text`);
        for (const term of [...metaDisclaimerPhrases, ...slangTerms, ...classicalTerms]) {
            assert.equal(text.includes(term), false, `${rel} contains forbidden term: ${term}`);
        }
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, '1.4.7');
    assert.equal(manifest.display_name, '🦋 梵妮莎的欲望引擎');
    assert.equal(manifest.homePage, 'https://github.com/CNAkria/Vanessa-Desire-Engine');
});

// Gate 03: Storage isolation & read-only deep-clone migration from sigea_world
await runGate(3, '存储键隔离 vanessa_desire_engine 与首次启动只读深拷贝 sigea_world 无损迁移', () => {
    assert.equal(configMod.SETTINGS_KEY, 'vanessa_desire_engine');
    stContext.extensionSettings = {
        sigea_world: {
            global: {
                dashboardStyle: 'scifi',
                apiConfig: { apiType: 'openai', baseUrl: 'https://legacy.example/v1', apiKey: 'sk-legacy', model: 'm-legacy', temperature: 0.7, maxTokens: 16384 },
            },
        },
    };
    const beforeLegacySnap = JSON.stringify(stContext.extensionSettings.sigea_world);
    storageMod.validateState();

    assert.ok(stContext.extensionSettings.vanessa_desire_engine, 'vanessa_desire_engine must be initialized');
    assert.equal(storageMod.userState.dashboardStyle, 'scifi', 'Must inherit dashboardStyle from legacy sigea_world');
    assert.equal(storageMod.userState.apiConfig.model, 'm-legacy', 'Must inherit apiConfig from legacy sigea_world');
    assert.ok(storageMod.userState.desireEngine, 'userState.desireEngine must be populated');

    storageMod.userState.dashboardStyle = 'modern';
    storageMod.saveState();
    assert.equal(JSON.stringify(stContext.extensionSettings.sigea_world), beforeLegacySnap, 'Legacy extensionSettings.sigea_world MUST remain 100% unmodified');
});

// Gate 04: Bottom dock 4-capsule registration + unified 7 sub-tabs + standalone achievements/worldbook + multi-card auto-collapse
await runGate(4, '底栏 4 胶囊 (选项/着色/数据/欲望)、双端同序 7 子栏、独立成就/词库与多卡防长屏折叠', async () => {
    indexMod.registerVanessaVoidCoreTab();
    assert.deepEqual(dockMod.VOID_CORE_TABS.map(t => t.id), ['choices', 'colorizer', 'database', 'desire']);
    const desireTab = dockMod.VOID_CORE_TABS.find(t => t.id === 'desire');
    assert.equal(desireTab.label, '欲望');

    const expected7 = ['control', 'style', 'systems', 'simulation', 'status', 'darkweb', 'quick'];
    assert.deepEqual(workspaceMod.VDE_ENGINE_TABS.map(t => t.id), expected7, 'Panel engine sub-tabs must match exact v1.2.0 7-tab order');
    assert.deepEqual(workspaceMod.VDE_DOCK_TABS.map(t => t.id), expected7, 'Dock sub-tabs must match exact v1.2.0 7-tab order');

    const cssText = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.ok(cssText.includes('.sw-void-core-dock[data-tab-count="4"] .sw-vc-lbl-extra'), 'style.css must hide extra db char at 4 tabs on mobile');
    assert.ok(cssText.includes('.vde-toy-drawer'), 'style.css must define .vde-toy-drawer');
    assert.ok(cssText.includes('.vde-spoiler-mask'), 'style.css must define anti-spoiler .vde-spoiler-mask');

    // Enable 3 statusbar systems to verify multi-card auto-collapse (1st status card open, 2nd & 3rd collapsed)
    const de = engineMod.getDesireState();
    de.enabledSystems.A1_evil_woman = true;
    de.enabledSystems.A5_fertility_cycle = true;
    de.enabledSystems.A8_corruption_7stage = true;
    de.uiState.drawerTab = 'status';
    de.uiState.expandedCards = {};

    const pane = drawerMod.renderDesireDrawerPane({ showToast() {}, dock: dockMod.OptionDock });
    assert.equal(pane.innerHTML.includes('vde-dock-quick-icons'), false, 'Dock header must NOT render vde-dock-quick-icons');
    assert.equal(pane.innerHTML.includes('open-worldbook-page'), false, 'Dock header must NOT render open-worldbook-page button');
    assert.equal(pane.innerHTML.includes('expand-to-panel'), false, 'Dock header must NOT render expand-to-panel button');
    assert.ok(pane.innerHTML.includes('恶女双边 RPG 战斗状态栏'), 'A1 RPG status card must render');
    assert.ok(pane.innerHTML.includes('A5 生理周期与受孕检定卡'), 'A5 fertility status card must render');
    assert.ok(pane.innerHTML.includes('渐进堕落调教阶段锁与六象限矩阵'), 'A8 corruption status card must render');
    assert.ok(pane.innerHTML.includes('12 热区人体开发度档案'), '12-hotzone silhouette card must render');
    assert.equal(pane.innerHTML.includes('vde-sys-strip'), false, 'Status tab must remove obsolete STATUS_SYS_STRIP');
    const openStatusCards = (pane.innerHTML.match(/class="vde-stat-card is-open"/g) || []).length;
    assert.equal(openStatusCards, 1, 'When >=2 status cards active, strictly the 1st card defaults open while others collapse');

    // Verify all 7 isomorphic sub-tabs render cleanly in dock mode
    for (const dtab of expected7) {
        de.uiState.drawerTab = dtab;
        const p = drawerMod.renderDesireDrawerPane({ showToast() {}, dock: dockMod.OptionDock });
        assert.ok(p.innerHTML.length > 150, `Drawer sub-tab ${dtab} should render non-empty HTML`);
    }

    // Verify standalone Achievements & Worldbook pages render cleanly
    const achHtml = workspaceMod.renderStandaloneAchievementsHtml();
    assert.ok(achHtml.includes('408') && achHtml.includes('全局成就进度'), 'Standalone achievements page must render 408 progress');
    const wbHtml = workspaceMod.renderStandaloneWorldbookHtml();
    assert.ok(wbHtml.includes('内置主世界书') && wbHtml.includes('22,769'), 'Standalone worldbook page must render 22,769 builtin status');
});

// Gate 05: 30 System Suites batch toggle, suite.mutexPairs (A1 7 identities & advantage/disadvantage), standaloneSubModes, red-lock, V9 reset
await runGate(5, '30套系统整套启停、suite.mutexPairs 自动互斥、独立世界观单开、红锁与 V9 基线复位', async () => {
    const mockBook = { entries: {} };
    const allSuiteUids = new Set([...registryMod.V9_DEFAULT_ENABLED_UIDS]);
    for (const s of Object.values(registryMod.SYSTEM_SUITES_14)) {
        for (const u of (s.allUids || [])) allSuiteUids.add(u);
    }
    for (const u of allSuiteUids) {
        mockBook.entries[String(u)] = {
            uid: u,
            comment: registryMod.V10_4_UID_LABELS[String(u)] || `条目 ${u}`,
            key: ['测试触发'],
            keysecondary: [],
            content: `内容 #${u}`,
            disable: !registryMod.V9_DEFAULT_ENABLED_UIDS.includes(u),
            delayUntilRecursion: 2,
            preventRecursion: true,
        };
    }

    const editCalls = [];
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
        const body = JSON.parse(init?.body || '{}');
        if (url === '/api/worldinfo/get') return { ok: true, json: async () => mockBook };
        if (url === '/api/worldinfo/edit') { editCalls.push(body); return { ok: true, json: async () => ({ ok: true }) }; }
        return { ok: false, status: 404 };
    };

    try {
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        wbBridgeMod.setDetectedBookForTest('NSFW世界书_终极五骨架重构版_v10', true);

        // A2 Stealth Cuckold: all 24 core ON, all 24 OFF
        const a2On = engineMod.DesireEngine.toggleSystemSuite('A2_stealth_cuckold', true, { immediateSync: true });
        await a2On.syncPromise;
        assert.equal(registryMod.SYSTEM_SUITES_14.A2_stealth_cuckold.coreUids.length, 24);
        for (const u of registryMod.SYSTEM_SUITES_14.A2_stealth_cuckold.coreUids) {
            assert.equal(mockBook.entries[String(u)].disable, false, `A2 core UID ${u} must be enabled`);
        }
        const a2Off = engineMod.DesireEngine.toggleSystemSuite('A2_stealth_cuckold', false, { immediateSync: true });
        await a2Off.syncPromise;
        for (const u of registryMod.SYSTEM_SUITES_14.A2_stealth_cuckold.allUids) {
            assert.equal(mockBook.entries[String(u)].disable, true, `A2 UID ${u} must be disabled on suite OFF`);
        }

        // B1 Sex Currency: 6 core ON + individual sub-toggle 9597 + mutex with 9596
        const b1On = engineMod.DesireEngine.toggleSystemSuite('B1_sex_currency', true, { immediateSync: true });
        await b1On.syncPromise;
        assert.equal(registryMod.SYSTEM_SUITES_14.B1_sex_currency.coreUids.length, 6);
        assert.equal(mockBook.entries['9590'].disable, false);
        assert.equal(mockBook.entries['9597'].disable, true);
        await engineMod.DesireEngine.toggleUid(9597, true, { immediateSync: true }).syncPromise;
        assert.equal(mockBook.entries['9597'].disable, false, 'B1 sub-switch 9597 should toggle independently');

        // A1 Evil Woman: exact 17 unique core ON, 63 unique total, optional sub-entries remain OFF
        const a1On = engineMod.DesireEngine.toggleSystemSuite('A1_evil_woman', true, { immediateSync: true });
        await a1On.syncPromise;
        assert.equal(new Set(registryMod.SYSTEM_SUITES_14.A1_evil_woman.coreUids).size, 17);
        assert.equal(new Set(registryMod.SYSTEM_SUITES_14.A1_evil_woman.allUids).size, 63);
        assert.equal(mockBook.entries['9501'].disable, false);
        assert.equal(mockBook.entries['9503'].disable, false);
        assert.equal(mockBook.entries['9502'].disable, true);

        // suite.mutexPairs test #1 — A1 7 starter identities single-select mutex (re-indexed 14003 vs 14004)
        const id1 = engineMod.DesireEngine.toggleUid(14003, true, { immediateSync: true });
        await id1.syncPromise;
        assert.equal(engineMod.DesireEngine.isUidEnabled(14003), true);
        assert.equal(mockBook.entries['14003'].disable, false);
        const id2 = engineMod.DesireEngine.toggleUid(14004, true, { immediateSync: true });
        await id2.syncPromise;
        assert.equal(engineMod.DesireEngine.isUidEnabled(14004), true);
        assert.equal(engineMod.DesireEngine.isUidEnabled(14003), false, 'Enabling identity 14004 MUST auto-disable mutex identity 14003');
        assert.equal(mockBook.entries['14003'].disable, true);
        assert.equal(mockBook.entries['14004'].disable, false);

        // NEW: suite.mutexPairs test #2 — A1 advantage/disadvantage mutex (9515 vs 9504)
        await engineMod.DesireEngine.toggleUid(9515, true, { immediateSync: true }).syncPromise;
        assert.equal(engineMod.DesireEngine.isUidEnabled(9515), true);
        await engineMod.DesireEngine.toggleUid(9504, true, { immediateSync: true }).syncPromise;
        assert.equal(engineMod.DesireEngine.isUidEnabled(9504), true);
        assert.equal(engineMod.DesireEngine.isUidEnabled(9515), false, 'Enabling 9504 MUST auto-disable opposing mutex UID 9515');

        // NEW: standaloneSubModes (B5_worldviews_802c) — turns ON only the 1st worldview when none active
        const b5w = registryMod.SYSTEM_SUITES_14.B5_worldviews_802c;
        await engineMod.DesireEngine.toggleSystemSuite('B5_worldviews_802c', true, { immediateSync: true }).syncPromise;
        const b5OnList = b5w.allUids.filter(u => engineMod.DesireEngine.isUidEnabled(u));
        assert.equal(b5OnList.length, 1, 'B5_worldviews_802c master ON should enable only 1st sub-worldview by default');
        assert.equal(b5OnList[0], b5w.allUids[0]);
        await engineMod.DesireEngine.toggleSystemSuite('B5_worldviews_802c', false, { immediateSync: true }).syncPromise;
        assert.equal(b5w.allUids.some(u => engineMod.DesireEngine.isUidEnabled(u)), false, 'B5_worldviews_802c OFF must turn off all 12 worldviews');

        // B7 Xiuse Red-Lock guard
        const blocked = engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', true);
        assert.equal(blocked.ok, false);
        assert.equal(blocked.requireRedLock, true);
        assert.equal(mockBook.entries['4074'].disable, true);
        const unlocked = engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', true, { redLockConfirmed: true, immediateSync: true });
        await unlocked.syncPromise;
        assert.equal(unlocked.ok, true);
        assert.equal(mockBook.entries['4074'].disable, false);

        // Isomorphic panel sub-tabs render check (zero 原文 buttons, zero select-wb)
        const de = engineMod.getDesireState();
        for (const tab of ['control', 'style']) {
            const html = modalMod.DesireMasterModal.buildMasterHtml(tab);
            assert.ok(html.includes('vde-left-rail') && html.includes('vde-canvas'), `Panel ${tab} must render left rail + canvas`);
            assert.equal(html.includes('原文'), false, `Panel ${tab} switch rows must NOT contain 原文 mis-tap button`);
        }
        for (const tab of ['systems', 'simulation', 'darkweb']) {
            const html = modalMod.DesireMasterModal.buildMasterHtml(tab);
            assert.equal(html.includes('原文'), false, `Panel ${tab} switch rows must NOT contain 原文 mis-tap button`);
        }
        const wbHtml = modalMod.DesireMasterModal.buildMasterHtml('worldbook');
        assert.equal(wbHtml.includes('select-wb'), false, 'Built-in 词库 tab must remove manual select-wb dropdown');
        assert.equal(wbHtml.includes('rescan-wb'), false, 'Built-in 词库 tab must remove rescan-wb button');
        assert.ok(wbHtml.includes('内置主世界书') && wbHtml.includes('22,769'), 'Built-in 词库 tab must display integrated 22,769 status card');

        // V9 baseline reset restores exact 42 clean BG enabled UIDs (non-BG/red-lock pools & UID 9400 excluded in v1.4.2)
        const resetRes = engineMod.DesireEngine.resetToV9Baseline({ immediateSync: true });
        await resetRes.syncPromise;
        const enabledNow = Object.entries(de.uidStates).filter(([, v]) => Boolean(v)).map(([k]) => Number(k));
        assert.equal(enabledNow.length, 42, 'V9 baseline reset must leave exact 42 clean BG UIDs enabled');
        assert.ok(editCalls.length >= 5);
    } finally {
        globalThis.fetch = prevFetch;
    }
});

// Gate 06: Built-in 11x50 Worldbook Reader/Editor with Unknown-Field Preservation & Decoupled Pinning
await runGate(6, '内置世界书 11×50 分闸词条分页阅读、原地保存保留未知字段与外穿/局部单品分离钉选', async () => {
    const mockBook = {
        entries: {
            '2001': {
                uid: 2001,
                comment: '【女仆装】哥特黑蕾丝围裙女仆服',
                key: ['女仆装', '⟦L1_2⟧', '⟦L2_2_1⟧'],
                keysecondary: ['侍奉'],
                content: '黑色短裙女仆装配白色蕾丝荷叶边围裙。',
                disable: false,
                constant: false,
                position: 4,
                depth: 3,
                order: 120,
                delayUntilRecursion: 2,
                customUnknownField: 'MUST_STAY_INTACT',
            },
            '3001': {
                uid: 3001,
                comment: '【丝袜】15D吊带超薄黑丝',
                key: ['黑丝', '⟦L1_3⟧', '⟦L2_3_1⟧'],
                keysecondary: [],
                content: '大腿根部蕾丝防滑边吊带黑丝。',
                disable: false,
                delayUntilRecursion: 1,
            },
        },
    };
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
        if (url === '/api/worldinfo/get') return { ok: true, json: async () => mockBook };
        if (url === '/api/worldinfo/edit') return { ok: true, json: async () => ({ ok: true }) };
        return { ok: false, status: 404 };
    };

    try {
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        wbBridgeMod.setDetectedBookForTest('NSFW世界书_终极五骨架重构版_v10', true);

        const listed = await wbBridgeMod.listDesireWorldbookEntries({ l2Token: '⟦L2_2_1⟧', page: 1, pageSize: 25 });
        assert.equal(listed.ok, true);
        assert.equal(listed.total, 1);
        assert.equal(listed.items[0].uid, 2001);

        const saved = await wbBridgeMod.updateEntryByUid(2001, {
            content: '黑色短裙女仆装配白色蕾丝荷叶边围裙与系带颈环。',
            key: ['女仆装', '哥特女仆', '⟦L1_2⟧', '⟦L2_2_1⟧'],
        });
        assert.equal(saved.ok, true);
        assert.equal(mockBook.entries['2001'].delayUntilRecursion, 2, 'delayUntilRecursion MUST be preserved');
        assert.equal(mockBook.entries['2001'].customUnknownField, 'MUST_STAY_INTACT', 'Unknown fields MUST be preserved');
        assert.ok(mockBook.entries['2001'].content.includes('系带颈环'));

        engineMod.DesireEngine.pinOuterOutfit({ uid: 2001, title: '哥特黑蕾丝女仆服', content: mockBook.entries['2001'].content });
        engineMod.DesireEngine.pinAccessoryItem({ uid: 3001, title: '15D吊带黑丝', content: '大腿根蕾丝边' });
        engineMod.DesireEngine.pinAccessoryItem({ id: 'acc_glasses', title: '细框黑边眼镜', content: '鼻梁微滑' });
        engineMod.DesireEngine.pinAccessoryItem({ id: 'acc_gloves', title: '蕾丝长手套', content: '过肘露指' });
        engineMod.DesireEngine.pinAccessoryItem({ id: 'acc_collar', title: '皮质铃铛项圈', content: '微响' });
        const de = engineMod.getDesireState();
        assert.equal(de.pinnedOuterOutfit.title, '哥特黑蕾丝女仆服');
        assert.equal(de.pinnedAccessories.length, 3, 'Decoupled accessories cap strictly at 3 stacked items');
        assert.equal(de.pinnedAccessories.some(a => a.title === '皮质铃铛项圈'), true);
    } finally {
        globalThis.fetch = prevFetch;
    }
});

// Gate 07: Lossless Data Counts Verification (163 prose / 32 suites / 6 extra packs / 20-class 111-usage toys / 408 / 481 / 173 / 630 / 575 / 11x50)
await runGate(7, '全量无损纯数据精确条数校验 (163文风/32套件/6选项包/20类111式玩具/64章调教/408成就/481玩法/173奇物)', () => {
    assert.equal(achMod.ACHIEVEMENTS_408.length, 408);
    assert.equal(achMod.ACHIEVEMENT_CATEGORIES.length, 9);
    assert.equal(playMod.PLAY_CARDS_481.length, 481);
    assert.equal(playMod.PLAY_CARD_CATEGORIES.length, 7);
    assert.equal(x15Mod.X15_DARKWEB_ITEMS.length, 173);
    assert.equal(x15Mod.X15_CATEGORIES.length, 8);
    assert.equal(x15Mod.SESE_GACHA_ITEMS_630.length, 630);
    assert.equal(x15Mod.SESE_GACHA_POOLS.length, 5);
    assert.equal(x15Mod.OUTFIT_MANAGER_575.length, 575);
    assert.equal(registryMod.OUTLET_TREE_11X50.length, 11);
    assert.equal(registryMod.OUTLET_TREE_11X50.reduce((s, x) => s + x.l2.length, 0), 50);
    assert.equal(registryMod.PROSE_STYLES.length, 215);
    assert.equal(registryMod.PROSE_STYLE_FOLDERS.length, 7);
    assert.equal(Object.keys(registryMod.SYSTEM_SUITES_14).length, 32);
    assert.equal(registryMod.FLIRT_643_ROUTER_SPEC.modes.length, 16);
    assert.equal(registryMod.VDE_EXTRA_OPTION_PACKS.length, 6);
    for (const ep of registryMod.VDE_EXTRA_OPTION_PACKS) {
        assert.ok(fcMod.OPTION_PRESET_PACKS.some(p => p.id === ep.id), `OPTION_PRESET_PACKS must include ${ep.id}`);
    }

    // NEW: VDE_FULL_QUICK_REPLIES 20 toy classes & >= 100 variants verification
    const qr = qrFullMod.VDE_FULL_QUICK_REPLIES;
    assert.equal(qr.toyGroups.length, 20, 'toyGroups must contain exact 20 toy classes');
    const totalToyVariants = qr.toyGroups.reduce((sum, g) => sum + (g.variants?.length || 0), 0);
    assert.ok(totalToyVariants >= 100, `Expected >=100 toy variants, got ${totalToyVariants}`);
    assert.equal(qr.extremeGroups.length, 11, 'extremeGroups must contain 11 extreme classes');
    assert.equal(qr.v7TuningVolumes.length, 142, 'v7TuningVolumes must contain 142 chapters');
});

// Gate 08: 4-Mode API Routing & FastChannel <vde_state_patch> Piggyback (Zero Pollution + 0 Extra Requests)
await runGate(8, 'API 四选一路由与 FastChannel <vde_state_patch> 顺风车解析剥离零污染校验', async () => {
    const de = engineMod.getDesireState();
    de.apiMode = 'fast_channel';
    de.enabledSystems.A3_ntr_progression = true;
    de.enabledSystems.A5_fertility_cycle = true;
    assert.equal(engineMod.DesireEngine.shouldPiggybackFastChannel(), true);

    storageMod.userState.fastChannelApiMode = 'dedicated';
    storageMod.userState.fastChannelApiConfig = {
        apiType: 'openai',
        baseUrl: 'https://mock-fc.example/v1',
        apiKey: 'sk-test-fc',
        model: 'gemini-2.5-flash',
        temperature: 0.25,
    };

    const payloadMeta = fcMod.buildFastChannelPayload({
        apiConfig: fcMod.resolveFastChannelApiConfig(),
        origProse: '艾薇尔低头按灭手机，“只是公务讯息。”',
        protagonistName: '希恩',
        enabledSlots: fcMod.getOptionSlots().filter(s => s.enabled),
        wantColorize: true,
        wantChoices: true,
    });
    assert.ok(payloadMeta.body.messages[0].content.includes('<vde_state_patch>'), 'FastChannel prompt must piggyback Task 3 <vde_state_patch>');

    let llmHttpCalls = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
        if (String(url).includes('/api/worldinfo/')) {
            return { ok: false, status: 404, json: async () => ({}) };
        }
        llmHttpCalls++;
        const combinedReply = [
            '<sigea_choices>',
            '1. 希恩顺手替她倒了杯热茶，“这么晚还有公务？”',
            '2. 希恩假装没留意屏幕微光，靠在椅背静静打量她。',
            '</sigea_choices>',
            '<sigea_roles>',
            'D1=艾薇尔',
            '</sigea_roles>',
            '<vde_state_patch>{"character":"艾薇尔","mood":"微慌强撑","defenseDelta":-6,"ntrStage":1,"ntrWaveringDelta":10,"silentTrace":"屏幕反光下迅速按灭手机","tempoTier":"interlude","tempoGuidance":"维持调味穿插档，暂不直接挑破讯息内容"}</vde_state_patch>',
        ].join('\n');
        return {
            ok: true,
            headers: { get: () => 'application/json' },
            text: async () => JSON.stringify({ choices: [{ message: { content: combinedReply }, finish_reason: 'stop' }] }),
            json: async () => ({ choices: [{ message: { content: combinedReply }, finish_reason: 'stop' }] }),
        };
    };

    try {
        fcMod.FastChannel.clearCompletedFloors();
        stContext.chat[0].mes = '艾薇尔低头按灭手机，“只是公务讯息。”';
        stContext.chat[0].extra = {};
        const rec = await fcMod.FastChannel.runForFloor(0, { mode: 'both', force: true });
        assert.equal(llmHttpCalls, 1, 'Piggyback MUST complete in strictly 1 FastChannel LLM HTTP request (+0 extra)');
        assert.equal(rec.choices.length, 2, 'Choices must parse cleanly without patch pollution');
        assert.equal(rec.choices.some(c => c.includes('vde_state_patch')), false);
        assert.ok(Array.isArray(rec.spans) && rec.spans.length >= 1, 'Colorizer spans must remain intact');

        const dossier = engineMod.ensureCharacterDossier('艾薇尔');
        assert.equal(dossier.surface.mood, '微慌强撑');
        assert.equal(dossier.ntr.mindDefenseStage, 1);
        assert.ok(dossier.ntr.silentTraces.includes('屏幕反光下迅速按灭手机'));
        assert.equal(de.tempoState.tier, 'interlude');

        de.apiMode = 'none';
        const beforeNone = llmHttpCalls;
        await engineMod.DesireEngine.onFloorGenerated(0, 0, '她面颊微红地别过脸去。');
        assert.equal(llmHttpCalls, beforeNone, 'apiMode=none must execute strictly 0 LLM HTTP requests');

        de.apiMode = 'dedicated';
        de.dedicatedApi = { apiType: 'openai', baseUrl: 'https://mock-ded.example/v1', apiKey: 'sk-ded', model: 'ded-model', temperature: 0.3 };
        const beforeDed = llmHttpCalls;
        const dedRes = await engineMod.DesireEngine.onFloorGenerated(0, 0, '她低声喘息着拉紧了衣领。');
        assert.equal(llmHttpCalls, beforeDed + 1, 'apiMode=dedicated must execute 1 merged background call');
        assert.ok(dedRes.apiPatch && dedRes.apiPatch.tempoTier === 'interlude');
    } finally {
        globalThis.fetch = prevFetch;
    }
});

// Gate 09: Depth-Pinned Prompt Stack, Dynamic Container Sniffing, C2 Flirt Router, A8 Matrix, Floor Parser & A5 Cycle Math
await runGate(9, '提示词栈、动态容器嗅探零污染锁、情话6.4.3路由、七阶双轨锁、楼层解析与 A5 受孕公式', () => {
    const de = engineMod.getDesireState();
    de.engineMasterEnabled = true;
    de.roleGuardrails['安琳'] = 'block';
    de.roleGuardrails['艾薇尔'] = 'focus';
    de.enabledSystems.A2_stealth_cuckold = true;
    de.enabledSystems.A3_ntr_progression = true;
    de.enabledSystems.A5_fertility_cycle = true;
    de.enabledSystems.C2_flirt_643_router = true;
    de.enabledSystems.A8_corruption_7stage = true;
    de.contrastAxes.ax_01 = 3;
    engineMod.DesireEngine.setMicroField('flow', 'push_nsfw');
    engineMod.DesireEngine.pinOuterOutfit({ title: '暗红真丝晚礼服', content: '露背高开叉' });

    // 9a. Bare Markdown history in auto mode MUST NOT leak </content>
    storageMod.userState.containerCompatMode = 'auto';
    stContext.chat[0].mes = '艾薇尔垂眼整理袖口，轻声应答。';
    const bareRes = composerMod.syncDesirePrompts();
    assert.equal(bareRes.d0.includes('</content>'), false, 'Bare Markdown history in auto mode must NOT leak </content>');
    assert.ok(bareRes.d0.includes('保持当前预设原有 Markdown 格式'), 'Bare Markdown auto mode must guide plain Markdown placement');

    // 9b. When recent AI floor uses <content><hidden> container (or kunlun mode), D0 anchors inside container
    stContext.chat[0].mes = '<content><hidden>艾薇尔垂眼整理袖口。</hidden></content>';
    const { d0, d2 } = composerMod.syncDesirePrompts();
    assert.ok(d0.includes('BLOCK 禁涩隔离令') && d0.includes('安琳'), 'D0 must enforce BLOCK protection');
    assert.ok(d0.includes('预设容器兼容规约') && d0.includes('</content>'), 'D0 must inject container compatibility lock when <content> detected');
    assert.ok(d0.includes('若原角色卡或当前预设本身规定了专属状态栏'), 'D0 must protect card/preset own status panels');
    assert.ok(d0.includes('暗红真丝晚礼服'), 'D0 must include pinned outer outfit');
    assert.ok(d0.includes('本轮微操'), 'D0 must include single-turn micro directive');
    assert.ok(d2.includes('多系统防双份折叠块去重锁') && d2.includes('唯一 1 个合并幕后 <details'), 'D2 must inject anti-duplicate fold lock');
    assert.ok(d2.includes('[DT_STYLE:') && d2.includes('[LOCKED_WI_ENTRY_008]'), 'D2 must emit Flirt 6.4.3 router tokens');
    assert.ok(d2.includes('七阶双轨调教阶段锁'), 'D2 must emit A8 corruption stage lock');
    assert.ok(d2.includes('清纯-淫荡') && d2.includes('极致崩塌反差'), 'D2 must synthesize enabled contrast axes');
    assert.ok(d2.includes('生理周期背景状态'), 'D2 must include A5 cycle context');

    // Engine master toggle OFF must clear both D0 & D2
    engineMod.DesireEngine.setEngineMasterEnabled(false);
    assert.equal(composerMod.composeGuardLayerD0(), '');
    assert.equal(composerMod.composeStyleLayerD2(), '');
    engineMod.DesireEngine.setEngineMasterEnabled(true);

    // Burn micro queue: micro clears, pinned outfit stays intact
    engineMod.DesireEngine.clearMicroQueue();
    const afterBurn = composerMod.composeGuardLayerD0();
    assert.equal(afterBurn.includes('本轮微操'), false, 'Single-turn micro must burn cleanly');
    assert.ok(afterBurn.includes('暗红真丝晚礼服'), 'Pinned outer outfit must persist across turns');

    // Zero-API live floor status parser
    const parsed = engineMod.DesireEngine.parseFloorLiveStatus([
        '【玩家状态】LV: 4 HP: 72/120 MP: 65 ATK: 18 DEF: 14 MAG: 16',
        '【敌方状态】（芙蕾雅）LV: 9 HP: 160/200 ATK: 30 DEF: 22 MAG: 28',
        '🩶堕落选项🩶 顺势低头贴近她的靴尖',
        '🩵白给选项🩵 放弃抵抗任由她按在椅背',
        '🩷崇拜选项🩷 低声称赞她的压迫气场',
        '🔪探索选项🔪 留意桌角反光的银钥匙',
        '隐奸阶段：4阶 恶堕等级：C级',
        '<nsfw_state_delta>STG: FOREPLAY\nPOS: 靠墙贴近\nWEAR[艾薇尔]: 外层=丝绸长裙半褪 | 内衣=黑色蕾丝 | 下装鞋袜=过膝黑丝 | 饰品=细银颈链\nLOOK[艾薇尔] @锁骨: 泛起浅红吻痕</nsfw_state_delta>',
    ].join('\n'));
    assert.equal(parsed.updated, true);
    const d = engineMod.ensureCharacterDossier('艾薇尔');
    assert.equal(d.evilWoman.playerLv, 4);
    assert.equal(d.evilWoman.playerHp, 72);
    assert.equal(d.evilWoman.fourOptions.fall, '顺势低头贴近她的靴尖');
    assert.equal(d.stealthCuckold.stage, 4);
    assert.equal(d.stealthCuckold.corruptGrade, 'C');
    assert.equal(d.wear.stage, 'FOREPLAY');
    assert.equal(d.wear.outer, '丝绸长裙半褪');
    assert.equal(d.hotzones.clavicle.currentNote, '泛起浅红吻痕');

    // A5 Conception math verification
    const danger = engineMod.calculateConceptionProbability({ day: 14, protection: 'none', fertilityProfile: 'high' });
    const condom = engineMod.calculateConceptionProbability({ day: 14, protection: 'condom', fertilityProfile: 'normal' });
    assert.ok(danger.probability > condom.probability && condom.probability > 0);
    d.cycle.day = 14;
    d.cycle.protection = 'none';
    d.cycle.pregnant = false;
    const rollRes = engineMod.runConceptionCheck('艾薇尔', () => 0.001);
    assert.equal(rollRes.conceived, true);
    assert.equal(d.cycle.pregnant, true);
});

// Gate 10: Read-Only Integrity Audit (Sigea-world untouched)
await runGate(10, '只读边界校验：原版 Sigea-world 仓库零改动', () => {
    const swStatus = execFileSync('git', ['-C', SIGEA_READONLY_REPO, 'status', '-s'], { encoding: 'utf8' }).trim();
    assert.equal(swStatus, '', `Sigea-world MUST remain untouched, found:\n${swStatus}`);
});

// Gate 11: Real-Device K80 Pro 394x853 Polish Assertions (6-tab primary bar + standalone achievements/worldbook, 0px flush bottom dock + upward expand, renamed worldbook score+fingerprint, legacy Sigea-world preemption)
await runGate(11, '真机 394×853 四项专项收口校验 (6页签一级栏与独立成就词库 / 0px贴底向上展开 / 重命名总库识别 / 旧版零冲突接管)', async () => {
    // 11a. 6 two-char primary tabs & standalone pages with no obsolete header popup icon
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules', 'ui_manager.js'), 'utf8');
    assert.equal(uiSrc.includes('id="vde-panel-desire-btn"'), false, 'Obsolete header popup icon #vde-panel-desire-btn must be removed');
    assert.ok(uiSrc.includes('data-target="desire"') && uiSrc.includes('id="page-desire"'), 'Panel must mount desire primary tab and #page-desire container');
    assert.ok(uiSrc.includes('data-target="achievements"') && uiSrc.includes('id="page-achievements"'), 'Panel must mount standalone achievements tab and #page-achievements');
    assert.ok(uiSrc.includes('data-target="worldbook"') && uiSrc.includes('id="page-worldbook"'), 'Panel must mount standalone worldbook tab and #page-worldbook');

    // 11b. 0px flush bottom dock + upward column-reverse expansion rule in style.css
    const cssText = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.match(cssText, /\.mes\s+\.sw-void-core-dock[\s\S]*?margin-bottom:\s*0\s*!important/, 'Dock CSS must enforce 0px flush margin-bottom');
    assert.doesNotMatch(cssText, /\.mes\s+\.sw-void-core-dock\s*\{\s*margin-bottom:\s*26px/, 'Obsolete 26px mobile bottom gap must be removed');
    assert.match(cssText, /\.sw-void-core-dock:not\(\.is-collapsed\)\s*\{[\s\S]*?flex-direction:\s*column-reverse\s*!important/, 'Expanded dock must expand upward via flex-direction: column-reverse');

    // 11c. Renamed worldbook "[A1221_4]🔞 Sigea — 色情指导总库" score 55 + isLikelyV10Book vs normal lorebook rejection
    const renamedBook = '[A1221_4]🔞 Sigea — 色情指导总库';
    const ordinaryLore = '[A1221_1] Sigea — 世界观与地理设定';
    const decoySmallBook = '[A1221_9] 色情指导笔记（仅20条）';
    assert.equal(wbBridgeMod.scoreDesireWorldbookName(renamedBook), 55);
    assert.equal(wbBridgeMod.scoreDesireWorldbookName(ordinaryLore), 0);

    const bigV10Entries = { '0': { uid: 0, disable: false }, '9397': { uid: 9397, disable: true } };
    for (let i = 1; i <= 520; i++) {
        bigV10Entries[String(1000 + i)] = { uid: 1000 + i, disable: false };
    }
    const smallDecoyEntries = { '0': { uid: 0, disable: false }, '9397': { uid: 9397, disable: true } };
    assert.equal(wbBridgeMod.isLikelyV10Book({ entries: bigV10Entries }), true);
    assert.equal(wbBridgeMod.isLikelyV10Book({ entries: smallDecoyEntries }), false);

    const prevFetch = globalThis.fetch;
    const prevWorlds = stContext.worldNames;
    const prevBound = engineMod.getDesireState().boundWorldbookName;
    stContext.worldNames = [ordinaryLore, decoySmallBook, renamedBook];
    stContext.characters[0].data.extensions.world = '';
    engineMod.getDesireState().boundWorldbookName = '';
    globalThis.fetch = async (url, init) => {
        if (url === '/api/worldinfo/get') {
            const { name } = JSON.parse(init?.body || '{}');
            if (name === decoySmallBook) return { ok: true, json: async () => ({ entries: smallDecoyEntries }) };
            if (name === renamedBook) return { ok: true, json: async () => ({ entries: bigV10Entries }) };
        }
        return { ok: false, status: 404 };
    };
    try {
        wbBridgeMod.clearDesireWorldbookCache();
        const st = await wbBridgeMod.detectAndBindDesireWorldbook({ forceRefresh: true });
        assert.equal(st.linked, true, 'Renamed V10 worldbook must auto-bind via score 55 + fingerprint check');
        assert.equal(st.bookName, renamedBook, 'Must bind renamed V10 book while skipping small decoy & ordinary lorebook');
    } finally {
        globalThis.fetch = prevFetch;
        stContext.worldNames = prevWorlds;
        stContext.characters[0].data.extensions.world = 'NSFW世界书_终极五骨架重构版_v10';
        engineMod.getDesireState().boundWorldbookName = prevBound;
    }

    // 11d. Zero-conflict superset preemption of earlier-loaded legacy Sigea-world
    let legacyCleaned = false;
    const prevSw = globalThis.window.SigeaWorld;
    const prevInitFlag = globalThis.window.__SIGEA_WORLD_INITIALIZED__;
    globalThis.window.__SIGEA_WORLD_INITIALIZED__ = false;
    globalThis.window.SigeaWorld = {
        clean() {
            legacyCleaned = true;
            delete globalThis.window.SigeaWorld;
        },
    };
    const didPreempt = indexMod.preemptLegacySigeaWorld();
    assert.equal(didPreempt, true, 'preemptLegacySigeaWorld must detect and clean legacy SigeaWorld');
    assert.equal(legacyCleaned, true, 'Legacy SigeaWorld.clean() must have been called');
    assert.equal(globalThis.window.__SIGEA_WORLD_INITIALIZED__, true, 'Must claim __SIGEA_WORLD_INITIALIZED__ synchronously');
    globalThis.window.SigeaWorld = prevSw;
    globalThis.window.__SIGEA_WORLD_INITIALIZED__ = prevInitFlag;
});

// Gate 12: Purifier <details> rescue + machine-tag stripping + Offline built-in catalog fallback
await runGate(12, 'Purifier 尾随折叠块救援与机读标签剥离 + 离线模式内置词库无报错直查', async () => {
    // 12a. Purifier rescues trailing <details> placed outside </content> and strips <nsfw_state_delta> / <nsfw_char_init> / <vde_state_patch>
    const rawMsg = [
        '<thinking>内部推理忽略</thinking>',
        '<content>',
        '艾薇尔轻声应答，垂眼整理微乱的袖口。',
        '<nsfw_state_delta>STG: TEASE\nWEAR[艾薇尔]: 外层=丝绸衬衫</nsfw_state_delta>',
        '<nsfw_char_init>POS: 窗边站立</nsfw_char_init>',
        '<vde_state_patch>{"mood":"平静"}</vde_state_patch>',
        '</content>',
        '<details><summary>幕后心理暗流</summary>她悄悄攥紧了掌心，留意到对方走近的脚步。</details>',
    ].join('\n');

    const purified = purifierMod.purifyMessage(rawMsg);
    assert.ok(purified.includes('艾薇尔轻声应答'), 'Main story inside <content> must remain');
    assert.ok(purified.includes('幕后心理暗流') && purified.includes('悄悄攥紧了掌心'), 'Trailing <details> outside </content> MUST be rescued');
    assert.equal(purified.includes('nsfw_state_delta'), false, '<nsfw_state_delta> MUST be stripped');
    assert.equal(purified.includes('STG: TEASE'), false, '<nsfw_state_delta> payload MUST be stripped');
    assert.equal(purified.includes('nsfw_char_init'), false, '<nsfw_char_init> MUST be stripped');
    assert.equal(purified.includes('vde_state_patch'), false, '<vde_state_patch> MUST be stripped');

    // FastChannel stripper must strip both machine tags AND <details> behind-the-scenes folds
    const fcClean = projectorMod.stripProseForFastChannel(rawMsg);
    assert.ok(fcClean.includes('艾薇尔轻声应答'), 'FastChannel prose must retain main narrative');
    assert.equal(fcClean.includes('STG: TEASE'), false, 'FastChannel prose must strip <nsfw_state_delta>');
    assert.equal(fcClean.includes('幕后心理暗流'), false, 'FastChannel prose must strip <details> behind fold');

    // 12b. Offline mode listDesireWorldbookEntries & readEntryByUid seamlessly fall back to BUILTIN_OFFLINE_CATALOG
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    try {
        wbBridgeMod.clearDesireWorldbookCache({ resetBinding: true });
        wbBridgeMod.setDetectedBookForTest('', false);
        const prov = await wbBridgeMod.ensureBuiltinWorldbookProvisioned();
        assert.equal(prov.ok, true);
        assert.equal(prov.offlineBuiltin, true);

        const listed = await wbBridgeMod.listDesireWorldbookEntries({ page: 1, pageSize: 25 });
        assert.equal(listed.ok, true, 'Offline listDesireWorldbookEntries must succeed without throwing');
        assert.equal(listed.offlineBuiltin, true);
        assert.ok(listed.total > 0 && listed.items.length > 0, 'Offline catalog must return built-in entries');

        const suiteListed = await wbBridgeMod.listDesireWorldbookEntries({ suiteId: 'A1_evil_woman', page: 1, pageSize: 25 });
        assert.equal(suiteListed.ok, true);
        assert.equal(suiteListed.total, 63, `Offline suite query for A1_evil_woman should list all 63 unique entries, got ${suiteListed.total}`);

        const read0 = await wbBridgeMod.readEntryByUid(0);
        assert.ok(read0 && read0.entry && read0.entry.uid === 0 && read0.offlineBuiltin === true, 'Offline readEntryByUid(0) must return built-in entry');
    } finally {
        globalThis.fetch = prevFetch;
    }
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.2.2 Regression Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) process.exit(1);
