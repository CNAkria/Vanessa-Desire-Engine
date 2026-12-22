// modules/micro_director.js — Single-shot (or locked) bedroom & scene micro-controller (Module 2)

import { getChatState, saveChatState } from './storage.js';

export const SCENE_SPLIT_ACTIONS = [
    { id: 'split_pair', label: '男女主分开', prompt: '本轮推动男女主因事务或环境暂时分开，制造独处空档与空间隔离' },
    { id: 'reunite_pair', label: '男女主汇合', prompt: '本轮推动男女主重新汇合碰面，在眼神与肢体细节中拉扯情绪张力' },
    { id: 'third_tryst', label: '第三者与女主私会', prompt: '本轮切入第三者与女主的隐秘独处私会，强化越界试探与密室氛围' },
    { id: 'target_alone', label: '倒贴目标借故独处', prompt: '本轮安排目标角色主动寻找合理借口与玩家独处，自然贴近试探' },
    { id: 'cuck_near', label: '苦主接近门外', prompt: '本轮制造苦主或伴侣脚步声逼近门外或近在咫尺的危机感，放大小声压抑与刺激' },
    { id: 'push_erotic', label: '顺势推色破冰', prompt: '本轮抓住当前肢体接触与氛围窗口，自然顺势向实质亲密互动推进' },
    { id: 'brake_clean', label: '急停推不色收束', prompt: '本轮立刻收束情欲推进，转回日常对话、整理衣着与正事氛围' },
];

export const DIRECTION_OPTIONS = [
    { id: 'char_lead', label: '角色主动施为', prompt: '动作主导权交由角色主动发起与引导' },
    { id: 'user_lead', label: '玩家主动施为', prompt: '动作节奏顺应玩家掌控与主动推进' },
];

export const SPEED_OPTIONS = [
    { id: 'slow', label: '缓慢', prompt: '抽插与爱抚节奏放缓，拉长研磨与黏膜滞留感' },
    { id: 'medium', label: '适中', prompt: '保持稳健匀称的推进节奏，兼顾对话与感官' },
    { id: 'fast', label: '快速', prompt: '节奏明显提速，强化高频撞击与急促喘息' },
    { id: 'fierce', label: '猛烈', prompt: '猛烈深重地连番撞击，凸显肉浪拍击声与失控颤抖' },
    { id: 'variable', label: '快慢变速', prompt: '采用忽慢忽快、轻重交替的变速折磨节奏，不让对方适应' },
];

export const DEPTH_OPTIONS = [
    { id: 'shallow', label: '浅尝边缘', prompt: '仅在入口与浅层边缘徘徊磨蹭，吊足胃口' },
    { id: 'mid', label: '适中', prompt: '保持中段规律进出与贴合摩擦' },
    { id: 'deep', label: '深入', prompt: '每一次都送至深处，突出包裹挤压与深层酸胀' },
    { id: 'bottom_out', label: '顶死最深处', prompt: '彻底顶至宫颈与最深处紧贴研磨，带出强烈顶撞震颤' },
];

export const CLIMAX_OPTIONS = [
    { id: 'edge_deny', label: '强制寸止禁射', prompt: '临近临界点立刻停手或卡住节奏，强行寸止不准释放' },
    { id: 'char_orgasm', label: '本轮角色高潮', prompt: '推动角色在本轮抵达明显生理高潮与失神痉挛' },
    { id: 'allow_user', label: '允许玩家释放', prompt: '顺应玩家在本轮完成排精释放，描写完整高潮承接反应' },
    { id: 'warn_creampie', label: '提前预告内射', prompt: '在临射前直白预告即将射在最深处，刻画对方的惊慌或渴求' },
    { id: 'break_pullout', label: '口头答应外射最后强行内射', prompt: '先口头应允会退出来，却在临界刹那反手按紧腰臀强行灌入深处' },
    { id: 'panties_cum', label: '射在脱下的内裤里命其穿回', prompt: '排精在脱下的内裤裆部，随后要求其带着温热粘稠的精液重新穿回身上' },
    { id: 'mouth_show', label: '口内留精伸舌展示', prompt: '命角色先不要吞咽，张开唇瓣伸舌展示含在口中的精液拉丝后再咽下' },
];

export const ATTITUDE_OPTIONS = [
    '撒娇', '害羞', '委屈哭泣', '温柔顺从', '嘲讽挑衅', '生气抗拒', '嘴硬傲娇',
    '威胁', '喊疼', '淫荡沉沦', '失神模糊', '求饶', '主动索求', '挑逗引诱',
];

export const VENUE_OPTIONS = [
    '延续当前', '卧室床榻', '浴室蒸气', '客厅沙发', '厨房餐桌', '狭小车厢',
    '办公桌前', '半公开户外', '酒店落地窗', '阳台夜风', '桌布死角',
];

export const AFTERCARE_OPTIONS = [
    '温柔清理相拥休息',
    '清理途中擦枪走火再来一次',
    '事后羞耻复盘刚才表现',
    '清理后玩家先离开',
    '清理后角色先逃离',
    '沉默各自整理衣着回归体面',
    '留宿相拥耳畔低语余韵',
    '意犹未尽偷偷约定下次私会',
];

