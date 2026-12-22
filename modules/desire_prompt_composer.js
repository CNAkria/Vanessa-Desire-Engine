// modules/desire_prompt_composer.js — Four-layer depth-pinned extension prompt stack & multi-system conflict deduplicator

import { getSTContext } from './storage.js';
import {
    CONTRAST_AXES_GROUPS,
    MICRO_DIRECTOR_CONTROLS,
    SYSTEM_SUITES_14,
} from './desire_data/v10_4_registry.js';
import {
    getDesireState,
    ensureCharacterDossier,
    getMenstrualPhase,
    CONTRACEPTION_META,
    TEMPO_TIER_META,
} from './desire_engine.js';

export const VDE_PROMPT_KEY_GUARD_D0 = 'vde_layer_guard_d0';
export const VDE_PROMPT_KEY_STYLE_D2 = 'vde_layer_style_d2';

const CONTRAST_LEVEL_LABEL = Object.freeze(['关闭', '轻度反差', '鲜明反差', '极致崩塌反差']);

/**
 * Depth 0 (highest priority): BLOCK role protection, single-turn micro director & 481 play card,
 * pinned outer outfit + up to 3 decoupled accessories, and A7 peach luck roll trigger.
 */
export function composeGuardLayerD0() {
    const de = getDesireState();
    const lines = [];

    // 1. Role guardrails: BLOCK highest priority + FOCUS spotlight
    const blockedRoles = [];
    const focusRoles = [];
    for (const [role, tag] of Object.entries(de.roleGuardrails || {})) {
        if (!role || !role.trim()) continue;
        if (tag === 'block') blockedRoles.push(role.trim());
        else if (tag === 'focus') focusRoles.push(role.trim());
    }
    if (blockedRoles.length > 0) {
        lines.push(`【最高优先级 · BLOCK 禁涩隔离令】：角色（${blockedRoles.join('、')}）本局严格锁定为纯非色情互动，严禁对其描写任何性暗示、色情触碰、亲密越界或情欲化描写，仅维持正常日常与剧情交流。`);
    }
    if (focusRoles.length > 0) {
        lines.push(`【焦点特写角色】：本轮优先聚焦（${focusRoles.join('、')}）的视线、肢体张力与情绪反差描写。`);
    }

    // 2. Single-turn micro controls (flow / speed / attitude / ejacSite)
    const mq = de.microQueue || {};
    if (mq.flow) {
        const hit = MICRO_DIRECTOR_CONTROLS.quickFlow.find(x => x.id === mq.flow);
        if (hit) lines.push(hit.prompt);
    }
    if (mq.speed) {
        const hit = MICRO_DIRECTOR_CONTROLS.speeds.find(x => x.id === mq.speed);
        if (hit) lines.push(`【本轮节奏档位】：${hit.label}，${hit.prompt}`);
    }
    if (mq.attitude) {
        const hit = MICRO_DIRECTOR_CONTROLS.attitudes.find(x => x.id === mq.attitude);
        if (hit) lines.push(`【本轮角色回应态度】：${hit.label}，${hit.prompt}`);
    }
    if (mq.ejacSite) {
        const hit = MICRO_DIRECTOR_CONTROLS.ejacSites.find(x => x.id === mq.ejacSite);
        if (hit) lines.push(`【本轮射精落点指定】：若推进至高潮泄身，落点优先安排为「${hit.label}」。`);
    }

    // 3. Queued 481 play card instruction
    if (mq.playCard && mq.playCard.title) {
        const body = mq.playCard.content ? `\n${mq.playCard.content}` : '';
        lines.push(`【本轮指定玩法/体位卡 · ${mq.playCard.title}】：顺势切入并完整呈现该玩法要点。${body}`);
    }

    // 4. Queued X15 / gacha materialized item injection
    if (mq.itemInject && mq.itemInject.name) {
        lines.push(`【本轮具现投放物品 · ${mq.itemInject.name}】：自然将该物品带入当前场景并按其设定触发互动效果。效果摘要：${mq.itemInject.summary || '按物品描述自然演绎'}`);
    }

    // 5. Pinned outer outfit (1 slot) & decoupled accessories (up to 3 slots) — persistent until unpinned
    if (de.pinnedOuterOutfit && de.pinnedOuterOutfit.title) {
        const detail = de.pinnedOuterOutfit.content ? `（细节：${de.pinnedOuterOutfit.content}）` : '';
        lines.push(`【当前钉选外穿服装】：角色此刻身着「${de.pinnedOuterOutfit.title}」${detail}，除非剧情中明确脱卸更换，否则持续保持该着装细节连贯。`);
    }
    if (Array.isArray(de.pinnedAccessories) && de.pinnedAccessories.length > 0) {
        const accDesc = de.pinnedAccessories
            .map(a => a.content ? `${a.title}（${a.content.slice(0, 100)}）` : a.title)
            .join('；');
        lines.push(`【当前叠挂局部单品】：同步保留佩戴以下独立配饰与恋物单品：${accDesc}。`);
    }

    // 6. A7 Peach luck dice hit seed
    if (de.enabledSystems?.A7_peach_luck_dice && de.lastPeachRoll?.hit && !de.lastPeachRoll?.consumed && de.lastPeachRoll?.seed) {
        lines.push(`【本轮桃色暗骰命中（点数 ${de.lastPeachRoll.roll}/${de.lastPeachRoll.chance}）】：${de.lastPeachRoll.seed}。`);
    }

    if (lines.length === 0) return '';
    return `<vde_guard_d0>\n${lines.join('\n')}\n</vde_guard_d0>`;
}

