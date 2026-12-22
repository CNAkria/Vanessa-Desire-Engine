// modules/prompt_composer.js — Zero-duplication prompt composer (V10 mounted vs standalone fallback + BLOCK guard + contrast axes + systems + micro + wardrobe)

import { PROMPT_KEYS } from './config.js';
import { getSTContext, getSettings, getChatState, getCurrentCharacterName } from './storage.js';
import { isUidActiveInMountedWorldbook, getBoundWorldbookStatus } from './worldbook_sync.js';
import {
    CONTRAST_AXES_GROUPS,
    FLIRT_TONES,
    BODY_CLOSEUPS,
    PROSE_STYLES,
    PERSONA_VOICES,
    V10_UID_LABELS,
} from './v10_registry_data.js';
import { buildMicroDirectivePrompt } from './micro_director.js';
import { buildWardrobeLockPrompt } from './wardrobe_manager.js';
import { buildCyclePromptSummary } from './desire_statusbar.js';
import { rollPeachLuckEvent } from './item_play_terminal.js';

// Concise standalone fallback directives used ONLY when a UID is ON locally AND NOT active in a mounted V10 worldbook
export const UID_FALLBACK_DIRECTIVES = {
    0: '保持纯中文自然拟声与主动感官造景，严禁出现日语假名拟声词与套路化高潮比喻。',
    9397: '性爱主动破冰：在独处或肢体擦碰窗口，角色按自身性格底色主动发起试探与挑逗切入亲密场景。',
    9398: '恶女模式：女性角色以高位色诱、笑意掌控与心理博弈持续榨取与试探玩家底线。',
    9399: '恶女模式挂件：文末可附简洁四维博弈状态与四项互动选择。',
    9400: '叫停即时刹车锁：以玩家最新输入为最高准绳，一旦玩家叫停或转入正事立即截断前楼历史残留的进攻性氛围。',
    9401: '多人防空气人机位锁：多人在场时兼顾未直接交互角色的表情、站位与细微反应，不令其凭空蒸发。',
    9402: '欲求不满主动索求：角色处于饥渴或未尽兴状态时主动贴近、缠求与催促继续。',
    9403: '未喂饱幽怨外溢：刻画伴侣敷衍或未尽兴后的空虚发酵与暗流试探。',
    9404: '男性向凝视镜头：侧重刻画女体曲线肉感、服饰勒痕、潮红羞耻与破防微距感官。',
    9405: '女性向凝视镜头：侧重刻画呼吸体温、喉结青筋、克制隐忍张力与情绪拉扯。',
    9406: '情感主动介入：角色在日常中主动靠近、吃醋、制造独处机会与暧昧推拉。',
    9407: 'AI矜持慢热防御：角色保持高门槛与体面克制，不轻易白给，需经由真实互动与拉扯逐步破防。',
    9408: '玩家绝对主导权：严禁擅自替 {{user}} 决定动作或快进阶段，顺应玩家当轮主导节奏。',
    9409: '男性主导控场：正向倾斜征服压制、强势掌控节奏与破防张力，不禁用其他底层词池。',
    9410: '女性主导上位：正向倾斜女上位控场、俯视审视与反客为主玩弄节奏，不禁用其他底层词池。',
    9411: '强强对抗争夺：双方势均力敌拉锯博弈、互换上位与嘴硬心软破防。',
    9412: '多层支配食物链：允许并强化多重从属、上位指挥下位侍奉的阶梯式支配张力。',
    9413: '禁替玩家决定高潮锁：严禁代写 {{user}} 提前射精或高潮结束，把释放时机完全交由玩家决定。',
    9414: '防阳痿防场外打断锁：亲密场景推进期间避免无故插入扫兴打断或莫名退缩中断。',
    9415: '真实体力与生理阻尼：遵循真实体力消耗、润滑前戏铺垫与渐进唤起阻尼，拒绝三句秒湿。',
    9432: '口部含物特效：口交或含物期间台词自然转为含糊漏风谐音与湿润吞咽声。',
    9433: '场外旁观彩蛋：可在段尾点缀一句克制的戏外反差解说。',
    9434: '隐奸全局引擎：凸显台面正经寒暄与视线盲区、桌布下或常识剥夺下的隐秘侵犯反差。',
    9435: 'NTR可逆博弈导流：保持暧昧越界暗流与心理动摇，允许玩家借机介入护妻挽回。',
    9436: 'NTR宿命沉沦导流：呈现单向渐进的生理与借口失守，维持双层隐秘兴奋与信息差。',
    9437: 'NTL倒贴猎艳导流：有主目标角色逐步生出暗恋、独处试探与背夫主动亲近倾向。',
    9438: '日常桃色暗骰：在日常细节中自然安排意外贴身、走光或心跳加速的桃色巧合。',
};

