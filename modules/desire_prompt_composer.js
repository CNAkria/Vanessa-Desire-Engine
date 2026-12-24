// modules/desire_prompt_composer.js — Four-layer depth-pinned extension prompt stack (v1.2.0)
// Supports dynamic output container sniffing, Vanessa Paradox Simulation, persistent Darkweb items,
// canonical state snapshot, target scope lock, direct Flirt 6.4.3 injection & configurable prompt anchor.

import { getSTContext, userState } from './storage.js';
import {
    CONTRAST_AXES_GROUPS,
    MICRO_DIRECTOR_CONTROLS,
    SYSTEM_SUITES_14,
    PROSE_STYLES,
    FLIRT_643_ROUTER_SPEC,
} from './desire_data/v10_4_registry.js';
import {
    DesireEngine,
    getDesireState,
    ensureCharacterDossier,
    doesCharacterSupportPregnancy,
    getAnatomyTemplate,
    getMenstrualPhase,
    CONTRACEPTION_META,
    TEMPO_TIER_META,
    registerPromptSyncer,
} from './desire_engine.js';

export const VDE_PROMPT_KEY_GUARD_D0 = 'vde_layer_guard_d0';
export const VDE_PROMPT_KEY_STYLE_D2 = 'vde_layer_style_d2';

const CONTRAST_LEVEL_LABEL = Object.freeze(['关闭', '轻度反差', '鲜明反差', '极致崩塌反差']);

const CONTENT_CONTAINER_COMPAT_SUITES = Object.freeze([
    'A1_evil_woman',
    'A2_stealth_cuckold',
    'A3_ntr_progression',
    'A6_purity_achievements',
    'A8_corruption_7stage',
    'B6_beastmen_society',
    'C1_v211_director_347',
]);

const RANK_AXIS_LABEL = Object.freeze({ upper: '上位主导', equal: '平级拉扯', lower: '下位承欢' });
const INTIMACY_AXIS_LABEL = Object.freeze({ distant: '疏离克制', close: '亲近贴合' });

/**
 * Dynamic output container sniffing:
 * - 'kunlun_content_hidden' when explicitly configured or when recent AI floors contain <hidden> inside <content>.
 * - 'content_only' when auto-mode detects <content>...</content> without <hidden>.
 * - 'bare_markdown' when auto-mode sees standard plain Markdown floors (guarantees ZERO </content> leakage).
 */
export function sniffOutputContainerMode() {
    if (userState.containerCompatMode === 'kunlun_content_hidden') {
        return 'kunlun_content_hidden';
    }
    const ctx = getSTContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    let inspected = 0;
    let sawContent = false;
    let sawHidden = false;
    for (let i = chat.length - 1; i >= 0 && inspected < 3; i--) {
        const m = chat[i];
        if (!m || m.is_user || m.is_system) continue;
        const txt = String(m.mes || '');
        if (!txt.trim()) continue;
        inspected++;
        if (/<content\b|<\/content>/i.test(txt)) sawContent = true;
        if (/<hidden\b|<\/hidden>/i.test(txt)) sawHidden = true;
    }
    if (sawHidden) return 'kunlun_content_hidden';
    if (sawContent) return 'content_only';
    return 'bare_markdown';
}

function buildFlirt643LockedTokens(styleName) {
    const allLocked = Array.isArray(FLIRT_643_ROUTER_SPEC?.coreLockedTokens)
        ? FLIRT_643_ROUTER_SPEC.coreLockedTokens
        : [];
    const baseTokens = allLocked.slice(0, 8);
    const styles = Array.isArray(FLIRT_643_ROUTER_SPEC?.styles) ? FLIRT_643_ROUTER_SPEC.styles : [];
    const idx = styles.indexOf(styleName);
    if (idx >= 0) {
        const methodTok = allLocked[8 + idx];
        const materialTok = allLocked[16 + idx];
        if (methodTok) baseTokens.push(methodTok);
        if (materialTok) baseTokens.push(materialTok);
    }
    return baseTokens.join(' ');
}

