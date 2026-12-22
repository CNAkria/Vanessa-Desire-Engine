// tests/v1_1_regression.test.mjs — 12-Gate Automated Regression Suite for Vanessa Desire Engine v1.1.0

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const SIGEA_REPO = 'C:\\Users\\a1722\\.gemini\\antigravity\\scratch\\Sigea-world';
const V10_REGISTRY_PATH = 'F:\\色情世界书\\01_主世界书\\v10_plugin_registry.json';
const V10_WORLDBOOK_PATH = 'F:\\色情世界书\\01_主世界书\\NSFW世界书_终极五骨架重构版_v10.json';
const EXPECTED_V10_SHA256 = '5fe215849d9fa87058bbf4aeb29bace539252f2316c081c62cbbee6562ad1c0f';

const results = [];
async function runTest(num, name, fn) {
    try {
        await fn();
        results.push({ num, name, ok: true });
        console.log(`[PASS ${String(num).padStart(2, '0')}] ${name}`);
    } catch (err) {
        results.push({ num, name, ok: false, err });
        console.error(`[FAIL ${String(num).padStart(2, '0')}] ${name}:`, err?.stack || err);
    }
}

function walkFiles(dir, exts) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === '.git' || entry.name === 'node_modules') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkFiles(full, exts));
        else if (!exts || exts.some(e => entry.name.endsWith(e))) out.push(full);
    }
    return out;
}

// =====================================================================
// Test 01: Syntax & ES Module Dynamic Import Validation
// =====================================================================
let mods = {};
await runTest(1, '语法检查 (node --check) 与全量 ES Module 动态导入', async () => {
    const jsFiles = walkFiles(REPO_ROOT, ['.js', '.mjs']);
    assert.ok(jsFiles.length >= 13, `Expected >= 13 JS/MJS files, got ${jsFiles.length}`);
    for (const f of jsFiles) {
        execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    }

    const importList = [
        ['config', './modules/config.js'],
        ['registry', './modules/v10_registry_data.js'],
        ['storage', './modules/storage.js'],
        ['wbSync', './modules/worldbook_sync.js'],
        ['composer', './modules/prompt_composer.js'],
        ['statusbar', './modules/desire_statusbar.js'],
        ['micro', './modules/micro_director.js'],
        ['wardrobe', './modules/wardrobe_manager.js'],
        ['terminal', './modules/item_play_terminal.js'],
        ['persona', './modules/vanessa_persona.js'],
        ['curtain', './modules/vanessa_curtain.js'],
        ['director', './modules/api_director.js'],
        ['tabsUi', './modules/ui_tabs_renderer.js'],
        ['modsUi', './modules/ui_modules_renderer.js'],
        ['uiManager', './modules/ui_manager.js'],
        ['events', './modules/events.js'],
        ['entry', './index.js'],
    ];

    for (const [alias, rel] of importList) {
        mods[alias] = await import(pathToFileURL(path.join(REPO_ROOT, rel)).href);
        assert.ok(mods[alias], `Module failed to load: ${rel}`);
    }
});

