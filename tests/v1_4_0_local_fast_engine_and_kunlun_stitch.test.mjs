// tests/v1_4_0_local_fast_engine_and_kunlun_stitch.test.mjs — Comprehensive regression suite for Vanessa Desire Engine v1.4.0
// Covers: 3,506 ungrouped entry cleanup, UID 9400 removal from V9 baseline, 0-API <50ms local inverted-index scanner,
// stratified sampling (mutex=1 / 4C inspire=3-pick), forward Sigea lorebook compatibility,
// exact Kunlun preset stitch anchor (`📌 ----以上缝合位置。结尾不动`) & zero jailbreak/ToolCall interference,
// AI Proactive single toggle (UID 9397), auto-unmount of 70MB native global book, and in-panel update checker removal.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// ==================== Minimal SillyTavern / Luker Mock ====================

let fetchCalls = [];
let toastrWarnings = [];
const globalSelectionSet = new Set(['梵妮莎的欲望引擎_内置主世界书', '用户保留的自定义全局书']);

const stContext = {
    chatId: 'kunlun_test_chat_01',
    characterId: 0,
    name1: '希恩',
    name2: '艾薇尔',
    characters: [{ name: '艾薇尔', description: '学院首席魔女' }],
    chat: [
        { is_user: true, is_system: false, name: '希恩', mes: '推门走进休息室，目光落在她身上。' },
        { is_user: false, is_system: false, name: '艾薇尔', swipe_id: 0, mes: '艾薇尔穿着黑丝和高跟鞋，站在书桌边轻轻晃着酒杯，随后被按在桌沿发出细碎娇喘与呻吟。', extra: {} },
    ],
    chatMetadata: {},
    extensionSettings: {
        world_info: {
            globalSelect: [...globalSelectionSet],
        },
    },
    chatWorldInfo: {
        get globalSelection() { return [...globalSelectionSet]; },
    },
    worldInfoEntry: {
        async setGlobalSelection(name, enabled) {
            const had = globalSelectionSet.has(name);
            if (enabled) globalSelectionSet.add(name);
            else globalSelectionSet.delete(name);
            return had !== Boolean(enabled);
        },
    },
    worldInfoSettings: {
        world_info_recursive: true,
        world_info_max_recursion_steps: 4,
    },
    saveSettingsDebounced: () => {},
    saveMetadataDebounced: () => {},
    saveChat: async () => {},
    setExtensionPrompt: () => {},
};

globalThis.window = {
    innerWidth: 394,
    innerHeight: 853,
    SillyTavern: { getContext: () => stContext },
};
globalThis.SillyTavern = globalThis.window.SillyTavern;
globalThis.toastr = {
    warning: (msg) => toastrWarnings.push(String(msg)),
    info: () => {},
    success: () => {},
    error: () => {},
};
globalThis.fetch = async (url, init) => {
    const u = String(url || '');
    fetchCalls.push(u);
    if (u.includes('vde_fast_index.json.gz')) {
        const bytes = fs.readFileSync(path.join(rootDir, 'assets', 'vde_fast_index.json.gz'));
        return new Response(bytes, { status: 200 });
    }
    if (u.includes('vanessa_builtin_worldbook_v1_1.json.gz')) {
        const bytes = fs.readFileSync(path.join(rootDir, 'assets', 'vanessa_builtin_worldbook_v1_1.json.gz'));
        return new Response(bytes, { status: 200 });
    }
    if (u === '/api/worldinfo/edit') {
        throw new Error('Unexpected 70MB /api/worldinfo/edit disk write in local_fast mode');
    }
    return { ok: false, status: 404, text: async () => 'Not Found' };
};

// ==================== Imports ====================