function hasAnyActiveSimulationSuite(de) {
    const es = de.enabledSystems || {};
    return Object.values(SYSTEM_SUITES_14).some(s => s.tabCategory === 'simulation' && Boolean(es[s.id]));
}

function hasAnyActiveMechanicsSuite(de) {
    const es = de.enabledSystems || {};
    return Object.values(SYSTEM_SUITES_14).some(s => s.tabCategory === 'systems' && Boolean(es[s.id]));
}

/**
 * Depth 0 (highest priority): BLOCK role protection, dynamic container compatibility lock,
 * Paradox Simulation meta-override / one-shot dismiss notice, prose anchoring, post-cum lock,
 * single-turn micro director & 23-play/455-position card, pinned outer outfit + accessories, A7 peach dice.
 */
export function composeGuardLayerD0() {
    const de = getDesireState();
    if (de.engineMasterEnabled === false) return '';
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

    // 1a. Dynamic output container compatibility lock (NEVER leaks </content> on bare Markdown presets)
    const hasContainerSuite = CONTENT_CONTAINER_COMPAT_SUITES.some(id => Boolean(de.enabledSystems?.[id]));
    if (hasContainerSuite) {
        const containerMode = sniffOutputContainerMode();
        const preserveHostRule = '本规约仅收编欲望引擎内置套件的状态面板；若原角色卡或当前预设本身规定了专属状态栏、变量块或折叠区，必须原样保留正常输出。';
        if (containerMode === 'kunlun_content_hidden') {
            lines.push(`【预设容器兼容规约】：请将本引擎唯一的幕后折叠块 <details data-vde-memo="1">...</details> 完整放置在正文最末段之后、最内层闭合标签之前（若存在 <hidden>...</hidden> 则位于 </hidden></content> 内，否则位于 </content> 闭合标签之前），严禁遗落在容器外部。${preserveHostRule}`);
        } else if (containerMode === 'content_only') {
            lines.push(`【预设容器兼容规约】：请将本引擎唯一的幕后折叠块 <details data-vde-memo="1">...</details> 完整放置在正文最末段之后、</content> 闭合标签之前，严禁遗落在 </content> 外部。${preserveHostRule}`);
        } else {
            lines.push(`【输出排版兼容规约】：请直接将本引擎唯一的幕后折叠块 <details data-vde-memo="1">...</details> 附在正文自然段最末尾，保持当前预设原有 Markdown 格式，不要额外套用不存在的外层 XML 容器标签。${preserveHostRule}`);
        }
    }

    // 1b. Vanessa Paradox Simulation (High-Dimensional Worldview Override) & One-Shot Dismiss Notice
    const simActive = Boolean(de.paradoxSim?.enabled) || hasAnyActiveSimulationSuite(de);
    if (de.paradoxSim?.pendingDismissNotice) {
        lines.push('<vanessa_paradox_dismiss>\n【悖论模拟收束回退令（本轮生效后即焚）】：先前的架空世界观法则覆写已彻底解除，一切社会常识、物理规律与日常秩序自然回归原世界基线。场上角色关于异常法则的短暂幻境记忆被平滑抹平淡化，无缝续接正常的原有关系与剧情脉络，不刻意解释回退原因。\n</vanessa_paradox_dismiss>');
    } else if (simActive && de.paradoxSim?.enabled !== false) {
        const mode = de.paradoxSim?.mode === 'lucid_anomaly_cage' ? 'lucid_anomaly_cage' : 'common_sense_override';
        const modeText = mode === 'lucid_anomaly_cage'
            ? '【清醒规则囚笼态】：场上核心角色完整保留原本正常的道德观念、自尊心与羞耻感，清楚意识到当前出现的新规则极其荒谬越界，却受制于不可违逆的物理或社会新铁律而被迫执行或承受，重点刻画三观抗拒与现实妥协之间的剧烈心理挣扎。'
            : '【常识无缝篡改态】：场上角色将已启用的架空世界观与社会法则视作自古以来天经地义的日常公理，但 100% 完整保留其原本的人格傲气、说话习惯、底色性格与对 {{user}} 的原有关系记忆；唯有 {{user}} 本人保持对常识畸变的清醒认知，借此形成强烈反差张力。';
        lines.push(`<vanessa_paradox_simulation mode="${mode}">\n${modeText}\n【场外静默硬锁】：高维模拟机制仅作为底层世界法则在场外幕后生效，严禁在正文中召唤任何场外神明、系统提示音或高维观测者角色乱入抢戏。\n</vanessa_paradox_simulation>`);
    }

    // 1c. Prose style priority anchoring above default preset writer profile
    const activeProses = PROSE_STYLES.filter(p => Boolean(de.uidStates?.[String(p.uid)]));
    if (activeProses.length > 0 && activeProses.length <= 2) {
        const names = activeProses.map(p => p.label).join(' × ');
        lines.push(`【文风底色优先级锚定】：操作者已显式选定文风「${names}」，其句式节奏、感官笔触与镜头质感优先级高于预设默认通用作家画像，本轮写作严格遵循该文风基底。`);
    }

    // 1d. Post-cum anti-auto-wrap lock (stageGate removed in v1.2.0)
    if (de.postCumLock) {
        lines.push('【射后防跳时段收场锁】：射精或高潮余韵后严禁擅自跳时段结束、直接写睡着或自行整理离场，保持呼吸交错与贴靠余温，等待 {{user}} 决定换位续战或收束。');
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

    // 3. Queued Play Card (23 Couple Roleplay with anti-OOC wrap vs 455 Position Card)
    if (mq.playCard && mq.playCard.title) {
        const body = mq.playCard.content ? `\n${mq.playCard.content}` : '';
        if (mq.playCard.coupleRoleplay) {
            lines.push(`【本轮情侣情趣扮演 · ${mq.playCard.title}】：在不改变双方原有真实身份与性格记忆的前提下，由 {{user}} 引导开启一场恋人情趣扮演，重点刻画代入扮演时的羞耻、口是心非或反差感，严禁将扮演身份误当成篡改后的真实设定。${body}`);
        } else {
            lines.push(`【本轮指定体位与动作卡 · ${mq.playCard.title}】：顺势切入并完整呈现该体位动作要点。${body}`);
        }
    }

    // 4. Queued single-turn X15 / gacha materialized item injection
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
 * Depth 2: 17 contrast axes, C2 Flirt 6.4.3 direct resolved content injection, A8 stage lock,
 * multi-system behind-fold dedupe lock, A5 pregnancy-capable cycle hint, A3/A4 tempo baton,
 * cross-turn persistent Darkweb items (max 4), and <vde_canonical_state> authoritative snapshot + targetScope lock.
 */
export function composeStyleLayerD2() {
    const de = getDesireState();
    if (de.engineMasterEnabled === false) return '';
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
        lines.push(`【表里反差轴合成】：本轮在对话、神态与心理微动作中自然融入以下反差维度：${activeAxes.join('；')}。`);
    }

    // 2. C2 Flirt 6.4.3 router token emitter + direct resolved content injection (works 100% without host recursion)
    if (de.enabledSystems?.C2_flirt_643_router) {
        const st = de.flirt643State || {};
        const styleVal = st.style || '甜撩';
        const intensityVal = st.intensity || 'L2中';
        const heatVal = st.talkHeat || 'L2坏嘴';
        const lockedTokens = buildFlirt643LockedTokens(styleVal);
        const tokenParts = [
            `[DT_STYLE:${styleVal}]`,
            `[DT_INTENSITY:${intensityVal}]`,
            `[TALK_HEAT:${heatVal}]`,
            lockedTokens,
        ].filter(Boolean);
        if (st.corpusToken) tokenParts.push(`[${st.corpusToken}]`);
        if (st.quoteMode && st.quoteMode !== 'OFF') {
            tokenParts.push(`[QUOTE_MODE:${st.quoteMode}]`);
            if (st.quoteBankToken) tokenParts.push(`[${st.quoteBankToken}]`);
        }
        const detailPart = (st.detailTag || st.detailPrompt)
            ? ` 本轮切入细项：${st.detailTag ? `[${st.detailTag}] ` : ''}${st.detailPrompt || ''}`
            : '';
        lines.push(`【情话 6.4.3 双人身体聊骚路由令牌】：${tokenParts.join(' ')}${detailPart}`);
        const resolvedBody = String(de._activeFlirt643ResolvedText || '').trim() || DesireEngine.getFlirt643SyncSummary(680);
        if (resolvedBody) {
            lines.push(`【情话 6.4.3 直推生效细则】：\n${resolvedBody}`);
        }
    }

    // 3. A8 7-stage dual-track corruption stage lock & 6-quadrant matrix
    if (de.enabledSystems?.A8_corruption_7stage) {
        const cs = de.corruptionState || { stage: 1, cogWeight: 65, bodyWeight: 35, rankAxis: 'upper', intimacyAxis: 'distant' };
        const rankLbl = RANK_AXIS_LABEL[cs.rankAxis] || '上位主导';
        const intLbl = INTIMACY_AXIS_LABEL[cs.intimacyAxis] || '疏离克制';
        lines.push(`【七阶双轨调教阶段锁】：当前锁定第 ${cs.stage}/7 阶，认知改写/肉体驯化权重比 ${cs.cogWeight}% : ${cs.bodyWeight}%，六象限关系坐标「${rankLbl} × ${intLbl}」。本轮心理防线波动与身体反应严格遵守该阶段刻度，严禁跳阶失真。`);
    }

    // 4. Multi-system anti-duplicate fold lock (A2 Stealth Cuckold + A3 NTR Progression)
    const behindFoldSystems = Object.values(SYSTEM_SUITES_14)
        .filter(s => s.hasBehindFold && Boolean(de.enabledSystems?.[s.id]));
    if (behindFoldSystems.length >= 2) {
        const names = behindFoldSystems.map(s => s.title).join(' 与 ');
        lines.push(`【多系统防双份折叠块去重锁】：当前同时开启了 ${names}，文末仅输出唯一 1 个合并幕后 <details> 折叠块，将台面隐秘心理与幕后暗流动态整合写入该唯一折叠块内，严禁重复输出两个独立折叠块。`);
    }

    // 5. A5 Fertility cycle & contraception state hint (strictly omitted for non-pregnancy anatomy such as male)
    if (de.enabledSystems?.A5_fertility_cycle && doesCharacterSupportPregnancy()) {
        const dossier = ensureCharacterDossier();
        const phase = getMenstrualPhase(dossier.cycle.day);
        const protLabel = CONTRACEPTION_META[dossier.cycle.protection]?.label || '无避孕措施';
        const pregHint = dossier.cycle.pregnant
            ? `当前处于妊娠第 ${dossier.cycle.pregnantWeeks || 1} 周状态，兼顾孕期体态与保护意识`
            : `生理周期第 ${phase.day}/28 天（${phase.label}，${phase.hint}），当前避孕设置：${protLabel}`;
        lines.push(`【生理周期背景状态】：${pregHint}。`);
    }

    // 6. A3 / A4 Tempo baton guidance
    if (de.enabledSystems?.A3_ntr_progression || de.enabledSystems?.A4_ntl_hunter) {
        const tierKey = de.tempoState?.tier || 'lurk';
        const tierMeta = TEMPO_TIER_META[tierKey] || TEMPO_TIER_META.lurk;
        const guidance = de.tempoState?.guidance || tierMeta.desc;
        lines.push(`【当前叙事节奏指挥棒 · ${tierMeta.label}】：${guidance}`);
    }

    // 7. Cross-turn persistent Darkweb items / talismans (max 4, active across turns until unequipped)
    if (Array.isArray(de.persistentItems) && de.persistentItems.length > 0) {
        const itemLines = de.persistentItems.slice(0, 4).map((it, idx) =>
            `${idx + 1}. 【${it.name}】（作用对象：${it.target || '当前焦点角色'}）：${it.effect || '按奇物设定持续生效'}`
        );
        lines.push(`【跨轮持续生效奇物与符咒（常驻生效直至解除）】：\n${itemLines.join('\n')}`);
    }

    // 8. Authoritative Canonical State Snapshot & Target Scope Lock
    const hasSys = hasAnyActiveMechanicsSuite(de);
    if (hasSys || de.targetScope === 'focused') {
        const targetChar = (de.targetScope === 'focused' && de.focusedCharacter)
            ? de.focusedCharacter
            : '';
        const dossier = ensureCharacterDossier(targetChar);
        const anatTpl = getAnatomyTemplate(dossier.anatomyType);
        const snapParts = [`焦点角色：${dossier.name}（${anatTpl.label}）`];
        if (de.enabledSystems?.A1_evil_woman) {
            const ew = dossier.evilWoman;
            snapParts.push(`恶女战况：玩家LV.${ew.playerLv} HP ${ew.playerHp}/${ew.playerMaxHp} vs ${ew.enemyName} LV.${ew.enemyLv} HP ${ew.enemyHp}/${ew.enemyMaxHp}`);
        }
        if (de.enabledSystems?.A2_stealth_cuckold) {
            snapParts.push(`隐奸双轨：第 ${dossier.stealthCuckold.stage}/7 阶 · 恶堕 ${dossier.stealthCuckold.corruptGrade} 级`);
        }
        if (de.enabledSystems?.A3_ntr_progression) {
            snapParts.push(`NTR心防：第 ${dossier.ntr.mindDefenseStage + 1}/5 阶 · 动摇 ${dossier.ntr.wavering}%`);
        }
        if (de.enabledSystems?.A4_ntl_hunter) {
            snapParts.push(`NTL越界：温水阶梯 ${dossier.ntl.boundaryStep}/5`);
        }
        if (de.enabledSystems?.A5_fertility_cycle && anatTpl.supportsPregnancy) {
            snapParts.push(`生理周期：第 ${dossier.cycle.day}/28 天${dossier.cycle.pregnant ? `（妊娠第${dossier.cycle.pregnantWeeks}周）` : ''}`);
        }
        const topZones = Object.values(dossier.hotzones || {})
            .filter(z => Number(z.dev) > 0)
            .sort((a, b) => Number(b.dev) - Number(a.dev))
            .slice(0, 3)
            .map(z => `${z.label}${z.dev}%`);
        if (topZones.length > 0) {
            snapParts.push(`已开发敏感带：${topZones.join('、')}`);
        }
        const scopeLine = de.targetScope === 'focused'
            ? `\n【作用范围单点锁】：当前系统机制仅锁定作用于「${dossier.name}」，严禁将系统数值或规则无差别波及同场其他配角。`
            : '';
        lines.push(`<vde_canonical_state>\n【权威实时状态快照】（若与前文旧楼层数值存在出入，一律以本最新快照为准）：${snapParts.join(' ｜ ')}${scopeLine}\n</vde_canonical_state>`);
    }

    if (lines.length === 0) return '';
    return `<vde_style_d2>\n${lines.join('\n')}\n</vde_style_d2>`;
}

export function syncDesirePrompts() {
    const ctx = getSTContext();
    const de = getDesireState();
    const d0Text = composeGuardLayerD0();
    const d2Text = composeStyleLayerD2();

    if (ctx && typeof ctx.setExtensionPrompt === 'function') {
        const inChatPos = ctx.extension_prompt_types?.IN_CHAT ?? 1;
        const postHistoryPos = ctx.extension_prompt_types?.AFTER_MAIN ?? ctx.extension_prompt_types?.IN_PROMPT ?? inChatPos;
        const role = ctx.extension_prompt_roles?.SYSTEM ?? 0;
        const usePostHistory = de.promptAnchorMode === 'post_history';
        try {
            ctx.setExtensionPrompt(VDE_PROMPT_KEY_GUARD_D0, d0Text, usePostHistory ? postHistoryPos : inChatPos, 0, false, role);
            ctx.setExtensionPrompt(VDE_PROMPT_KEY_STYLE_D2, d2Text, inChatPos, 2, false, role);
        } catch (err) {
            console.warn('[Vanessa Desire Engine] syncDesirePrompts failed:', err);
        }
    }
    return { d0: d0Text, d2: d2Text, anchorMode: de.promptAnchorMode || 'chat_tail' };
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

registerPromptSyncer(syncDesirePrompts);