export function collectBlockedAndFocusedRoles() {
    const cs = getChatState();
    const blocked = [];
    const focused = [];
    for (const [name, tag] of Object.entries(cs.roleTags || {})) {
        const clean = String(name || '').trim();
        if (!clean) continue;
        if (tag === 'block') blocked.push(clean);
        else if (tag === 'focus') focused.push(clean);
    }
    return { blocked, focused };
}

export function buildContrastAxesText(contrastAxesMap) {
    const activeLines = [];
    const levels = { 1: '轻度', 2: '显著', 3: '极致拉满' };
    for (const grp of CONTRAST_AXES_GROUPS) {
        for (const ax of grp.axes) {
            const val = Number(contrastAxesMap?.[ax.id] || 0);
            if (val > 0 && levels[val]) {
                activeLines.push(`${ax.label}（${levels[val]}：表层${ax.low} × 里层${ax.high}）`);
            }
        }
    }
    if (activeLines.length === 0) return '';
    return `[表里反差张力轴]\n请在角色神态、微动作与私密反应中重点刻画以下反差张力：${activeLines.join('；')}。`;
}

export function buildSystemParamRefinements(settings, chatState, options = {}) {
    const lines = [];
    const u = settings.uidStates || {};
    const p = settings.systemParams || {};

    if (u[9398] && p.evilWoman?.goldDrainEnhance) {
        lines.push('- 恶女模式强化：突出拜金榨取、物质索求与将对方驯化为甘心进贡下位的心理戏谑。');
    }
    if (u[9434]) {
        const trackMap = {
            adaptive: '自适应在物理盲区、常识偏移与无感侵入间择优切换',
            blindspot: '优先采用物理视线死角潜行轨（桌布下、屏风后、门缝盲区与压低呼吸）',
            commonsense: '优先采用常识改写公然空气化轨（旁人对越界画面视若无睹的认知扭曲反差）',
            timestop: '优先采用时停或熟睡无感侵入轨（静止或沉睡中的细致肆意摆弄）',
        };
        lines.push(`- 隐奸轨道偏好：${trackMap[p.stealthSex?.track] || trackMap.adaptive}。`);
    }
    if (u[9435] || u[9436]) {
        const ntr = p.ntr || {};
        const tempoLabels = {
            lurk: '暗流潜伏档（仅留眼神偏移、借口细节与手机隐秘端倪，暂不直接挑破）',
            interlude: '调味穿插档（在日常互动间穿插隐秘越界擦边与心理借口动摇）',
            push: '强推进档（正面推进背德私会、生理失守与台面幕后剧烈反差）',
        };
        const effectiveTempo = ntr.tempo === 'smart_3tier'
            ? (chatState.lastTempoState?.tier || 'lurk')
            : ntr.tempo;
        if (tempoLabels[effectiveTempo]) {
            lines.push(`- NTR 当前节奏档：${tempoLabels[effectiveTempo]}。`);
        }
        if (ntr.targetRole || ntr.rivalRole) {
            const targetDesc = ntr.targetRole ? `目标角色「${ntr.targetRole}」` : '当前主要女主';
            const rivalDesc = ntr.rivalRole ? `，介入威胁者「${ntr.rivalRole}」` : '';
            lines.push(`- NTR 人物聚焦：${targetDesc}${rivalDesc}。`);
        }
    }
    if (u[9437]) {
        const ntl = p.ntl || {};
        const driverMap = {
            adaptive: '双源自适应（荷尔蒙吸引与情感乘虚而入自然交织）',
            hormone: '核心驱动为荷尔蒙与性张力对原伴侣的压倒性碾压',
            neglect: '核心驱动为原伴侣冷落敷衍下的温柔乘虚而入',
        };
        const stageMap = {
            natural: '按剧情三阶自然递进',
            stage1: '当前锁定第一阶：暗生情愫、不自觉偷瞄与心跳失衡',
            stage2: '当前锁定第二阶：主动找借口独处、半推半就试探越界',
            stage3: '当前锁定第三阶：背着原伴侣主动倒贴私会与贪欢沉沦',
        };
        lines.push(`- NTL 猎艳参数：${driverMap[ntl.driver] || driverMap.adaptive}；${stageMap[ntl.stageLock] || stageMap.natural}。`);
        if (ntl.cuckPresentBonus) {
            lines.push('- NTL 刺激加成：在原伴侣同场、隔门或通话窗口放大瞒天过海的背德心跳。');
        }
        if (ntl.targetRole) {
            lines.push(`- NTL 指定倒贴目标：「${ntl.targetRole}」。`);
        }
    }
    if (u[9438]) {
        const pd = p.peachDice || {};
        const ceilingText = pd.ceiling === 'allow_sex'
            ? '允许由桃色巧合顺势滑入实质亲密互动'
            : '严格控制在擦边走光、贴身失衡与喜剧拉扯范围内';
        lines.push(`- 桃色幸运尺度上限：${ceilingText}。`);
        if (options.rollPeachDice) {
            const rolled = rollPeachLuckEvent(pd.probability, pd.enableTaskPool, options.rng);
            chatState.lastPeachRoll = rolled;
            if (rolled.hit && rolled.seed) {
                lines.push(`- 本轮桃色暗骰命中（骰点 ${rolled.roll} <= ${pd.probability}%）：请在本轮自然融入巧合事件「${rolled.seed}」。`);
            }
        }
    }
    if (p.abyss?.sinophileWorship) {
        lines.push('- 跨国审美倾向强化：异国角色对东方主人的气质、体格与掌控产生由衷崇拜与主动臣服。');
    }

    if (lines.length === 0) return '';
    return `[欲望系统精调参数]\n${lines.join('\n')}`;
}