// =====================================================================
// Test 02: Zero Exclamation Marks, Zero Forbidden Jargon, Zero External CDNs
// =====================================================================
await runTest(2, '零感叹号 / 零禁词 / 零外部 CDN 全仓扫描', async () => {
    const files = walkFiles(REPO_ROOT, ['.js', '.html', '.css', '.json', '.md']);
    const forbiddenJargon = new RegExp(['魔' + '龙', '白' + '水', '性' + '典', '凝' + '嘤' + '嘤', '花' + '火', 'Dis' + 'cord'].join('|'), 'i');
    const forbiddenCdn = /googleapis|jsdelivr|cdnjs|unpkg\.com|fontawesome|fonts\.gstatic/i;

    for (const f of files) {
        const text = fs.readFileSync(f, 'utf8');
        const rel = path.relative(REPO_ROOT, f);

        // Zero full-width exclamation anywhere
        assert.equal((text.match(/！/g) || []).length, 0, `Full-width ！ found in ${rel}`);

        // Zero forbidden jargon
        const jHit = text.match(forbiddenJargon);
        assert.equal(jHit, null, `Forbidden jargon "${jHit?.[0]}" found in ${rel}`);

        // Zero forbidden external CDN URLs
        const cHit = text.match(forbiddenCdn);
        assert.equal(cHit, null, `Forbidden CDN "${cHit?.[0]}" found in ${rel}`);

        // In non-JS files, strictly zero ASCII ! (allow only in JS logical operators)
        if (!f.endsWith('.js')) {
            const nonDocText = text.replace(/<!DOCTYPE html>/gi, '');
            assert.equal((nonDocText.match(/!/g) || []).length, 0, `ASCII ! found in ${rel}`);
        } else {
            // In JS files, every ! must be a JS operator (!ident, !(, !==, !=, or inside regex character class [！!])
            const allBang = [...text.matchAll(/!/g)];
            for (const m of allBang) {
                const idx = m.index;
                const prev = text.slice(Math.max(0, idx - 3), idx);
                const next = text.slice(idx, idx + 4);
                const isOp = /^!==|^!=|^![A-Za-z_$(\[]/.test(next) || /\[！$/.test(prev);
                assert.ok(isOp, `Suspicious text ! in ${rel}: ${text.slice(Math.max(0, idx - 15), idx + 15)}`);
            }
        }
    }

    // Repo total size < 2.5 MB
    let totalBytes = 0;
    for (const f of walkFiles(REPO_ROOT)) {
        totalBytes += fs.statSync(f).size;
    }
    assert.ok(totalBytes < 2.5 * 1024 * 1024, `Repo size too large: ${totalBytes} bytes`);
});

// =====================================================================
// Test 03: Zero Namespace Collision & Dual-Running DOM Coexistence with Sigea-world
// =====================================================================
await runTest(3, '与 Sigea-world 命名空间物理隔离及同楼双开共存测试', async () => {
    const { SETTINGS_KEY, CHAT_META_KEY, WARDROBE_DB_NAME, PROMPT_KEYS, INIT_GUARD_KEY, GLOBAL_HANDLE_KEY } = mods.config;
    assert.equal(SETTINGS_KEY, 'vanessa_desire_engine');
    assert.equal(CHAT_META_KEY, 'vanessa_desire_state');
    assert.equal(WARDROBE_DB_NAME, 'vanessa_desire_wardrobe_db');
    assert.equal(INIT_GUARD_KEY, '__VANESSA_DESIRE_ENGINE_INITIALIZED__');
    assert.equal(GLOBAL_HANDLE_KEY, 'VanessaDesireEngine');
    assert.deepEqual(Object.values(PROMPT_KEYS), ['vde_ctrl_prompt', 'vde_director_prompt', 'vde_wardrobe_prompt']);

    // CSS file must not contain any Sigea/Lilith/SGB1 selectors
    const css = fs.readFileSync(path.join(REPO_ROOT, 'style.css'), 'utf8');
    assert.equal(/\.sw-|\.sgb1-|#lilith-|\.sigea-/i.test(css), false, 'Foreign CSS selector leaked into style.css');

    // Simulate a live DOM floor that ALREADY has Sigea-world's sw-void-core-dock mounted
    const children = [];
    const makeFakeNode = (tag, attrs = {}) => {
        const node = {
            tagName: tag.toUpperCase(),
            id: attrs.id || '',
            className: attrs.className || '',
            attrs: { ...attrs },
            children: [],
            parentElement: null,
            textContent: attrs.textContent || '',
            innerHTML: '',
            getAttribute(k) { return this.attrs[k] ?? null; },
            setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); },
            hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
            appendChild(ch) {
                ch.parentElement = this;
                this.children.push(ch);
                return ch;
            },
            insertAdjacentElement(pos, ch) {
                if (pos === 'afterend' && this.parentElement) {
                    const p = this.parentElement;
                    const idx = p.children.indexOf(this);
                    ch.parentElement = p;
                    p.children.splice(idx + 1, 0, ch);
                }
                return ch;
            },
            remove() {
                if (this.parentElement) {
                    const idx = this.parentElement.children.indexOf(this);
                    if (idx >= 0) this.parentElement.children.splice(idx, 1);
                    this.parentElement = null;
                }
            },
            get previousElementSibling() {
                if (!this.parentElement) return null;
                const idx = this.parentElement.children.indexOf(this);
                return idx > 0 ? this.parentElement.children[idx - 1] : null;
            },
            addEventListener() {},
            cloneNode() {
                return {
                    textContent: this.textContent,
                    querySelectorAll() { return []; },
                };
            },
            querySelector(sel) {
                if (sel.includes('sw-void-core')) {
                    return this.children.find(c => c.attrs['data-sw-void-core'] === '1') || null;
                }
                if (sel === '.mes_text') return this.children.find(c => c.className === 'mes_text') || null;
                return null;
            },
            querySelectorAll() { return []; },
        };
        return node;
    };

    const mesText = makeFakeNode('div', { className: 'mes_text', textContent: '这是最新 AI 回复的正文。' });
    const swDock = makeFakeNode('div', { id: 'sgb1-acu-options', className: 'sw-void-core-dock', 'data-sw-void-core': '1' });
    mesText.appendChild(swDock);
    const mesNode = makeFakeNode('div', { className: 'mes', mesid: '5', is_user: 'false', is_system: 'false' });
    mesNode.appendChild(mesText);
    children.push(mesNode);

    const prevDoc = globalThis.document;
    globalThis.document = {
        body: makeFakeNode('body'),
        createElement: (tag) => makeFakeNode(tag),
        getElementById: (id) => {
            for (const c of mesText.children) if (c.id === id) return c;
            return null;
        },
        querySelectorAll: (sel) => {
            if (sel === '#chat .mes') return children;
            if (sel.includes('data-vde-core')) return mesText.children.filter(c => c.attrs['data-vde-core'] === '1');
            return [];
        },
    };

    try {
        mods.storage.resetFallbackStoresForTest();
        const mounted = mods.uiManager.UIManager.mountOrUpdateDock();
        assert.ok(mounted, 'vde-core-dock should mount on AI floor');
        assert.equal(mesText.children.length, 2, 'Both sw-void-core-dock and vde-core-dock must coexist');
        assert.equal(mesText.children[0].id, 'sgb1-acu-options', 'Sigea-world dock must remain untouched');
        assert.equal(mesText.children[1].id, 'vde-core-dock', 'Vanessa dock must mount right after Sigea-world dock');
    } finally {
        globalThis.document = prevDoc;
    }
});

// =====================================================================
// Test 04: V10.3 Registry Completeness & V9 Baseline Default Alignment
// =====================================================================
await runTest(4, 'V10.3 注册表元数据完整性与 V9 黄金基线默认态对齐', async () => {
    const rawReg = JSON.parse(fs.readFileSync(V10_REGISTRY_PATH, 'utf8'));
    const { V10_REGISTRY_META, PROSE_STYLES, PERSONA_VOICES, FLIRT_TONES, BODY_CLOSEUPS, OUTLET_TREE, V10_TABS_SPEC } = mods.registry;

    assert.equal(V10_REGISTRY_META.sha256, EXPECTED_V10_SHA256);
    assert.equal(V10_REGISTRY_META.totalEntries, 9386);
    assert.equal(PROSE_STYLES.length, rawReg.vanessa_v1_1_tabs.tab2_style_camera.prose_styles.length);
    assert.ok(PROSE_STYLES.length >= 66, 'Must include all prose styles from registry');
    assert.equal(PERSONA_VOICES.length, 12);
    assert.equal(FLIRT_TONES.length, 8);
    assert.equal(BODY_CLOSEUPS.length, 7);
    assert.equal(OUTLET_TREE.length, 11);
    const totalL2 = OUTLET_TREE.reduce((acc, l1) => acc + l1.l2.length, 0);
    assert.equal(totalL2, 50);

    // Check all new UIDs 9404..9438 and 9397..9403 exist in metadata
    const allMetaUids = new Set(Object.keys(mods.registry.V10_UID_LABELS).map(Number));
    for (let u = 9397; u <= 9438; u++) {
        assert.ok(allMetaUids.has(u), `Missing new UID ${u} in v10_registry_data.js`);
    }

    // Verify V9 baseline defaults
    const baseStates = mods.config.createV9BaselineUidStates();
    assert.equal(baseStates[0], true, 'UID 0 must default ON');
    assert.equal(baseStates[9400], true, 'UID 9400 brake lock must default ON');
    for (const offUid of [9397, 9398, 9399, 9401, 9402, 9403, 9404, 9405, 9406, 9407, 9408, 9409, 9410, 9411, 9412, 9434, 9435, 9436, 9437, 9438, 4948, 4074, 4951, 4949, 4950]) {
        assert.equal(baseStates[offUid], false, `UID ${offUid} must default OFF in V9 baseline`);
    }
    assert.ok(V10_TABS_SPEC.tab3_systems_pools.system_peach_dice.includes(9438));
});

// =====================================================================
// Test 05: Mutex Rules, Red-Lock Guard & BLOCK Role Protection
// =====================================================================
await runTest(5, '互斥防呆、深渊二级红锁拒绝与 BLOCK 禁涩隔离令测试', async () => {
    mods.storage.resetFallbackStoresForTest();
    mods.wbSync.setDetectedBookForTest('');
    const s = mods.storage.getSettings();

    // Gaze single-select cancelable
    await mods.wbSync.toggleManagedUid(9404);
    assert.equal(s.uidStates[9404], true);
    await mods.wbSync.toggleManagedUid(9405);
    assert.equal(s.uidStates[9404], false, '9405 must disable 9404');
    assert.equal(s.uidStates[9405], true);
    await mods.wbSync.toggleManagedUid(9405);
    assert.equal(s.uidStates[9405], false, 'Clicking active gaze again must cancel back to default');

    // AI cautious (9407) mutex with 9397 & 9402
    await mods.wbSync.toggleManagedUid(9397);
    await mods.wbSync.toggleManagedUid(9402);
    assert.equal(s.uidStates[9397], true);
    assert.equal(s.uidStates[9402], true);
    await mods.wbSync.toggleManagedUid(9407);
    assert.equal(s.uidStates[9407], true);
    assert.equal(s.uidStates[9397], false, '9407 must turn off 9397');
    assert.equal(s.uidStates[9402], false, '9407 must turn off 9402');

    // Red-lock guard refuses without confirmation
    const blockedRes = await mods.wbSync.toggleManagedUid(4951);
    assert.equal(blockedRes.ok, false);
    assert.equal(blockedRes.blockedByRedLock, true);
    assert.equal(s.uidStates[4951], false, 'Red-lock UID 4951 must remain OFF when unconfirmed');

    // Confirmed red-lock allows paired 4948+4074
    const confirmedRes = await mods.wbSync.toggleManagedUid(4948, { redLockConfirmed: true });
    assert.equal(confirmedRes.ok, true);
    assert.equal(s.uidStates[4948], true);
    assert.equal(s.uidStates[4074], true);

    // BLOCK role guardrail & contrast axes
    const cs = mods.storage.getChatState();
    cs.roleTags['安铃'] = 'block';
    cs.roleTags['希尔薇娅'] = 'focus';
    s.contrastAxes.ax_01 = 3;
    const prompt = mods.composer.composeControlPrompt();
    assert.ok(prompt.includes('禁涩隔离令 BLOCK') && prompt.includes('安铃'), 'BLOCK prompt must protect 安铃');
    assert.ok(prompt.includes('焦点特写') && prompt.includes('希尔薇娅'), 'FOCUS prompt must mention 希尔薇娅');
    assert.ok(prompt.includes('清纯-淫荡') && prompt.includes('极致拉满'), 'Contrast axis prompt must render');
});

// =====================================================================
// Test 06: Dual-Channel Sync (Mounted V10 Worldbook vs Standalone Fallback)
// =====================================================================
await runTest(6, '双通道同步：挂载 V10 世界书精准改写 disable 且零重复兜底 vs 未挂载兜底', async () => {
    mods.storage.resetFallbackStoresForTest();
    mods.wbSync.clearWorldbookSyncCache();

    // Case A: Unmounted V10 worldbook -> standalone fallback enabled
    mods.wbSync.setDetectedBookForTest('');
    await mods.wbSync.toggleManagedUid(9410); // Female Dom
    const fallbackPrompt = mods.composer.composeControlPrompt();
    assert.ok(fallbackPrompt.includes('女性主导上位'), 'Fallback directive must appear when V10 worldbook is unmounted');

    // Case B: Mounted V10 worldbook with mock fetch /api/worldinfo/get & /api/worldinfo/edit
    const mockBook = {
        entries: {
            '0': { uid: 0, disable: false },
            '9400': { uid: 9400, disable: false },
            '9410': { uid: 9410, disable: true },
            '9434': { uid: 9434, disable: true },
        },
    };
    const editCalls = [];
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
        const body = JSON.parse(init?.body || '{}');
        if (url === '/api/worldinfo/get') {
            return { ok: true, json: async () => mockBook };
        }
        if (url === '/api/worldinfo/edit') {
            editCalls.push(body);
            return { ok: true, json: async () => ({ ok: true }) };
        }
        return { ok: false, status: 404 };
    };

    try {
        mods.wbSync.setDetectedBookForTest('NSFW世界书_终极五骨架重构版_v10');
        await mods.wbSync.pullStatesFromWorldbook('NSFW世界书_终极五骨架重构版_v10', true);
        const res = await mods.wbSync.toggleManagedUid(9434, { forceValue: true });
        assert.equal(res.syncedToWorldbook, true);
        assert.equal(mockBook.entries['9434'].disable, false, 'Worldbook entry 9434 disable must flip to false');
        assert.equal(editCalls.length, 1, 'Expected 1 /api/worldinfo/edit call');

        // Because 9434 is active in mounted worldbook, composeControlPrompt MUST NOT duplicate fallback text for 9434
        const mountedPrompt = mods.composer.composeControlPrompt();
        assert.equal(mountedPrompt.includes('隐奸全局引擎：凸显台面正经寒暄'), false, 'Mounted worldbook UID must NOT emit duplicate fallback text');
    } finally {
        globalThis.fetch = prevFetch;
        mods.wbSync.setDetectedBookForTest('');
    }

    // Case C: Invalid/unreachable bookName MUST report linked=false and fall back safely
    const prevFetchBad = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    try {
        mods.wbSync.clearWorldbookSyncCache();
        const s = mods.storage.getSettings();
        s.boundWorldbookName = '不存在的无效书名_v999';
        const badStatus = await mods.wbSync.detectAndBindV10Worldbook(true);
        assert.equal(badStatus.linked, false, 'Unverified/failed worldbook fetch MUST report linked=false');
        s.boundWorldbookName = '';
    } finally {
        globalThis.fetch = prevFetchBad;
        mods.wbSync.setDetectedBookForTest('');
    }
});

// =====================================================================
// Test 07: Module 1 (Statusbar) — Menstrual Phases, Conception Math, Flip Edit & Achievements
// =====================================================================
await runTest(7, '单开模块① 档案：28天四阶段生理周期、受孕概率矩阵与成就自动点亮', async () => {
    mods.storage.resetFallbackStoresForTest();
    assert.equal(mods.statusbar.getMenstrualPhase(3).phaseId, 'menstrual');
    assert.equal(mods.statusbar.getMenstrualPhase(9).phaseId, 'follicular');
    assert.equal(mods.statusbar.getMenstrualPhase(14).phaseId, 'ovulation');
    assert.equal(mods.statusbar.getMenstrualPhase(24).phaseId, 'luteal');

    const dangerRaw = mods.statusbar.calculateConceptionProbability(14, 'high', 'raw_creampie');
    const dangerCondom = mods.statusbar.calculateConceptionProbability(14, 'standard', 'condom');
    const safeRaw = mods.statusbar.calculateConceptionProbability(3, 'low', 'raw_creampie');
    assert.ok(Math.abs(dangerRaw.probability - 0.18) < 0.0001, `Expected 0.18, got ${dangerRaw.probability}`);
    assert.ok(dangerRaw.probability > dangerCondom.probability && dangerCondom.probability > safeRaw.probability);

    // Record ejaculation with deterministic roll=0.01 -> triggers pregnancy & achievements
    const dossier = mods.storage.ensureCharacterDossier('希尔薇娅');
    dossier.cycle.day = 14;
    const outcome = mods.statusbar.recordIntimateEjaculation('希尔薇娅', 'raw_creampie', () => 0.01);
    assert.equal(outcome.conceived, true);
    assert.equal(dossier.cycle.pregnant, true);
    const cs = mods.storage.getChatState();
    assert.ok(cs.unlockedAchievements.includes('ach_danger_creampie'));
    assert.ok(cs.unlockedAchievements.includes('ach_pregnant_mark'));

    // Builtin achievement count strictly === 64 & keyword scan
    assert.equal(mods.statusbar.getAllBuiltinAchievements().length, 64, 'Builtin achievements count must equal exactly 64');
    const hits = mods.statusbar.scanTextForAchievements('她隔着黑丝轻轻用脚心夹弄，口中却仍咬住嘴唇不敢出声。');
    assert.ok(hits.length >= 2);

    // applyStatusUpdatePayload must NOT overwrite existing dossier fields with empty strings
    dossier.surface.attitudeToUser = '表面冷淡克制';
    dossier.inner.secretDesire = '暗自期待独处';
    mods.statusbar.applyStatusUpdatePayload({
        character: '希尔薇娅',
        surface: { attitudeToUser: '', title: '酒馆女主人' },
        inner: { secretDesire: '   ', coreFetish: '足袜压迫' },
    });
    assert.equal(dossier.surface.attitudeToUser, '表面冷淡克制', 'Empty string in payload must NOT erase existing attitudeToUser');
    assert.equal(dossier.surface.title, '酒馆女主人');
    assert.equal(dossier.inner.secretDesire, '暗自期待独处', 'Whitespace string in payload must NOT erase existing secretDesire');
    assert.equal(dossier.inner.coreFetish, '足袜压迫');
});

// =====================================================================
// Test 08: Module 2 (Micro Director) — Prompt Assembly & Burn-After-Send vs Lock
// =====================================================================
await runTest(8, '单开模块② 微操台：换挡指令组装、单发即焚复位与跨轮锁定保持', async () => {
    mods.storage.resetFallbackStoresForTest();
    const cs = mods.storage.getChatState();
    cs.microState.sceneAction = 'cuck_near';
    cs.microState.speed = 'variable';
    cs.microState.depth = 'bottom_out';
    cs.microState.attitude = '嘴硬傲娇';
    cs.microState.mirrorView = true;

    const text = mods.micro.buildMicroDirectivePrompt();
    assert.ok(text.includes('快慢变速') || text.includes('忽慢忽快'));
    assert.ok(text.includes('宫颈'));
    assert.ok(text.includes('嘴硬傲娇'));
    assert.ok(text.includes('镜面'));

    // Locked mode keeps directives after send
    cs.microState.locked = true;
    assert.equal(mods.micro.consumeMicroAfterSend(), false);
    assert.equal(cs.microState.attitude, '嘴硬傲娇');

    // Unlocked single-shot burns immediately after send
    cs.microState.locked = false;
    assert.equal(mods.micro.consumeMicroAfterSend(), true);
    assert.equal(mods.micro.countActiveMicroDirectives(cs.microState), 0);
    assert.equal(mods.micro.buildMicroDirectivePrompt(), '');
});

// =====================================================================
// Test 09: Module 3 (Wardrobe) — Pure Clothing 4-Slot Lock & Zero Mutation of chat[].mes
// =====================================================================
await runTest(9, '单开模块③ 衣柜：四槽纯服装锁定按需注入、关闭零注入与原消息零篡改', async () => {
    mods.storage.resetFallbackStoresForTest();
    const cs = mods.storage.getChatState();
    mods.wardrobe.setWardrobeSlotField('outer', mods.wardrobe.OUTER_PRESETS[0].text);
    mods.wardrobe.setWardrobeSlotField('lingerie', mods.wardrobe.LINGERIE_PRESETS[1].text);
    mods.wardrobe.setWardrobeSlotField('hosiery', mods.wardrobe.HOSIERY_PRESETS[0].text);
    mods.wardrobe.setWardrobeSlotField('condition', '裙推腰际内裤拨偏（半穿半脱）');

    // Unlocked -> strictly empty injection
    cs.wardrobe.lockInject = false;
    assert.equal(mods.wardrobe.buildWardrobeLockPrompt(), '');

    // Locked -> clean pure-clothing prompt without modifying any chat message
    cs.wardrobe.lockInject = true;
    const saved = await mods.wardrobe.saveNamedOutfit('测试水手黑丝套', mods.wardrobe.getActiveWardrobeSlot());
    assert.ok(saved && saved.id);
    const list = await mods.wardrobe.listSavedOutfits();
    assert.ok(list.some(o => o.name === '测试水手黑丝套'));

    const mockChat = [{ is_user: true, mes: '原封不动的玩家消息' }];
    const promptStore = {};
    const mockCtx = {
        chat: mockChat,
        name1: '旅行者',
        name2: '希尔薇娅',
        extensionSettings: {},
        chatMetadata: { vanessa_desire_state: cs },
        setExtensionPrompt: (k, v) => { promptStore[k] = v; },
    };
    const prevST = globalThis.SillyTavern;
    globalThis.SillyTavern = { getContext: () => mockCtx };
    try {
        mods.composer.syncAllExtensionPrompts();
        assert.ok(promptStore.vde_wardrobe_prompt.includes('水手服') && promptStore.vde_wardrobe_prompt.includes('15D超薄哑光黑丝'));
        assert.equal(mockChat[0].mes, '原封不动的玩家消息', 'chat[].mes must NEVER be mutated by wardrobe lock');
    } finally {
        globalThis.SillyTavern = prevST;
    }
});

// =====================================================================
// Test 10: Module 4 (X15 Terminal) — Gadget Gacha & Pose Deck Queue Push
// =====================================================================
await runTest(10, '单开模块④ X15 终端：24件奇物盲盒抽取、58款体位抽卡推入微操队列与桃色暗骰', async () => {
    mods.storage.resetFallbackStoresForTest();
    assert.equal(mods.terminal.X15_GADGETS.length, 24);
    const totalPoses = mods.terminal.POSE_DECK_CATEGORIES.reduce((a, b) => a + b.items.length, 0);
    assert.equal(totalPoses, 58);

    const gadget = mods.terminal.rollRandomGadget(() => 0.15);
    const pose = mods.terminal.rollRandomPose('duo_poses', () => 0.25);
    mods.terminal.pushGadgetToMicro(gadget.id);
    mods.terminal.pushPoseToMicro(pose.id);

    const microPrompt = mods.micro.buildMicroDirectivePrompt();
    assert.ok(microPrompt.includes(gadget.name), 'Queued X15 gadget must appear in micro prompt');
    assert.ok(microPrompt.includes(pose.name), 'Queued pose must appear in micro prompt');

    const peachHit = mods.terminal.rollPeachLuckEvent(100, true, () => 0.2);
    assert.equal(peachHit.hit, true);
    assert.ok(peachHit.seed.length > 5);
});

// =====================================================================
// Test 11: Module 5 (Vanessa Curtain) — <parallel_world> Parsing & Isolated Side-Chat
// =====================================================================
await runTest(11, '单开模块⑤ 帷幕：parallel_world 清洗归档与梵妮莎侧聊隔离不污染 chat[]', async () => {
    mods.storage.resetFallbackStoresForTest();
    const rawFloor = '正文描写结束。\n\n<parallel_world>楼下客厅里，她的未婚夫正盯着手机屏幕上未接来电皱起眉头。</parallel_world>';
    const cap = mods.curtain.captureParallelWorldFromFloor(rawFloor, 12);
    assert.equal(cap.captured, 1);
    assert.equal(cap.strippedText, '正文描写结束。');

    const mockChat = [{ is_user: false, mes: '主线楼层内容' }];
    const mockCtx = {
        chat: mockChat,
        name1: '玩家',
        name2: '希尔薇娅',
        extensionSettings: {},
        chatMetadata: {},
        generateQuietPrompt: async () => '她只是嘴上还撑着最后一点体面。\n[CHIP]故意在门外脚步响起时放慢动作\n[CHIP]用微凉指尖挑起她发烫的下颌',
    };
    const prevST = globalThis.SillyTavern;
    globalThis.SillyTavern = { getContext: () => mockCtx };
    try {
        const reply = await mods.curtain.sendVanessaSideMessage('下一轮怎么打破她的矜持');
        assert.ok(reply && reply.text.includes('体面'));
        assert.equal(reply.chips.length, 2);
        assert.equal(mockChat.length, 1, 'Vanessa side-chat MUST NOT push messages into SillyTavern chat[]');
        const cs = mods.storage.getChatState();
        assert.equal(cs.vanessaChat.length, 2, 'Side-chat user+assistant records must live in chatMetadata');
    } finally {
        globalThis.SillyTavern = prevST;
    }

    // Lossless DOM scrub assertion: sw-void-core-dock identity & event listener remain 100% intact
    const makeDomNode = (nodeType, tagName, init = {}) => {
        const n = {
            nodeType,
            tagName: tagName || '',
            className: init.className || '',
            attrs: { ...(init.attrs || {}) },
            nodeValue: init.nodeValue ?? '',
            childNodes: [],
            parentNode: null,
            parentElement: null,
            _listeners: {},
            get children() { return this.childNodes.filter(c => c.nodeType === 1); },
            get textContent() {
                if (this.nodeType === 3) return this.nodeValue;
                return this.childNodes.map(c => c.textContent).join('');
            },
            hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
            appendChild(c) {
                c.parentNode = this;
                c.parentElement = this;
                this.childNodes.push(c);
                return c;
            },
            remove() {
                if (this.parentNode) {
                    const idx = this.parentNode.childNodes.indexOf(this);
                    if (idx >= 0) this.parentNode.childNodes.splice(idx, 1);
                    this.parentNode = null;
                    this.parentElement = null;
                }
            },
            addEventListener(ev, fn) { this._listeners[ev] = fn; },
            querySelector(sel) {
                if (sel === '.mes_text') return this.childNodes.find(c => c.className === 'mes_text') || null;
                return null;
            },
        };
        return n;
    };

    const mesRoot = makeDomNode(1, 'DIV', { className: 'mes' });
    const mesText = makeDomNode(1, 'DIV', { className: 'mes_text' });
    const proseP = makeDomNode(1, 'P');
    proseP.appendChild(makeDomNode(3, '', { nodeValue: '正文保持完整。<parallel_world>门外传来了轻微脚步声。</parallel_world>' }));
    const rawTagEl = makeDomNode(1, 'PARALLEL_WORLD');
    rawTagEl.appendChild(makeDomNode(3, '', { nodeValue: '楼下大厅一片寂静。' }));
    const emptyWrapP = makeDomNode(1, 'P');
    emptyWrapP.appendChild(rawTagEl);

    const swDockNode = makeDomNode(1, 'DIV', { className: 'sw-void-core-dock', attrs: { 'data-sw-void-core': '1' } });
    let swClicked = false;
    swDockNode.addEventListener('click', () => { swClicked = true; });
    swDockNode.appendChild(makeDomNode(3, '', { nodeValue: '<parallel_world>保留保护区文本不被误删</parallel_world>' }));

    mesText.appendChild(proseP);
    mesText.appendChild(emptyWrapP);
    mesText.appendChild(swDockNode);
    mesRoot.appendChild(mesText);

    const scrubbed = mods.events.stripParallelTagFromFloorDom(mesRoot);
    assert.equal(scrubbed, true, 'stripParallelTagFromFloorDom should report true when tags are cleaned');
    assert.equal(proseP.textContent, '正文保持完整。');
    assert.equal(mesText.childNodes.includes(emptyWrapP), false, 'Empty <p> wrapper after tag removal should be removed');
    const survivingSw = mesText.childNodes.find(c => c.className === 'sw-void-core-dock');
    assert.strictEqual(survivingSw, swDockNode, 'sw-void-core-dock object reference MUST stay === identical');
    assert.equal(typeof survivingSw._listeners.click, 'function', 'sw-void-core-dock listener must remain intact');
    survivingSw._listeners.click();
    assert.equal(swClicked, true, 'sw-void-core-dock click handler must still fire');
});

// =====================================================================
// Test 12: Secondary API Tempo Baton (Single-Tier) & Read-Only Integrity of Sigea-world & V10 JSON
// =====================================================================
await runTest(12, '副API单档节奏指挥棒及原资产零改动硬校验 (Sigea-world + V10 SHA-256)', async () => {
    mods.storage.resetFallbackStoresForTest();
    const s = mods.storage.getSettings();
    s.runtimeMode = 'api_director';
    s.uidStates[9435] = true;
    s.systemParams.ntr.tempo = 'smart_3tier';

    const mockCtx = {
        chat: [{ is_user: false, name: '希尔薇娅', mes: '她低头回着消息，手机屏幕一亮又很快按灭。' }],
        extensionSettings: { vanessa_desire_engine: s },
        chatMetadata: {},
        generateQuietPrompt: async () => '{"tier":"interlude","guidance":"本轮采用调味穿插档：借由一通来电制造短暂眼神躲闪，暂不挑破。"}',
    };
    const prevST = globalThis.SillyTavern;
    globalThis.SillyTavern = { getContext: () => mockCtx };
    try {
        const tempo = await mods.director.evaluateTempoBaton();
        assert.ok(tempo && tempo.tier === 'interlude');
        const dirPrompt = mods.composer.composeDirectorPrompt();
        assert.ok(dirPrompt.includes('<vde_tempo_guidance>') && dirPrompt.includes('调味穿插档'));
    } finally {
        globalThis.SillyTavern = prevST;
    }

    // Read-only audit 1: Sigea-world git status must be completely clean
    const sigeaStatus = execFileSync('git', ['-C', SIGEA_REPO, 'status', '-s'], { encoding: 'utf8' }).trim();
    assert.equal(sigeaStatus, '', `Sigea-world directory was unexpectedly modified:\n${sigeaStatus}`);

    // Read-only audit 2: V10 worldbook SHA-256 exact match
    const hash = crypto.createHash('sha256').update(fs.readFileSync(V10_WORLDBOOK_PATH)).digest('hex');
    assert.equal(hash, EXPECTED_V10_SHA256, `V10 worldbook SHA-256 mismatch: ${hash}`);
});

// Summary
const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.1.0 Regression Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) {
    process.exit(1);
}
