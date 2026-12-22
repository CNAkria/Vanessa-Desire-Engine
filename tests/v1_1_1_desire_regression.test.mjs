// tests/v1_1_1_desire_regression.test.mjs — Comprehensive regression suite for Vanessa Desire Engine v1.1.1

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
const achMod = await import('../modules/desire_data/achievements_408_data.js');
const playMod = await import('../modules/desire_data/play_cards_481_data.js');
const x15Mod = await import('../modules/desire_data/x15_and_gacha_data.js');
const wbBridgeMod = await import('../modules/desire_worldbook_bridge.js');
const engineMod = await import('../modules/desire_engine.js');
const composerMod = await import('../modules/desire_prompt_composer.js');
const drawerMod = await import('../modules/desire_drawer_ui.js');
const modalMod = await import('../modules/desire_master_modal.js');
const dockMod = await import('../modules/option_dock.js');
const fcMod = await import('../modules/fast_channel.js');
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

console.log('=== Vanessa Desire Engine v1.1.1 Comprehensive Regression Suite ===');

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

// Gate 02: Zero exclamation marks, zero age preach terms, zero forbidden slang in authored UI/code files
await runGate(2, '新增/修改模块 UI 文案零感叹号、零年龄说教词、零圈内明面禁用词全扫', () => {
    const targetFiles = [
        'manifest.json',
        'README.md',
        'index.js',
        'settings.html',
        'modules/desire_worldbook_bridge.js',
        'modules/desire_engine.js',
        'modules/desire_prompt_composer.js',
        'modules/desire_drawer_ui.js',
        'modules/desire_master_modal.js',
    ];
    const ageTerms = ['成年', '18+', '十八周岁'];
    const slangTerms = ['魔龙', '白水', '隐龙', '性典', '凝嘤嘤', 'Discord'];

    for (const rel of targetFiles) {
        const text = fs.readFileSync(path.join(rootDir, rel), 'utf8');
        // Zero full-width exclamation anywhere
        assert.equal(text.includes('\uFF01'), false, `${rel} contains full-width exclamation mark`);
        // Zero exclamation inside Chinese/UI strings (match ! preceded by CJK or space inside quotes/HTML)
        const textExclRe = /[\u4e00-\u9fff]!/;
        assert.equal(textExclRe.test(text), false, `${rel} contains exclamation after Chinese text`);
        for (const term of [...ageTerms, ...slangTerms]) {
            assert.equal(text.includes(term), false, `${rel} contains forbidden term: ${term}`);
        }
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, '1.1.1');
    assert.equal(manifest.display_name, '🦋 梵妮莎的欲望引擎 (Sigea伴生全量版)');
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

    // Mutate vanessa_desire_engine and verify legacy sigea_world is 100% untouched
    storageMod.userState.dashboardStyle = 'modern';
    storageMod.saveState();
    assert.equal(JSON.stringify(stContext.extensionSettings.sigea_world), beforeLegacySnap, 'Legacy extensionSettings.sigea_world MUST remain 100% unmodified');
});

