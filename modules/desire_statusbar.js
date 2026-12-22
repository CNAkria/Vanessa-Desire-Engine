// modules/desire_statusbar.js — Multi-faceted desire dossier, 12-part purity survey, menstrual/conception engine & 64-achievement gallery (Module 1)

import { getChatState, saveChatState, ensureCharacterDossier } from './storage.js';

export const BODY_PART_NAMES = [
    '唇舌口部', '脖颈耳廓', '胸部乳尖', '腰腹耻丘',
    '阴蒂敏感带', '小穴内壁', '宫颈深处', '臀部肉浪',
    '后庭括约肌', '大腿绝对领域', '小腿脚踝', '足弓脚趾',
];

export const CONSTITUTION_MULTIPLIERS = Object.freeze({
    low: { id: 'low', label: '不易孕 (0.7x)', mult: 0.7 },
    standard: { id: 'standard', label: '标准体质 (1.0x)', mult: 1.0 },
    high: { id: 'high', label: '易孕体质 (1.25x)', mult: 1.25 },
});

export const CONTRACEPTION_METHODS = [
    { id: 'raw_creampie', label: '无保护内射 (1.0x)', mult: 1.0 },
    { id: 'pullout', label: '体外排精 (0.45x)', mult: 0.45 },
    { id: 'condom', label: '佩戴避孕套 (0.20x)', mult: 0.20 },
    { id: 'morning_after', label: '服用事后药 (0.08x)', mult: 0.08 },
    { id: 'sterile_safe', label: '绝育或安全 (0.001x)', mult: 0.001 },
];