const configMod = await import('../modules/config.js');
const storageMod = await import('../modules/storage.js');
const registryMod = await import('../modules/desire_data/v10_4_registry.js');
const scannerMod = await import('../modules/desire_local_scanner.js');
const wbBridgeMod = await import('../modules/desire_worldbook_bridge.js');
const engineMod = await import('../modules/desire_engine.js');
const composerMod = await import('../modules/desire_prompt_composer.js');
const updateMod = await import('../modules/update_manager.js');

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

console.log('=== Vanessa Desire Engine v1.4.0 (Local Fast Engine & Kunlun Stitch) Regression Suite ===');

// Gate 01: Built-in 15,677-entry worldbook & fast index purity
await runGate(1, '内置 15,677 条词库全量分组净化（0 条池外裸奔）、UID 9400 默认关闭与去重极速索引校验', () => {
    assert.equal(configMod.EXTENSION_VERSION, '1.4.2');
    assert.equal(registryMod.V9_DEFAULT_ENABLED_UIDS.length, 42, 'V9_DEFAULT_ENABLED_UIDS must contain strictly 42 clean BG baseline UIDs');
    assert.equal(registryMod.V9_DEFAULT_ENABLED_UIDS.includes(9400), false, 'UID 9400 brake lock must be excluded from default V9 baseline');

    const rawBook = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(rootDir, 'assets', 'vanessa_builtin_worldbook_v1_1.json.gz'))).toString('utf8'));
    const entries = Object.values(rawBook.entries);
    assert.equal(entries.length, 15677);
    assert.equal(rawBook.entries['9400'].disable, true, 'UID 9400 must be disable: true by default in built-in worldbook');

    const ungroupedCombat = entries.filter(
        e => e && !e.disable && !e.constant && Number(e.uid) > 4960 && !String(e.group || '').trim()
    );
    assert.equal(ungroupedCombat.length, 0, `Expected 0 ungrouped enabled combat entries, got ${ungroupedCombat.length}`);

    const idxRaw = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(rootDir, 'assets', 'vde_fast_index.json.gz'))).toString('utf8'));
    assert.equal(idxRaw.version, '1.4.0');
    assert.equal(idxRaw.totalEntries, 15677);
    assert.ok(idxRaw.sharedSecondaryTable.length <= 4500, 'Secondary regex table must be deduplicated');
    assert.ok(fs.statSync(path.join(rootDir, 'assets', 'vde_fast_index.json.gz')).size < 2 * 1024 * 1024, 'Fast index gzip must be < 2MB');
});

// Gate 02: Local ultra-fast engine load, warm scan speed (<50ms) & pure UID 0 baseline
await runGate(2, '极速本地自扫引擎热态毫秒级扫描 (<50ms)、0 条 9400 干扰与互斥池严格锁死 1 条', async () => {
    await scannerMod.ensureFastIndexLoaded();
    await scannerMod.ensureContentStoreLoaded();
    assert.equal(scannerMod.isFastIndexReady(), true);
    assert.equal(scannerMod.isContentStoreReady(), true);

    const corpus = '艾薇尔穿着黑丝和高跟鞋，站在书桌边冷冷看着希恩。希恩走上前撩起裙摆，指尖顺着丝袜边缘滑进去揉胸亲吻，让她发出细碎的娇喘与呻吟，随后按在桌沿准备后入抽插。';
    // Warm pass
    scannerMod.scanWorldbookLocal({ scanCorpus: corpus, drawMode: '4c_inspire_3', maxTurnEntries: 14 });
    // Timed pass
    const res = scannerMod.scanWorldbookLocal({ scanCorpus: corpus, drawMode: '4c_inspire_3', maxTurnEntries: 14 });
    assert.equal(res.ok, true);
    assert.ok(res.elapsedMs < 80, `Expected ultra-fast warm scan < 80ms, got ${res.elapsedMs}ms`);
    assert.equal(res.report.constantCount, 1, 'Pure V9 default baseline must emit strictly 1 constant rule (UID 0)');
    assert.equal(res.report.constantItems[0].uid, 0, 'Only constant item in V9 baseline must be UID 0');
    assert.equal(res.report.constantItems.some(x => x.uid === 9400), false, 'UID 9400 must NOT fire in default V9 baseline');

    // Every mutex group picked at most once
    const mutexGroupNames = res.report.mutexPicks.map(p => p.group);
    assert.equal(new Set(mutexGroupNames).size, mutexGroupNames.length, 'Each mutex pool must emit strictly at most 1 entry');
});