// Gate 04: Void Core 4-capsule registration + compact in-flow drawer + multi-card auto-collapse
await runGate(4, '虚空核心 4 胶囊注册 (choices/colorizer/database/desire)、窄屏 CSS 与轻抽屉多卡防长屏折叠', async () => {
    indexMod.registerVanessaVoidCoreTab();
    assert.deepEqual(dockMod.VOID_CORE_TABS.map(t => t.id), ['choices', 'colorizer', 'database', 'desire']);

    // Verify narrow-screen 4-capsule CSS rules & safe-area modal rules
    const cssText = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.ok(cssText.includes('.sw-void-core-dock[data-tab-count="4"] .sw-vc-lbl-extra'), 'style.css must hide extra db char at 4 tabs on mobile');
    assert.ok(cssText.includes('max-height: min(310px, 42dvh)'), 'Compact drawer must cap height to min(310px, 42dvh)');
    assert.ok(cssText.includes('top: max(52px, calc(env(safe-area-inset-top, 0px) + 10px))'), 'Master modal must reserve >=52px Android statusbar safe area');
    assert.ok(cssText.includes('z-index: 2147483600'), 'Master modal z-index must be 2147483600');

    // Enable 3 statusbar systems to verify multi-card auto-collapse (1st open, 2nd & 3rd collapsed)
    const de = engineMod.getDesireState();
    de.enabledSystems.A1_evil_woman = true;
    de.enabledSystems.A5_fertility_cycle = true;
    de.enabledSystems.A6_purity_achievements = true;
    de.uiState.drawerTab = 'status';
    de.uiState.expandedCards = {};

    const pane = drawerMod.renderDesireDrawerPane({ showToast() {}, dock: dockMod.OptionDock });
    assert.ok(pane.innerHTML.includes('⤢ 完整总控台'));
    assert.ok(pane.innerHTML.includes('① 恶女四维博弈与压榨卡'));
    assert.ok(pane.innerHTML.includes('② A5 生理周期与受孕检定卡'));
    assert.ok(pane.innerHTML.includes('③ A6 表里双面·12热区与408成就'));
    const openCount = (pane.innerHTML.match(/vde-stat-card is-open/g) || []).length;
    assert.equal(openCount, 1, 'When >=2 status cards active, strictly the 1st card defaults open while others collapse to summary strips');

    // Check all 4 mini tabs render cleanly
    for (const dtab of ['micro', 'play', 'quick']) {
        de.uiState.drawerTab = dtab;
        const p = drawerMod.renderDesireDrawerPane({ showToast() {}, dock: dockMod.OptionDock });
        assert.ok(p.innerHTML.length > 100, `Drawer sub-tab ${dtab} should render non-empty HTML`);
    }
});