export const ACHIEVEMENT_GROUPS = [
    {
        id: 'first_ice',
        label: '初夜与破冰',
        items: [
            { id: 'ach_first_kiss', name: '唇齿初触', desc: '首次突破嘴唇防线深吻纠缠', kw: ['深吻', '舌吻', '撬开唇齿'] },
            { id: 'ach_first_touch', name: '衣襟失守', desc: '首次解开外衣触及贴身肌肤', kw: ['解开纽扣', '褪下肩带', '衣襟滑落'] },
            { id: 'ach_first_night', name: '初夜落红', desc: '完成首次实质结合破防', kw: ['初夜', '破处', '落红', '第一次进入'] },
            { id: 'ach_shy_crack', name: '冷面裂缝', desc: '让端庄克制的角色露出0.5秒失态潮红', kw: ['潮红', '失态', '眼神躲闪', '咬紧下唇'] },
            { id: 'ach_active_ice', name: '反客为主', desc: '角色按捺不住主动发起越界挑逗', kw: ['主动跨坐', '反压', '主动凑近'] },
            { id: 'ach_afterglow', name: '余韵相拥', desc: '事后贴身清理并留在温热怀抱中', kw: ['事后清理', '相拥', '额头相抵'] },
            { id: 'ach_second_round', name: '擦枪走火', desc: '清理途中再度点燃欲望进入下一轮', kw: ['再来一次', '又硬了', '第二轮'] },
            { id: 'ach_morning_wood', name: '晨间醒觉', desc: '在清晨醒来的被窝里顺势缠绵', kw: ['清晨', '晨勃', '被窝里'] },
            { id: 'ach_bath_steam', name: '雾气共浴', desc: '在蒸腾水雾的浴室里滑腻相拥', kw: ['浴室', '花洒', '浴缸', '泡沫'] },
            { id: 'ach_secret_promise', name: '隐秘契约', desc: '定下仅限二人知晓的下一次私会约定', kw: ['下次再来', '不准告诉别人', '私下见面'] },
        ],
    },
    {
        id: 'service_voice',
        label: '侍奉与声线',
        items: [
            { id: 'ach_handjob', name: '掌心温热', desc: '以柔嫩指腹与掌心完成细致手交侍奉', kw: ['手交', '套弄', '撸动'] },
            { id: 'ach_blowjob', name: '唇舌含纳', desc: '主动以口唇与舌尖包裹取悦', kw: ['口交', '含住', '吞吐'] },
            { id: 'ach_deepthroat', name: '深喉失声', desc: '直抵咽喉深处带出呜咽与泪光', kw: ['深喉', '顶到喉咙', '干呕'] },
            { id: 'ach_titjob', name: '软肉夹击', desc: '用饱满胸脯合拢挤压摩擦侍奉', kw: ['乳交', '夹住肉棒', '乳沟里'] },
            { id: 'ach_swallow', name: '一滴不剩', desc: '完整吞咽温热白浊并伸舌示意', kw: ['吞精', '咽下去', '伸出舌头'] },
            { id: 'ach_ear_whisper', name: '耳畔气音', desc: '贴在耳廓以黏腻气音低语撩拨', kw: ['贴在耳边', '耳畔低语', '气音'] },
            { id: 'ach_dirty_talk', name: '体面崩语', desc: '向来矜持的角色脱口说出露骨淫语', kw: ['好深', '顶到了', '还要', '肉棒'] },
            { id: 'ach_muffled_talk', name: '含物漏风', desc: '口中含物期间发出含糊漏风的喘息应答', kw: ['呜姆', '含糊不清', '口水顺着嘴角'] },
            { id: 'ach_beg_more', name: '失神讨饶', desc: '高潮迭起间语无伦次地求饶与索求', kw: ['不行了', '求你', '慢一点', '要坏掉了'] },
            { id: 'ach_fake_moan', name: '克制压喘', desc: '死咬袖口或枕角强行压低喉间溢出呻吟', kw: ['咬住嘴唇', '不敢出声', '压低声音'] },
        ],
    },
    {
        id: 'pose_venue',
        label: '体位与场所',
        items: [
            { id: 'ach_missionary', name: '正面深压', desc: '十指相扣正面深顶贴身交融', kw: ['传教士', '正面压', '十指相扣'] },
            { id: 'ach_doggy', name: '后入塌腰', desc: '塌腰翘臀承接来自背后的高频撞击', kw: ['后入', '跪趴', '塌下腰'] },
            { id: 'ach_cowgirl', name: '主动骑乘', desc: '跨坐上位自主起伏掌控深浅节奏', kw: ['骑乘', '女上位', '跨坐'] },
            { id: 'ach_rev_cowgirl', name: '背向俯瞰', desc: '反向骑乘将浑圆臀浪尽收眼底', kw: ['反向骑乘', '背对着坐'] },
            { id: 'ach_standing_carry', name: '悬空抱操', desc: '双腿盘腰凌空托起感受重力直坠深处', kw: ['抱操', '火车便当', '托起腿弯'] },
            { id: 'ach_mating_press', name: '折腿压顶', desc: '双膝折向胸口以极深角度直叩宫颈', kw: ['折腿', '种付', '顶到宫颈'] },
            { id: 'ach_mirror_play', name: '镜面迫视', desc: '在镜子前被迫凝视彼此结合与潮红倒影', kw: ['镜子里', '看着镜子', '倒影'] },
            { id: 'ach_office_desk', name: '案牍失守', desc: '俯身撑在办公桌或书案边缘秘密承欢', kw: ['办公桌', '书桌', '文件散落'] },
            { id: 'ach_car_cabin', name: '狭厢闷热', desc: '在车窗起雾的逼仄车厢内紧贴摩擦', kw: ['车厢', '后座', '车窗起雾'] },
            { id: 'ach_semi_public', name: '一帘之隔', desc: '在随时可能有人经过的半公开角落暗度陈仓', kw: ['门外脚步', '屏风后', '桌布下', '半公开'] },
            { id: 'ach_squirting', name: '潮涌失禁', desc: '高频刺激下触发清澈潮吹浸湿床单', kw: ['潮吹', '喷涌', '水渍'] },
        ],
    },
    {
        id: 'foot_outfit',
        label: '丝足与穿搭',
        items: [
            { id: 'ach_black_silk', name: '黑丝微距', desc: '透过超薄黑丝感受肌肤温度与细腻勾丝', kw: ['黑丝', '连裤袜', '丝袜'] },
            { id: 'ach_rip_stocking', name: '裂帛撕袜', desc: '直接撕开裆部丝袜保留长腿包覆直入', kw: ['撕开丝袜', '撕破黑丝', '破洞'] },
            { id: 'ach_half_dressed', name: '衣冠楚楚', desc: '外衣完好仅掀裙拨开内裤完成反差结合', kw: ['掀开裙摆', '拨开内裤', '半穿半脱'] },
            { id: 'ach_footjob', name: '足弓夹弄', desc: '以温热柔软的足心与脚趾包裹上下套弄', kw: ['足交', '脚心', '足弓'] },
            { id: 'ach_heel_step', name: '高跟压迫', desc: '被细高跟或长靴靴尖抵住胸膛与下颌', kw: ['高跟鞋', '踩住', '长靴'] },
            { id: 'ach_foot_worship', name: '虔诚吻足', desc: '俯身亲吻脚背脚踝与细腻脚趾缝隙', kw: ['舔脚', '吻上脚背', '脚趾'] },
            { id: 'ach_scent_socks', name: '余温体香', desc: '沉迷于脱下鞋袜与贴身衣物残留的微汗体香', kw: ['汗味', '体香', '丝袜气味', '内裤香气'] },
            { id: 'ach_panties_fill', name: '满溢穿回', desc: '在贴身内裤中留痕并要求重新穿回掩饰', kw: ['射在内裤', '湿漉漉穿回'] },
            { id: 'ach_latex_gloss', name: '漆皮流光', desc: '在紧身漆皮或乳胶反光包裹下贴身纠缠', kw: ['乳胶衣', '漆皮', '拉链'] },
            { id: 'ach_maid_apron', name: '蕾丝侍奉', desc: '身着精致女仆装或制服完成专属侍奉', kw: ['女仆装', '水手服', '兔女郎'] },
            { id: 'ach_barefoot_ankle', name: '雪踝轻握', desc: '单手扣紧纤细脚踝将足背抬至唇边细细摩挲', kw: ['握住脚踝', '脚踝', '足背'] },
        ],
    },
    {
        id: 'dom_corrupt',
        label: '支配与恶堕',
        items: [
            { id: 'ach_edging', name: '临界寸止', desc: '在高潮门槛反复拉回令其崩溃求饶', kw: ['寸止', '不准射', '停了下来'] },
            { id: 'ach_rope_bind', name: '绳结缚身', desc: '麻绳或丝带勒进肌肤限制反抗空间', kw: ['捆绑', '绳艺', '绑住双手', '拘束'] },
            { id: 'ach_remote_toy', name: '暗藏震颤', desc: '穿戴隐藏式远程跳蛋在日常对话中强装镇定', kw: ['跳蛋', '震动', '遥控器'] },
            { id: 'ach_spank_mark', name: '绯红掌印', desc: '在饱满臀丘拍出清晰温热的绯红掌印', kw: ['拍打', '掌印', '臀肉发红'] },
            { id: 'ach_collar_lead', name: '项圈归顺', desc: '自愿或被迫戴上颈环接受牵引与训诫', kw: ['项圈', '牵引绳', '戴上颈环'] },
            { id: 'ach_anal_unlock', name: '秘径初开', desc: '细致扩张后庭括约肌解锁全新敏感带', kw: ['后庭', '肛交', '扩张后穴'] },
            { id: 'ach_cervix_knock', name: '深宫叩门', desc: '反复深顶宫颈口引发失神翻白眼痉挛', kw: ['宫颈口', '子宫口', '顶开了'] },
            { id: 'ach_evil_drain', name: '恶女榨取', desc: '在女尊恶女的笑意与步步紧逼下彻底缴械', kw: ['榨干', '吸干', '恶女', '还想逃'] },
            { id: 'ach_hypno_shift', name: '认知偏移', desc: '常识与羞耻感在反复暗示下悄然滑坡', kw: ['催眠', '常识', '顺理成章'] },
            { id: 'ach_womb_tattoo', name: '欲望钢印', desc: '小腹或私密处浮现象征彻底沉沦的印记', kw: ['淫纹', '烙印', '发烫的纹路'] },
        ],
    },
    {
        id: 'taboo_drama',
        label: '背德修罗场',
        items: [
            { id: 'ach_stealth_table', name: '桌下暗流', desc: '台面一本正经寒暄，桌布之下却早已越界', kw: ['桌子底下', '台面上', '神色如常'] },
            { id: 'ach_phone_call', name: '通话克制', desc: '接听伴侣或熟人来电的同时承受隐秘侵犯', kw: ['接起电话', '电话那头', '捂住听筒'] },
            { id: 'ach_next_room', name: '一墙之隔', desc: '隔着薄薄一扇门与外间熟人咫尺偷欢', kw: ['隔壁', '门外', '隔着一扇门'] },
            { id: 'ach_ntr_excuse', name: '借口崩塌', desc: '嘴上仍用荒唐借口掩饰，身体却已完全诚实', kw: ['只是帮忙', '别误会', '借口'] },
            { id: 'ach_ntl_steal', name: '暗渡陈仓', desc: '让有主之花背着伴侣主动投怀送抱', kw: ['背着他', '别让他知道', '比他强'] },
            { id: 'ach_threesome', name: '双姝争宠', desc: '两名以上角色同场竞逐恩宠与感官注意力', kw: ['三人', '双飞', '一起侍奉', '争宠'] },
            { id: 'ach_danger_creampie', name: '危险期深灌', desc: '明知处于排卵危险期仍毫无保留地深处内射', kw: ['危险期', '排卵期', '会怀孕', '射满'] },
            { id: 'ach_pregnant_mark', name: '孕育之实', desc: '在周期演算中触发受孕并记录下新阶段', kw: ['怀孕了', '受孕', '测孕'] },
            { id: 'ach_parallel_glimpse', name: '幕后窥影', desc: '透过平行世界追踪卡目睹场外关联角色的暗涌', kw: ['parallel_world', '与此同时'] },
            { id: 'ach_vanessa_plot', name: '帷幕共谋', desc: '在梵妮莎侧窗密谋剧本并成功推入主线演出', kw: ['梵妮莎', '鬼点子'] },
            { id: 'ach_peach_accident', name: '桃色巧合', desc: '触发日常桃色暗骰引发意外贴身与心跳加速', kw: ['跌进怀里', '拉链卡住', '意外走光'] },
            { id: 'ach_multi_chain', name: '食物链阶梯', desc: '形成多层支配关系与错位服从张力', kw: ['奴下奴', '多层支配', '命令她'] },
        ],
    },
];