/**
 * Depth 2: 17 contrast axes synthesis, multi-system behind-fold deduplication lock (A2 + A3),
 * A5 menstrual cycle & contraception context, and A3/A4 tempo baton directive.
 */
export function composeStyleLayerD2() {
    const de = getDesireState();
    const lines = [];

    // 1. 17 contrast axes (level > 0)
    const activeAxes = [];
    for (const grp of CONTRAST_AXES_GROUPS) {
        for (const ax of grp.axes) {
            const lv = Number(de.contrastAxes?.[ax.id] || 0);
            if (lv > 0) {
                activeAxes.push(`${ax.label}（${CONTRAST_LEVEL_LABEL[lv]}：表层「${ax.low}」与里层「${ax.high}」形成张力）`);
            }
        }
    }
    if (activeAxes.length > 0) {
        lines.push(`【情话 6.4.3 表里反差轴合成】：本轮在对话、神态与心理微动作中自然融入以下反差维度：${activeAxes.join('；')}。`);
    }

    // 2. Multi-system anti-duplicate fold lock (A2 Stealth Cuckold + A3 NTR Progression)
    const behindFoldSystems = Object.values(SYSTEM_SUITES_14)
        .filter(s => s.hasBehindFold && Boolean(de.enabledSystems?.[s.id]));
    if (behindFoldSystems.length >= 2) {
        const names = behindFoldSystems.map(s => s.title).join(' 与 ');
        lines.push(`【多系统防双份折叠块去重锁】：当前同时开启了 ${names}，文末仅输出唯一 1 个合并幕后 <details> 折叠块，将台面隐秘心理与幕后暗流动态整合写入该唯一折叠块内，严禁重复输出两个独立折叠块。`);
    }

    // 3. A5 Fertility cycle & contraception state hint
    if (de.enabledSystems?.A5_fertility_cycle) {
        const dossier = ensureCharacterDossier();
        const phase = getMenstrualPhase(dossier.cycle.day);
        const protLabel = CONTRACEPTION_META[dossier.cycle.protection]?.label || '无避孕措施';
        const pregHint = dossier.cycle.pregnant
            ? `当前处于妊娠第 ${dossier.cycle.pregnantWeeks || 1} 周状态，兼顾孕期体态与保护意识`
            : `生理周期第 ${phase.day}/28 天（${phase.label}，${phase.hint}），当前避孕设置：${protLabel}`;
        lines.push(`【生理周期背景状态】：${pregHint}。`);
    }

    // 4. A3 / A4 Tempo baton guidance
    if (de.enabledSystems?.A3_ntr_progression || de.enabledSystems?.A4_ntl_hunter) {
        const tierKey = de.tempoState?.tier || 'lurk';
        const tierMeta = TEMPO_TIER_META[tierKey] || TEMPO_TIER_META.lurk;
        const guidance = de.tempoState?.guidance || tierMeta.desc;
        lines.push(`【当前叙事节奏指挥棒 · ${tierMeta.label}】：${guidance}`);
    }

    if (lines.length === 0) return '';
    return `<vde_style_d2>\n${lines.join('\n')}\n</vde_style_d2>`;
}

export function syncDesirePrompts() {
    const ctx = getSTContext();
    const d0Text = composeGuardLayerD0();
    const d2Text = composeStyleLayerD2();

    if (ctx && typeof ctx.setExtensionPrompt === 'function') {
        const pos = ctx.extension_prompt_types?.IN_CHAT ?? 1;
        const role = ctx.extension_prompt_roles?.SYSTEM ?? 0;
        try {
            ctx.setExtensionPrompt(VDE_PROMPT_KEY_GUARD_D0, d0Text, pos, 0, false, role);
            ctx.setExtensionPrompt(VDE_PROMPT_KEY_STYLE_D2, d2Text, pos, 2, false, role);
        } catch (err) {
            console.warn('[Vanessa Desire Engine] syncDesirePrompts failed:', err);
        }
    }
    return { d0: d0Text, d2: d2Text };
}

export function clearDesirePrompts() {
    const ctx = getSTContext();
    if (!ctx || typeof ctx.setExtensionPrompt !== 'function') return;
    const pos = ctx.extension_prompt_types?.IN_CHAT ?? 1;
    const role = ctx.extension_prompt_roles?.SYSTEM ?? 0;
    try {
        ctx.setExtensionPrompt(VDE_PROMPT_KEY_GUARD_D0, '', pos, 0, false, role);
        ctx.setExtensionPrompt(VDE_PROMPT_KEY_STYLE_D2, '', pos, 2, false, role);
    } catch {
        // Ignore cleanup failure
    }
}
