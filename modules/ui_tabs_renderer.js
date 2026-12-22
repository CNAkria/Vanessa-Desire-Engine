// modules/ui_tabs_renderer.js — Renders the 4 main control tabs (Tab1..Tab4) in A+C layout (Left Rail + Right Switches/Folders)

import { getSettings, getChatState, getSTContext, getCurrentCharacterName } from './storage.js';
import {
    PROSE_FOLDERS,
    PROSE_STYLES,
    PERSONA_VOICES,
    FLIRT_TONES,
    BODY_CLOSEUPS,
    CONTRAST_AXES_GROUPS,
    OUTLET_TREE,
} from './v10_registry_data.js';

export function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export const TAB_SUB_RAILS = {
    tab1: [
        { id: 'gaze', label: '凝视镜头' },
        { id: 'agency', label: '欲望主动' },
        { id: 'power', label: '权力上位' },
        { id: 'guard', label: '叙事护栏' },
        { id: 'block', label: '禁涩名单' },
    ],
    tab2: [
        { id: 'prose', label: '文风底色' },
        { id: 'voice', label: '人设语态' },
        { id: 'flirt', label: '情话反差' },
        { id: 'body', label: '部位镜头' },
        { id: 'sfx', label: '声线符号' },
    ],
    tab3: [
        { id: 'systems', label: '五大系统' },
        { id: 'outfit_base', label: '穿脱底座' },
        { id: 'pools', label: '基础词库闸' },
    ],
    tab4: [
        { id: 'futa', label: '扶她伪娘' },
        { id: 'moms', label: '跨国女王系' },
        { id: 'bnwo', label: '媚黑BNWO' },
        { id: 'extreme', label: '改造与红锁' },
    ],
};

export function discoverSceneRoleNames() {
    const names = new Set();
    const ctx = getSTContext();
    const curName = getCurrentCharacterName();
    if (curName && curName !== '当前角色') names.add(curName);

    if (Array.isArray(ctx?.groups) && ctx.groupId) {
        const grp = ctx.groups.find(g => String(g.id) === String(ctx.groupId));
        if (grp && Array.isArray(grp.members) && Array.isArray(ctx.characters)) {
            for (const av of grp.members) {
                const ch = ctx.characters.find(c => c?.avatar === av);
                if (ch?.name) names.add(String(ch.name).trim());
            }
        }
    }

    const chat = Array.isArray(ctx?.chat) ? ctx.chat.slice(-5) : [];
    for (const m of chat) {
        if (m && !m.is_user && !m.is_system && m.name) {
            names.add(String(m.name).trim());
        }
    }

    const cs = getChatState();
    for (const custom of cs.customRoles || []) {
        if (custom && String(custom).trim()) names.add(String(custom).trim());
    }
    for (const k of Object.keys(cs.roleTags || {})) {
        if (k && k.trim()) names.add(k.trim());
    }

    if (names.size === 0) names.add(curName || '当前角色');
    return [...names];
}

export function countTabActiveSwitches(tabId) {
    const s = getSettings();
    const u = s.uidStates || {};
    const cs = getChatState();
    if (tabId === 'tab1') {
        const uids = [9404, 9405, 9406, 9397, 9402, 9407, 9408, 9409, 9410, 9411, 9412, 9400, 9413, 9414, 9415, 9401, 5385, 5386, 5387, 5388, 5389];
        const roleTagCnt = Object.values(cs.roleTags || {}).filter(v => v === 'block' || v === 'focus').length;
        return uids.filter(id => Boolean(u[id])).length + roleTagCnt;
    }
    if (tabId === 'tab2') {
        const pCnt = PROSE_STYLES.filter(p => u[p.uid]).length;
        const vCnt = PERSONA_VOICES.filter(v => u[v.uid]).length;
        const fCnt = FLIRT_TONES.filter(f => u[f.uid]).length;
        const bCnt = BODY_CLOSEUPS.filter(b => u[b.uid]).length;
        const axCnt = Object.values(s.contrastAxes || {}).filter(v => Number(v) > 0).length;
        const sfxCnt = [0, 9432, 9433, 4949].filter(id => u[id]).length;
        return pCnt + vCnt + fCnt + bCnt + axCnt + sfxCnt;
    }
    if (tabId === 'tab3') {
        const sysUids = [9398, 9399, 9434, 9435, 9436, 3, 9403, 5383, 9437, 5384, 9438, 4883, 2, 4881, 4882, 5382, 5390, 4958, 4959, 4679];
        const l1Cnt = [4901, 4902, 4903, 4904, 4905, 4906, 4907, 4950].filter(id => u[id]).length;
        return sysUids.filter(id => u[id]).length + l1Cnt;
    }
    const abyssUids = [4941, 4916, 4917, 4908, 4942, 4943, 4960, 4944, 4489, 4507, 4936, 4937, 4909, 4945, 4946, 4947, 4961, 4110, 4948, 4074, 4951];
    return abyssUids.filter(id => u[id]).length + (s.systemParams?.abyss?.sinophileWorship ? 1 : 0);
}