/**
 * Build standalone fallback text ONLY for active UIDs that are NOT already enabled in a mounted V10 worldbook.
 */
export function buildFallbackUidGuidance(settings) {
    const wbStatus = getBoundWorldbookStatus();
    const u = settings.uidStates || {};
    const lines = [];

    const checkNeedFallback = (uid) => {
        if (!u[uid]) return false;
        if (wbStatus.linked && isUidActiveInMountedWorldbook(uid)) {
            return false; // Zero duplication when mounted V10 worldbook owns this UID
        }
        return true;
    };

    for (const [uidStr, text] of Object.entries(UID_FALLBACK_DIRECTIVES)) {
        const uid = Number(uidStr);
        if (checkNeedFallback(uid)) {
            lines.push(`- ${text}`);
        }
    }

    // Active prose styles fallback
    const activeProse = PROSE_STYLES.filter(p => checkNeedFallback(p.uid));
    if (activeProse.length > 0) {
        lines.push(`- 叙事文风要求：呈现「${activeProse.map(p => p.label).join(' + ')}」的笔法质感。`);
    }

    // Active persona voices fallback
    const activeVoices = PERSONA_VOICES.filter(v => checkNeedFallback(v.uid));
    if (activeVoices.length > 0) {
        lines.push(`- 人设床榻语态：贴合「${activeVoices.map(v => v.label).join('、')}」的口吻与姿态。`);
    }

    // Active flirt tones fallback
    const activeFlirts = FLIRT_TONES.filter(f => checkNeedFallback(f.uid));
    if (activeFlirts.length > 0) {
        lines.push(`- 情话撩拨调性：${activeFlirts.map(f => `${f.label}（${f.desc}）`).join('；')}。`);
    }

    // Active body closeups fallback
    const activeBodies = BODY_CLOSEUPS.filter(b => checkNeedFallback(b.uid));
    if (activeBodies.length > 0) {
        lines.push(`- 部位镜头特化：重点加强「${activeBodies.map(b => b.label).join('、')}」的微距触觉与视觉细节。`);
    }

    // Extra system/abyss fallback labels if not in UID_FALLBACK_DIRECTIVES
    const extraFallbackUids = [3, 4489, 4507, 4110, 4074, 4951, 5382, 5383, 5384, 5385, 5386, 5387, 5388, 5389, 5390];
    for (const uid of extraFallbackUids) {
        if (checkNeedFallback(uid) && V10_UID_LABELS[uid]) {
            lines.push(`- 已启用模式：${V10_UID_LABELS[uid]}。`);
        }
    }

    if (lines.length === 0) return '';
    return `[梵妮莎欲望引擎独立指令兜底]\n${lines.join('\n')}`;
}