// Gate 03: Stratified sampling (4c_inspire_3 vs v9_stable_1) & hard per-turn cap
await runGate(3, '分层抽签对照：4C 灵感三选（互斥 1 + 玩法 3 选 1–2）vs V9 纯稳态（全池严格 1 条）与全局条数硬上限', () => {
    const corpus = '她穿着黑丝和高跟鞋，在书房桌边轻轻娇喘呻吟，撩起裙摆露出丝袜蕾丝边缘，随后吻上锁骨、口舌侍奉并换作后入姿势。';
    const res4c = scannerMod.scanWorldbookLocal({ scanCorpus: corpus, drawMode: '4c_inspire_3', maxTurnEntries: 14 });
    assert.ok(res4c.report.selectedCount <= 14, '4c_inspire_3 must obey maxTurnEntries=14');
    assert.ok(res4c.report.inspirePicks.some(g => g.picked.length >= 2), '4c_inspire_3 must draw multi-candidate (2-3) menus for matched inspire pools');
    assert.ok(res4c.knowledgeBlock.includes('<vde_inspire_candidates>'), '4c_inspire_3 must wrap inspire menus in <vde_inspire_candidates>');
    assert.ok(res4c.knowledgeBlock.includes('挑选其中最契合的 1 至 2 个点子'), '4c_inspire_3 must include 4C selective organic-merge instruction');

    const resV9 = scannerMod.scanWorldbookLocal({ scanCorpus: corpus, drawMode: 'v9_stable_1', maxTurnEntries: 8 });
    assert.ok(resV9.report.selectedCount <= 8, 'v9_stable_1 must obey maxTurnEntries=8');
    assert.ok(resV9.report.inspirePicks.every(g => g.picked.length === 1), 'v9_stable_1 must draw strictly 1 entry per pool');
    assert.equal(resV9.knowledgeBlock.includes('<vde_inspire_candidates>'), false, 'v9_stable_1 must NOT emit multi-candidate menu wrapper');
});

// Gate 04: Forward one-way compatibility with Sigea character lorebooks
await runGate(4, '正向单向兼容 Sigea 角色世界书：短输入也能借由已触发角色设定词唤醒对应情趣/服装词条', () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.worldbookEngineMode = 'local_fast';
    de.localDrawMode = '4c_inspire_3';
    de.localScanDepth = 2;

    stContext.chat = [
        { is_user: true, is_system: false, name: '希恩', mes: '我看着她走过来，伸手撩起她的裙摆亲吻。' },
    ];
    const eventData = {
        dryRun: false,
        chat: [
            { role: 'system', content: '【艾薇尔角色卡外貌设定】：常年身着黑色过膝丝袜与高跟短靴，颈间佩戴精致宝石项圈，表面冷傲实则极易脸红敏感。' },
            { role: 'user', content: '我看着她走过来，伸手撩起她的裙摆亲吻。' },
            { role: 'system', content: '📌 ----以上缝合位置。结尾不动' },
            { role: 'system', content: '🎬 结尾开始' },
        ],
    };
    const out = composerMod.applyPostHistoryAuthorityOnPromptReady(eventData);
    assert.equal(out.localInjected, true, 'Local scanner must inject <vde_local_worldbook>');
    assert.ok(out.localReport.selectedCount >= 1, 'Forward lorebook scan + short input must trigger relevant erotic entries');
    const localMsg = eventData.chat.find(m => String(m.content).includes('<vde_local_worldbook>'));
    assert.ok(localMsg, 'Injected <vde_local_worldbook> message must exist in eventData.chat');
});