function renderUidToggleRow(uid, title, desc, options = {}) {
    const s = getSettings();
    const on = Boolean(s.uidStates[uid]);
    const extraBadge = options.badge ? `<span class="vde-mini-badge">${esc(options.badge)}</span>` : '';
    const redAttr = options.redLock ? ' data-vde-redlock="1"' : '';
    const redCls = options.redLock ? ' vde-row-redlock' : '';
    return `
        <div class="vde-switch-row${on ? ' is-on' : ''}${redCls}">
            <div class="vde-row-txt">
                <div class="vde-row-title">${esc(title)} ${extraBadge}<span class="vde-uid-tag">#${uid}</span></div>
                ${desc ? `<div class="vde-row-desc">${esc(desc)}</div>` : ''}
            </div>
            <button type="button" class="vde-toggle${on ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${uid}"${redAttr} aria-label="${esc(title)}"></button>
        </div>
    `;
}

function renderUidChip(uid, label, desc = '') {
    const on = Boolean(getSettings().uidStates[uid]);
    return `
        <button type="button" class="vde-chip${on ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${uid}" title="${esc(desc || label)}">
            <span>${on ? '●' : '○'}</span><span>${esc(label)}</span>
        </button>
    `;
}

function renderTab1Content(subId) {
    const cs = getChatState();
    if (subId === 'gaze') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>凝视镜头（单选可取消，全不选即默认自适应）</span></div>
                ${renderUidToggleRow(9404, '男性向凝视', '强化女体曲线肉感、服饰勒痕与破防微距镜头')}
                ${renderUidToggleRow(9405, '女性向凝视', '强化呼吸体温、青筋喉结克制感与情绪拉扯张力')}
            </div>
        `;
    }
    if (subId === 'agency') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>欲望主动与防白给防线</span><span class="vde-hint">9407 与 9397/9402 互斥</span></div>
                ${renderUidToggleRow(9406, '情感主动介入', '日常粘人、吃醋与制造独处暧昧窗口')}
                ${renderUidToggleRow(9397, '性爱主动破冰', '独处或擦碰时角色依人设主动发起亲密试探')}
                ${renderUidToggleRow(9402, '欲求不满主动索求', '纯爱/后宫/NTR 通用饥渴索求与半途缠求')}
                ${renderUidToggleRow(9407, 'AI 矜持慢热防御', '高门槛防白给，开启时自动关闭 9397 与 9402')}
                ${renderUidToggleRow(9408, '{{user}} 绝对主导权', '严禁 AI 擅自快进阶段或替玩家做动作决定')}
            </div>
        `;
    }
    if (subId === 'power') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>权力上位（纯加法引导，不关停任何底层词库）</span></div>
                ${renderUidToggleRow(9409, '男性主导控场', '正向强化征服压制与破防张力')}
                ${renderUidToggleRow(9410, '女性主导上位', '正向强化女上位逆推与审视玩弄节奏')}
                ${renderUidToggleRow(9411, '强强对抗争夺', '双极拉锯博弈、争夺主导与反客为主')}
                ${renderUidToggleRow(9412, '多层支配食物链（奴下奴）', '支持独立开启或与其他主导位阶叠加')}
            </div>
        `;
    }
    if (subId === 'guard') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>核心叙事护栏</span><span class="vde-hint">9400 默认开启</span></div>
                ${renderUidToggleRow(9400, '叫停即时刹车锁', '以玩家最新输入为准，喊停或转正事立刻截断历史进攻残留', { badge: '默认开' })}
                ${renderUidToggleRow(9413, '禁替玩家决定高潮锁', '严禁擅自代写 {{user}} 射精或草草结束')}
                ${renderUidToggleRow(9414, '防阳痿防场外打断锁', '避免亲密戏无故扫兴中断或莫名退缩')}
                ${renderUidToggleRow(9415, '真实体力与生理阻尼', '遵循前戏铺垫、体力消耗与渐进唤起阻尼')}
                ${renderUidToggleRow(9401, '多人同场防空气人机位锁', '兼顾同场未直接互动角色的神态与站位反应')}
                <details class="vde-folder" data-vde-fid="guard-pov">
                    <summary class="vde-folder-sum"><span>视角与世界立场辅助 (5 项)</span><span>▾</span></summary>
                    <div class="vde-folder-body">
                        ${renderUidToggleRow(5385, '真实世界立场去光环', '坚持角色现实立场与口语去八股')}
                        ${renderUidToggleRow(5386, '高难度防口胡校验', '阻止不合逻辑的越权顺从与空口白话')}
                        ${renderUidToggleRow(5387, '第二人称限知防抢话', '锁定第二人称视角并严禁抢写玩家台词')}
                        ${renderUidToggleRow(5388, '第三人称限知防全知', '锁定单视点限知叙事，杜绝全知剧透')}
                        ${renderUidToggleRow(5389, '爽文主角绝对优待', '世界与角色优先顺从主角光环与顺位')}
                    </div>
                </details>
            </div>
        `;
    }
    const roles = discoverSceneRoleNames();
    const stateLabelMap = { normal: '正常参与', focus: '焦点特写', block: 'BLOCK 禁涩' };
    return `
        <div class="vde-card">
            <div class="vde-card-head"><span>在场与关联角色禁涩名单</span><span class="vde-hint">点击循环三态</span></div>
            <div class="vde-inline-row">
                <input type="text" class="vde-input" data-vde-role="add-role-input" placeholder="输入额外角色名..." />
                <button type="button" class="vde-btn" data-vde-act="add-custom-role">+ 添加</button>
            </div>
            <div class="vde-chip-wrap">
                ${roles.map(name => {
                    const st = cs.roleTags[name] || 'normal';
                    const cls = st === 'block' ? ' is-danger' : (st === 'focus' ? ' is-on' : '');
                    return `
                        <button type="button" class="vde-chip${cls}" data-vde-act="cycle-role-tag" data-role-name="${esc(name)}">
                            <span>${esc(name)}</span>
                            <span class="vde-mini-badge">${stateLabelMap[st]}</span>
                        </button>
                    `;
                }).join('')}
            </div>
            <div class="vde-row-desc">处于「BLOCK 禁涩」的角色将被注入最高优先级隔离令，严禁出现任何擦边、走光或色情互动。</div>
        </div>
    `;
}