export function getAllBuiltinAchievements() {
    const out = [];
    for (const grp of ACHIEVEMENT_GROUPS) {
        for (const it of grp.items) {
            out.push({ ...it, groupId: grp.id, groupLabel: grp.label });
        }
    }
    return out;
}

/**
 * Compute exact menstrual phase for cycle day 1..28.
 */
export function getMenstrualPhase(rawDay) {
    const day = ((Math.round(Number(rawDay) || 1) - 1) % 28 + 28) % 28 + 1;
    if (day >= 1 && day <= 5) {
        return { day, phaseId: 'menstrual', label: '月经期', range: '1-5天', riskMult: 0.05, isDanger: false };
    }
    if (day >= 6 && day <= 11) {
        return { day, phaseId: 'follicular', label: '卵泡安全期', range: '6-11天', riskMult: 0.15, isDanger: false };
    }
    if (day >= 12 && day <= 16) {
        return { day, phaseId: 'ovulation', label: '排卵危险期', range: '12-16天', riskMult: 1.2, isDanger: true };
    }
    return { day, phaseId: 'luteal', label: '黄体安全期', range: '17-28天', riskMult: 0.2, isDanger: false };
}

/**
 * Calculate single-event conception probability (0..0.95).
 * Base rate = 12% (0.12) * phase.riskMult * constitution.mult * contraception.mult
 */