export function countActiveMicroDirectives(micro) {
    if (!micro) return 0;
    let n = 0;
    if (micro.sceneAction) n += 1;
    if (micro.direction) n += 1;
    if (micro.speed) n += 1;
    if (micro.depth) n += 1;
    if (micro.climax) n += 1;
    if (micro.attitude) n += 1;
    if (micro.venue && micro.venue !== '延续当前') n += 1;
    if (micro.mirrorView) n += 1;
    if (micro.furnitureUse) n += 1;
    if (micro.aftercare) n += 1;
    n += (micro.queuedItems?.length || 0);
    n += (micro.queuedPoses?.length || 0);
    if (micro.customNote && micro.customNote.trim()) n += 1;
    return n;
}

export function buildMicroDirectivePrompt(microOverride = null) {
    const m = microOverride || getChatState().microState;
    if (!m) return '';
    const lines = [];

    const sc = SCENE_SPLIT_ACTIONS.find(x => x.id === m.sceneAction);
    if (sc) lines.push(`- 场面分合与节奏：${sc.prompt}`);

    const dir = DIRECTION_OPTIONS.find(x => x.id === m.direction);
    if (dir) lines.push(`- 施为方向：${dir.prompt}`);

    const spd = SPEED_OPTIONS.find(x => x.id === m.speed);
    if (spd) lines.push(`- 动作速度：${spd.prompt}`);

    const dep = DEPTH_OPTIONS.find(x => x.id === m.depth);
    if (dep) lines.push(`- 深入幅度：${dep.prompt}`);

    const clx = CLIMAX_OPTIONS.find(x => x.id === m.climax);
    if (clx) lines.push(`- 高潮与排精安排：${clx.prompt}`);

    if (m.attitude) {
        lines.push(`- 本轮角色回应态度：鲜明呈现出「${m.attitude}」的情绪与口吻反应`);
    }
    if (m.venue && m.venue !== '延续当前') {
        lines.push(`- 场地交互切换：顺势将互动重心落到「${m.venue}」，充分利用空间材质、光线与声响细节`);
    }
    if (m.mirrorView) {
        lines.push('- 镜面反射迫视：利用附近镜面、玻璃或水面倒影，迫使角色直视自己此刻凌乱失态的模样');
    }
    if (m.furnitureUse) {
        lines.push('- 家具借力换姿：就地借助身边的桌沿、椅背、床柱或墙面支撑更换受力姿势');
    }
    if (m.aftercare) {
        lines.push(`- 事后收尾走向：本轮收束朝向「${m.aftercare}」自然过渡`);
    }
    if (Array.isArray(m.queuedItems) && m.queuedItems.length > 0) {
        const itemText = m.queuedItems.map(it => `${it.name}（${it.effect}）`).join('；');
        lines.push(`- 本轮自然引入道具：${itemText}`);
    }
    if (Array.isArray(m.queuedPoses) && m.queuedPoses.length > 0) {
        const poseText = m.queuedPoses.map(p => `${p.name}（${p.brief}）`).join('；');
        lines.push(`- 本轮体位与玩法灵感：${poseText}`);
    }
    if (m.customNote && m.customNote.trim()) {
        lines.push(`- 额外单轮导演暗令：${m.customNote.trim()}`);
    }

    if (lines.length === 0) return '';
    return `[本轮床笫与场面微操导演指令]\n${lines.join('\n')}`;
}

export function clearMicroState(keepLockFlag = true) {
    const cs = getChatState();
    const prevLock = keepLockFlag ? Boolean(cs.microState.locked) : false;
    cs.microState = {
        locked: prevLock,
        sceneAction: '',
        direction: '',
        speed: '',
        depth: '',
        climax: '',
        attitude: '',
        venue: '',
        mirrorView: false,
        furnitureUse: false,
        aftercare: '',
        queuedItems: [],
        queuedPoses: [],
        customNote: '',
    };
    saveChatState();
    return cs.microState;
}

export function consumeMicroAfterSend() {
    const cs = getChatState();
    if (!cs.microState || cs.microState.locked) {
        return false;
    }
    if (countActiveMicroDirectives(cs.microState) === 0) {
        return false;
    }
    clearMicroState(true);
    return true;
}

export function enqueueItemToMicro(item) {
    const cs = getChatState();
    if (!item || !item.name) return false;
    const exists = cs.microState.queuedItems.some(x => x.id === item.id);
    if (!exists) {
        cs.microState.queuedItems.push({
            id: item.id || String(Date.now()),
            name: item.name,
            effect: item.effect || item.desc || '',
        });
        saveChatState();
    }
    return true;
}

export function enqueuePoseToMicro(pose) {
    const cs = getChatState();
    if (!pose || !pose.name) return false;
    const exists = cs.microState.queuedPoses.some(x => x.id === pose.id);
    if (!exists) {
        cs.microState.queuedPoses.push({
            id: pose.id || String(Date.now()),
            name: pose.name,
            brief: pose.brief || pose.desc || '',
        });
        saveChatState();
    }
    return true;
}