function renderTab2Content(subId, uiLocalState) {
    const s = getSettings();
    const u = s.uidStates;

    if (subId === 'prose') {
        const query = String(uiLocalState.proseSearch || '').trim().toLowerCase();
        const activeProse = PROSE_STYLES.filter(p => u[p.uid]);
        return `
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>文风底色（6 折叠夹 · 共 ${PROSE_STYLES.length} 套）</span>
                    <button type="button" class="vde-btn-sm" data-vde-act="clear-prose">清空已选 (${activeProse.length})</button>
                </div>
                <div class="vde-inline-row">
                    <input type="text" class="vde-input" data-vde-role="prose-search" value="${esc(uiLocalState.proseSearch || '')}" placeholder="搜索文风关键词或 UID..." />
                    <button type="button" class="vde-chip${s.proseDualMode ? ' is-on' : ''}" data-vde-act="toggle-setting" data-key="proseDualMode">
                        ${s.proseDualMode ? '双文风混搭(≤2)' : '单选互斥'}
                    </button>
                </div>
                ${PROSE_FOLDERS.map(folder => {
                    const list = PROSE_STYLES.filter(p => p.folder === folder.id && (!query || p.label.toLowerCase().includes(query) || String(p.uid).includes(query)));
                    if (query && list.length === 0) return '';
                    const onCount = list.filter(p => u[p.uid]).length;
                    const openAttr = (query || onCount > 0 || uiLocalState.openProseFolders[folder.id]) ? ' open' : '';
                    const forceOpenAttr = query ? ' data-vde-force-open="1"' : '';
                    return `
                        <details class="vde-folder" data-vde-fid="prose-${folder.id}" data-vde-prose-folder="${folder.id}"${forceOpenAttr}${openAttr}>
                            <summary class="vde-folder-sum">
                                <span>${esc(folder.label)} (${list.length})</span>
                                <span class="vde-mini-badge">${onCount > 0 ? ('已选 ' + onCount) : '▾'}</span>
                            </summary>
                            <div class="vde-folder-body vde-chip-wrap">
                                ${list.map(p => {
                                    const tag = p.orientalOnly ? '（东方古典专用）' : '';
                                    return renderUidChip(p.uid, `${p.label}${tag}`, `UID ${p.uid}`);
                                }).join('')}
                            </div>
                        </details>
                    `;
                }).join('')}
            </div>
        `;
    }

    if (subId === 'voice') {
        const onCount = PERSONA_VOICES.filter(v => u[v.uid]).length;
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>人设床榻语态（12 款）</span><span class="vde-hint">已选 ${onCount} 项</span></div>
                <details class="vde-folder" data-vde-fid="voice-all" open>
                    <summary class="vde-folder-sum"><span>展开 12 款专属床榻语态 (UID 8..19)</span><span>▾</span></summary>
                    <div class="vde-folder-body vde-chip-wrap">
                        ${PERSONA_VOICES.map(v => renderUidChip(v.uid, v.label, `UID ${v.uid}`)).join('')}
                    </div>
                </details>
            </div>
        `;
    }

    if (subId === 'flirt') {
        const activeAxes = Object.values(s.contrastAxes || {}).filter(v => Number(v) > 0).length;
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>子组 A · 8 档情话撩拨调性 (UID 9417..9424)</span><span class="vde-hint">最多混搭 2 调</span></div>
                <div class="vde-chip-wrap">
                    ${FLIRT_TONES.map(f => renderUidChip(f.uid, f.label, f.desc)).join('')}
                </div>
            </div>
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>子组 B · 17 组人设反差轴 (0关闭 / 1轻 / 2显 / 3拉满)</span>
                    <button type="button" class="vde-btn-sm" data-vde-act="clear-contrast">归零 (${activeAxes})</button>
                </div>
                ${CONTRAST_AXES_GROUPS.map((grp, idx) => `
                    <details class="vde-folder" data-vde-fid="contrast-${grp.id}"${idx === 0 ? ' open' : ''}>
                        <summary class="vde-folder-sum"><span>${esc(grp.label)} (${grp.axes.length} 轴)</span><span>▾</span></summary>
                        <div class="vde-folder-body">
                            ${grp.axes.map(ax => {
                                const val = Number(s.contrastAxes?.[ax.id] || 0);
                                const lvText = ['关闭', '1 轻度', '2 显著', '3 极致'][val] || '关闭';
                                return `
                                    <div class="vde-slider-row">
                                        <div class="vde-slider-top">
                                            <span>${ax.code} ${esc(ax.label)}</span>
                                            <span class="vde-mini-badge${val > 0 ? ' is-lit' : ''}" data-vde-axis-val="${ax.id}">${lvText}</span>
                                        </div>
                                        <input type="range" min="0" max="3" step="1" value="${val}" class="vde-range" data-vde-act="contrast-axis" data-axis="${ax.id}" />
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </details>
                `).join('')}
            </div>
        `;
    }

    if (subId === 'body') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>7 大部位镜头微距特化 (UID 9425..9431)</span><span class="vde-hint">支持自由多选</span></div>
                <div class="vde-chip-wrap">
                    ${BODY_CLOSEUPS.map(b => renderUidChip(b.uid, b.label, b.desc)).join('')}
                </div>
            </div>
        `;
    }

    return `
        <div class="vde-card">
            <div class="vde-card-head"><span>声线铁律、特效与对白符号</span></div>
            ${renderUidToggleRow(0, '纯中文呻吟与主动造景总控', '默认常驻，零假名拟声与反高潮套话', { badge: '默认开' })}
            ${renderUidToggleRow(9432, '口部含物与深喉失神口糊特效', '含物期间台词转为漏风谐音与湿润吞咽')}
            ${renderUidToggleRow(9433, '场外毒舌旁观反差解说彩蛋', '段尾点缀戏外冷嘲解说彩蛋')}
            ${renderUidToggleRow(4949, 'Emoji 与对白符号总闸', '开启后可细选下方 3 类符号风格')}
            <div class="vde-sub-indent">
                ${renderUidToggleRow(4952, '拟声爱心与日常撒娇符号', 'UID 4952')}
                ${renderUidToggleRow(4953, '女性对白诱导Emoji与多色心', 'UID 4953')}
                ${renderUidToggleRow(4954, '背德绿心变色与黑桃贴纸', 'UID 4954')}
            </div>
        </div>
    `;
}

function renderLiveTempoStatusStrip() {
    const cs = getChatState();
    const tempo = cs.lastTempoState || {};
    const tierMap = {
        lurk: '暗流潜伏',
        interlude: '调味穿插',
        push: '强推进',
    };
    const tierLabel = tierMap[tempo.tier] || '暗流潜伏';
    const guideText = tempo.guidance && tempo.guidance.trim()
        ? tempo.guidance.trim()
        : '待首轮或手动判定';
    return `
        <div class="vde-tempo-strip">
            <div class="vde-tempo-info">
                <span class="vde-mini-badge is-lit">实时节奏：${esc(tierLabel)}</span>
                <span class="vde-tempo-text">${esc(guideText)}</span>
            </div>
            <button type="button" class="vde-btn-sm" data-vde-act="eval-tempo-now">⚡ 重判节奏</button>
        </div>
    `;
}

function renderTab3Content(subId) {
    const s = getSettings();
    const u = s.uidStates;
    const p = s.systemParams;
    const ntrOn = Boolean(u[9435] || u[9436]);
    const showApiTempo = s.runtimeMode !== 'worldbook';

    if (subId === 'systems') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>系统一 · 恶女模式</span><button type="button" class="vde-toggle${u[9398] ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="9398"></button></div>
                <div class="vde-row-desc">女尊高位色诱吸级、笑意控场与心理博弈（UID 9398）。</div>
                <div class="vde-sub-indent">
                    ${renderUidToggleRow(9399, '恶女四维博弈状态栏挂件', '独立开关，文末附简洁博弈面板与选项')}
                    <div class="vde-switch-row${p.evilWoman.goldDrainEnhance ? ' is-on' : ''}">
                        <div class="vde-row-txt"><div class="vde-row-title">拜金榨金与贡奴驯化加强</div></div>
                        <button type="button" class="vde-toggle${p.evilWoman.goldDrainEnhance ? ' is-on' : ''}" data-vde-act="toggle-sys-param" data-path="evilWoman.goldDrainEnhance"></button>
                    </div>
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>系统二 · 隐奸模式</span><button type="button" class="vde-toggle${u[9434] ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="9434"></button></div>
                <div class="vde-row-desc">台面寒暄与幕后隐秘越界反差（UID 9434）。</div>
                <div class="vde-chip-wrap">
                    ${[
                        ['adaptive', '自适应三轨'],
                        ['blindspot', '视线死角潜行轨'],
                        ['commonsense', '常识空气化轨'],
                        ['timestop', '时停熟睡侵入轨'],
                    ].map(([id, lbl]) => `
                        <button type="button" class="vde-chip${p.stealthSex.track === id ? ' is-on' : ''}" data-vde-act="set-sys-param" data-path="stealthSex.track" data-val="${id}">${lbl}</button>
                    `).join('')}
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>系统三 · NTR 出轨导流系统</span><button type="button" class="vde-toggle${ntrOn ? ' is-on' : ''}" data-vde-act="toggle-ntr-master"></button></div>
                <div class="vde-chip-wrap">
                    <button type="button" class="vde-chip${p.ntr.branch === 'reversible' ? ' is-on' : ''}" data-vde-act="set-ntr-branch" data-val="reversible">普通可逆博弈版 (#9435)</button>
                    <button type="button" class="vde-chip${p.ntr.branch === 'inevitable' ? ' is-on' : ''}" data-vde-act="set-ntr-branch" data-val="inevitable">宿命必然沉沦版 (#9436)</button>
                </div>
                <div class="vde-chip-wrap">
                    ${[
                        ['smart_3tier', '三档智能切换'],
                        ['lurk', '锁定暗流潜伏'],
                        ['interlude', '锁定调味穿插'],
                        ['push', '锁定强推进'],
                    ].map(([id, lbl]) => `
                        <button type="button" class="vde-chip${p.ntr.tempo === id ? ' is-on' : ''}" data-vde-act="set-sys-param" data-path="ntr.tempo" data-val="${id}">${lbl}</button>
                    `).join('')}
                </div>
                ${ntrOn && showApiTempo ? renderLiveTempoStatusStrip() : ''}
                <div class="vde-sub-indent">
                    ${renderUidToggleRow(3, '台面克制伪装+文末幕后真相折叠', '双轨信息差体验 (UID 3)')}
                    ${renderUidToggleRow(9403, '伴侣未喂饱幽怨外溢联动', '空虚发酵与暗流寻补 (UID 9403)')}
                    ${renderUidToggleRow(5383, '苦主视角专用思维链', '增强背德心理推演 (UID 5383)')}
                    <div class="vde-two-col">
                        <input type="text" class="vde-input" data-vde-sys-input="ntr.targetRole" value="${esc(p.ntr.targetRole || '')}" placeholder="敏感目标角色名（选填）" />
                        <input type="text" class="vde-input" data-vde-sys-input="ntr.rivalRole" value="${esc(p.ntr.rivalRole || '')}" placeholder="介入威胁者名（选填）" />
                    </div>
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>系统四 · NTL 倒贴猎艳系统</span><button type="button" class="vde-toggle${u[9437] ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="9437"></button></div>
                <div class="vde-chip-wrap">
                    ${[
                        ['adaptive', '双源自适应'],
                        ['hormone', '荷尔蒙碾压苦主'],
                        ['neglect', '温柔乘虚而入'],
                    ].map(([id, lbl]) => `
                        <button type="button" class="vde-chip${p.ntl.driver === id ? ' is-on' : ''}" data-vde-act="set-sys-param" data-path="ntl.driver" data-val="${id}">${lbl}</button>
                    `).join('')}
                </div>
                <div class="vde-chip-wrap">
                    ${[
                        ['natural', '三阶自然递进'],
                        ['stage1', '一阶·暗生情愫'],
                        ['stage2', '二阶·独处半推'],
                        ['stage3', '三阶·背夫倒贴'],
                    ].map(([id, lbl]) => `
                        <button type="button" class="vde-chip${p.ntl.stageLock === id ? ' is-on' : ''}" data-vde-act="set-sys-param" data-path="ntl.stageLock" data-val="${id}">${lbl}</button>
                    `).join('')}
                </div>
                ${u[9437] && showApiTempo ? renderLiveTempoStatusStrip() : ''}
                <div class="vde-sub-indent">
                    <div class="vde-switch-row${p.ntl.cuckPresentBonus ? ' is-on' : ''}">
                        <div class="vde-row-txt"><div class="vde-row-title">苦主同场/隔门瞒天过海刺激加倍</div></div>
                        <button type="button" class="vde-toggle${p.ntl.cuckPresentBonus ? ' is-on' : ''}" data-vde-act="toggle-sys-param" data-path="ntl.cuckPresentBonus"></button>
                    </div>
                    ${renderUidToggleRow(5384, '主动牛人夺妻思维链', 'UID 5384')}
                    <input type="text" class="vde-input" data-vde-sys-input="ntl.targetRole" value="${esc(p.ntl.targetRole || '')}" placeholder="指定倒贴有主目标名（选填）" />
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>系统五 · 日常桃色幸运与暗骰系统</span><button type="button" class="vde-toggle${u[9438] ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="9438"></button></div>
                <div class="vde-slider-row">
                    <div class="vde-slider-top">
                        <span>每轮暗骰触发概率</span>
                        <span class="vde-mini-badge is-lit" data-vde-peach-val>${p.peachDice.probability}%</span>
                    </div>
                    <input type="range" min="10" max="100" step="5" value="${p.peachDice.probability}" class="vde-range" data-vde-act="peach-prob" />
                </div>
                <div class="vde-chip-wrap">
                    <button type="button" class="vde-chip${p.peachDice.ceiling === 'tease_only' ? ' is-on' : ''}" data-vde-act="set-sys-param" data-path="peachDice.ceiling" data-val="tease_only">仅擦边走光贴身喜剧</button>
                    <button type="button" class="vde-chip${p.peachDice.ceiling === 'allow_sex' ? ' is-on' : ''}" data-vde-act="set-sys-param" data-path="peachDice.ceiling" data-val="allow_sex">允许顺势滑入性意外实战</button>
                </div>
                <div class="vde-sub-indent">
                    <div class="vde-switch-row${p.peachDice.enableTaskPool ? ' is-on' : ''}">
                        <div class="vde-row-txt"><div class="vde-row-title">内置外出日常羞耻小任务抽签池</div></div>
                        <button type="button" class="vde-toggle${p.peachDice.enableTaskPool ? ' is-on' : ''}" data-vde-act="toggle-sys-param" data-path="peachDice.enableTaskPool"></button>
                    </div>
                    ${renderUidToggleRow(4883, '下轮自然引入随机情趣道具', 'UID 4883')}
                </div>
            </div>
        `;
    }

    if (subId === 'outfit_base') {
        const curRule = u[2] ? '2' : (u[4881] ? '4881' : (u[4882] ? '4882' : 'off'));
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>世界书服装调度规则（四态单选）</span></div>
                <div class="vde-chip-wrap">
                    <button type="button" class="vde-chip${curRule === 'off' ? ' is-on' : ''}" data-vde-act="set-wb-outfit" data-val="off">全部关闭（独立衣柜或原装接管）</button>
                    <button type="button" class="vde-chip${curRule === '2' ? ' is-on' : ''}" data-vde-act="set-wb-outfit" data-val="2">严格原装锁定 (#2)</button>
                    <button type="button" class="vde-chip${curRule === '4881' ? ' is-on' : ''}" data-vde-act="set-wb-outfit" data-val="4881">口令触发盲盒 (#4881)</button>
                    <button type="button" class="vde-chip${curRule === '4882' ? ' is-on' : ''}" data-vde-act="set-wb-outfit" data-val="4882">进场自动盲盒 (#4882)</button>
                </div>
            </div>
            <div class="vde-card">
                <div class="vde-card-head"><span>架空制度与辅助底座</span></div>
                ${renderUidToggleRow(5382, 'RP常规色情思维链V6', 'UID 5382')}
                ${renderUidToggleRow(5390, '性付货币化社会制度', 'UID 5390')}
                ${renderUidToggleRow(4958, '小说调教机关剧场 (1572条)', 'UID 4958')}
                ${renderUidToggleRow(4959, '公开色情社会法则', 'UID 4959')}
                ${renderUidToggleRow(4679, '跨位面暗网商城法则', 'UID 4679')}
            </div>
            <div class="vde-card">
                <div class="vde-card-head"><span>横条单开模块图标显隐开关</span></div>
                <div class="vde-chip-wrap">
                    ${[
                        ['statusbar', '📊 档案'],
                        ['micro', '🎛 微操'],
                        ['wardrobe', '👗 衣柜'],
                        ['terminal', '🎲 道具'],
                        ['curtain', '👁 帷幕'],
                    ].map(([k, lbl]) => `
                        <button type="button" class="vde-chip${s.quickModuleIcons[k] ? ' is-on' : ''}" data-vde-act="toggle-quick-icon" data-key="${k}">${lbl}</button>
                    `).join('')}
                </div>
            </div>
        `;
    }

    const baseL1Ids = [4901, 4902, 4903, 4904, 4905, 4906, 4907, 4950];
    return `
        <div class="vde-card">
            <div class="vde-card-head"><span>V10 常规基础词库闸（展开细控至子池）</span></div>
            ${baseL1Ids.map(l1Uid => {
                const l1 = OUTLET_TREE.find(x => x.uid === l1Uid);
                if (!l1) return '';
                const l1On = Boolean(u[l1.uid]);
                const subOn = l1.l2.filter(x => l1On && u[x.uid]).length;
                return `
                    <details class="vde-folder" data-vde-fid="pool-${l1.uid}">
                        <summary class="vde-folder-sum">
                            <span>${esc(l1.comment)} <span class="vde-uid-tag">${subOn}/${l1.l2.length}</span></span>
                            <button type="button" class="vde-toggle${l1On ? ' is-on' : ''}" data-vde-act="toggle-uid-stop" data-uid="${l1.uid}"></button>
                        </summary>
                        <div class="vde-folder-body">
                            ${l1.l2.map(l2 => renderUidToggleRow(l2.uid, l2.comment, `${l2.token} · ${l2.count} 条指导词池`)).join('')}
                        </div>
                    </details>
                `;
            }).join('')}
        </div>
    `;
}

function renderTab4Content(subId) {
    const s = getSettings();
    if (subId === 'futa') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>扶她与伪娘词库闸</span></div>
                ${renderUidToggleRow(4941, '扶她巨根与伪娘总池', '128 条')}
                ${renderUidToggleRow(4916, '扶她专属鼓包开洞穿搭', '99 条')}
                ${renderUidToggleRow(4917, '伪娘男娘女装锁笼穿搭', '222 条')}
            </div>
        `;
    }
    if (subId === 'moms') {
        const sinoOn = Boolean(s.systemParams.abyss.sinophileWorship);
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>跨国女王与异国崇拜系</span></div>
                ${renderUidToggleRow(4908, '跨国与异种上级总闸', '控制下属跨国/异种词池总门控')}
                ${renderUidToggleRow(4942, '媚日·日妈敬语凌迟', '27 条')}
                ${renderUidToggleRow(4943, '媚韩·韩妈财阀高跟', '16 条')}
                ${renderUidToggleRow(4960, '媚白·白妈与跨国多妈统治', '14 条')}
                <div class="vde-switch-row${sinoOn ? ' is-on' : ''}">
                    <div class="vde-row-txt">
                        <div class="vde-row-title">媚华崇拜·异国美人臣服东方主人</div>
                        <div class="vde-row-desc">正向倾向强化指令</div>
                    </div>
                    <button type="button" class="vde-toggle${sinoOn ? ' is-on' : ''}" data-vde-act="toggle-sys-param" data-path="abyss.sinophileWorship"></button>
                </div>
            </div>
        `;
    }
    if (subId === 'bnwo') {
        return `
            <div class="vde-card">
                <div class="vde-card-head"><span>媚黑 BNWO 专区</span></div>
                ${renderUidToggleRow(4944, '媚黑公牛·黑妈与黑桃淫纹词池', '213 条')}
                ${renderUidToggleRow(4489, 'BNWO·BBC公牛与黑桃皇后全局模式', 'UID 4489')}
                ${renderUidToggleRow(4507, 'BNWO·黑妈扶她巨根全局模式', 'UID 4507')}
            </div>
        `;
    }
    return `
        <div class="vde-card">
            <div class="vde-card-head"><span>改造、异种与超凡深渊项</span></div>
            ${renderUidToggleRow(4936, '催眠常识改写与恶堕', '186 条')}
            ${renderUidToggleRow(4937, '母狗物化与人肉家具', '74 条')}
            ${renderUidToggleRow(4909, '人体改造与猎奇上级总闸', '控制下属改造猎奇词池总门控')}
            ${renderUidToggleRow(4945, '异种触手与魔物泌乳', '158 条')}
            ${renderUidToggleRow(4946, '人体改造与变物品器具化', '326 条')}
            ${renderUidToggleRow(4947, '时停与奇幻色情机关', '73 条')}
            ${renderUidToggleRow(4961, '超凡元素性爱微操', '33 条')}
            ${renderUidToggleRow(4110, '足穴奇幻结界·足弓第二性器', 'UID 4110')}
        </div>
        <div class="vde-card vde-redlock-zone">
            <div class="vde-card-head"><span>二级红锁高危区（开启需弹窗二次确认）</span></div>
            ${renderUidToggleRow(4948, '秀色料理词池与全局模式', '联动 UID 4948 与 UID 4074，默认关闭', { redLock: true, badge: '红锁' })}
            ${renderUidToggleRow(4951, 'R18G 残酷血腥与重口处刑', '极端猎奇高危项，默认关闭', { redLock: true, badge: '红锁' })}
        </div>
    `;
}

export function renderMainTabSplitView(activeTab, uiLocalState) {
    const s = getSettings();
    const rails = TAB_SUB_RAILS[activeTab] || TAB_SUB_RAILS.tab1;
    const activeRail = rails.some(r => r.id === s.activeSubRail[activeTab])
        ? s.activeSubRail[activeTab]
        : rails[0].id;

    let rightHtml = '';
    if (activeTab === 'tab1') rightHtml = renderTab1Content(activeRail);
    else if (activeTab === 'tab2') rightHtml = renderTab2Content(activeRail, uiLocalState);
    else if (activeTab === 'tab3') rightHtml = renderTab3Content(activeRail);
    else rightHtml = renderTab4Content(activeRail);

    return `
        <div class="vde-ac-split">
            <nav class="vde-left-rail vde-scroll" data-vde-scroll="left-rail">
                ${rails.map(r => `
                    <button type="button" class="vde-rail-btn${activeRail === r.id ? ' is-active' : ''}" data-vde-act="set-sub-rail" data-tab="${activeTab}" data-rail="${r.id}">
                        ${esc(r.label)}
                    </button>
                `).join('')}
            </nav>
            <div class="vde-right-pane vde-scroll" data-vde-scroll="right-pane">
                ${rightHtml}
            </div>
        </div>
    `;
}