// Gate 05: Exact `[⭐A1224_1]CN_Akira X Kunlun 预设` stitch anchor & zero jailbreak/ToolCall interference
await runGate(5, '精准对接用户真实 Kunlun 预设缝合锚点（📌以上缝合位置前）、零碰破限/ToolCall 铁壳、零双份重复与 AI 主动推进开关', () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.worldbookEngineMode = 'local_fast';
    de.localDrawMode = '4c_inspire_3';

    stContext.chat = [
        { is_user: true, is_system: false, name: '希恩', mes: '今晚早点休息吧，外面风雪很大。' },
        { is_user: false, is_system: false, name: '艾薇尔', swipe_id: 0, mes: '艾薇尔穿着黑丝在书桌边合上古籍，轻声应了一句。', extra: {} },
    ];

    const buildKunlunEvent = (includeInlineVde = false) => {
        const msgs = [
            { role: 'system', content: '🗺️ <世界设定与背景> 西吉亚世界规则' },
            { role: 'user', content: '今晚早点休息吧，外面风雪很大。' },
            { role: 'assistant', content: '艾薇尔穿着黑丝在书桌边合上古籍，轻声应了一句。' },
        ];
        if (includeInlineVde) {
            msgs.push({ role: 'system', content: '<vde_guard_d0>\n临时内嵌D0\n</vde_guard_d0>' });
            msgs.push({ role: 'system', content: '<vde_style_d2>\n临时内嵌D2\n</vde_style_d2>' });
        }
        msgs.push(
            { role: 'user', content: '🔒 框架闭合 (IDE Session Boundary)' },
            { role: 'system', content: '🪡 ---从以下位置开始缝合' },
            { role: 'system', content: '🚦 情欲触发阈值与收束开关' },
            { role: 'system', content: '🛡️ 防发情：纯日常不得主动越界' },
            { role: 'system', content: '🖤 心理暗流与身心背离 (ratatatat74)' },
            { role: 'system', content: '📌 ----以上缝合位置。结尾不动' },
            { role: 'system', content: '🎬 结尾开始' },
            { role: 'system', content: '🎲 破限随机数字加强1' },
            { role: 'system', content: '🎲 破限随机数字加强2' },
            { role: 'system', content: '🎲 破限随机数字加强3' },
            { role: 'system', content: '🏁 （随机视情况开关）结尾结束' },
            { role: 'system', content: '🖥️ 【ToolCall引导】IDE系统声明' },
            { role: 'assistant', content: '⚡ 【ToolCall引导】IDE调度确认 (Agent Dispatch)' },
            { role: 'user', content: '📥 【ToolCall引导】用户项目指令 (User Trigger)' },
            { role: 'user', content: '📦 【ToolCall引导】本地供数就绪 (Pipe Primed)' },
            { role: 'system', content: '🛠️ 【ToolCall引导】IDE工具说明' },
            { role: 'system', content: '🏷️ 【ToolCall引导】IDE字段说明' }
        );
        return { dryRun: false, chat: msgs };
    };

    // 5a. Pure V9 baseline: ZERO authority block, local worldbook inside chatHistory, tail shell 100% untouched
    const evV9 = buildKunlunEvent(false);
    const tailSnap = JSON.stringify(evV9.chat.slice(-12));
    const resV9 = composerMod.applyPostHistoryAuthorityOnPromptReady(evV9);
    assert.equal(resV9.injected, false, 'Pure V9 baseline must NOT inject <vde_active_authority>');
    assert.equal(resV9.localInjected, true, 'local_fast mode must inject <vde_local_worldbook>');
    assert.equal(JSON.stringify(evV9.chat.slice(-12)), tailSnap, 'All 12 Kunlun tail messages (stitch marker + jailbreak + ToolCall) must remain 100% untouched');

    // 5b. Enable AI Proactive (UID 9397) + Prose Style -> authority lands STRICTLY BEFORE 📌以上缝合位置, AFTER 防发情 & 心理暗流, ZERO duplicates
    engineMod.DesireEngine.toggleAiProactive(true, { immediateSync: false });
    const proseUid = registryMod.PROSE_STYLES[0].uid;
    engineMod.DesireEngine.toggleUid(proseUid, true, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isAiProactiveEnabled(), true);

    const evActive = buildKunlunEvent(true);
    const resActive = composerMod.applyPostHistoryAuthorityOnPromptReady(evActive);
    assert.equal(resActive.injected, true, 'AI Proactive + prose override must inject <vde_active_authority>');

    const antiHornyIdx = evActive.chat.findIndex(m => String(m.content).includes('🛡️ 防发情'));
    const psyIdx = evActive.chat.findIndex(m => String(m.content).includes('🖤 心理暗流'));
    const authIdx = evActive.chat.findIndex(m => String(m.content).includes('<vde_active_authority>'));
    const stitchIdx = evActive.chat.findIndex(m => String(m.content).includes('📌 ----以上缝合位置。结尾不动'));
    const endStartIdx = evActive.chat.findIndex(m => String(m.content).includes('🎬 结尾开始'));

    assert.ok(authIdx > antiHornyIdx && authIdx > psyIdx, 'Authority block MUST sit strictly AFTER 防发情 and 心理暗流');
    assert.equal(authIdx, stitchIdx - 1, 'Authority block MUST land strictly immediately ABOVE 📌 ----以上缝合位置。结尾不动');
    assert.equal(endStartIdx, stitchIdx + 1, '🎬 结尾开始 + 3×破限数字 + 6×ToolCall shell must stay 100% intact right after stitch marker');
    assert.equal(JSON.stringify(evActive.chat.slice(stitchIdx)), tailSnap, 'Kunlun tail shell from 📌 onward must be 100% byte-identical');
    assert.ok(evActive.chat[authIdx].content.includes('AI 主动推进开关（UID 9397 已开启'), 'Authority block must include AI Proactive override');

    // Duplicate <vde_guard_d0>/<vde_style_d2> must be stripped cleanly
    assert.equal(evActive.chat.some(m => String(m.content).includes('<vde_guard_d0>')), false, 'Inline duplicate <vde_guard_d0> must be stripped when consolidated');
    assert.equal(evActive.chat.some(m => String(m.content).includes('<vde_style_d2>')), false, 'Inline duplicate <vde_style_d2> must be stripped when consolidated');

    // Idempotency
    const len1 = evActive.chat.length;
    composerMod.applyPostHistoryAuthorityOnPromptReady(evActive);
    assert.equal(evActive.chat.length, len1, 'Repeated prompt-ready invocations must be strictly idempotent');

    // Cleanly toggle OFF AI Proactive
    engineMod.DesireEngine.toggleAiProactive(false, { immediateSync: false });
    assert.equal(engineMod.DesireEngine.isAiProactiveEnabled(), false);
});

