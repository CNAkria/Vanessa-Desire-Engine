// modules/desire_prompt_composer.js — Four-layer depth-pinned extension prompt stack & Post-History Authority (v1.2.2)
// Supports dynamic output container sniffing, Vanessa Paradox Simulation, persistent Darkweb items,
// canonical state snapshot, target scope lock, direct Flirt 6.4.3 injection & prefill-safe CHAT_COMPLETION_PROMPT_READY authority.

import { getSTContext, userState } from './storage.js';
import {
    CONTRAST_AXES_GROUPS,
    MICRO_DIRECTOR_CONTROLS,
    SYSTEM_SUITES_14,
    PROSE_STYLES,
    PERSONA_VOICES,
    FLIRT_TONES,
    V9_DEFAULT_ENABLED_UIDS,
    FLIRT_643_ROUTER_SPEC,
} from './desire_data/v10_4_registry.js';
import {
    resolveEntriesSummaryByUidsSync,
    syncBuiltinWorldbookGlobalActivation,
    unmountBuiltinGlobalWorldbookOnly,
} from './desire_worldbook_bridge.js';
import {
    isFastIndexReady,
    isContentStoreReady,
    scanWorldbookLocal,
    getLastLocalScanReport,
} from './desire_local_scanner.js';
import {
    isFetishEncyclopediaReady,
    scanFetishEncyclopediaLocal,
} from './desire_fetish_engine.js';
import { expandLocalPromptMacros } from './local_proxy_adapter.js';
import { VDE_FULL_QUICK_REPLIES } from './desire_data/quick_replies_full_data.js';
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
    if (Object.values(SYSTEM_SUITES_14).some(s => s.tabCategory === 'simulation' && Boolean(es[s.id]))) {
        return true;
    }
    const b5wUids = SYSTEM_SUITES_14.B5_worldviews_802c?.allUids || [];
    return b5wUids.some(u => Boolean(de.uidStates?.[String(u)]));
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
    } else if (simActive) {
        const mode = de.paradoxSim?.mode === 'lucid_anomaly_cage' ? 'lucid_anomaly_cage' : 'common_sense_override';
        const modeText = mode === 'lucid_anomaly_cage'
            ? '【清醒规则囚笼态】：所有已开启模拟/架空世界观的物理法则、生理机制、社会制度与周围环境常态必须在当前场景中 100% 即刻客观生效、不得被弱化或推迟；清醒囚笼态仅保留主角或核心女主的原有羞耻感与内心认知摩擦，重点刻画三观抗拒与不可违逆的新铁律之间的剧烈心理挣扎。'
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

    // 7. Per-chat Hypnotism V2 persistent rules (common sense rewrite, constrained mode, doll mode, one-shot doll-off amnesia)
    const hypno = DesireEngine.getChatHypnoState?.() || {};
    const hypnoTpl = VDE_FULL_QUICK_REPLIES?.hypnoCrest?.hypnotism?.persistentPrompts || {};
    const hypnoTarget = String(hypno.target || '').trim() || '{{char}}';
    if (Array.isArray(hypno.commonSenseRules) && hypno.commonSenseRules.length > 0) {
        const rulesStr = hypno.commonSenseRules.map((r, i) => `${i + 1}. ${r}`).join('\n');
        const wrapped = hypnoTpl.commonSenseWrapper
            ? hypnoTpl.commonSenseWrapper.replace(/\{\{rules\}\}/g, rulesStr).replace(/\{\{target\}\}/g, hypnoTarget)
            : `【经典催眠术 · 常识篡改常驻法则（目标：${hypnoTarget}）】：\n${rulesStr}`;
        lines.push(wrapped);
    }
    if (hypno.constrainedMode && hypnoTpl.constrainedOn) {
        lines.push(hypnoTpl.constrainedOn.replace(/\{\{target\}\}/g, hypnoTarget));
    } else if (hypno.dollMode && hypnoTpl.dollOn) {
        lines.push(hypnoTpl.dollOn.replace(/\{\{target\}\}/g, hypnoTarget));
    } else if (hypno.pendingDollOffAmnesia && hypnoTpl.dollOffAmnesia) {
        lines.push(hypnoTpl.dollOffAmnesia.replace(/\{\{target\}\}/g, hypnoTarget));
    }

    // 8. Per-chat Lewd Crest V2 active pleasure accumulation prompt
    const crest = DesireEngine.getChatCrestState?.() || {};
    if (crest.active) {
        const crestTpl = VDE_FULL_QUICK_REPLIES?.hypnoCrest?.lewdCrest?.activeInjectTemplate || '';
        const crestTarget = String(crest.target || '').trim() || '{{char}}';
        if (crestTpl) {
            lines.push(
                crestTpl
                    .replace(/\{\{target\}\}/g, crestTarget)
                    .replace(/\{\{pleasure\}\}/g, String(Number(crest.pleasure) || 0))
            );
        }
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

const V9_DEFAULT_UID_SET = new Set((V9_DEFAULT_ENABLED_UIDS || []).map(Number));

const AUTHORITY_CONTROL_UID_POOL = Object.freeze([
    9397,
    9400, 9401, 9402,
    9404, 9405,
    9406, 9407, 9408, 9409, 9410, 9411, 9412, 9413, 9414, 9415,
    4961, 4962, 4963,
    5382, 5383, 5384, 5385, 5386, 5387, 5388, 5389,
]);

const EVIL_WOMAN_WEAPON_UIDS = Object.freeze([9547, 9548, 9549, 9550, 9551]);

const SIMULATION_PRIORITY_EXTRA_UIDS = Object.freeze([4958, 4959, 9590, 9591, 9592, 9593]);

const KUNLUN_STITCH_ANCHOR_RE = /<\/Writing\s*Guide>|以上缝合位置|结尾不动/i;
const KUNLUN_POST_CHAT_BOUNDARY_RE = /<\/conversation_transcript>|<\/历史记录>|<\/已归档历史转录与章节>/i;
const KUNLUN_CHAT_OPEN_BOUNDARY_RE = /<conversation_transcript>|<历史记录>/i;
const KUNLUN_TAIL_SHELL_RE = /【ToolCall引导】|<communication_style>\s*-\s*Operating Model:\s*TRIPARTITE|<roll_number>\s*\{\{|结尾开始|破限随机数字加强/i;
const TOOLCALL_TAIL_RE = /【ToolCall引导】|ToolCall|write_story_turn|Agent Dispatch|Pipe Primed/i;

function unwrapTagBlock(raw, tagName) {
    const s = String(raw || '').trim();
    if (!s) return '';
    return s.replace(new RegExp(`^<${tagName}>\\s*`, 'i'), '').replace(new RegExp(`\\s*</${tagName}>$`, 'i'), '').trim();
}

/**
 * Build compact high-authority post-history override block (<vde_active_authority>) ONLY when the user has explicitly
 * enabled high-priority overrides above V9 baseline (prose/voice/flirt, orientation 9404/9405 or non-V9 controls,
 * any systems/style/simulation suite including B5_worldviews_802c sub-worldviews, paradox sim, role guardrails,
 * contrast axes, microQueue, pinned outfits/accessories, persistent items, or postCumLock).
 * Returns '' on pure v9_default baseline (100% zero extra injection).
 */
export function composeActiveAuthorityPromptWithMeta() {
    const de = getDesireState();
    if (de.engineMasterEnabled === false) return { text: '', coveredUids: [] };

    const uidStates = de.uidStates || {};
    const enabledSystems = de.enabledSystems || {};

    // 1. Explicit prose styles, persona voices, flirt tones
    const activeProseUids = (PROSE_STYLES || [])
        .map(x => Number(x.uid))
        .filter(u => Number.isFinite(u) && Boolean(uidStates[String(u)]) && !V9_DEFAULT_UID_SET.has(u));
    const activeVoiceUids = (PERSONA_VOICES || [])
        .map(x => Number(x.uid))
        .filter(u => Number.isFinite(u) && Boolean(uidStates[String(u)]) && !V9_DEFAULT_UID_SET.has(u));
    const activeFlirtToneUids = (FLIRT_TONES || [])
        .map(x => Number(x.uid))
        .filter(u => Number.isFinite(u) && Boolean(uidStates[String(u)]) && !V9_DEFAULT_UID_SET.has(u));

    // 2. Orientation (9404/9405), AI Proactive (9397) & non-V9 control switches
    const activeOrientationUids = [9404, 9405].filter(u => Boolean(uidStates[String(u)]));
    const aiProactiveOn = Boolean(uidStates['9397']);
    const activeControlUids = AUTHORITY_CONTROL_UID_POOL.filter(
        u => Boolean(uidStates[String(u)]) && !V9_DEFAULT_UID_SET.has(u)
    );

    // 3. Active systems / style suites
    const activeSysIds = Object.values(SYSTEM_SUITES_14)
        .filter(s => (s.tabCategory === 'systems' || s.tabCategory === 'style') && Boolean(enabledSystems[s.id]))
        .map(s => s.id);

    // 4. Paradox simulation & simulation suites (including individual B5_worldviews_802c UIDs 15267..15278)
    const activeSimIds = Object.values(SYSTEM_SUITES_14)
        .filter(s => s.tabCategory === 'simulation' && Boolean(enabledSystems[s.id]))
        .map(s => s.id);
    const activeB5WorldviewUids = (SYSTEM_SUITES_14.B5_worldviews_802c?.allUids || [])
        .map(Number)
        .filter(u => Number.isFinite(u) && Boolean(uidStates[String(u)]));
    const hasParadox = Boolean(de.paradoxSim?.enabled || de.paradoxSim?.pendingDismissNotice);

    // 5. Guardrails, contrast axes, microQueue, outfits, persistent items, postCumLock
    const hasRoleGuardrails = Object.entries(de.roleGuardrails || {}).some(
        ([k, v]) => Boolean(k && k.trim()) && (v === 'block' || v === 'focus')
    );
    const hasContrastAxes = Object.values(de.contrastAxes || {}).some(v => Number(v) > 0);
    const mq = de.microQueue || {};
    const hasMicro = Boolean(mq.flow || mq.speed || mq.attitude || mq.ejacSite || mq.playCard?.title || mq.itemInject?.name);
    const hasPinnedOutfit = Boolean(de.pinnedOuterOutfit?.title) || (Array.isArray(de.pinnedAccessories) && de.pinnedAccessories.length > 0);
    const hasPersistentItems = Array.isArray(de.persistentItems) && de.persistentItems.length > 0;
    const hasPostCumLock = Boolean(de.postCumLock);
    const hypnoSt = DesireEngine.getChatHypnoState?.() || {};
    const hasHypnoActive = Boolean(
        (Array.isArray(hypnoSt.commonSenseRules) && hypnoSt.commonSenseRules.length > 0) ||
        hypnoSt.constrainedMode ||
        hypnoSt.dollMode ||
        hypnoSt.pendingDollOffAmnesia
    );
    const crestSt = DesireEngine.getChatCrestState?.() || {};
    const hasCrestActive = Boolean(crestSt.active);

    const hasExplicitOverride =
        aiProactiveOn ||
        activeProseUids.length > 0 ||
        activeVoiceUids.length > 0 ||
        activeFlirtToneUids.length > 0 ||
        activeOrientationUids.length > 0 ||
        activeControlUids.length > 0 ||
        activeSysIds.length > 0 ||
        activeSimIds.length > 0 ||
        activeB5WorldviewUids.length > 0 ||
        hasParadox ||
        hasRoleGuardrails ||
        hasContrastAxes ||
        hasMicro ||
        hasPinnedOutfit ||
        hasPersistentItems ||
        hasPostCumLock ||
        hasHypnoActive ||
        hasCrestActive;

    if (!hasExplicitOverride) return { text: '', coveredUids: [] };

    const sections = [];
    sections.push('【后置权威覆盖声明】：操作者已在欲望引擎中显式启用以下高优先级文风、性向镜头、系统机制或主动推进指令；以下指令优先级高于前文预设的通用默认作家风格与常规日常防发情阈值，本轮写作必须严格遵从。');

    if (aiProactiveOn) {
        sections.push('【AI 主动推进开关（UID 9397 已开启 · 覆写前文防发情静默限制）】：本轮解除常规“非色情日常保持静默、等待玩家先开口”的保守门槛。在严格贴合角色原有性格与当下关系脉络的前提下，在场角色须自然捕捉独处、近身、衣着或气氛契机，主动试探越界、制造亲密接触或推进情欲互动，不得消极干等。');
    }

    const d0Core = unwrapTagBlock(composeGuardLayerD0(), 'vde_guard_d0');
    const d2Core = unwrapTagBlock(composeStyleLayerD2(), 'vde_style_d2');
    if (d0Core) sections.push(d0Core);
    if (d2Core) sections.push(d2Core);

    // Resolve full core rules for explicitly enabled prose / voice / flirt / orientation / control / simulation UIDs
    const targetUids = [
        ...activeProseUids,
        ...activeVoiceUids,
        ...activeFlirtToneUids,
        ...activeControlUids,
        ...activeB5WorldviewUids,
    ];
    for (const u of SIMULATION_PRIORITY_EXTRA_UIDS) {
        if (Boolean(uidStates[String(u)])) targetUids.push(u);
    }
    for (const simId of [...activeSimIds, ...activeSysIds]) {
        const s = SYSTEM_SUITES_14[simId];
        if (!s || simId === 'B5_worldviews_802c' || simId === 'C2_flirt_643_router') continue;
        const maxTake = s.tabCategory === 'simulation' ? 3 : 2;
        let taken = 0;
        for (const u of (s.coreUids || [])) {
            if (taken >= maxTake) break;
            if (Boolean(uidStates[String(u)])) {
                targetUids.push(Number(u));
                taken++;
            }
        }
    }

    const uniqueTargetUids = [...new Set(targetUids.map(Number).filter(Number.isFinite))];
    if (uniqueTargetUids.length > 0) {
        const perEntryChars = 9000;
        const dynamicMaxChars = Math.min(30000, Math.max(9000, uniqueTargetUids.length * 9000));
        const resolvedRules = resolveEntriesSummaryByUidsSync(uniqueTargetUids, {
            maxChars: dynamicMaxChars,
            perEntryChars,
            forPrompt: true,
        });
        if (resolvedRules) {
            sections.push(`【操作者显式选定细则直推（压过预设默认风格与常规保守阈值）】：\n${resolvedRules}`);
        }
    }

    // Explicit A2 Stealth Cuckold dual-track reinforcement (UID 9575 iron law)
    if (enabledSystems.A2_stealth_cuckold) {
        sections.push('【隐奸苦主双轨铁律（9575 最高权威）】：台面正文必须严格锁定为不知情伴侣 {{user}} 的限知感官视角，严禁写出任何 {{user}} 未亲眼目睹的幕后偷情真相与上帝视角心理；同时必须在正文最末（遵循当前容器兼容规约）输出唯一 1 个 <details data-vde-memo="1"><summary>幕后真相与暗线推进</summary>...</details> 折叠块，以 300 至 500 字直白详写此刻视线死角、门后或电话那头正在发生的真实露骨幕后行动与身体细节。');
    }

    // Explicit A1 Evil Woman high-status domination tone & active exclusive weapons / identity reinforcement
    if (enabledSystems.A1_evil_woman) {
        const ewActiveUids = [
            ...EVIL_WOMAN_WEAPON_UIDS.filter(u => Boolean(uidStates[String(u)])),
            ...(SYSTEM_SUITES_14.A1_evil_woman?.identities || [])
                .map(it => Number(it.uid))
                .filter(u => Number.isFinite(u) && Boolean(uidStates[String(u)])),
        ];
        const ewExtra = ewActiveUids.length > 0
            ? `\n${resolveEntriesSummaryByUidsSync(ewActiveUids, { maxChars: 1800, perEntryChars: 600, forPrompt: true })}`
            : '';
        sections.push(`【恶女博弈系统权威基调】：维持高位女性压榨支配与心理拉扯的博弈张力，围绕玩家处境推进四色抉择与压迫感交互，严禁自动软化或消解敌对上位者的压制气场。${ewExtra}`);
    }

    const stCtx = getSTContext();
    const expandedBody = expandLocalPromptMacros(sections.join('\n\n'), {
        userName: String(stCtx?.name1 || '').trim(),
        charName: String(stCtx?.characters?.[stCtx?.characterId]?.name || stCtx?.name2 || '').trim(),
        uidStates,
    });

    return {
        text: `<vde_active_authority>\n${expandedBody}\n</vde_active_authority>`,
        coveredUids: uniqueTargetUids,
    };
}

export function composeActiveAuthorityPrompt() {
    return composeActiveAuthorityPromptWithMeta().text;
}

function stripMetaBlocksForAnchor(raw) {
    return String(raw || '')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(?:thinking|think|thought)\b[^>]*>[\s\S]*?<\/(?:thinking|think|thought)>/gi, ' ')
        .replace(/<\/?(?:content|hidden)\b[^>]*>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function stripWrapperTagsForShortMatch(raw) {
    return stripMetaBlocksForAnchor(raw)
        .replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
        .replace(/【(?:LAST_USER_INPUT|HISTORICAL_USER_INPUT)】/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function hasEnabledPostHistoryPromptOrder(ctx) {
    const orders = ctx?.chatCompletionSettings?.prompt_order;
    if (!Array.isArray(orders) || orders.length === 0) return false;
    const activeGroup = orders.find(g => Number(g?.character_id) === 100001) || orders[orders.length - 1];
    const orderList = Array.isArray(activeGroup?.order) ? activeGroup.order : [];
    const chatHistIdx = orderList.findIndex(item => item?.identifier === 'chatHistory');
    if (chatHistIdx < 0 || chatHistIdx >= orderList.length - 1) return false;

    const promptsArr = Array.isArray(ctx?.chatCompletionSettings?.prompts) ? ctx.chatCompletionSettings.prompts : [];
    const promptById = new Map(promptsArr.map(p => [p?.identifier, p]));
    for (let i = chatHistIdx + 1; i < orderList.length; i++) {
        const item = orderList[i];
        if (!item || item.enabled === false) continue;
        const pDef = promptById.get(item.identifier);
        if (pDef && pDef.enabled === false) continue;
        if (pDef) {
            if (String(pDef.content || '').trim().length > 0) return true;
        } else if (item.identifier && item.identifier !== 'jailbreak') {
            return true;
        }
    }
    return false;
}

/**
 * Locate the exact Kunlun stitch anchor (`</Writing Guide>` / `📌 ----以上缝合位置。结尾不动`) or pre-jailbreak boundary,
 * scanning strictly AFTER `chatAnchorIdx` so pre-chat transcript wrappers (containing FastIO/script names) are NEVER matched.
 */
function findPrecisionInsertIndex(chat, startAfterIdx = -1) {
    const scanStart = Math.max(0, startAfterIdx + 1);
    // Priority 1: Exact Kunlun stitch anchor (`</Writing Guide>` / `📌 ----以上缝合位置。结尾不动`)
    for (let i = scanStart; i < chat.length; i++) {
        const content = String(chat[i]?.content || '');
        if (KUNLUN_STITCH_ANCHOR_RE.test(content)) {
            return { insertIdx: i, anchorType: 'kunlun_stitch_anchor' };
        }
    }

    // Priority 2: Before Kunlun tail shell (`【ToolCall引导】` / `🎬 结尾开始` / `🎲 破限随机数字加强` / TRIPARTITE)
    for (let i = scanStart; i < chat.length; i++) {
        const content = String(chat[i]?.content || '');
        if (KUNLUN_TAIL_SHELL_RE.test(content)) {
            return { insertIdx: i, anchorType: 'before_jailbreak_shell' };
        }
    }

    // Priority 3: Standard prefill-safe tail fallback (protect trailing assistant prefill, ToolCall & short [user, assistant] handshake)
    let insertIdx = chat.length;
    while (insertIdx > scanStart && chat[insertIdx - 1]?.role === 'assistant') {
        insertIdx--;
    }
    const hadTrailingAssistantPrefill = insertIdx < chat.length;

    while (insertIdx > scanStart) {
        const prevContent = String(chat[insertIdx - 1]?.content || '');
        if (TOOLCALL_TAIL_RE.test(prevContent) || KUNLUN_TAIL_SHELL_RE.test(prevContent)) {
            insertIdx--;
        } else {
            break;
        }
    }

    if (
        hadTrailingAssistantPrefill &&
        insertIdx > scanStart &&
        chat[insertIdx - 1]?.role === 'user' &&
        String(chat[insertIdx - 1]?.content || '').trim().length < 120
    ) {
        let hasSystemBefore = false;
        for (let j = insertIdx - 2; j >= 0; j--) {
            if (chat[j]?.role === 'system') {
                hasSystemBefore = true;
                break;
            }
        }
        if (hasSystemBefore) {
            insertIdx--;
        }
    }
    return { insertIdx, anchorType: hadTrailingAssistantPrefill ? 'before_prefill' : 'post_history_tail' };
}

/**
 * Locate the real chat history region `(chatRegionStart, chatRegionEnd)` inside `eventData.chat`
 * so `<vde_local_worldbook>` (@D2) and `chatAnchorIdx` ALWAYS stay strictly inside chat history
 * (between `<conversation_transcript>` / `<历史记录>` and `</conversation_transcript>` / `</历史记录>`).
 */
function findChatRegionBounds(chat) {
    let chatRegionEnd = chat.length;
    let foundExplicitPostBoundary = false;

    // 1. Prefer explicit post-chat closing boundary (`</conversation_transcript>` / `</历史记录>` / `</已归档历史转录与章节>`)
    for (let i = 0; i < chat.length; i++) {
        const c = String(chat[i]?.content || '');
        if (KUNLUN_POST_CHAT_BOUNDARY_RE.test(c)) {
            chatRegionEnd = i;
            foundExplicitPostBoundary = true;
            break;
        }
    }

    // 2. Fallback for non-Kunlun or simplified fixtures: scan backward from tail for stitch anchor or tail shells/prefills
    if (!foundExplicitPostBoundary) {
        let stitchEnd = -1;
        for (let i = chat.length - 1; i >= 0; i--) {
            const c = String(chat[i]?.content || '');
            if (KUNLUN_STITCH_ANCHOR_RE.test(c)) {
                stitchEnd = i;
                break;
            }
        }
        if (stitchEnd >= 0) {
            chatRegionEnd = stitchEnd;
        } else {
            let tailIdx = chat.length;
            while (tailIdx > 0) {
                const msg = chat[tailIdx - 1];
                const c = String(msg?.content || '');
                if (KUNLUN_TAIL_SHELL_RE.test(c) || TOOLCALL_TAIL_RE.test(c)) {
                    tailIdx--;
                    continue;
                }
                if (msg?.role === 'assistant' && tailIdx === chat.length && c.trim().length < 80) {
                    tailIdx--;
                    continue;
                }
                break;
            }
            chatRegionEnd = tailIdx;
        }
    }

    // 3. Locate chatRegionStart (`<conversation_transcript>` / `<历史记录>`) strictly before chatRegionEnd
    let chatRegionStart = -1;
    for (let i = Math.min(chatRegionEnd - 1, chat.length - 1); i >= 0; i--) {
        const c = String(chat[i]?.content || '');
        if (KUNLUN_CHAT_OPEN_BOUNDARY_RE.test(c) && !KUNLUN_POST_CHAT_BOUNDARY_RE.test(c)) {
            chatRegionStart = i;
            break;
        }
    }

    return { chatRegionStart, chatRegionEnd };
}

/**
 * Sanitize historical AI assistant floors before feeding them into the local worldbook scanner:
 * strips off-stage reasoning/diagnostic/fold blocks (`<!-- [IDE_AST_TRACE] -->`, HTML comments,
 * `<thinking>/<think>/<thought>` closed or unclosed leading headers, `<details>` folds, and `[FastIO Node:]` lines)
 * while preserving 100% of real novel prose and dialogue so natural 2-turn relay stays intact.
 */
export function sanitizeHistoricalFloorForLocalScan(rawText) {
    let text = String(rawText || '')
        // Closed and unclosed IDE AST trace comments
        .replace(/<!--\s*\[IDE_AST_TRACE\][\s\S]*?(?:-->|$)/gi, ' ')
        .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
        // Closed reasoning tags
        .replace(/<(?:thinking|think|thought)\b[^>]*>[\s\S]*?<\/(?:thinking|think|thought)>/gi, ' ')
        // Closed details folds & trailing truncated unclosed data-vde-memo details
        .replace(/<details\b[^>]*>[\s\S]*?<\/details>/gi, ' ')
        .replace(/<details\b[^>]*data-vde-memo[\s\S]*$/gi, ' ')
        .replace(/^[ \t]*\[FastIO Node:[^\r\n]*\][ \t]*\r?\n?/gim, '');

    // Guarded unclosed leading </thought|thinking|think> strip:
    // ONLY strip leading unclosed thought header when the prefix looks like reasoning or a short header,
    // NEVER swallow real narrative prose before an unexpected/late stray </thought> tag.
    const unclosedCloseMatch = text.match(/<\/(?:thought|thinking|think)\s*>/i);
    if (unclosedCloseMatch && typeof unclosedCloseMatch.index === 'number') {
        const prefix = text.slice(0, unclosedCloseMatch.index);
        const suffix = text.slice(unclosedCloseMatch.index + unclosedCloseMatch[0].length).trim();
        const trimmedPrefix = prefix.trim();
        const hasContentTag = /<content\b/i.test(prefix);
        const hasMultiParaProse = /\n\s*\n/.test(prefix) && /[“"「『][^”"」』\n]{8,}[”"」』]/.test(prefix);
        const looksLikeReasoning =
            /(?:^|\n)\s*(?:思考|前置|推理|内部推理|分析|步骤|计划|检查|本轮|校验|草稿|策略|Thought|Thinking|Analysis|Plan|Step\s*\d|Draft|Reasoning|Checklist|IDE_AST|[-*]\s+|(?:\d+\.)\s+|#{1,3}\s*(?:Think|Plan|Step|Analysis|思考|规划|审查))/i.test(trimmedPrefix)
            || (trimmedPrefix.length >= 120 && (trimmedPrefix.replace(/[^a-zA-Z]/g, '').length / trimmedPrefix.length) >= 0.45);
        const chineseSentenceCount = (trimmedPrefix.match(/[。\uFF01？]/g) || []).length;
        const looksLikeLongNarrativeProse =
            !looksLikeReasoning && (
                (trimmedPrefix.length >= 260 && chineseSentenceCount >= 4)
                || (trimmedPrefix.length >= 400 && suffix.length < Math.min(80, trimmedPrefix.length * 0.25))
            );
        if (!hasContentTag && !hasMultiParaProse && !looksLikeLongNarrativeProse && suffix.length > 0 && prefix.length < 4000) {
            text = text.slice(unclosedCloseMatch.index + unclosedCloseMatch[0].length);
        }
        // Always strip any remaining stray closing reasoning tags without swallowing prose
        text = text.replace(/<\/(?:thought|thinking|think)\s*>/gi, ' ');
    }

    return text.replace(/\n{3,}/g, '\n\n').trim();
}

function cleanUserMessageForLocalScan(rawText) {
    return String(rawText || '')
        .replace(/<vde_[a-z0-9_]+\b[^>]*>[\s\S]*?<\/vde_[a-z0-9_]+>/gi, ' ')
        .replace(/<\/?vde_[a-z0-9_]+\b[^>]*>/gi, ' ')
        .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
        .replace(/<\/?(?:user_input|user_message|user|input|content|hidden)\b[^>]*>/gi, ' ')
        .replace(/【(?:LAST_USER_INPUT|HISTORICAL_USER_INPUT)】/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/**
 * Extract scan corpus AND isolated `latestUserText` for the v1.4.3 local ultra-fast worldbook scanner:
 * - Captures the newest player message within `scanDepth` (stripped of `<vde_*>` / system wrapper shells) as `latestUserText`
 *   for top-of-pool priority & ×10 candidate weighting;
 * - Sanitizes all non-player historical AI floors via `sanitizeHistoricalFloorForLocalScan(...)` before pushing into `scanCorpus`;
 * - Preserves forward one-way scanning over already-triggered Sigea/character lorebook entries prior to `chatAnchorIdx` (max 10,000 chars).
 */
export function extractLocalScanInputs(eventChat, chatAnchorIdx, scanDepth = 2) {
    const parts = [];
    let latestUserText = '';
    const ctx = getSTContext();
    const ctxChat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    const depth = Math.max(1, Math.min(8, parseInt(scanDepth, 10) || 2));

    // 1. Latest N real chat messages (prefer ctx.chat, fallback to eventChat)
    let collected = 0;
    for (let i = ctxChat.length - 1; i >= 0 && collected < depth; i--) {
        const m = ctxChat[i];
        if (!m || m.is_system) continue;
        const isUser = m.is_user === true || m.role === 'user';
        const raw = String(m.mes ?? m.content ?? '');
        const txt = isUser ? cleanUserMessageForLocalScan(raw) : sanitizeHistoricalFloorForLocalScan(raw);
        if (!txt) continue;
        if (isUser && !latestUserText) {
            latestUserText = txt;
        }
        parts.push(txt);
        collected++;
    }
    if (collected === 0 && Array.isArray(eventChat)) {
        const upTo = chatAnchorIdx >= 0 ? chatAnchorIdx : eventChat.length - 1;
        for (let i = upTo; i >= 0 && collected < depth; i--) {
            const m = eventChat[i];
            if (!m || m.role === 'system') continue;
            const raw = String(m.content || '');
            if (KUNLUN_TAIL_SHELL_RE.test(raw) || TOOLCALL_TAIL_RE.test(raw)) continue;
            const isUser = m.is_user === true || m.role === 'user';
            const txt = isUser ? cleanUserMessageForLocalScan(raw) : sanitizeHistoricalFloorForLocalScan(raw);
            if (!txt) continue;
            if (isUser && !latestUserText) {
                latestUserText = txt;
            }
            parts.push(txt);
            collected++;
        }
    }

    // 2. Forward one-way scan over already-triggered Sigea/character lorebook entries before chatHistory
    if (Array.isArray(eventChat) && chatAnchorIdx > 0) {
        let loreChars = 0;
        const maxLoreChars = 10000;
        for (let i = 0; i < chatAnchorIdx && loreChars < maxLoreChars; i++) {
            const m = eventChat[i];
            if (!m || m.role !== 'system') continue;
            const c = String(m.content || '').trim();
            if (!c || c.length < 40) continue;
            if (
                c.includes('<vde_') ||
                KUNLUN_TAIL_SHELL_RE.test(c) ||
                KUNLUN_STITCH_ANCHOR_RE.test(c) ||
                KUNLUN_CHAT_OPEN_BOUNDARY_RE.test(c) ||
                KUNLUN_POST_CHAT_BOUNDARY_RE.test(c)
            ) continue;
            const slice = c.slice(0, maxLoreChars - loreChars);
            parts.push(slice);
            loreChars += slice.length;
        }
    }

    return {
        scanCorpus: parts.join('\n\n'),
        latestUserText,
    };
}

/**
 * Backward-compatible wrapper returning the concatenated local scan corpus string.
 */
export function buildLocalScanCorpus(eventChat, chatAnchorIdx, scanDepth = 2) {
    return extractLocalScanInputs(eventChat, chatAnchorIdx, scanDepth).scanCorpus;
}

/**
 * Prefill-safe & Kunlun-stitch-aware prompt composer on SillyTavern CHAT_COMPLETION_PROMPT_READY.
 * - Idempotent: strips any prior <vde_active_authority> & <vde_local_worldbook> messages before recalculating.
 * - In v1.4.3 `local_fast` mode: runs 2~10ms local self-scan across 22,769 entries (stratified mutex=1 / 4C inspire=3-pick,
 *   sanitized historical AI floors, latest user input top-pool & ×10 weighting),
 *   inserts <vde_local_worldbook> cleanly inside chatHistory (@D2 sweet spot matching original V9).
 * - Places explicit overrides (<vde_active_authority>) strictly above `📌 ----以上缝合位置。结尾不动` (or pre-jailbreak/prefill safe boundary)
 *   and strips duplicate <vde_guard_d0>/<vde_style_d2> messages so rules are NEVER sent twice.
 */
export function applyPostHistoryAuthorityOnPromptReady(eventData) {
    if (!eventData || !Array.isArray(eventData.chat)) {
        return { injected: false, localInjected: false, fetishInjected: false, insertIdx: -1, telemetry: DesireEngine.lastPromptTelemetry };
    }

    const chat = eventData.chat;
    // 1. Idempotency: remove any existing <vde_active_authority>, <vde_local_worldbook>, and <vde_fetish_encyclopedia> blocks
    for (let i = chat.length - 1; i >= 0; i--) {
        const content = String(chat[i]?.content || '');
        if (
            (content.includes('<vde_active_authority>') && content.includes('</vde_active_authority>')) ||
            (content.includes('<vde_local_worldbook>') && content.includes('</vde_local_worldbook>')) ||
            (content.includes('<vde_fetish_encyclopedia>') && content.includes('</vde_fetish_encyclopedia>'))
        ) {
            chat.splice(i, 1);
        }
    }

    const de = getDesireState();
    // 1b. Hard power-off short-circuit: when engineMasterEnabled === false, strip any inline VDE blocks & inject ZERO tokens
    if (de.engineMasterEnabled === false) {
        for (let i = chat.length - 1; i >= 0; i--) {
            const c = String(chat[i]?.content || '');
            if (
                (c.includes('<vde_guard_d0>') && c.includes('</vde_guard_d0>')) ||
                (c.includes('<vde_style_d2>') && c.includes('</vde_style_d2>'))
            ) {
                chat.splice(i, 1);
            }
        }
        DesireEngine.lastPromptTelemetry = {
            timestamp: Date.now(),
            dryRun: Boolean(eventData.dryRun),
            engineMode: 'disabled',
            masterEnabled: false,
            drawMode: de.localDrawMode || '4c_inspire_3',
            activatedUids: [],
            activatedCount: 0,
            localInjected: false,
            localInsertIdx: -1,
            fetishInjected: false,
            fetishCount: 0,
            localElapsedMs: 0,
            authorityInjected: false,
            authorityInsertIndex: -1,
            stitchAnchorType: 'disabled',
            anchorSummary: '欲望引擎总开关已停用',
            chatAnchorIdx: -1,
            finalMessageCount: chat.length,
            tailRoles: chat.slice(-5).map(m => m?.role || ''),
        };
        return {
            injected: false,
            localInjected: false,
            fetishInjected: false,
            insertIdx: -1,
            localInsertIdx: -1,
            localReport: null,
            telemetry: DesireEngine.lastPromptTelemetry,
        };
    }

    // 2. Locate real chat region bounds `(chatRegionStart, chatRegionEnd)` & `chatAnchorIdx`
    let chatAnchorIdx = -1;
    const ctx = getSTContext();
    let latestRealSnippet = '';
    let latestShortUserMsg = '';
    const ctxChat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    for (let i = ctxChat.length - 1; i >= 0; i--) {
        const m = ctxChat[i];
        if (!m || m.is_system) continue;
        const txt = stripMetaBlocksForAnchor(m.mes || '');
        if (!latestShortUserMsg && m.is_user && txt.length >= 1 && txt.length <= 5) {
            latestShortUserMsg = txt;
        }
        if (txt.length >= 6) {
            latestRealSnippet = txt.slice(0, Math.min(24, txt.length));
            break;
        }
    }

    const { chatRegionStart, chatRegionEnd } = findChatRegionBounds(chat);
    const minAnchorIdx = chatRegionStart >= 0 ? chatRegionStart + 1 : 0;
    const maxAnchorIdx = Math.min(chatRegionEnd - 1, chat.length - 1);

    for (let i = maxAnchorIdx; i >= minAnchorIdx; i--) {
        const content = String(chat[i]?.content || '');
        if (content.includes('<vde_guard_d0>') || content.includes('<vde_style_d2>')) {
            chatAnchorIdx = i;
            break;
        }
        if (latestShortUserMsg && chat[i]?.role === 'user') {
            const plainUser = stripWrapperTagsForShortMatch(content);
            if (plainUser === latestShortUserMsg || plainUser.includes(latestShortUserMsg)) {
                chatAnchorIdx = i;
                break;
            }
        }
        if (latestRealSnippet && stripMetaBlocksForAnchor(content).includes(latestRealSnippet)) {
            chatAnchorIdx = i;
            break;
        }
    }

    // Fallback: pick last real user/assistant turn strictly inside (chatRegionStart, chatRegionEnd)
    if (chatAnchorIdx < 0 && chatRegionEnd > chatRegionStart + 1) {
        for (let i = maxAnchorIdx; i >= minAnchorIdx; i--) {
            const m = chat[i];
            const role = m?.role;
            if (role !== 'user' && role !== 'assistant') continue;
            const c = String(m?.content || '');
            if (KUNLUN_TAIL_SHELL_RE.test(c) || TOOLCALL_TAIL_RE.test(c) || /🔒\s*框架闭合/.test(c)) continue;
            chatAnchorIdx = i;
            break;
        }
    }

    const { text: authorityText, coveredUids } = composeActiveAuthorityPromptWithMeta();

    // Helper: compute chatHistory @D2 insertion index clamped strictly inside (chatRegionStart, chatRegionEnd]
    const computeChatD2Position = () => {
        const minD2Pos = chatRegionStart >= 0 ? chatRegionStart + 1 : 0;
        let d2Pos = chatAnchorIdx >= 0 ? chatAnchorIdx : Math.max(minD2Pos, chatRegionEnd);
        while (d2Pos > minD2Pos) {
            const curC = String(chat[d2Pos]?.content || '');
            const prevC = String(chat[d2Pos - 1]?.content || '');
            if (
                curC.includes('<vde_guard_d0>') || curC.includes('<vde_style_d2>') ||
                prevC.includes('<vde_guard_d0>') || prevC.includes('<vde_style_d2>')
            ) {
                d2Pos--;
            } else {
                break;
            }
        }
        if (d2Pos > minD2Pos) {
            const prevRole = chat[d2Pos - 1]?.role;
            if (prevRole === 'user' || prevRole === 'assistant') {
                d2Pos--;
            }
        }
        if (d2Pos < minD2Pos) d2Pos = minD2Pos;
        return d2Pos;
    };

    const wantLocalWorldbook = de.worldbookEngineMode !== 'native_worldbook' && isFastIndexReady() && isContentStoreReady();
    const wantFetishScan = isFetishEncyclopediaReady() && de.fetishState?.enabled !== false;
    const scanInputs = (wantLocalWorldbook || wantFetishScan)
        ? extractLocalScanInputs(chat, chatAnchorIdx, de.localScanDepth)
        : { scanCorpus: '', latestUserText: '' };

    const resolvedUserName = String(ctx?.name1 || '').trim();
    const resolvedCharName = String(ctx?.characters?.[ctx?.characterId]?.name || ctx?.name2 || '').trim();

    // 3. v1.4.5 Ultra-Fast Local Self-Scan Worldbook Engine (0 API, 2~10ms, injected inside chatHistory @D2)
    let localInjected = false;
    let localInsertIdx = -1;
    let localReport = null;
    if (wantLocalWorldbook) {
        const scanRes = scanWorldbookLocal({
            scanCorpus: scanInputs.scanCorpus,
            latestUserText: scanInputs.latestUserText,
            uidStates: de.uidStates || {},
            drawMode: de.localDrawMode || '4c_inspire_3',
            maxTurnEntries: de.localMaxTurnEntries || 14,
            excludeUids: coveredUids,
            localOverrides: de.localEntryOverrides || {},
            userName: resolvedUserName,
            charName: resolvedCharName,
        });
        if (scanRes.ok) {
            localReport = scanRes.report;
            const mergedLocalText = [scanRes.constantBlock, scanRes.knowledgeBlock].filter(Boolean).join('\n\n').trim();
            if (mergedLocalText) {
                const d2Pos = computeChatD2Position();
                chat.splice(d2Pos, 0, {
                    role: 'system',
                    content: `<vde_local_worldbook>\n${mergedLocalText}\n</vde_local_worldbook>`,
                });
                localInjected = true;
                localInsertIdx = d2Pos;
                if (chatAnchorIdx >= d2Pos) chatAnchorIdx++;
            }
        }
    }

    // 3b. v1.4.5 3,074-entry 1:1 Deterministic Non-Random Fetish Encyclopedia Scan (injected at @D2 alongside worldbook)
    let fetishInjected = false;
    let fetishHits = [];
    if (wantFetishScan) {
        const fetishRes = scanFetishEncyclopediaLocal({
            scanCorpus: scanInputs.scanCorpus,
            latestUserText: scanInputs.latestUserText,
            de,
            pinnedFetishes: DesireEngine.getPinnedFetishes?.() || [],
            maxTurnEntries: 12,
            userName: resolvedUserName,
            charName: resolvedCharName,
        });
        if (fetishRes.ok && fetishRes.hits.length > 0 && fetishRes.text) {
            fetishHits = fetishRes.hits;
            const fetishPos = localInjected ? localInsertIdx + 1 : computeChatD2Position();
            chat.splice(fetishPos, 0, {
                role: 'system',
                content: fetishRes.text,
            });
            fetishInjected = true;
            if (chatAnchorIdx >= fetishPos) chatAnchorIdx++;
        }
    }
    if (localReport) {
        localReport.fetishHits = fetishHits;
    } else if (fetishHits.length > 0) {
        const lastRep = getLastLocalScanReport();
        if (lastRep) lastRep.fetishHits = fetishHits;
    }

    // 4. Precision stitch-point authority insertion (strictly above `📌 ----以上缝合位置。结尾不动` on Kunlun preset)
    const { insertIdx: rawStitchIdx, anchorType } = findPrecisionInsertIndex(chat, chatAnchorIdx);
    let insertIdx = rawStitchIdx;
    const hasPostHistoryBlocks = chatAnchorIdx >= 0 && (insertIdx - chatAnchorIdx) > 1;
    const hasPostHistoryByOrder = hasEnabledPostHistoryPromptOrder(ctx);
    const hasKunlunAnchor = anchorType === 'kunlun_stitch_anchor' || anchorType === 'before_jailbreak_shell';
    const authorityInjected = Boolean(authorityText) && (
        de.promptAnchorMode === 'post_history' ||
        hasKunlunAnchor ||
        hasPostHistoryBlocks ||
        hasPostHistoryByOrder
    );

    if (authorityInjected) {
        // Deduplicate: strip inline <vde_guard_d0> / <vde_style_d2> already consolidated into <vde_active_authority>
        for (let i = chat.length - 1; i >= 0; i--) {
            const c = String(chat[i]?.content || '');
            if (
                (c.includes('<vde_guard_d0>') && c.includes('</vde_guard_d0>')) ||
                (c.includes('<vde_style_d2>') && c.includes('</vde_style_d2>'))
            ) {
                chat.splice(i, 1);
                if (i < insertIdx) insertIdx--;
                if (i < localInsertIdx) localInsertIdx--;
                if (i <= chatAnchorIdx) chatAnchorIdx--;
            }
        }
        chat.splice(insertIdx, 0, { role: 'system', content: authorityText });
    }

    const anchorDescParts = [];
    if (localInjected) anchorDescParts.push(`极速词库 @chat[${localInsertIdx}]`);
    if (fetishInjected) anchorDescParts.push(`性癖百科 ${fetishHits.length}条`);
    if (authorityInjected) {
        const lbl = anchorType === 'kunlun_stitch_anchor'
            ? '昆仑缝合位（📌以上缝合位置前）'
            : anchorType === 'before_jailbreak_shell'
                ? '破限壳前安全位'
                : anchorType === 'before_prefill'
                    ? '预填前安全位'
                    : '后置规则尾位';
        anchorDescParts.push(`权威覆写 @${lbl}[${insertIdx}]`);
    }
    const anchorSummary = anchorDescParts.join(' ｜ ') || (de.worldbookEngineMode === 'native_worldbook' ? '酒馆原生世界书模式' : '纯 V9 静默基线');
    if (localReport) {
        localReport.anchorSummary = anchorSummary;
    }

    const activatedList = Array.isArray(DesireEngine.lastActivatedWorldInfo) ? DesireEngine.lastActivatedWorldInfo : [];
    const localUids = localReport
        ? [
            ...(localReport.constantItems || []).map(x => x.uid),
            ...(localReport.mutexPicks || []).map(x => x.uid),
            ...(localReport.inspirePicks || []).flatMap(g => (g.picked || []).map(x => x.uid)),
        ]
        : [];
    DesireEngine.lastPromptTelemetry = {
        timestamp: Date.now(),
        dryRun: Boolean(eventData.dryRun),
        engineMode: de.worldbookEngineMode || 'local_fast',
        masterEnabled: true,
        drawMode: de.localDrawMode || '4c_inspire_3',
        activatedUids: localInjected ? localUids : activatedList.map(x => x.uid),
        activatedCount: localInjected ? localUids.length : activatedList.length,
        localInjected,
        localInsertIdx,
        fetishInjected,
        fetishCount: fetishHits.length,
        localElapsedMs: localReport?.elapsedMs ?? 0,
        authorityInjected,
        authorityInsertIndex: authorityInjected ? insertIdx : -1,
        stitchAnchorType: anchorType,
        anchorSummary,
        chatAnchorIdx,
        finalMessageCount: chat.length,
        tailRoles: chat.slice(-5).map(m => m?.role || ''),
    };

    return {
        injected: authorityInjected,
        localInjected,
        fetishInjected,
        fetishHits,
        insertIdx: authorityInjected ? insertIdx : -1,
        localInsertIdx,
        localReport,
        telemetry: DesireEngine.lastPromptTelemetry,
    };
}

export function syncDesirePrompts() {
    const ctx = getSTContext();
    const de = getDesireState();
    if (de.engineMasterEnabled === false) {
        clearDesirePrompts();
        syncBuiltinWorldbookGlobalActivation(false).catch?.(() => {});
        unmountBuiltinGlobalWorldbookOnly().catch?.(() => {});
        return { d0: '', d2: '', anchorMode: de.promptAnchorMode || 'chat_tail' };
    }
    const d0Text = composeGuardLayerD0();
    const d2Text = composeStyleLayerD2();

    if (ctx && typeof ctx.setExtensionPrompt === 'function') {
        // SillyTavern extension_prompt_types only defines IN_PROMPT (0), IN_CHAT (1), BEFORE_PROMPT (2);
        // keep D0 & D2 in IN_CHAT so assistant prefills are never broken, and let CHAT_COMPLETION_PROMPT_READY handle post-history authority.
        const inChatPos = ctx.extension_prompt_types?.IN_CHAT ?? 1;
        const role = ctx.extension_prompt_roles?.SYSTEM ?? 0;
        const scanD2 = Boolean(de.enabledSystems?.C2_flirt_643_router && d2Text);
        try {
            ctx.setExtensionPrompt(VDE_PROMPT_KEY_GUARD_D0, d0Text, inChatPos, 0, false, role);
            ctx.setExtensionPrompt(VDE_PROMPT_KEY_STYLE_D2, d2Text, inChatPos, 2, scanD2, role);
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
