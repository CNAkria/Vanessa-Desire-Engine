// modules/desire_drawer_ui.js — Void Core 4th Pill [🦋 欲望] Compact In-Flow Drawer Renderer
// Strictly renders inside .sw-vc-body (max-height: min(310px, 42dvh); overflow-y: auto;) without blocking statusbar or swipe arrows

import { saveState } from './storage.js';
import {
    MICRO_DIRECTOR_CONTROLS,
    SYSTEM_SUITES_14,
    V211_HOTZONES_12,
} from './desire_data/v10_4_registry.js';
import { ACHIEVEMENTS_408, ACHIEVEMENT_CATEGORIES } from './desire_data/achievements_408_data.js';
import { PLAY_CARDS_481, PLAY_CARD_CATEGORIES } from './desire_data/play_cards_481_data.js';
import {
    DesireEngine,
    getDesireState,
    ensureCharacterDossier,
    getMenstrualPhase,
    calculateConceptionProbability,
    runConceptionCheck,
    CONTRACEPTION_META,
    TEMPO_TIER_META,
    NTR_FIVE_STAGES,
    NTR_TIMELINE_STAGES,
} from './desire_engine.js';
import { syncDesirePrompts } from './desire_prompt_composer.js';
import { DesireMasterModal } from './desire_master_modal.js';