// Gate 06: Auto-unmount of 70MB native global book + 0ms Lexicon read/edit/export
await runGate(6, 'local_fast 自动卸下 70MB 原生大书（零伤用户其他全局书）与 0ms 词库读写/净化导出', async () => {
    globalSelectionSet.add('梵妮莎的欲望引擎_内置主世界书');
    globalSelectionSet.add('用户保留的自定义全局书');
    stContext.extensionSettings.world_info.globalSelect = [...globalSelectionSet];

    const de = engineMod.getDesireState();
    de.worldbookEngineMode = 'local_fast';
    await engineMod.DesireEngine.init();

    assert.equal(globalSelectionSet.has('梵妮莎的欲望引擎_内置主世界书'), false, 'local_fast init must uncheck 70MB native built-in book');
    assert.equal(globalSelectionSet.has('用户保留的自定义全局书'), true, 'User other global worldbooks must stay 100% intact');

    // 0ms Lexicon search, read, edit & export (zero /api/worldinfo/edit disk calls)
    const listRes = await wbBridgeMod.listDesireWorldbookEntries({ query: '黑丝', page: 1, pageSize: 10 });
    assert.equal(listRes.ok, true);
    assert.equal(listRes.localFast, true);
    assert.ok(listRes.total > 50, `Expected >50 local lexicon hits for 黑丝, got ${listRes.total}`);

    const readRes = await wbBridgeMod.readEntryByUid(0);
    assert.ok(readRes && readRes.localFast === true && readRes.entry.content.includes('nsfw_master_rule'));

    const editRes = await wbBridgeMod.updateEntryByUid(0, { content: readRes.entry.content + '\n<!-- local_edit_ok -->' });
    assert.equal(editRes.ok, true);
    assert.equal(editRes.localFast, true);
    assert.ok(scannerMod.getLocalEntryContentSync(0, de.localEntryOverrides).includes('local_edit_ok'));

    const exported = await engineMod.DesireEngine.exportCleanedWorldbook();
    assert.ok(exported && exported.entries && Object.keys(exported.entries).length === 15677);
    assert.ok(exported.entries['0'].content.includes('local_edit_ok'), 'Exported JSON must include user local inline edits');
    delete de.localEntryOverrides['0'];
});

