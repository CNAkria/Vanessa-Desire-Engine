// tests/v1_4_3_v12_worldbook_and_latest_input_boost.test.mjs — Regression suite for Vanessa Desire Engine v1.4.3
// Covers:
//   Group A: V1.2 22,769-entry built-in worldbook & fast index load, UID>=16100 outfit + accessory + dressing-ritual
//            same-turn zero-mutex coexistence, and default pure-BG non-BG/red-lock 0-leak verification.
//   Group B: Historical AI floor sanitization (`<!-- [IDE_AST_TRACE] -->`, `<thinking>`, unclosed `</thought>`,
//            `<details>`, `[FastIO Node:]`) with 0 bait mis-triggers while preserving real prose.
//   Group C: Floor 31->32 18,000+ char history flood stress test, latest player input top-pool priority & ×10
//            in-pool draw boost, plus cross-turn zero singleton mutation.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// ==================== Minimal SillyTavern / Luker Mock ====================

const stContext = {
    chatId: 'v143_regression_chat',
    characterId: 0,
    name1: '希恩',
    name2: '艾薇尔',
    characters: [{ name: '艾薇尔', description: '学院首席魔女' }],
    chat: [],
    chatMetadata: {},
    extensionSettings: {
        world_info: { globalSelect: [] },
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

globalThis.fetch = async (url) => {
    const u = String(url || '');
    if (u.includes('vde_fast_index.json.gz')) {
        const bytes = fs.readFileSync(path.join(rootDir, 'assets', 'vde_fast_index.json.gz'));
        return new Response(bytes, { status: 200 });
    }
    if (u.includes('vanessa_builtin_worldbook_v1_1.json.gz')) {
        const bytes = fs.readFileSync(path.join(rootDir, 'assets', 'vanessa_builtin_worldbook_v1_1.json.gz'));
        return new Response(bytes, { status: 200 });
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

storageMod.validateState();

// Deterministic PRNG (Mulberry32) for reproducible statistical assertions
function createSeededRng(seed = 20260403) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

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

console.log('=== Vanessa Desire Engine v1.4.3 (V1.2 22,769 Worldbook & Latest-Input Boost) Regression Suite ===');

// ==================== Assertion Group A ====================
await runGate(1, '断言组 A：V1.2 22,769 条主库加载、UID>=16100 三池同轮零互斥共存与默认纯爱 BG 非 BG 词池 0 泄漏', async () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, '1.4.5');
    assert.equal(configMod.EXTENSION_VERSION, '1.4.5');
    assert.equal(scannerMod.FAST_INDEX_VERSION, '1.4.5');
    assert.equal(wbBridgeMod.BUILTIN_VERSION_TAG, '1.4.5');
    assert.equal(registryMod.V10_4_META.totalEntries, 22769);
    assert.equal(registryMod.PROSE_STYLES.length, 215);

    const fastIdxRaw = JSON.parse(
        zlib.gunzipSync(fs.readFileSync(path.join(rootDir, 'assets', 'vde_fast_index.json.gz'))).toString('utf8')
    );
    const fullBookRaw = JSON.parse(
        zlib.gunzipSync(fs.readFileSync(path.join(rootDir, 'assets', 'vanessa_builtin_worldbook_v1_1.json.gz'))).toString('utf8')
    );
    assert.equal(fastIdxRaw.version, '1.4.5');
    assert.equal(fastIdxRaw.totalEntries, 22769);
    assert.equal(fastIdxRaw.entries.length, 22769);
    assert.equal(Object.keys(fullBookRaw.entries).length, 22769);

    await scannerMod.ensureFastIndexLoaded({ force: true });
    await scannerMod.ensureContentStoreLoaded({ force: true });
    const stats = scannerMod.getFastIndexSummaryStats();
    assert.equal(stats.ready, true);
    assert.equal(stats.contentReady, true);
    assert.equal(stats.totalEntries, 22769);

    // Coexistence check: UID>=16100 outfit_single_lock (16100) + pool_fetish_accessories (16143) + detail_dressing_ritual (16128)
    const cleanUidStates = engineMod.createV9BaselineUidStates();
    const v12CoexistCorpus = '夜色昏暗，她在卧室床边低声娇喘呻吟、双腿湿润轻颤，身上换了细绳三角款式，腰胯勒出吊袜勒肉印痕，伸手推高衣襟卡住胸口。';
    const coexistRes = scannerMod.scanWorldbookLocal({
        scanCorpus: v12CoexistCorpus,
        latestUserText: '换上细绳三角配吊袜勒肉，顺手推高衣襟',
        uidStates: cleanUidStates,
        drawMode: '4c_inspire_3',
        maxTurnEntries: 14,
        rng: createSeededRng(14301),
    });
    assert.equal(coexistRes.ok, true);

    const outfitPick = coexistRes.report.mutexPicks.find(p => p.group === 'outfit_single_lock');
    assert.ok(outfitPick && outfitPick.uid >= 16100, `Expected V1.2 UID>=16100 outfit_single_lock pick, got ${JSON.stringify(outfitPick)}`);

    const accGroup = coexistRes.report.inspirePicks.find(g => g.group === 'pool_fetish_accessories');
    assert.ok(
        accGroup && accGroup.picked.some(x => x.uid >= 16100),
        `Expected V1.2 UID>=16100 pool_fetish_accessories coexistence pick, got ${JSON.stringify(accGroup)}`
    );

    const ritualGroup = coexistRes.report.inspirePicks.find(g => g.group === 'detail_dressing_ritual');
    assert.ok(
        ritualGroup && ritualGroup.picked.some(x => x.uid >= 16100),
        `Expected V1.2 UID>=16100 detail_dressing_ritual coexistence pick, got ${JSON.stringify(ritualGroup)}`
    );

    assert.ok(coexistRes.knowledgeBlock.includes(outfitPick.comment), 'Injected knowledgeBlock must include V1.2 outfit_single_lock entry');
    assert.ok(
        accGroup.picked.some(x => x.uid >= 16100 && coexistRes.knowledgeBlock.includes(x.comment)),
        'Injected knowledgeBlock must include V1.2 pool_fetish_accessories entry'
    );
    assert.ok(
        ritualGroup.picked.some(x => x.uid >= 16100 && coexistRes.knowledgeBlock.includes(x.comment)),
        'Injected knowledgeBlock must include V1.2 detail_dressing_ritual entry'
    );

    // Default pure-BG red-lock zero-leak verification
    const nonBgAttackCorpus = '扶她巨根伪娘男娘锁笼媚黑黑桃公牛，在灯光下娇喘呻吟抽插高潮喷水。';
    const forbiddenNonBgGroups = new Set([
        'pool_futa_giant', 'outfit_futa_lock',
        'pool_femboy_sissy', 'outfit_femboy_lock',
        'pool_bbc_qos', 'outfit_qos_lock',
        'pool_kr_jp_white', 'racial_fetish_card',
        'pool_xiuse_cooking', 'xiuse_deck_lock', 'xiuse_outline_lock',
        'pool_r18g_extreme', 'outfit_extreme_lock',
    ]);
    for (const states of [cleanUidStates, {}]) {
        const res = scannerMod.scanWorldbookLocal({
            scanCorpus: nonBgAttackCorpus,
            latestUserText: '扶她巨根伪娘男娘锁笼媚黑黑桃公牛',
            uidStates: states,
            drawMode: '4c_inspire_3',
            maxTurnEntries: 20,
            rng: createSeededRng(14302),
        });
        assert.equal(res.ok, true);
        const leaked = res.selectedEntries.filter(e => e.uid === 9400 || forbiddenNonBgGroups.has(e.group));
        assert.equal(
            leaked.length,
            0,
            `Pure BG default config MUST leak 0 non-BG/9400 entries, leaked: ${leaked.map(x => `${x.uid}:${x.group}`).join(', ')}`
        );
    }
});

// ==================== Assertion Group B ====================
await runGate(2, '断言组 B：历史 AI 楼层 IDE_AST_TRACE / <thinking> / <details> / FastIO 诊断污染剥离与诱饵词池 0 误触', () => {
    // 2a. Direct unit checks for sanitizeHistoricalFloorForLocalScan
    const dirtySample = [
        '<!-- [IDE_AST_TRACE] 过肘黑乳胶手套 黄铜圆铭牌 大理石隔断 玻璃隔断 -->',
        '<!-- 普通注释里的 乳胶手套 项圈铭牌 -->',
        '<thinking>内部推理：考虑要不要写 过肘黑乳胶手套、乳胶手套、玻璃隔断 与 黄铜圆铭牌。</thinking>',
        '<details data-vde-memo="1"><summary>幕后面板</summary>门框隔断 项圈铭牌 乳胶手套窒息</details>',
        '[FastIO Node: decrypt_stream.py 过肘黑乳胶手套]',
        '她披着米白针织外套坐在台灯下，呼吸平稳而柔和，指尖轻轻合上了笔记本。',
    ].join('\n');

    const cleaned = composerMod.sanitizeHistoricalFloorForLocalScan(dirtySample);
    for (const bait of ['IDE_AST_TRACE', '过肘黑乳胶手套', '乳胶手套', '黄铜圆铭牌', '项圈铭牌', '大理石隔断', '玻璃隔断', '门框隔断', 'FastIO Node']) {
        assert.equal(cleaned.includes(bait), false, `Sanitized historical floor must strip bait token: ${bait}`);
    }
    assert.ok(cleaned.includes('她披着米白针织外套坐在台灯下'), 'Sanitized historical floor must preserve real novel prose');

    // Unclosed leading thought header check
    const unclosedThought = '前置未闭合思考：过肘黑乳胶手套 黄铜圆铭牌 玻璃隔断\n</thought>\n窗外细雨敲打着木窗框，她微笑着端起红茶。';
    const cleanedUnclosed = composerMod.sanitizeHistoricalFloorForLocalScan(unclosedThought);
    assert.equal(cleanedUnclosed.includes('乳胶手套'), false, 'Unclosed leading </thought> header must be stripped');
    assert.ok(cleanedUnclosed.includes('窗外细雨敲打着木窗框'), 'Prose after </thought> must be preserved');

    // 2b. Non-vacuity proof: unsanitized dirty text + erotic prose WOULD trigger bait pools
    const cleanUidStates = engineMod.createV9BaselineUidStates();
    const eroticProseNoBait = '夜风轻拂，她微红着脸靠进怀里轻声喘息亲吻，指尖颤抖着攥住衣角。';
    const rawUnsanitized = `${dirtySample}\n${eroticProseNoBait}`;
    const baitGroups = new Set(['pool_latex_shibari_restraint', 'detail_spatial_theater', 'pool_novel_bdsm_theater']);
    const rawScan = scannerMod.scanWorldbookLocal({
        scanCorpus: rawUnsanitized,
        uidStates: cleanUidStates,
        drawMode: '4c_inspire_3',
        maxTurnEntries: 20,
        rng: createSeededRng(14303),
    });
    const rawBaitHits = rawScan.selectedEntries.filter(e => baitGroups.has(e.group));
    assert.ok(rawBaitHits.length > 0, 'Sanity non-vacuity check: unsanitized bait words MUST trigger bait pools before stripping');

    // 2c. Full applyPostHistoryAuthorityOnPromptReady integration check: 0 bait pool triggers
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.worldbookEngineMode = 'local_fast';
    de.localDrawMode = '4c_inspire_3';
    de.localScanDepth = 2;
    de.localMaxTurnEntries = 18;

    const aiFloorWithBait = [
        '<!-- [IDE_AST_TRACE] 过肘黑乳胶手套 黄铜圆铭牌 大理石隔断 玻璃隔断 项圈铭牌 -->',
        '<thinking>',
        '本轮校验：禁止出现 过肘黑乳胶手套、乳胶手套、黄铜圆铭牌、大理石隔断、门框隔断。',
        '</thinking>',
        '<details><summary>状态记录</summary>玻璃隔断 乳胶手套 项圈铭牌</details>',
        '[FastIO Node: precheck_v2 乳胶手套]',
        '<content>',
        eroticProseNoBait,
        '</content>',
    ].join('\n');
    const latestUserCleanTurn = '我低头吻了吻她的发顶，轻声问她今晚累不累。';

    stContext.chat = [
        { is_user: false, is_system: false, name: '艾薇尔', swipe_id: 0, mes: aiFloorWithBait, extra: {} },
        { is_user: true, is_system: false, name: '希恩', mes: latestUserCleanTurn },
    ];

    const eventData = {
        dryRun: false,
        chat: [
            { role: 'system', content: '基础世界规则与语言规约' },
            { role: 'system', content: '<conversation_transcript>\n<历史记录>' },
            { role: 'assistant', content: aiFloorWithBait },
            { role: 'user', content: `<user_input>${latestUserCleanTurn}</user_input>` },
            { role: 'system', content: '</conversation_transcript>\n</历史记录>' },
            { role: 'system', content: '</Writing Guide>' },
        ],
    };

    const inputs = composerMod.extractLocalScanInputs(eventData.chat, 3, 2);
    assert.equal(inputs.latestUserText, latestUserCleanTurn);
    for (const bait of ['过肘黑乳胶手套', '乳胶手套', '黄铜圆铭牌', '大理石隔断', '玻璃隔断', '项圈铭牌']) {
        assert.equal(inputs.scanCorpus.includes(bait), false, `extractLocalScanInputs must strip ${bait} from scanCorpus`);
    }

    const out = composerMod.applyPostHistoryAuthorityOnPromptReady(eventData);
    assert.equal(out.localInjected, true);
    const allPickedGroups = [
        ...(out.localReport.mutexPicks || []).map(x => x.group),
        ...(out.localReport.inspirePicks || []).map(x => x.group),
    ];
    for (const bg of baitGroups) {
        assert.equal(allPickedGroups.includes(bg), false, `Sanitized floor MUST NOT trigger bait pool: ${bg}`);
    }
    const localMsg = eventData.chat.find(m => String(m.content).includes('<vde_local_worldbook>'));
    assert.ok(localMsg, 'Expected <vde_local_worldbook> block in eventData.chat');
    for (const bait of ['过肘黑乳胶手套', '黄铜圆铭牌', '大理石隔断']) {
        assert.equal(localMsg.content.includes(bait), false, `Injected worldbook must not contain stripped bait ${bait}`);
    }
});

// ==================== Assertion Group C ====================
await runGate(3, '断言组 C：第 31→32 楼 1.8 万字历史淹没压力测试、最新玩家输入词池置顶、池内权重 ×10 与零单例污染', () => {
    const de = engineMod.getDesireState();
    engineMod.DesireEngine.resetToV9Baseline({ immediateSync: false });
    de.worldbookEngineMode = 'local_fast';
    de.localDrawMode = '4c_inspire_3';
    de.localScanDepth = 2;
    de.localMaxTurnEntries = 14;

    // Build an 18,000+ char Floor 31 AI prose packed with 20+ old background keywords
    const oldBgParagraph = [
        '房间里残留着方才排练后的余温，她曾穿着黑亮乳胶衣与皮质项圈，腰间缠绕着精细绳缚与麻绳吊缚，',
        '一旁衣架还挂着荷叶边女仆装与短裙；窗外露台连着恒温泳池和透明玻璃隔断、门框隔断的淋浴间。',
        '木桌边缘摆放着口球、皮鞭、手铐、眼罩、震动跳蛋、遥控器与扩张器，地毯边散落着漆皮高跟长靴与厚底长靴，',
        '镜面映出她先前在办公室课桌旁被压制时的喘息、娇喘与潮红，空气里弥漫着暧昧温热的气息与细微衣料摩擦声。',
    ].join('');
    const floor31HugeProse = Array.from({ length: 95 }, (_, idx) => `【段落 ${idx + 1}】${oldBgParagraph}`).join('\n');
    assert.ok(floor31HugeProse.length >= 18000, `Expected >=18,000 chars historical AI floor, got ${floor31HugeProse.length}`);

    const latestUserPrompt1 = '射在地上让她主动跪下把精液舔干净，然后回到床上穿那双蕾丝白丝给我足交';

    stContext.chat = [
        { is_user: false, is_system: false, name: '艾薇尔', swipe_id: 0, mes: floor31HugeProse, extra: {} },
        { is_user: true, is_system: false, name: '希恩', mes: latestUserPrompt1 },
    ];

    const buildFloodEvent = (userTurn) => ({
        dryRun: false,
        chat: [
            { role: 'system', content: '基础世界观与叙事协议' },
            { role: 'system', content: '<conversation_transcript>\n<历史记录>' },
            { role: 'assistant', content: floor31HugeProse },
            { role: 'user', content: `<user_input>${userTurn}</user_input>` },
            { role: 'system', content: '</conversation_transcript>\n</历史记录>' },
            { role: 'system', content: '</Writing Guide>' },
        ],
    });

    const ev1 = buildFloodEvent(latestUserPrompt1);
    const out1 = composerMod.applyPostHistoryAuthorityOnPromptReady(ev1);
    assert.equal(out1.localInjected, true);
    assert.ok(out1.localReport.elapsedMs < 120, `18k flood scan must stay fast (<120ms), got ${out1.localReport.elapsedMs}ms`);
    assert.ok(out1.localReport.selectedCount <= 14, `Must honor maxTurnEntries=14, got ${out1.localReport.selectedCount}`);

    // Top inspire pools MUST be latest-user boosted footjob / white-silk pools, NEVER drowned by 18k old floor
    assert.ok(Array.isArray(out1.localReport.latestUserBoostedGroups) && out1.localReport.latestUserBoostedGroups.length > 0);
    for (const grp of ['pool_foot_worship_lick', 'pool_foot_sock_material', 'pool_oral_service', 'pool_climax_fluid_physio']) {
        assert.ok(
            out1.localReport.latestUserBoostedGroups.includes(grp),
            `Expected ${grp} in report.latestUserBoostedGroups, got ${JSON.stringify(out1.localReport.latestUserBoostedGroups)}`
        );
    }

    assert.ok(out1.localReport.inspirePicks.length >= 2, 'Expected >=2 inspire pools selected');
    assert.equal(out1.localReport.inspirePicks[0].hasLatestUserHit, true, 'Top inspire pool must have hasLatestUserHit === true');
    assert.equal(out1.localReport.inspirePicks[1].hasLatestUserHit, true, '2nd inspire pool must have hasLatestUserHit === true');

    const pickedInspireGroups1 = out1.localReport.inspirePicks.map(g => g.group);
    assert.ok(
        pickedInspireGroups1.slice(0, 2).includes('pool_foot_worship_lick') &&
        pickedInspireGroups1.slice(0, 2).includes('pool_foot_sock_material'),
        `Top 2 inspire pools MUST lock pool_foot_worship_lick & pool_foot_sock_material, got ${JSON.stringify(pickedInspireGroups1)}`
    );

    const localMsg1 = ev1.chat.find(m => String(m.content).includes('<vde_local_worldbook>'));
    assert.ok(localMsg1, 'Expected <vde_local_worldbook> message in flooded prompt');
    for (const grpName of ['pool_foot_worship_lick', 'pool_foot_sock_material']) {
        const g = out1.localReport.inspirePicks.find(x => x.group === grpName);
        assert.ok(g && g.picked.length >= 1);
        assert.ok(
            g.picked.some(item => item.hitLatestUser === true && localMsg1.content.includes(item.comment)),
            `Final <vde_local_worldbook> must contain latest-hit entries from ${grpName}`
        );
    }

    // 3b. Oral / fluid focus on the SAME 18,000+ char old floor (no silk/footjob words in latest input)
    const latestUserPrompt2 = '射在地上让她主动跪下把精液舔干净';
    stContext.chat[1].mes = latestUserPrompt2;
    const ev2 = buildFloodEvent(latestUserPrompt2);
    const out2 = composerMod.applyPostHistoryAuthorityOnPromptReady(ev2);
    assert.equal(out2.localInjected, true);
    assert.equal(out2.localReport.inspirePicks[0].hasLatestUserHit, true, 'Oral/fluid turn top inspire pool must have hasLatestUserHit === true');
    const topInspireGroups2 = out2.localReport.inspirePicks.map(g => g.group);
    assert.ok(
        topInspireGroups2.includes('pool_oral_service') || topInspireGroups2.includes('pool_climax_fluid_physio'),
        `Expected pool_oral_service or pool_climax_fluid_physio in top inspirePicks, got ${JSON.stringify(topInspireGroups2)}`
    );
    const localMsg2 = ev2.chat.find(m => String(m.content).includes('<vde_local_worldbook>'));
    const oralOrFluidPick = out2.localReport.inspirePicks.find(
        g => g.group === 'pool_oral_service' || g.group === 'pool_climax_fluid_physio'
    );
    assert.ok(
        oralOrFluidPick.picked.some(item => item.hitLatestUser === true && localMsg2.content.includes(item.comment)),
        'Final <vde_local_worldbook> must contain latest-hit oral/fluid entries'
    );

    // 3c. Statistical verification of ×10 in-pool draw weight inside huge pool_fetish_accessories
    const cleanUidStates = engineMod.createV9BaselineUidStates();
    const mixedAccCorpus = `${floor31HugeProse}\n她腰间还勒着吊袜勒肉的免脱吊袜。`;
    const TRIALS = 240;
    const rngBase = createSeededRng(99001);
    const rngBoost = createSeededRng(99001);
    let baseHits16143 = 0;
    let boostHits16143 = 0;
    for (let t = 0; t < TRIALS; t++) {
        const r0 = scannerMod.scanWorldbookLocal({
            scanCorpus: mixedAccCorpus,
            latestUserText: '',
            uidStates: cleanUidStates,
            drawMode: '4c_inspire_3',
            maxTurnEntries: 24,
            maxTurnChars: 36000,
            rng: rngBase,
        });
        const r1 = scannerMod.scanWorldbookLocal({
            scanCorpus: mixedAccCorpus,
            latestUserText: '换上吊袜勒肉的免脱吊袜',
            uidStates: cleanUidStates,
            drawMode: '4c_inspire_3',
            maxTurnEntries: 24,
            maxTurnChars: 36000,
            rng: rngBoost,
        });
        if (r0.selectedEntries.some(e => e.uid === 16143)) baseHits16143++;
        if (r1.selectedEntries.some(e => e.uid === 16143)) boostHits16143++;
    }
    assert.ok(
        boostHits16143 > baseHits16143 * 3 && boostHits16143 >= 15,
        `×10 weight boost must dramatically elevate specific latest-user item UID 16143 (boost=${boostHits16143}/${TRIALS} vs base=${baseHits16143}/${TRIALS})`
    );
    console.log(
        `    [Metrics] 18k flood scan=${out1.localReport.elapsedMs}ms | UID 16143 draw hits: baseline=${baseHits16143}/${TRIALS} -> ×10 boost=${boostHits16143}/${TRIALS}`
    );

    // 3d. Cross-turn zero singleton mutation check
    const cleanNext = scannerMod.scanWorldbookLocal({
        scanCorpus: '她在床边穿着黑丝轻轻喘息呻吟。',
        latestUserText: '',
        uidStates: cleanUidStates,
        drawMode: '4c_inspire_3',
        maxTurnEntries: 14,
        rng: createSeededRng(14399),
    });
    assert.equal(cleanNext.report.latestUserBoostedGroups.length, 0, 'Empty latestUserText turn must have 0 boosted groups');
    assert.equal(cleanNext.report.mutexPicks.every(p => p.hitLatestUser === false), true);
    assert.equal(cleanNext.report.inspirePicks.every(g => g.hasLatestUserHit === false && g.picked.every(x => x.hitLatestUser === false)), true);
    const meta16143 = scannerMod.getFastIndexEntryMeta(16143);
    assert.equal('hitLatestUser' in meta16143, false, 'compiledIndex singleton entry must NEVER be mutated with per-turn flags');
});

const failed = results.filter(r => !r.ok);
console.log(`\n=== Vanessa Desire Engine v1.4.3 Regression Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
if (failed.length > 0) {
    process.exit(1);
}