function esc(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

const QUICK_SYSTEM_IDS = [
    'A1_evil_woman',
    'A2_stealth_cuckold',
    'A3_ntr_progression',
    'A4_ntl_hunter',
    'A5_fertility_cycle',
    'A6_purity_achievements',
    'A7_peach_luck_dice',
    'B1_sex_currency',
];

let previewPlayCardUid = null;

export function getDesireDrawerSignature() {
    const de = getDesireState();
    const sum = DesireEngine.getSummaryStats();
    const ui = de.uiState || {};
    const mq = de.microQueue || {};
    const dossier = ensureCharacterDossier();
    return [
        sum.activeSystemCount,
        sum.activeSystems.join(','),
        sum.activeProseCount,
        sum.apiMode,
        sum.unlockedCount,
        ui.drawerTab,
        ui.dualCardFlipped ? 1 : 0,
        ui.showAchWall ? 1 : 0,
        ui.achCategory,
        ui.achSearch,
        ui.playCategory,
        ui.playSearch,
        JSON.stringify(ui.expandedCards || {}),
        mq.flow,
        mq.speed,
        mq.attitude,
        mq.ejacSite,
        mq.playCard?.uid ?? '',
        mq.itemInject?.id ?? '',
        de.pinnedOuterOutfit?.title ?? '',
        (de.pinnedAccessories || []).map(a => a.id).join(','),
        de.peachDiceChance,
        de.tempoState?.tier,
        dossier.cycle?.day,
        dossier.cycle?.protection,
        dossier.cycle?.pregnant ? dossier.cycle.pregnantWeeks : 0,
        previewPlayCardUid ?? '',
    ].join('|');
}

function buildStatusCardsModel(de, dossier) {
    const es = de.enabledSystems || {};
    const cards = [];

    // ① Plot / gambit cards: A1 / A2 / A3 / A4
    if (es.A1_evil_woman) {
        const ew = dossier.evilWoman;
        cards.push({
            id: 'card_a1',
            title: '① 恶女四维博弈与压榨卡',
            summary: `LV.${ew.playerLv} · HP ${ew.playerHp} · 魔力 ${ew.playerMp} · 对手好感 ${ew.opponentFavor} (${ew.pressureState})`,
            bodyHtml: `
                <div class="vde-kv-grid">
                    <span>玩家等级 <b>LV.${ew.playerLv}</b></span>
                    <span>体力 HP <b>${ew.playerHp}</b></span>
                    <span>魔力 MP <b>${ew.playerMp}</b></span>
                    <span>累计被榨 <b>${ew.drainedCount} 次</b></span>
                    <span>对手好感 <b>${ew.opponentFavor}</b></span>
                    <span>压榨态势 <b>${esc(ew.pressureState)}</b></span>
                </div>
            `,
        });
    }
    if (es.A2_stealth_cuckold) {
        const sc = dossier.stealthCuckold;
        cards.push({
            id: 'card_a2',
            title: '① 隐奸双柱·双轨堕落与幕后卡',
            summary: `${sc.surfacePersona} · 里层堕落度 ${sc.hiddenDepravity}%`,
            bodyHtml: `
                <div class="vde-kv-grid">
                    <span>感官双柱 <b>${esc(sc.dualFilterMode)}</b></span>
                    <span>里层堕落 <b>${sc.hiddenDepravity}%</b></span>
                </div>
                <div class="vde-note-line">幕后动态：${esc(sc.behindNote)}</div>
            `,
        });
    }
    if (es.A3_ntr_progression) {
        const ntr = dossier.ntr;
        const stageName = NTR_FIVE_STAGES[ntr.mindDefenseStage] || NTR_FIVE_STAGES[0];
        const tlName = NTR_TIMELINE_STAGES[ntr.timelineStage] || NTR_TIMELINE_STAGES[0];
        const tempoMeta = TEMPO_TIER_META[de.tempoState?.tier || 'lurk'] || TEMPO_TIER_META.lurk;
        cards.push({
            id: 'card_a3',
            title: '① NTR 五阶心防·时间线与三档节奏棒',
            summary: `${stageName} · 动摇 ${ntr.wavering}% · 节奏:${tempoMeta.label}`,
            bodyHtml: `
                <div class="vde-stage-bar">
                    ${NTR_FIVE_STAGES.map((st, idx) => `<span class="vde-stage-dot${idx <= ntr.mindDefenseStage ? ' is-lit' : ''}">${idx + 1}.${esc(st.slice(0, 4))}</span>`).join('')}
                </div>
                <div class="vde-kv-grid">
                    <span>时间线刻度 <b>${esc(tlName)}</b></span>
                    <span>心理动摇度 <b>${ntr.wavering}%</b></span>
                </div>
                <div class="vde-tempo-row">
                    <span>节奏棒：</span>
                    ${Object.values(TEMPO_TIER_META).map(tm => `
                        <button type="button" class="vde-mini-chip${de.tempoState?.tier === tm.id ? ' is-on' : ''}" data-vde-dact="set-tempo" data-val="${tm.id}">${esc(tm.label)}</button>
                    `).join('')}
                </div>
                <div class="vde-note-line">日常无声痕迹：${ntr.silentTraces.length > 0 ? esc(ntr.silentTraces.slice(-3).join(' / ')) : '暂无异常痕迹'}</div>
            `,
        });
    }
    if (es.A4_ntl_hunter) {
        const ntl = dossier.ntl;
        const tempoMeta = TEMPO_TIER_META[de.tempoState?.tier || 'lurk'] || TEMPO_TIER_META.lurk;
        cards.push({
            id: 'card_a4',
            title: '① NTL 猎艳动摇·温水越界与苦主知情差',
            summary: `温水阶梯 ${ntl.boundaryStep}/5 · 苦主:${ntl.cuckAwarenessGap} · ${tempoMeta.label}`,
            bodyHtml: `
                <div class="vde-kv-grid">
                    <span>三阶动摇 <b>第 ${ntl.waveringStage + 1} 阶</b></span>
                    <span>温水越界 <b>阶梯 ${ntl.boundaryStep}/5</b></span>
                    <span>苦主知情差 <b>${esc(ntl.cuckAwarenessGap)}</b></span>
                </div>
                <div class="vde-tempo-row">
                    <span>节奏棒：</span>
                    ${Object.values(TEMPO_TIER_META).map(tm => `
                        <button type="button" class="vde-mini-chip${de.tempoState?.tier === tm.id ? ' is-on' : ''}" data-vde-dact="set-tempo" data-val="${tm.id}">${esc(tm.label)}</button>
                    `).join('')}
                </div>
            `,
        });
    }

    // ② A5 Fertility Cycle & Conception Card
    if (es.A5_fertility_cycle) {
        const cyc = dossier.cycle;
        const calc = calculateConceptionProbability({ day: cyc.day, protection: cyc.protection, fertilityProfile: cyc.fertilityProfile });
        const pctWidth = Math.round((cyc.day / 28) * 100);
        cards.push({
            id: 'card_a5',
            title: '② A5 生理周期与受孕检定卡',
            summary: cyc.pregnant
                ? `已妊娠第 ${cyc.pregnantWeeks} 周`
                : `第 ${cyc.day}/28 天 (${calc.phase.label}) · 单次概率 ${calc.percentText}`,
            bodyHtml: `
                <div class="vde-cycle-bar-wrap">
                    <div class="vde-cycle-track"><div class="vde-cycle-fill" style="width:${pctWidth}%; background:${calc.phase.color};"></div></div>
                    <div class="vde-cycle-ops">
                        <span>第 <b>${cyc.day}</b>/28 天 · <b style="color:${calc.phase.color};">${esc(calc.phase.label)}</b></span>
                        <div>
                            <button type="button" class="vde-mini-chip" data-vde-dact="cycle-step" data-delta="-1">-1天</button>
                            <button type="button" class="vde-mini-chip" data-vde-dact="cycle-step" data-delta="1">+1天</button>
                            <button type="button" class="vde-mini-chip" data-vde-dact="cycle-day" data-day="14">切排卵日</button>
                        </div>
                    </div>
                </div>
                <div class="vde-chip-row">
                    ${Object.values(CONTRACEPTION_META).map(cm => `
                        <button type="button" class="vde-mini-chip${cyc.protection === cm.id ? ' is-on' : ''}" data-vde-dact="cycle-prot" data-val="${cm.id}">${esc(cm.label)}</button>
                    `).join('')}
                </div>
                <div class="vde-cycle-foot">
                    <span>单次受孕率：<b>${calc.percentText}</b>${cyc.pregnant ? ` · 孕第 ${cyc.pregnantWeeks} 周` : ''}</span>
                    <div>
                        <button type="button" class="vde-mini-chip is-accent" data-vde-dact="cycle-roll">🎲 单次受孕检定</button>
                        ${cyc.pregnant ? '<button type="button" class="vde-mini-chip" data-vde-dact="cycle-week-plus">+1孕周</button><button type="button" class="vde-mini-chip" data-vde-dact="cycle-reset-preg">重置</button>' : ''}
                    </div>
                </div>
                ${cyc.lastCheckLog ? `<div class="vde-note-line">${esc(cyc.lastCheckLog)}</div>` : ''}
            `,
        });
    }

    // ③ A6 Dual Surface/Inner Card + 12 Hotzones + 408 Achievements Wall
    if (es.A6_purity_achievements) {
        const flipped = Boolean(de.uiState.dualCardFlipped);
        const unlockedSet = new Set(Object.keys(de.unlockedAchievements || {}));
        const showWall = Boolean(de.uiState.showAchWall);
        const achCat = de.uiState.achCategory || '全部';
        const achQ = String(de.uiState.achSearch || '').trim().toLowerCase();
        const filteredAchs = showWall ? ACHIEVEMENTS_408.filter(a => {
            if (achCat !== '全部' && achCat !== '近期' && a.cat !== achCat) return false;
            if (achCat === '近期' && !unlockedSet.has(a.id)) return false;
            if (achQ && !String(a.name).toLowerCase().includes(achQ) && !String(a.intro || '').toLowerCase().includes(achQ)) return false;
            return true;
        }).slice(0, 60) : [];

        cards.push({
            id: 'card_a6',
            title: `③ A6 表里双面·12热区与408成就 (${unlockedSet.size}/${ACHIEVEMENTS_408.length})`,
            summary: `${dossier.name} · 亲密 ${dossier.purity.intimateCount}次 · 成就 ${unlockedSet.size}/${ACHIEVEMENTS_408.length}`,
            bodyHtml: `
                <div class="vde-dual-card">
                    <div class="vde-dual-head">
                        <span>${flipped ? '🖤 里 · 私密恶堕档案' : '🤍 表 · 日常公开身份'} (${esc(dossier.name)})</span>
                        <button type="button" class="vde-mini-chip" data-vde-dact="flip-dual-card">🔄 翻转表里</button>
                    </div>
                    ${flipped ? `
                        <div class="vde-kv-grid">
                            <span>隐秘欲求 <b>${esc(dossier.inner.secretDesire)}</b></span>
                            <span>堕落阶段 <b>${esc(dossier.inner.corruptStage)}</b></span>
                            <span>核心偏向 <b>${esc(dossier.inner.fetishBias)}</b></span>
                            <span>纯洁统计 <b>亲密${dossier.purity.intimateCount} / 内射${dossier.purity.creampieCount}</b></span>
                        </div>
                    ` : `
                        <div class="vde-kv-grid">
                            <span>公开身份 <b>${esc(dossier.surface.identity)}</b></span>
                            <span>对玩家态度 <b>${esc(dossier.surface.attitude)}</b></span>
                            <span>当前情绪 <b>${esc(dossier.surface.mood)}</b></span>
                            <span>理智心防 <b>${dossier.surface.defense}%</b></span>
                        </div>
                    `}
                </div>
                <div class="vde-hz-grid">
                    ${V211_HOTZONES_12.map(hz => {
                        const rec = dossier.hotzones?.[hz.id] || { level: 0 };
                        return `<button type="button" class="vde-hz-pill${rec.level > 0 ? ' is-lit' : ''}" data-vde-dact="bump-hz" data-hz="${hz.id}" title="点击递增开发度 0~5">${esc(hz.label)} <b>Lv.${rec.level}</b></button>`;
                    }).join('')}
                </div>
                <div class="vde-ach-toggle-row">
                    <button type="button" class="vde-mini-chip is-accent" data-vde-dact="toggle-ach-wall">🏆 ${showWall ? '收起' : '展开'} 408 成就图鉴墙 (${unlockedSet.size}/408)</button>
                </div>
                ${showWall ? `
                    <div class="vde-ach-wall">
                        <div class="vde-chip-row">
                            <button type="button" class="vde-mini-chip${achCat === '全部' ? ' is-on' : ''}" data-vde-dact="ach-cat" data-val="全部">全部</button>
                            ${ACHIEVEMENT_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${achCat === c ? ' is-on' : ''}" data-vde-dact="ach-cat" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
                        </div>
                        <input type="search" class="vde-input-sm" data-vde-dsearch="ach" value="${esc(de.uiState.achSearch || '')}" placeholder="搜 408 项成就名称或条件…" style="width:100%; margin:4px 0;" />
                        <div class="vde-ach-list">
                            ${filteredAchs.map(a => {
                                const lit = unlockedSet.has(a.id);
                                return `
                                    <div class="vde-ach-item${lit ? ' is-lit' : ''}" data-vde-dact="toggle-ach" data-id="${esc(a.id)}">
                                        <div class="vde-ach-name">${lit ? '🏅' : '○'} ${esc(a.name)} <span class="vde-badge-sm">${esc(a.cat)}</span></div>
                                        <div class="vde-ach-intro">${esc(a.intro)}</div>
                                        ${lit && a.quping ? `<div class="vde-ach-quping">「${esc(a.quping)}」</div>` : ''}
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                ` : ''}
            `,
        });
    }

    // ④ A7 Peach Luck Dice + B1 Sex Currency Summary Strip
    if (es.A7_peach_luck_dice || es.B1_sex_currency) {
        const lastRoll = de.lastPeachRoll;
        cards.push({
            id: 'card_a7_b1',
            title: '④ 桃色暗骰与性付结算条',
            summary: `${es.A7_peach_luck_dice ? `暗骰 ${de.peachDiceChance}%` : ''}${es.A7_peach_luck_dice && es.B1_sex_currency ? ' · ' : ''}${es.B1_sex_currency ? `性付余额 ${dossier.sexCurrency.balance}` : ''}`,
            bodyHtml: `
                ${es.A7_peach_luck_dice ? `
                    <div class="vde-slider-row">
                        <span>🎲 每轮桃色暗骰概率：<b>${de.peachDiceChance}%</b></span>
                        <input type="range" min="0" max="100" step="5" value="${de.peachDiceChance}" data-vde-drange="peach" />
                    </div>
                    ${lastRoll ? `<div class="vde-note-line">最近检定：掷出 ${lastRoll.roll}/${lastRoll.chance}（${lastRoll.hit ? '命中触发桃色契机' : '未命中'}）</div>` : ''}
                ` : ''}
                ${es.B1_sex_currency ? `
                    <div class="vde-note-line">💱 性付结算：当前余额 ${dossier.sexCurrency.balance} · ${esc(dossier.sexCurrency.lastSettlement)}</div>
                ` : ''}
            `,
        });
    }

    return cards;
}

function renderStatusSubTab(de) {
    const dossier = ensureCharacterDossier();
    const cards = buildStatusCardsModel(de, dossier);
    if (cards.length === 0) {
        return `
            <div class="vde-empty-box">
                <div>当前未开启带状态卡的独立系统（默认纯净 V9 零负担基线）。</div>
                <div class="vde-chip-row" style="justify-content:center; margin-top:6px;">
                    <button type="button" class="vde-mini-chip" data-vde-dact="quick-sys" data-sys="A5_fertility_cycle">+ 开启 A5 生理周期</button>
                    <button type="button" class="vde-mini-chip" data-vde-dact="quick-sys" data-sys="A6_purity_achievements">+ 开启 A6 双面与408成就</button>
                    <button type="button" class="vde-mini-chip" data-vde-dact="open-master" data-tab="tab3">查看全部 14 大系统</button>
                </div>
            </div>
        `;
    }

    const multi = cards.length >= 2;
    return `
        <div class="vde-status-stack">
            ${cards.map((c, idx) => {
                const stored = de.uiState.expandedCards?.[c.id];
                const isExpanded = stored !== undefined ? Boolean(stored) : (idx === 0 || !multi);
                return `
                    <div class="vde-stat-card${isExpanded ? ' is-open' : ''}">
                        <button type="button" class="vde-stat-card-head" data-vde-dact="toggle-card" data-cid="${c.id}">
                            <span class="vde-stat-card-title">${esc(c.title)}</span>
                            <span class="vde-stat-card-sum">${isExpanded ? '▴' : `${esc(c.summary)} ▾`}</span>
                        </button>
                        ${isExpanded ? `<div class="vde-stat-card-body">${c.bodyHtml}</div>` : ''}
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

function renderMicroSubTab(de) {
    const mq = de.microQueue || {};
    const previewParts = [];
    if (mq.flow) previewParts.push(MICRO_DIRECTOR_CONTROLS.quickFlow.find(x => x.id === mq.flow)?.label || mq.flow);
    if (mq.speed) previewParts.push(MICRO_DIRECTOR_CONTROLS.speeds.find(x => x.id === mq.speed)?.label || mq.speed);
    if (mq.attitude) previewParts.push(MICRO_DIRECTOR_CONTROLS.attitudes.find(x => x.id === mq.attitude)?.label || mq.attitude);
    if (mq.ejacSite) previewParts.push(MICRO_DIRECTOR_CONTROLS.ejacSites.find(x => x.id === mq.ejacSite)?.label || mq.ejacSite);
    if (mq.playCard) previewParts.push(`玩法:${mq.playCard.title}`);
    if (mq.itemInject) previewParts.push(`投放:${mq.itemInject.name}`);

    const hasPins = Boolean(de.pinnedOuterOutfit || (de.pinnedAccessories && de.pinnedAccessories.length > 0));

    return `
        <div class="vde-micro-wrap">
            <div class="vde-micro-preview">
                <span>本轮待发微操（发后即焚）：${previewParts.length > 0 ? esc(previewParts.join(' · ')) : '无（纯自然演进）'}</span>
                ${previewParts.length > 0 ? '<button type="button" class="vde-mini-chip" data-vde-dact="clear-micro">清空</button>' : ''}
            </div>
            ${hasPins ? `
                <div class="vde-pin-tags">
                    ${de.pinnedOuterOutfit ? `<span class="vde-pin-tag">📌 ${esc(de.pinnedOuterOutfit.title)} <button type="button" data-vde-dact="unpin-outer">✕</button></span>` : ''}
                    ${(de.pinnedAccessories || []).map(a => `<span class="vde-pin-tag">📎 ${esc(a.title)} <button type="button" data-vde-dact="unpin-acc" data-id="${esc(a.id)}">✕</button></span>`).join('')}
                </div>
            ` : ''}
            <div class="vde-micro-sec">
                <div class="vde-micro-lbl">流向胶囊</div>
                <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.quickFlow.map(x => `<button type="button" class="vde-mini-chip${mq.flow === x.id ? ' is-on' : ''}" data-vde-dact="micro" data-field="flow" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
            </div>
            <div class="vde-micro-sec">
                <div class="vde-micro-lbl">速度档位 (5)</div>
                <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.speeds.map(x => `<button type="button" class="vde-mini-chip${mq.speed === x.id ? ' is-on' : ''}" data-vde-dact="micro" data-field="speed" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
            </div>
            <div class="vde-micro-sec">
                <div class="vde-micro-lbl">回应态度 (7)</div>
                <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.attitudes.map(x => `<button type="button" class="vde-mini-chip${mq.attitude === x.id ? ' is-on' : ''}" data-vde-dact="micro" data-field="attitude" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
            </div>
            <div class="vde-micro-sec">
                <div class="vde-micro-lbl">射精落点 (7)</div>
                <div class="vde-chip-row">${MICRO_DIRECTOR_CONTROLS.ejacSites.map(x => `<button type="button" class="vde-mini-chip${mq.ejacSite === x.id ? ' is-on' : ''}" data-vde-dact="micro" data-field="ejacSite" data-val="${x.id}">${esc(x.label)}</button>`).join('')}</div>
            </div>
        </div>
    `;
}

function renderPlayCardsSubTab(de) {
    const cat = de.uiState.playCategory || '全部';
    const q = String(de.uiState.playSearch || '').trim().toLowerCase();
    const matched = PLAY_CARDS_481.filter(c => {
        if (cat !== '全部' && c.category !== cat) return false;
        if (q && !String(c.title).toLowerCase().includes(q) && !String(c.content || '').toLowerCase().includes(q)) return false;
        return true;
    });
    const shown = matched.slice(0, 40);
    const previewCard = previewPlayCardUid !== null
        ? PLAY_CARDS_481.find(c => Number(c.uid) === Number(previewPlayCardUid))
        : null;
    const activeUid = de.microQueue?.playCard?.uid;

    return `
        <div class="vde-play-wrap">
            <div class="vde-inline-form">
                <input type="search" class="vde-input-sm" data-vde-dsearch="play" value="${esc(de.uiState.playSearch || '')}" placeholder="搜 481 张玩法/体位卡…" style="flex:1;" />
                <button type="button" class="vde-mini-chip is-accent" data-vde-dact="play-random">🎲 随机抽 1 张</button>
            </div>
            <div class="vde-chip-row">
                ${PLAY_CARD_CATEGORIES.map(c => `<button type="button" class="vde-mini-chip${cat === c ? ' is-on' : ''}" data-vde-dact="play-cat" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
            </div>
            ${previewCard ? `
                <div class="vde-play-preview">
                    <div class="vde-dual-head">
                        <span>📖 ${esc(previewCard.title)} (${esc(previewCard.category)})</span>
                        <div>
                            <button type="button" class="vde-mini-chip is-accent" data-vde-dact="play-pick" data-uid="${previewCard.uid}">加入本轮微操</button>
                            <button type="button" class="vde-mini-chip" data-vde-dact="play-close-preview">✕</button>
                        </div>
                    </div>
                    <pre class="vde-play-pre">${esc(previewCard.content)}</pre>
                </div>
            ` : ''}
            <div class="vde-play-list">
                ${shown.map(c => `
                    <div class="vde-play-row${activeUid === c.uid ? ' is-on' : ''}">
                        <button type="button" class="vde-play-pick-btn" data-vde-dact="play-pick" data-uid="${c.uid}">
                            <span>${esc(c.title)}</span>
                            <span class="vde-badge-sm">${esc(c.category)}</span>
                        </button>
                        <button type="button" class="vde-mini-chip" data-vde-dact="play-preview" data-uid="${c.uid}" title="预览完整原文">📖</button>
                    </div>
                `).join('')}
                ${matched.length > shown.length ? `<div class="vde-hint-line">共匹配 ${matched.length} 张，当前展示前 ${shown.length} 张，可输入关键词精确筛选</div>` : ''}
            </div>
        </div>
    `;
}

function renderQuickSystemsSubTab(de) {
    const sum = DesireEngine.getSummaryStats();
    return `
        <div class="vde-qsys-wrap">
            <div class="vde-note-line">当前激活文风：${sum.activeProses.length > 0 ? esc(sum.activeProses.map(p => p.label).join(' + ')) : '默认自然底色'}</div>
            <div class="vde-qsys-grid">
                ${QUICK_SYSTEM_IDS.map(id => {
                    const s = SYSTEM_SUITES_14[id];
                    if (!s) return '';
                    const on = Boolean(de.enabledSystems?.[id]);
                    return `
                        <button type="button" class="vde-qsys-btn${on ? ' is-on' : ''}" data-vde-dact="quick-sys" data-sys="${id}">
                            <span>${esc(s.title)}</span>
                            <span class="vde-badge-sm">${on ? '已开' : '关'}</span>
                        </button>
                    `;
                }).join('')}
            </div>
            <div style="text-align:right; margin-top:6px;">
                <button type="button" class="vde-mini-chip is-accent" data-vde-dact="open-master" data-tab="tab3">在总控台展开全部 14 套系统与分立子条目 ⤢</button>
            </div>
        </div>
    `;
}

export function renderDesireDrawerPane({ showToast, dock } = {}) {
    const de = getDesireState();
    const sum = DesireEngine.getSummaryStats();
    const dTab = de.uiState.drawerTab || 'status';

    const root = document.createElement('div');
    root.className = 'sw-vc-tab-pane vde-compact-drawer';

    const rerender = () => {
        syncDesirePrompts();
        if (dock && typeof dock.mountOrUpdate === 'function') {
            dock.mountOrUpdate();
        }
    };

    root.innerHTML = `
        <div class="vde-drawer-topbar">
            <span class="vde-drawer-summary">已开系统 <b>${sum.activeSystemCount}</b> · 文风 <b>${sum.activeProseCount}</b> · API: <b>${esc(sum.apiModeShort)}</b></span>
            <div class="vde-drawer-top-ops">
                <button type="button" class="vde-mini-chip" data-vde-dact="reset-v9" title="恢复 V9 默认 56 UID 黄金基线">↺ V9复位</button>
                <button type="button" class="vde-btn-master" data-vde-dact="open-master">⤢ 完整总控台</button>
            </div>
        </div>
        <div class="vde-drawer-tabs">
            <button type="button" class="vde-dtab${dTab === 'status' ? ' is-active' : ''}" data-vde-dact="set-dtab" data-val="status">📊 状态看板</button>
            <button type="button" class="vde-dtab${dTab === 'micro' ? ' is-active' : ''}" data-vde-dact="set-dtab" data-val="micro">🎛 本轮微操</button>
            <button type="button" class="vde-dtab${dTab === 'play' ? ' is-active' : ''}" data-vde-dact="set-dtab" data-val="play">🃏 481玩法卡</button>
            <button type="button" class="vde-dtab${dTab === 'quick' ? ' is-active' : ''}" data-vde-dact="set-dtab" data-val="quick">⚡ 系统快切</button>
        </div>
        <div class="vde-drawer-scroll">
            ${dTab === 'status' ? renderStatusSubTab(de)
                : dTab === 'micro' ? renderMicroSubTab(de)
                : dTab === 'play' ? renderPlayCardsSubTab(de)
                : renderQuickSystemsSubTab(de)}
        </div>
    `;

    root.addEventListener('input', (e) => {
        const t = e.target;
        if (!t) return;
        if (t.dataset?.vdeDrange === 'peach') {
            de.peachDiceChance = Math.max(0, Math.min(100, Number(t.value) || 0));
            saveState();
            rerender();
            return;
        }
        if (t.dataset?.vdeDsearch === 'ach') {
            de.uiState.achSearch = t.value;
            saveState();
            rerender();
            return;
        }
        if (t.dataset?.vdeDsearch === 'play') {
            de.uiState.playSearch = t.value;
            saveState();
            rerender();
        }
    });

    root.addEventListener('click', async (e) => {
        const btn = e.target?.closest?.('[data-vde-dact]');
        if (!btn) return;
        e.stopPropagation();
        const act = btn.dataset.vdeDact;

        if (act === 'open-master') {
            DesireMasterModal.open(btn.dataset.tab || null);
            return;
        }
        if (act === 'set-dtab') {
            de.uiState.drawerTab = btn.dataset.val;
            saveState();
            rerender();
            return;
        }
        if (act === 'reset-v9') {
            await DesireEngine.resetToV9Baseline({ immediateSync: true });
            showToast?.('已一键恢复 V9 默认基线');
            rerender();
            return;
        }
        if (act === 'toggle-card') {
            const cid = btn.dataset.cid;
            const dossier = ensureCharacterDossier();
            const cards = buildStatusCardsModel(de, dossier);
            const idx = cards.findIndex(x => x.id === cid);
            const defOpen = idx === 0 || cards.length < 2;
            const cur = de.uiState.expandedCards?.[cid] !== undefined ? Boolean(de.uiState.expandedCards[cid]) : defOpen;
            de.uiState.expandedCards[cid] = !cur;
            saveState();
            rerender();
            return;
        }
        if (act === 'set-tempo') {
            const tier = btn.dataset.val;
            if (TEMPO_TIER_META[tier]) {
                de.tempoState = { tier, guidance: TEMPO_TIER_META[tier].desc, updatedAt: Date.now() };
                saveState();
                showToast?.(`节奏棒已切至：${TEMPO_TIER_META[tier].label}`);
                rerender();
            }
            return;
        }
        if (act === 'cycle-step') {
            const d = ensureCharacterDossier();
            const delta = Number(btn.dataset.delta) || 0;
            d.cycle.day = ((d.cycle.day - 1 + delta + 28) % 28) + 1;
            saveState();
            rerender();
            return;
        }
        if (act === 'cycle-day') {
            const d = ensureCharacterDossier();
            d.cycle.day = Math.max(1, Math.min(28, Number(btn.dataset.day) || 14));
            saveState();
            rerender();
            return;
        }
        if (act === 'cycle-prot') {
            const d = ensureCharacterDossier();
            d.cycle.protection = btn.dataset.val;
            saveState();
            rerender();
            return;
        }
        if (act === 'cycle-roll') {
            const out = runConceptionCheck();
            showToast?.(out.conceived ? '检定命中，已进入孕周追踪' : `单次受孕检定未中奖 (${out.percentText})`);
            rerender();
            return;
        }
        if (act === 'cycle-week-plus') {
            const d = ensureCharacterDossier();
            d.cycle.pregnantWeeks = (Number(d.cycle.pregnantWeeks) || 1) + 1;
            saveState();
            rerender();
            return;
        }
        if (act === 'cycle-reset-preg') {
            const d = ensureCharacterDossier();
            d.cycle.pregnant = false;
            d.cycle.pregnantWeeks = 0;
            saveState();
            rerender();
            return;
        }
        if (act === 'flip-dual-card') {
            de.uiState.dualCardFlipped = !de.uiState.dualCardFlipped;
            saveState();
            rerender();
            return;
        }
        if (act === 'bump-hz') {
            const d = ensureCharacterDossier();
            const hz = d.hotzones?.[btn.dataset.hz];
            if (hz) {
                hz.level = (Number(hz.level) + 1) % 6;
                saveState();
                rerender();
            }
            return;
        }
        if (act === 'toggle-ach-wall') {
            de.uiState.showAchWall = !de.uiState.showAchWall;
            saveState();
            rerender();
            return;
        }
        if (act === 'ach-cat') {
            de.uiState.achCategory = btn.dataset.val;
            saveState();
            rerender();
            return;
        }
        if (act === 'toggle-ach') {
            const on = DesireEngine.toggleAchievement(btn.dataset.id);
            showToast?.(on ? '已点亮成就' : '已取消成就点亮');
            rerender();
            return;
        }
        if (act === 'micro') {
            DesireEngine.setMicroField(btn.dataset.field, btn.dataset.val);
            rerender();
            return;
        }
        if (act === 'clear-micro') {
            DesireEngine.clearMicroQueue();
            showToast?.('已清空本轮待发微操');
            rerender();
            return;
        }
        if (act === 'unpin-outer') {
            DesireEngine.unpinOuterOutfit();
            rerender();
            return;
        }
        if (act === 'unpin-acc') {
            DesireEngine.unpinAccessoryItem(btn.dataset.id);
            rerender();
            return;
        }
        if (act === 'play-cat') {
            de.uiState.playCategory = btn.dataset.val;
            saveState();
            rerender();
            return;
        }
        if (act === 'play-random') {
            const cat = de.uiState.playCategory || '全部';
            const pool = cat === '全部' ? PLAY_CARDS_481 : PLAY_CARDS_481.filter(c => c.category === cat);
            const picked = pool[Math.floor(Math.random() * pool.length)];
            if (picked) {
                DesireEngine.queuePlayCard(picked);
                previewPlayCardUid = picked.uid;
                showToast?.(`已随机抽中并加入微操：${picked.title}`);
                rerender();
            }
            return;
        }
        if (act === 'play-pick') {
            const card = PLAY_CARDS_481.find(c => Number(c.uid) === Number(btn.dataset.uid));
            if (card) {
                DesireEngine.queuePlayCard(card);
                showToast?.(`已加入本轮指定玩法：${card.title}`);
                rerender();
            }
            return;
        }
        if (act === 'play-preview') {
            const u = Number(btn.dataset.uid);
            previewPlayCardUid = previewPlayCardUid === u ? null : u;
            rerender();
            return;
        }
        if (act === 'play-close-preview') {
            previewPlayCardUid = null;
            rerender();
            return;
        }
        if (act === 'quick-sys') {
            const sysId = btn.dataset.sys;
            const res = await DesireEngine.toggleSystemSuite(sysId);
            if (res.requireRedLock) {
                DesireMasterModal.open('tab3');
                return;
            }
            showToast?.(`${SYSTEM_SUITES_14[sysId]?.title || sysId}：${res.enabled ? '已开启' : '已关闭'}`);
            rerender();
        }
    });

    return root;
}