export function calculateConceptionProbability(day, constitutionId = 'standard', contraceptionId = 'raw_creampie') {
    const phase = getMenstrualPhase(day);
    const constObj = CONSTITUTION_MULTIPLIERS[constitutionId] || CONSTITUTION_MULTIPLIERS.standard;
    const methodObj = CONTRACEPTION_METHODS.find(m => m.id === contraceptionId) || CONTRACEPTION_METHODS[0];
    const baseRate = 0.12;
    const rawProb = baseRate * phase.riskMult * constObj.mult * methodObj.mult;
    const clamped = Math.max(0, Math.min(0.95, Number(rawProb.toFixed(5))));
    return {
        probability: clamped,
        percentText: `${(clamped * 100).toFixed(2)}%`,
        phase,
        constitution: constObj,
        method: methodObj,
    };
}

export function advanceCycleDay(charName, deltaDays = 1) {
    const dossier = ensureCharacterDossier(charName);
    const step = Math.max(1, Math.round(Number(deltaDays) || 1));
    const nextDay = ((dossier.cycle.day - 1 + step) % 28) + 1;
    dossier.cycle.day = nextDay;
    if (dossier.cycle.pregnant) {
        dossier.cycle.pregnantWeeks = Number((dossier.cycle.pregnantWeeks + step / 7).toFixed(1));
    }
    saveChatState();
    return { dossier, phase: getMenstrualPhase(nextDay) };
}