export function composeControlPrompt(options = {}) {
    const settings = getSettings();
    const chatState = getChatState();
    if (!settings.enabled) return '';

    const sections = [];

    // 1. Role BLOCK / FOCUS hard guardrails
    const { blocked, focused } = collectBlockedAndFocusedRoles();
    if (blocked.length > 0) {
        sections.push(
            `[最高优先级禁涩隔离令 BLOCK]\n以下在场或关联角色处于严格纯洁保护名单：${blocked.join('、')}。严禁对名单中任何角色生成擦边、走光、性暗示、性接触或色情互动描写，仅保留正常剧情与日常交流。`
        );
    }
    if (focused.length > 0) {
        sections.push(`[多人焦点特写倾向]\n本轮多人互动中请优先将感官笔墨、心理波动与肢体特写倾斜至：${focused.join('、')}。`);
    }

    // 2. Fallback UID guidance (automatically omitted for UIDs already active in mounted V10 worldbook)
    const fallbackText = buildFallbackUidGuidance(settings);
    if (fallbackText) sections.push(fallbackText);

    // 3. 17 Contrast Axes
    const contrastText = buildContrastAxesText(settings.contrastAxes);
    if (contrastText) sections.push(contrastText);

    // 4. System parameters & optional Peach Dice roll
    const sysParamText = buildSystemParamRefinements(settings, chatState, options);
    if (sysParamText) sections.push(sysParamText);

    // 5. Optional cycle status sync
    if (settings.syncCycleToPrompt) {
        sections.push(buildCyclePromptSummary(chatState.activeDossierChar || getCurrentCharacterName()));
    }

    // 6. Optional parallel world tail request
    if (settings.parallelWorldInMain) {
        sections.push(
            '[幕后平行世界追踪要求]\n如本轮存在未在场的重要关联角色（如家中的伴侣、门外的熟人或暂离同伴），请在正文最后另起一段用 <parallel_world>...</parallel_world> 包裹 1 至 2 句客观简短动态，严守知情权隔离，绝不令场上角色提前知晓。'
        );
    }

    return sections.join('\n\n').trim();
}

export function composeDirectorPrompt() {
    const settings = getSettings();
    const chatState = getChatState();
    if (!settings.enabled) return '';

    const parts = [];
    // Tempo guidance from API Director (single matched tier only)
    if (settings.runtimeMode !== 'worldbook' && chatState.lastTempoState?.guidance) {
        parts.push(`<vde_tempo_guidance>${chatState.lastTempoState.guidance}</vde_tempo_guidance>`);
    }

    // Micro Director single-shot or locked directives
    const microText = buildMicroDirectivePrompt(chatState.microState);
    if (microText) parts.push(microText);

    return parts.join('\n\n').trim();
}

export function composeWardrobePrompt() {
    const settings = getSettings();
    if (!settings.enabled) return '';
    return buildWardrobeLockPrompt();
}

/**
 * Push all three isolated extension prompts into SillyTavern via setExtensionPrompt.
 */
export function syncAllExtensionPrompts(options = {}) {
    const ctx = getSTContext();
    const ctrlText = composeControlPrompt(options);
    const directorText = composeDirectorPrompt();
    const wardrobeText = composeWardrobePrompt();

    if (ctx && typeof ctx.setExtensionPrompt === 'function') {
        const posInChat = ctx.extension_prompt_types?.IN_CHAT ?? 1;
        const roleSys = ctx.extension_prompt_roles?.SYSTEM ?? 0;
        try {
            ctx.setExtensionPrompt(PROMPT_KEYS.CTRL, ctrlText, posInChat, 2, false, roleSys);
            ctx.setExtensionPrompt(PROMPT_KEYS.DIRECTOR, directorText, posInChat, 1, false, roleSys);
            ctx.setExtensionPrompt(PROMPT_KEYS.WARDROBE, wardrobeText, posInChat, 0, false, roleSys);
        } catch {
            // Ignore prompt injection error in restricted host
        }
    }

    return {
        [PROMPT_KEYS.CTRL]: ctrlText,
        [PROMPT_KEYS.DIRECTOR]: directorText,
        [PROMPT_KEYS.WARDROBE]: wardrobeText,
    };
}

export function clearAllExtensionPrompts() {
    const ctx = getSTContext();
    if (!ctx || typeof ctx.setExtensionPrompt !== 'function') return;
    const posInChat = ctx.extension_prompt_types?.IN_CHAT ?? 1;
    const roleSys = ctx.extension_prompt_roles?.SYSTEM ?? 0;
    for (const key of Object.values(PROMPT_KEYS)) {
        try {
            ctx.setExtensionPrompt(key, '', posInChat, 0, false, roleSys);
        } catch {
            // Ignore
        }
    }
}