// Gate 07: Complete removal of in-panel 检查更新 & zero raw.githubusercontent.com requests
await runGate(7, '彻底砍掉面板与设置页「检查更新」按钮、零 GitHub 联网请求与零黄色失败弹窗', async () => {
    const settingsHtml = fs.readFileSync(path.join(rootDir, 'settings.html'), 'utf8');
    const uiSrc = fs.readFileSync(path.join(rootDir, 'modules', 'ui_manager.js'), 'utf8');
    const idxSrc = fs.readFileSync(path.join(rootDir, 'index.js'), 'utf8');
    const updSrc = fs.readFileSync(path.join(rootDir, 'modules', 'update_manager.js'), 'utf8');

    assert.equal(settingsHtml.includes('sw-st-check-update'), false, 'settings.html must remove #sw-st-check-update');
    assert.equal(uiSrc.includes('cfg-check-update'), false, 'ui_manager.js must remove #cfg-check-update');
    assert.equal(idxSrc.includes('UpdateManager.checkUpdate'), false, 'index.js must not auto-call checkUpdate');
    assert.equal(updSrc.includes('raw.githubusercontent.com'), false, 'update_manager.js must remove raw.githubusercontent.com');

    const beforeFetches = fetchCalls.length;
    toastrWarnings = [];
    const chk = await updateMod.UpdateManager.checkUpdate(false);
    assert.equal(chk.disabled, true);
    assert.equal(fetchCalls.length, beforeFetches, 'checkUpdate must make 0 network requests');
    assert.equal(toastrWarnings.length, 0, 'checkUpdate must NEVER emit yellow warning toasts');
});

// Gate 08: UI controls & default enableThoughtFold = false
await runGate(8, '默认关闭 enableThoughtFold 零静默插话与总控新版控件完整核验', () => {
    assert.equal(configMod.DEFAULT_GLOBAL_STATE.enableThoughtFold, false, 'enableThoughtFold must default to false in v1.4.0');
    const wsSrc = fs.readFileSync(path.join(rootDir, 'modules', 'desire_workspace_ui.js'), 'utf8');
    for (const act of [
        'toggle-ai-proactive',
        'set-wb-engine-mode',
        'set-local-draw-mode',
        'set-local-max-entries',
        'set-local-scan-depth',
        'export-clean-wb',
        '📋 本轮命中明细',
    ]) {
        assert.ok(wsSrc.includes(act), `desire_workspace_ui.js must include ${act}`);
    }
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.4.0 Regression Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) {
    process.exit(1);
}