export function recordIntimateEjaculation(charName, contraceptionId = 'raw_creampie', rollRandomFn = Math.random) {
    const dossier = ensureCharacterDossier(charName);
    const calc = calculateConceptionProbability(dossier.cycle.day, dossier.cycle.constitution, contraceptionId);
    const roll = typeof rollRandomFn === 'function' ? rollRandomFn() : Math.random();
    const conceived = !dossier.cycle.pregnant && roll < calc.probability;

    dossier.cycle.lastRate = calc.probability;
    if (conceived) {
        dossier.cycle.pregnant = true;
        dossier.cycle.pregnantWeeks = Math.max(1, dossier.cycle.pregnantWeeks || 1);
    }

    const rec = {
        id: `cyc_${Date.now()}`,
        day: calc.phase.day,
        phaseLabel: calc.phase.label,
        methodLabel: calc.method.label,
        percentText: calc.percentText,
        conceived,
        ts: Date.now(),
    };
    dossier.cycle.records.unshift(rec);
    if (dossier.cycle.records.length > 30) dossier.cycle.records.length = 30;
    dossier.purity.sexCount = (Number(dossier.purity.sexCount) || 0) + 1;

    if (calc.phase.isDanger && contraceptionId === 'raw_creampie') {
        unlockAchievement('ach_danger_creampie');
    }
    if (conceived) {
        unlockAchievement('ach_pregnant_mark');
    }

    saveChatState();
    return { ...calc, roll, conceived, record: rec };
}

export function unlockAchievement(achId) {
    if (!achId) return false;
    const cs = getChatState();
    if (!cs.unlockedAchievements.includes(achId)) {
        cs.unlockedAchievements.push(achId);
        saveChatState();
        return true;
    }
    return false;
}

export function scanTextForAchievements(text) {
    const raw = String(text || '');
    if (!raw) return [];
    const newlyUnlocked = [];
    const all = getAllBuiltinAchievements();
    for (const ach of all) {
        if (ach.kw.some(k => raw.includes(k))) {
            if (unlockAchievement(ach.id)) {
                newlyUnlocked.push(ach);
            }
        }
    }
    return newlyUnlocked;
}