// Gate 05: 14 System Suites batch toggle (A2 23 core, B1 6 core + 5 sub, A1 15 core + 37 sub), A3 NTR variants, B7 red-lock, V9 reset
await runGate(5, 'A+C 4大分页渲染、14大系统整套启停 (A1/A2/A3/B1/B7红锁) 与 V9 56-UID 基线复位', async () => {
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
        wbBridgeMod.clearDesireWorldbookCache();
        wbBridgeMod.setDetectedBookForTest('NSFW世界书_终极五骨架重构版_v10', true);

        // A2 Stealth Cuckold: 23 core ON, 24 all OFF
        await engineMod.DesireEngine.toggleSystemSuite('A2_stealth_cuckold', true, { immediateSync: true });
        assert.equal(registryMod.SYSTEM_SUITES_14.A2_stealth_cuckold.coreUids.length, 23);
        for (const u of registryMod.SYSTEM_SUITES_14.A2_stealth_cuckold.coreUids) {
            assert.equal(mockBook.entries[String(u)].disable, false, `A2 core UID ${u} must be enabled`);
        }
        await engineMod.DesireEngine.toggleSystemSuite('A2_stealth_cuckold', false, { immediateSync: true });
        for (const u of registryMod.SYSTEM_SUITES_14.A2_stealth_cuckold.allUids) {
            assert.equal(mockBook.entries[String(u)].disable, true, `A2 UID ${u} must be disabled on suite OFF`);
        }

        // B1 Sex Currency: 6 core ON + individual sub-toggle 9597 (服务方限定女)
        await engineMod.DesireEngine.toggleSystemSuite('B1_sex_currency', true, { immediateSync: true });
        assert.equal(registryMod.SYSTEM_SUITES_14.B1_sex_currency.coreUids.length, 6);
        assert.equal(mockBook.entries['9590'].disable, false);
        assert.equal(mockBook.entries['9597'].disable, true);
        await engineMod.DesireEngine.toggleUid(9597, true, { immediateSync: true });
        assert.equal(mockBook.entries['9597'].disable, false, 'B1 sub-switch 9597 should toggle independently');

        // A1 Evil Woman: 15 core ON, 37 optional sub-entries remain OFF until individually enabled
        await engineMod.DesireEngine.toggleSystemSuite('A1_evil_woman', true, { immediateSync: true });
        assert.equal(registryMod.SYSTEM_SUITES_14.A1_evil_woman.coreUids.length, 15);
        assert.equal(registryMod.SYSTEM_SUITES_14.A1_evil_woman.allUids.length, 52);
        assert.equal(mockBook.entries['9503'].disable, false);
        assert.equal(mockBook.entries['9501'].disable, true);

        // B7 Xiuse Red-Lock guard
        const blocked = await engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', true);
        assert.equal(blocked.ok, false);
        assert.equal(blocked.requireRedLock, true);
        assert.equal(mockBook.entries['4074'].disable, true);
        const unlocked = await engineMod.DesireEngine.toggleSystemSuite('B7_xiuse_society', true, { redLockConfirmed: true, immediateSync: true });
        assert.equal(unlocked.ok, true);
        assert.equal(mockBook.entries['4074'].disable, false);

        // Master modal 4 tabs render check
        const de = engineMod.getDesireState();
        for (const tab of ['tab1', 'tab2', 'tab3', 'tab4']) {
            de.uiState.masterTab = tab;
            const html = modalMod.DesireMasterModal.buildMasterHtml();
            assert.ok(html.includes('vde-mm-left-rail') && html.includes('vde-mm-canvas'), `Master modal ${tab} must render A+C layout`);
        }

        // V9 baseline reset restores exact 56 enabled UIDs
        await engineMod.DesireEngine.resetToV9Baseline({ immediateSync: true });
        const enabledNow = Object.entries(de.uidStates).filter(([, v]) => Boolean(v)).map(([k]) => Number(k));
        assert.equal(enabledNow.length, 56, 'V9 baseline reset must leave exact 56 UIDs enabled');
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
        wbBridgeMod.clearDesireWorldbookCache();
        wbBridgeMod.setDetectedBookForTest('NSFW世界书_终极五骨架重构版_v10', true);

        const listed = await wbBridgeMod.listDesireWorldbookEntries({ l2Token: '⟦L2_2_1⟧', page: 1, pageSize: 25 });
        assert.equal(listed.ok, true);
        assert.equal(listed.total, 1);
        assert.equal(listed.items[0].uid, 2001);

        // Edit entry in place & verify unknown fields survive 100%
        const saved = await wbBridgeMod.updateEntryByUid(2001, {
            content: '黑色短裙女仆装配白色蕾丝荷叶边围裙与系带颈环。',
            key: ['女仆装', '哥特女仆', '⟦L1_2⟧', '⟦L2_2_1⟧'],
        });
        assert.equal(saved.ok, true);
        assert.equal(mockBook.entries['2001'].delayUntilRecursion, 2, 'delayUntilRecursion MUST be preserved');
        assert.equal(mockBook.entries['2001'].customUnknownField, 'MUST_STAY_INTACT', 'Unknown fields MUST be preserved');
        assert.ok(mockBook.entries['2001'].content.includes('系带颈环'));

        // Decoupled outer outfit (1 mutex slot) + accessories (up to 3 stacked)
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

// Gate 07: Lossless Data Counts Verification (408 / 481 / 173 / 630 / 575 / 11x50 / 84 prose / 3 extra option packs)
await runGate(7, '全量无损纯数据精确条数校验 (408成就/481玩法/173奇物/630百宝箱/575穿搭/11×50/3倾向包)', () => {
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
    assert.equal(registryMod.PROSE_STYLES.length, 84);
    assert.equal(registryMod.PROSE_STYLE_FOLDERS.length, 7);
    assert.equal(registryMod.VDE_EXTRA_OPTION_PACKS.length, 3);
    for (const ep of registryMod.VDE_EXTRA_OPTION_PACKS) {
        assert.ok(fcMod.OPTION_PRESET_PACKS.some(p => p.id === ep.id), `OPTION_PRESET_PACKS must include ${ep.id}`);
    }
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

        // Confirm none mode triggers 0 HTTP calls
        de.apiMode = 'none';
        const beforeNone = llmHttpCalls;
        await engineMod.DesireEngine.onFloorGenerated(0, 0, '她面颊微红地别过脸去。');
        assert.equal(llmHttpCalls, beforeNone, 'apiMode=none must execute strictly 0 LLM HTTP requests');

        // Confirm dedicated API mode triggers 1 merged background call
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

// Gate 09: Depth-Pinned Prompt Stack, Multi-System Anti-Duplicate Fold Lock, BLOCK Guardrail, A5 Cycle Math & Micro Burn
await runGate(9, '四层提示词注入栈、BLOCK最高优先级护栏、A2+A3防双份折叠去重锁、A5受孕公式与微操焚毁', () => {
    const de = engineMod.getDesireState();
    de.roleGuardrails['安琳'] = 'block';
    de.roleGuardrails['艾薇尔'] = 'focus';
    de.enabledSystems.A2_stealth_cuckold = true;
    de.enabledSystems.A3_ntr_progression = true;
    de.enabledSystems.A5_fertility_cycle = true;
    de.contrastAxes.ax_01 = 3;
    engineMod.DesireEngine.setMicroField('flow', 'push_nsfw');
    engineMod.DesireEngine.pinOuterOutfit({ title: '暗红真丝晚礼服', content: '露背高开叉' });

    const { d0, d2 } = composerMod.syncDesirePrompts();
    assert.ok(d0.includes('BLOCK 禁涩隔离令') && d0.includes('安琳'), 'D0 must enforce BLOCK protection');
    assert.ok(d0.includes('暗红真丝晚礼服'), 'D0 must include pinned outer outfit');
    assert.ok(d0.includes('本轮微操'), 'D0 must include single-turn micro directive');
    assert.ok(d2.includes('多系统防双份折叠块去重锁') && d2.includes('唯一 1 个合并幕后 <details>'), 'D2 must inject anti-duplicate fold lock when A2+A3 both ON');
    assert.ok(d2.includes('清纯-淫荡') && d2.includes('极致崩塌反差'), 'D2 must synthesize enabled contrast axes');
    assert.ok(d2.includes('生理周期背景状态'), 'D2 must include A5 cycle context');

    // Burn micro queue: micro clears, pinned outfit stays intact
    engineMod.DesireEngine.clearMicroQueue();
    const afterBurn = composerMod.composeGuardLayerD0();
    assert.equal(afterBurn.includes('本轮微操'), false, 'Single-turn micro must burn cleanly');
    assert.ok(afterBurn.includes('暗红真丝晚礼服'), 'Pinned outer outfit must persist across turns');

    // A5 Conception math verification
    const danger = engineMod.calculateConceptionProbability({ day: 14, protection: 'none', fertilityProfile: 'high' });
    const condom = engineMod.calculateConceptionProbability({ day: 14, protection: 'condom', fertilityProfile: 'normal' });
    assert.ok(danger.probability > condom.probability && condom.probability > 0);
    const d = engineMod.ensureCharacterDossier('艾薇尔');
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

// Gate 11: Real-Device K80 Pro 394x853 Polish Assertions (Header 🦋 + 6 tabs, 26px swipe clearance, renamed worldbook score+fingerprint, legacy Sigea-world preemption)
await runGate(11, '真机 394×853 四项专项收口校验 (顶栏🦋防裁切 / 26px翻页避让 / 重命名总库识别 / 旧版零冲突接管)', async () => {
    // 11a. Header 🦋 shortcut button & clean 6-tab bar in ui_manager.js
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules', 'ui_manager.js'), 'utf8');
    assert.ok(uiSrc.includes('id="vde-panel-desire-btn"') && uiSrc.includes('title="打开梵妮莎欲望引擎总控台"'), 'Panel header must mount #vde-panel-desire-btn');
    assert.equal(uiSrc.includes('data-target="desire-modal"'), false, '7th horizontal tab must be removed so 6 tabs never clip at 394px');

    // 11b. 26px bottom swipe-arrow clearance rule in style.css
    const cssText = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.match(cssText, /@media\s*\(max-width:\s*600px\)[\s\S]*?\.mes\s+\.sw-void-core-dock[\s\S]*?margin-bottom:\s*26px/, 'Mobile CSS must add >=26px bottom clearance for < 2/2 > swipe arrows');

    // 11c. Renamed worldbook "[A1221_4]🔞 Sigea — 色情指导总库" score 55 + isLikelyV10Book(UID 0 + UID 9397 + >500 entries) vs normal lorebook rejection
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

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.1.1 Regression Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) process.exit(1);