export function addCalendarEvent({ dateLabel, place, partner, summary, status = 'done' }) {
    const cs = getChatState();
    const ev = {
        id: `cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dateLabel: String(dateLabel || '当前时段').trim(),
        place: String(place || '未注明场所').trim(),
        partner: String(partner || cs.activeDossierChar || '当前角色').trim(),
        summary: String(summary || '').trim(),
        status: status === 'planned' ? 'planned' : 'done',
    };
    if (!ev.summary) return null;
    cs.calendarEvents.unshift(ev);
    if (cs.calendarEvents.length > 80) cs.calendarEvents.length = 80;
    saveChatState();
    return ev;
}

const EXCL_STRIP_RE = /[\uFF01\u0021]/g;

function mergeNonEmptyFields(target, patch) {
    if (!target || !patch || typeof patch !== 'object') return;
    for (const [k, raw] of Object.entries(patch)) {
        if (raw === null || raw === undefined) continue;
        if (typeof raw === 'string') {
            const clean = raw.replace(EXCL_STRIP_RE, '').trim();
            if (!clean) continue;
            target[k] = clean;
        } else if (typeof raw === 'number' && Number.isFinite(raw)) {
            target[k] = raw;
        } else if (typeof raw === 'boolean') {
            target[k] = raw;
        }
    }
}

/**
 * Parse optional hidden status micro-tags emitted by main prose AI:
 * <vde_status_update>{"character":"...","sanityDelta":-5,"bodyParts":{"胸部乳尖":{"level":2,"current":"..."}},"calendar":{...}}</vde_status_update>
 */
export function applyStatusUpdatePayload(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const charName = String(payload.character || '').replace(EXCL_STRIP_RE, '').trim();
    const dossier = ensureCharacterDossier(charName || undefined);

    if (payload.surface && typeof payload.surface === 'object') {
        mergeNonEmptyFields(dossier.surface, payload.surface);
        if (typeof dossier.surface.sanityDefense === 'number') {
            dossier.surface.sanityDefense = Math.max(0, Math.min(100, Math.round(dossier.surface.sanityDefense)));
        }
    }
    if (payload.inner && typeof payload.inner === 'object') {
        mergeNonEmptyFields(dossier.inner, payload.inner);
    }
    if (typeof payload.sanityDelta === 'number' && Number.isFinite(payload.sanityDelta)) {
        dossier.surface.sanityDefense = Math.max(0, Math.min(100, Math.round(dossier.surface.sanityDefense + payload.sanityDelta)));
    }
    if (payload.purity && typeof payload.purity === 'object') {
        mergeNonEmptyFields(dossier.purity, payload.purity);
    }
    if (payload.bodyParts && typeof payload.bodyParts === 'object') {
        for (const [part, patch] of Object.entries(payload.bodyParts)) {
            if (dossier.bodyParts[part] && patch && typeof patch === 'object') {
                if (patch.level !== undefined && patch.level !== null && patch.level !== '') {
                    const lv = Number(patch.level);
                    if (Number.isFinite(lv)) {
                        dossier.bodyParts[part].level = Math.max(0, Math.min(5, Math.round(lv)));
                    }
                }
                if (typeof patch.current === 'string') {
                    const cleanCur = patch.current.replace(EXCL_STRIP_RE, '').trim();
                    if (cleanCur) {
                        dossier.bodyParts[part].current = cleanCur.slice(0, 120);
                    }
                }
            }
        }
    }
    if (typeof payload.advanceCycleDays === 'number' && payload.advanceCycleDays > 0) {
        advanceCycleDay(dossier.name, payload.advanceCycleDays);
    }
    if (payload.calendar && typeof payload.calendar.summary === 'string' && payload.calendar.summary.trim()) {
        addCalendarEvent({
            dateLabel: String(payload.calendar.dateLabel || '本轮剧情').replace(EXCL_STRIP_RE, ''),
            place: String(payload.calendar.place || '').replace(EXCL_STRIP_RE, ''),
            partner: String(payload.calendar.partner || dossier.name).replace(EXCL_STRIP_RE, ''),
            summary: payload.calendar.summary.replace(EXCL_STRIP_RE, ''),
            status: payload.calendar.status || 'done',
        });
    }
    if (Array.isArray(payload.achievements)) {
        payload.achievements.forEach(id => {
            const cleanId = String(id || '').trim();
            if (cleanId) unlockAchievement(cleanId);
        });
    }
    saveChatState();
    return true;
}

export function extractInlineStatusTagsFromMessage(rawText) {
    const text = String(rawText || '');
    const m = text.match(/<vde_status_update>([\s\S]*?)<\/vde_status_update>/i);
    if (!m) return null;
    try {
        const parsed = JSON.parse(m[1].trim());
        applyStatusUpdatePayload(parsed);
        return parsed;
    } catch {
        return null;
    }
}

export function buildCyclePromptSummary(charName) {
    const dossier = ensureCharacterDossier(charName);
    const phase = getMenstrualPhase(dossier.cycle.day);
    const constObj = CONSTITUTION_MULTIPLIERS[dossier.cycle.constitution] || CONSTITUTION_MULTIPLIERS.standard;
    const pregText = dossier.cycle.pregnant
        ? `当前已处于妊娠状态（约 ${dossier.cycle.pregnantWeeks} 周）`
        : `当前未孕，处于周期第 ${phase.day}/28 天「${phase.label}」（${constObj.label}）`;
    return `[角色生理周期参考] ${dossier.name}：${pregText}。请在亲密描写、情绪顾虑与安全措施细节中自然呼应该生理状态。`;
}
