// modules/ui_modules_renderer.js — Renders the 5 standalone quick-open modules (Statusbar, Micro Director, Wardrobe, X15 Terminal, Vanessa Curtain)

import { getSettings, getChatState, ensureCharacterDossier, getCurrentCharacterName } from './storage.js';
import {
    BODY_PART_NAMES,
    CONSTITUTION_MULTIPLIERS,
    CONTRACEPTION_METHODS,
    ACHIEVEMENT_GROUPS,
    getMenstrualPhase,
    calculateConceptionProbability,
} from './desire_statusbar.js';
import {
    SCENE_SPLIT_ACTIONS,
    DIRECTION_OPTIONS,
    SPEED_OPTIONS,
    DEPTH_OPTIONS,
    CLIMAX_OPTIONS,
    ATTITUDE_OPTIONS,
    VENUE_OPTIONS,
    AFTERCARE_OPTIONS,
    buildMicroDirectivePrompt,
    countActiveMicroDirectives,
} from './micro_director.js';
import {
    OUTER_PRESETS,
    LINGERIE_PRESETS,
    HOSIERY_PRESETS,
    CONDITION_PRESETS,
    getActiveWardrobeSlot,
} from './wardrobe_manager.js';
import { X15_GADGETS, POSE_DECK_CATEGORIES } from './item_play_terminal.js';
import { getVanessaPersona } from './vanessa_persona.js';
import { esc, discoverSceneRoleNames } from './ui_tabs_renderer.js';

export function renderStatusbarModule(local) {
    const s = getSettings();
    const cs = getChatState();
    const roles = discoverSceneRoleNames();
    const charName = cs.activeDossierChar || roles[0] || getCurrentCharacterName();
    const dossier = ensureCharacterDossier(charName);
    const subTab = local.statusSubTab || 'dual';
    const flipped = Boolean(local.dualCardFlipped);
    const phase = getMenstrualPhase(dossier.cycle.day);
    const selectedMethod = local.selectedContraception || 'raw_creampie';
    const prob = calculateConceptionProbability(dossier.cycle.day, dossier.cycle.constitution, selectedMethod);

    let bodyHtml = '';
    if (subTab === 'dual') {
        const side = flipped ? 'inner' : 'surface';
        bodyHtml = `
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>${flipped ? '【里 · 私密恶堕与欲望钢印】' : '【表 · 公开身份与端庄人设】'}</span>
                    <button type="button" class="vde-btn-sm" data-vde-act="sb-flip-card">${flipped ? '↺ 翻回表面卡' : '↻ 翻至里侧卡'}</button>
                </div>
                ${!flipped ? `
                    <div class="vde-field-grid">
                        <label class="vde-field"><span>公开头衔</span><input class="vde-input" data-vde-dossier="${side}.title" value="${esc(dossier.surface.title)}" /></label>
                        <label class="vde-field"><span>日常着装印象</span><input class="vde-input" data-vde-dossier="${side}.outfitImpression" value="${esc(dossier.surface.outfitImpression)}" /></label>
                        <label class="vde-field"><span>表面对玩家态度</span><input class="vde-input" data-vde-dossier="${side}.attitudeToUser" value="${esc(dossier.surface.attitudeToUser)}" /></label>
                        <label class="vde-field">
                            <span>理智防线 (${dossier.surface.sanityDefense}%)</span>
                            <input type="range" min="0" max="100" value="${dossier.surface.sanityDefense}" class="vde-range" data-vde-dossier="surface.sanityDefense" />
                        </label>
                    </div>
                ` : `
                    <div class="vde-field-grid">
                        <label class="vde-field"><span>暗中堕落阶梯</span><input class="vde-input" data-vde-dossier="${side}.corruptionStage" value="${esc(dossier.inner.corruptionStage)}" /></label>
                        <label class="vde-field"><span>真实核心性癖</span><input class="vde-input" data-vde-dossier="${side}.coreFetish" value="${esc(dossier.inner.coreFetish)}" /></label>
                        <label class="vde-field"><span>身体淫纹/穿孔改造</span><input class="vde-input" data-vde-dossier="${side}.bodyMarks" value="${esc(dossier.inner.bodyMarks)}" /></label>
                        <label class="vde-field"><span>被握把柄</span><input class="vde-input" data-vde-dossier="${side}.leverage" value="${esc(dossier.inner.leverage)}" /></label>
                        <label class="vde-field"><span>此刻隐秘渴求</span><input class="vde-input" data-vde-dossier="${side}.secretDesire" value="${esc(dossier.inner.secretDesire)}" /></label>
                    </div>
                `}
            </div>
        `;
    } else if (subTab === 'purity') {
        const pu = dossier.purity;
        bodyHtml = `
            <div class="vde-card">
                <div class="vde-card-head"><span>纯洁度汇总档案</span></div>
                <div class="vde-two-col">
                    <label class="vde-field"><span>处女/处男状态</span><input class="vde-input" data-vde-dossier="purity.virginity" value="${esc(pu.virginity)}" /></label>
                    <label class="vde-field"><span>破处对象与情境</span><input class="vde-input" data-vde-dossier="purity.firstTimeContext" value="${esc(pu.firstTimeContext)}" /></label>
                    <label class="vde-field"><span>羞耻指数 (${pu.shameIndex})</span><input type="range" min="0" max="100" value="${pu.shameIndex}" class="vde-range" data-vde-dossier="purity.shameIndex" /></label>
                    <label class="vde-field"><span>性开放度 (${pu.openness})</span><input type="range" min="0" max="100" value="${pu.openness}" class="vde-range" data-vde-dossier="purity.openness" /></label>
                    <label class="vde-field"><span>性取向</span><input class="vde-input" data-vde-dossier="purity.orientation" value="${esc(pu.orientation)}" /></label>
                    <label class="vde-field"><span>累计次数 / 伴侣数</span>
                        <div class="vde-inline-row">
                            <input type="number" min="0" class="vde-input" data-vde-dossier="purity.sexCount" value="${pu.sexCount}" />
                            <input type="number" min="0" class="vde-input" data-vde-dossier="purity.partnerCount" value="${pu.partnerCount}" />
                        </div>
                    </label>
                    <label class="vde-field"><span>主要伴侣名单</span><input class="vde-input" data-vde-dossier="purity.mainPartners" value="${esc(pu.mainPartners)}" /></label>
                    <label class="vde-field"><span>最常体位 / 场所</span><input class="vde-input" data-vde-dossier="purity.favoritePose" value="${esc(pu.favoritePose)}" /></label>
                </div>
            </div>
            <div class="vde-card">
                <div class="vde-card-head"><span>12 部位「初见态 vs 当前开发态」大调查</span></div>
                <div class="vde-parts-grid">
                    ${BODY_PART_NAMES.map(part => {
                        const rec = dossier.bodyParts[part] || { level: 0, initial: '', current: '' };
                        return `
                            <div class="vde-part-card">
                                <div class="vde-part-top">
                                    <strong>${esc(part)}</strong>
                                    <button type="button" class="vde-mini-badge is-lit" data-vde-act="sb-part-lv" data-part="${esc(part)}" title="点击递增开发度 Lv.0-5">Lv.${rec.level}</button>
                                </div>
                                <div class="vde-row-desc">初见：${esc(rec.initial)}</div>
                                <input type="text" class="vde-input vde-input-sm" data-vde-part-cur="${esc(part)}" value="${esc(rec.current)}" />
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    } else if (subTab === 'cycle') {
        bodyHtml = `
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>生理周期：第 ${phase.day} / 28 天 · ${esc(phase.label)}</span>
                    <button type="button" class="vde-btn-sm" data-vde-act="sb-advance-day">+1 天</button>
                </div>
                <div class="vde-cycle-strip">
                    <span class="vde-cycle-seg${phase.phaseId === 'menstrual' ? ' is-now' : ''}">1-5 月经</span>
                    <span class="vde-cycle-seg${phase.phaseId === 'follicular' ? ' is-now' : ''}">6-11 卵泡安全</span>
                    <span class="vde-cycle-seg is-danger-seg${phase.phaseId === 'ovulation' ? ' is-now' : ''}">12-16 排卵危险</span>
                    <span class="vde-cycle-seg${phase.phaseId === 'luteal' ? ' is-now' : ''}">17-28 黄体安全</span>
                </div>
                <div class="vde-chip-wrap">
                    ${Object.values(CONSTITUTION_MULTIPLIERS).map(c => `
                        <button type="button" class="vde-chip${dossier.cycle.constitution === c.id ? ' is-on' : ''}" data-vde-act="sb-set-const" data-val="${c.id}">${esc(c.label)}</button>
                    `).join('')}
                </div>
                <div class="vde-switch-row${s.syncCycleToPrompt ? ' is-on' : ''}">
                    <div class="vde-row-txt"><div class="vde-row-title">将当前生理期与受孕风险同步给正文 AI</div></div>
                    <button type="button" class="vde-toggle${s.syncCycleToPrompt ? ' is-on' : ''}" data-vde-act="toggle-setting" data-key="syncCycleToPrompt"></button>
                </div>
            </div>
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>受孕判定演算器</span>
                    <span class="vde-mini-badge is-lit">本次概率 ${prob.percentText}</span>
                </div>
                <div class="vde-chip-wrap">
                    ${CONTRACEPTION_METHODS.map(m => `
                        <button type="button" class="vde-chip${selectedMethod === m.id ? ' is-on' : ''}" data-vde-act="sb-pick-method" data-val="${m.id}">${esc(m.label)}</button>
                    `).join('')}
                </div>
                <div class="vde-inline-row">
                    <button type="button" class="vde-btn vde-btn-primary" style="flex:1;" data-vde-act="sb-record-ejac">记录一次亲密排精并投掷检定</button>
                    <button type="button" class="vde-btn-sm" data-vde-act="sb-toggle-preg">${dossier.cycle.pregnant ? ('妊娠第 ' + dossier.cycle.pregnantWeeks + ' 周') : '未孕'}</button>
                </div>
                <div class="vde-list">
                    ${(dossier.cycle.records || []).slice(0, 6).map(r => `
                        <div class="vde-list-item">
                            <span>第${r.day}天 ${esc(r.phaseLabel)} · ${esc(r.methodLabel)}</span>
                            <span class="vde-mini-badge${r.conceived ? ' is-danger' : ''}">${r.conceived ? '受孕命中' : ('未中 ' + r.percentText)}</span>
                        </div>
                    `).join('') || '<div class="vde-empty">尚未记录排精演算事件</div>'}
                </div>
            </div>
        `;
    } else {
        const unlockedSet = new Set(cs.unlockedAchievements || []);
        const totalAch = ACHIEVEMENT_GROUPS.reduce((sum, g) => sum + g.items.length, 0) + (cs.customAchievements?.length || 0);
        bodyHtml = `
            <div class="vde-card">
                <div class="vde-card-head"><span>性事履历与私会约定</span></div>
                <div class="vde-inline-row">
                    <input type="text" class="vde-input" data-vde-role="cal-summary" placeholder="记一笔已发生性事或私会约定..." />
                    <button type="button" class="vde-btn-sm" data-vde-act="sb-add-cal" data-status="done">+ 履历</button>
                    <button type="button" class="vde-btn-sm" data-vde-act="sb-add-cal" data-status="planned">+ 约定</button>
                </div>
                <div class="vde-list">
                    ${(cs.calendarEvents || []).slice(0, 8).map(ev => `
                        <div class="vde-list-item">
                            <span><span class="vde-mini-badge">${ev.status === 'planned' ? '约定' : '履历'}</span> ${esc(ev.dateLabel)} · ${esc(ev.summary)}</span>
                        </div>
                    `).join('') || '<div class="vde-empty">暂无性事履历或未发生私会约定</div>'}
                </div>
            </div>
            <div class="vde-card">
                <div class="vde-card-head"><span>色情成就图鉴墙</span><span class="vde-mini-badge is-lit">已解锁 ${unlockedSet.size} / ${totalAch}</span></div>
                ${ACHIEVEMENT_GROUPS.map((grp, idx) => {
                    const hit = grp.items.filter(x => unlockedSet.has(x.id)).length;
                    return `
                        <details class="vde-folder" data-vde-fid="ach-${grp.id}"${idx === 0 ? ' open' : ''}>
                            <summary class="vde-folder-sum"><span>${esc(grp.label)} (${hit}/${grp.items.length})</span><span>▾</span></summary>
                            <div class="vde-folder-body vde-chip-wrap">
                                ${grp.items.map(ach => {
                                    const ok = unlockedSet.has(ach.id);
                                    return `
                                        <button type="button" class="vde-chip${ok ? ' is-on' : ''}" data-vde-act="sb-toggle-ach" data-ach="${ach.id}" title="${esc(ach.desc)}">
                                            <span>${ok ? '★' : '☆'}</span><span>${esc(ach.name)}</span>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </details>
                    `;
                }).join('')}
            </div>
        `;
    }

    return `
        <div class="vde-mod-wrap vde-scroll" data-vde-scroll="mod-pane">
            <div class="vde-inline-row" style="justify-content:space-between;">
                <div class="vde-chip-wrap">
                    ${roles.map(r => `<button type="button" class="vde-chip${r === charName ? ' is-on' : ''}" data-vde-act="sb-pick-char" data-char="${esc(r)}">${esc(r)}</button>`).join('')}
                </div>
                <button type="button" class="vde-btn-sm" data-vde-act="sb-api-scan">🔄 副API扫描刷新</button>
            </div>
            <div class="vde-subtabs">
                <button type="button" class="vde-subtab${subTab === 'dual' ? ' is-active' : ''}" data-vde-act="sb-tab" data-val="dual">表/里双面卡</button>
                <button type="button" class="vde-subtab${subTab === 'purity' ? ' is-active' : ''}" data-vde-act="sb-tab" data-val="purity">纯洁与12部位</button>
                <button type="button" class="vde-subtab${subTab === 'cycle' ? ' is-active' : ''}" data-vde-act="sb-tab" data-val="cycle">生理与受孕</button>
                <button type="button" class="vde-subtab${subTab === 'calendar' ? ' is-active' : ''}" data-vde-act="sb-tab" data-val="calendar">日历成就墙</button>
            </div>
            ${bodyHtml}
        </div>
    `;
}

export function renderMicroModule() {
    const m = getChatState().microState;
    const preview = buildMicroDirectivePrompt(m);
    const activeCnt = countActiveMicroDirectives(m);

    return `
        <div class="vde-mod-wrap vde-scroll" data-vde-scroll="mod-pane">
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>🎛 床笫与修罗场微操台（已装配 ${activeCnt} 项）</span>
                    <div class="vde-inline-row">
                        <button type="button" class="vde-chip${m.locked ? ' is-on' : ''}" data-vde-act="micro-toggle-lock">${m.locked ? '🔒 跨轮锁定' : '🔥 单发即焚'}</button>
                        <button type="button" class="vde-btn-sm" data-vde-act="micro-clear">一键清空</button>
                    </div>
                </div>
                <div class="vde-preview-box">${preview ? esc(preview) : '当前未装配微操指令，点击下方胶囊即时组合下一轮导演提示。'}</div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>1 · 修罗场分合与急停</span></div>
                <div class="vde-chip-wrap">
                    ${SCENE_SPLIT_ACTIONS.map(a => `<button type="button" class="vde-chip${m.sceneAction === a.id ? ' is-on' : ''}" data-vde-act="micro-set" data-field="sceneAction" data-val="${a.id}">${esc(a.label)}</button>`).join('')}
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>2 · 实时换挡杆（方向 / 速度 / 深度 / 高潮排精）</span></div>
                <div class="vde-chip-wrap">
                    ${DIRECTION_OPTIONS.map(o => `<button type="button" class="vde-chip${m.direction === o.id ? ' is-on' : ''}" data-vde-act="micro-set" data-field="direction" data-val="${o.id}">${esc(o.label)}</button>`).join('')}
                </div>
                <div class="vde-chip-wrap">
                    ${SPEED_OPTIONS.map(o => `<button type="button" class="vde-chip${m.speed === o.id ? ' is-on' : ''}" data-vde-act="micro-set" data-field="speed" data-val="${o.id}">速:${esc(o.label)}</button>`).join('')}
                </div>
                <div class="vde-chip-wrap">
                    ${DEPTH_OPTIONS.map(o => `<button type="button" class="vde-chip${m.depth === o.id ? ' is-on' : ''}" data-vde-act="micro-set" data-field="depth" data-val="${o.id}">深:${esc(o.label)}</button>`).join('')}
                </div>
                <div class="vde-chip-wrap">
                    ${CLIMAX_OPTIONS.map(o => `<button type="button" class="vde-chip${m.climax === o.id ? ' is-on' : ''}" data-vde-act="micro-set" data-field="climax" data-val="${o.id}">${esc(o.label)}</button>`).join('')}
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>3 · 本轮角色回应态度（14 选 1）</span></div>
                <div class="vde-chip-wrap">
                    ${ATTITUDE_OPTIONS.map(att => `<button type="button" class="vde-chip${m.attitude === att ? ' is-on' : ''}" data-vde-act="micro-set" data-field="attitude" data-val="${esc(att)}">${esc(att)}</button>`).join('')}
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>4 · 场地交互、镜面借力与事后温存</span></div>
                <div class="vde-chip-wrap">
                    ${VENUE_OPTIONS.map(v => `<button type="button" class="vde-chip${m.venue === v ? ' is-on' : ''}" data-vde-act="micro-set" data-field="venue" data-val="${esc(v)}">${esc(v)}</button>`).join('')}
                </div>
                <div class="vde-chip-wrap">
                    <button type="button" class="vde-chip${m.mirrorView ? ' is-on' : ''}" data-vde-act="micro-toggle-bool" data-field="mirrorView">镜面/水面反射迫视</button>
                    <button type="button" class="vde-chip${m.furnitureUse ? ' is-on' : ''}" data-vde-act="micro-toggle-bool" data-field="furnitureUse">就地借身边家具换姿</button>
                </div>
                <div class="vde-chip-wrap">
                    ${AFTERCARE_OPTIONS.map(a => `<button type="button" class="vde-chip${m.aftercare === a ? ' is-on' : ''}" data-vde-act="micro-set" data-field="aftercare" data-val="${esc(a)}">${esc(a)}</button>`).join('')}
                </div>
                <input type="text" class="vde-input" data-vde-role="micro-custom-note" value="${esc(m.customNote || '')}" placeholder="附加自定义单轮导演暗令（选填）..." />
            </div>

            ${(m.queuedItems.length > 0 || m.queuedPoses.length > 0) ? `
                <div class="vde-card">
                    <div class="vde-card-head"><span>来自 X15 终端的待投递队列</span></div>
                    <div class="vde-chip-wrap">
                        ${m.queuedItems.map(it => `<button type="button" class="vde-chip is-on" data-vde-act="micro-rm-item" data-id="${esc(it.id)}">🎁 ${esc(it.name)} ×</button>`).join('')}
                        ${m.queuedPoses.map(p => `<button type="button" class="vde-chip is-on" data-vde-act="micro-rm-pose" data-id="${esc(p.id)}">🔥 ${esc(p.name)} ×</button>`).join('')}
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

export function renderWardrobeModule(local) {
    const w = getChatState().wardrobe;
    const slot = getActiveWardrobeSlot();
    const savedOutfits = local.savedOutfits || [];

    return `
        <div class="vde-mod-wrap vde-scroll" data-vde-scroll="mod-pane">
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>👗 独立穿搭与内衣衣柜（纯服装零剧本）</span>
                    <button type="button" class="vde-toggle${w.lockInject ? ' is-on' : ''}" data-vde-act="wd-toggle-lock" aria-label="衣柜锁定注入"></button>
                </div>
                <div class="vde-inline-row" style="justify-content:space-between;">
                    <div class="vde-chip-wrap">
                        <button type="button" class="vde-chip${w.target === 'character' ? ' is-on' : ''}" data-vde-act="wd-target" data-val="character">角色着装 (${esc(w.selectedChar || getCurrentCharacterName())})</button>
                        <button type="button" class="vde-chip${w.target === 'user' ? ' is-on' : ''}" data-vde-act="wd-target" data-val="user">{{user}} 着装</button>
                    </div>
                    <span class="vde-mini-badge${w.lockInject ? ' is-lit' : ''}">${w.lockInject ? '锁定注入生效' : '未锁定·零注入'}</span>
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>1 · 外穿主装槽 (${OUTER_PRESETS.length} 预设)</span></div>
                <div class="vde-chip-wrap">
                    ${OUTER_PRESETS.map(p => `<button type="button" class="vde-chip${slot.outer === p.text ? ' is-on' : ''}" data-vde-act="wd-preset" data-slot="outer" data-id="${p.id}">${esc(p.name)}</button>`).join('')}
                </div>
                <textarea class="vde-textarea" rows="2" data-vde-wd-field="outer" placeholder="自由编辑纯外装剪裁与材质描写...">${esc(slot.outer)}</textarea>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>2 · 胸罩与内裤槽</span></div>
                <div class="vde-chip-wrap">
                    ${LINGERIE_PRESETS.map(p => `<button type="button" class="vde-chip${slot.lingerie === p.text ? ' is-on' : ''}" data-vde-act="wd-preset" data-slot="lingerie" data-id="${p.id}">${esc(p.name)}</button>`).join('')}
                </div>
                <textarea class="vde-textarea" rows="2" data-vde-wd-field="lingerie" placeholder="自由编辑贴身内衣裤描写...">${esc(slot.lingerie)}</textarea>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>3 · 丝袜与鞋靴槽</span></div>
                <div class="vde-chip-wrap">
                    ${HOSIERY_PRESETS.map(p => `<button type="button" class="vde-chip${slot.hosiery === p.text ? ' is-on' : ''}" data-vde-act="wd-preset" data-slot="hosiery" data-id="${p.id}">${esc(p.name)}</button>`).join('')}
                </div>
                <textarea class="vde-textarea" rows="2" data-vde-wd-field="hosiery" placeholder="自由编辑丝袜厚度、材质与鞋靴款式...">${esc(slot.hosiery)}</textarea>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>4 · 当前着装状态</span></div>
                <div class="vde-chip-wrap">
                    ${CONDITION_PRESETS.map(c => `<button type="button" class="vde-chip${slot.condition === c ? ' is-on' : ''}" data-vde-act="wd-cond" data-val="${esc(c)}">${esc(c)}</button>`).join('')}
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head"><span>已存命名套装 (IndexedDB 本地持久化)</span></div>
                <div class="vde-inline-row">
                    <input type="text" class="vde-input" data-vde-role="wd-save-name" placeholder="给当前四槽搭配起个套装名..." />
                    <button type="button" class="vde-btn" data-vde-act="wd-save-outfit">💾 保存套装</button>
                </div>
                <div class="vde-list">
                    ${savedOutfits.map(o => `
                        <div class="vde-list-item">
                            <span>${esc(o.name)}</span>
                            <div class="vde-inline-row">
                                <button type="button" class="vde-btn-sm" data-vde-act="wd-load-outfit" data-id="${esc(o.id)}">载入</button>
                                <button type="button" class="vde-btn-sm" data-vde-act="wd-del-outfit" data-id="${esc(o.id)}">删</button>
                            </div>
                        </div>
                    `).join('') || '<div class="vde-empty">暂无自定义已存套装</div>'}
                </div>
            </div>
        </div>
    `;
}

export function renderTerminalModule(local) {
    const activeCat = local.terminalPoseCat || 'duo_poses';
    const catObj = POSE_DECK_CATEGORIES.find(c => c.id === activeCat) || POSE_DECK_CATEGORIES[0];

    return `
        <div class="vde-mod-wrap vde-scroll" data-vde-scroll="mod-pane">
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>🎲 X15 定制货物盲盒 (${X15_GADGETS.length} 件奇物)</span>
                    <button type="button" class="vde-btn vde-btn-primary" data-vde-act="term-roll-gadget">随机抽盲盒</button>
                </div>
                ${local.lastGadget ? `
                    <div class="vde-highlight-box">
                        <div class="vde-row-title">🎁 抽中：${esc(local.lastGadget.name)} <span class="vde-mini-badge">${esc(local.lastGadget.tier)}</span></div>
                        <div class="vde-row-desc">${esc(local.lastGadget.effect)}</div>
                        <button type="button" class="vde-btn-sm" data-vde-act="term-push-gadget" data-id="${local.lastGadget.id}">推入下一轮微操队列</button>
                    </div>
                ` : ''}
                <details class="vde-folder" data-vde-fid="term-x15" open>
                    <summary class="vde-folder-sum"><span>点选任意 X15 道具直接投放</span><span>▾</span></summary>
                    <div class="vde-folder-body vde-chip-wrap">
                        ${X15_GADGETS.map(g => `<button type="button" class="vde-chip" data-vde-act="term-push-gadget" data-id="${g.id}" title="${esc(g.effect)}">${esc(g.name)}</button>`).join('')}
                    </div>
                </details>
            </div>

            <div class="vde-card">
                <div class="vde-card-head">
                    <span>体位与玩法灵感抽卡器 (58 款)</span>
                    <button type="button" class="vde-btn vde-btn-primary" data-vde-act="term-roll-pose">随机抽体位</button>
                </div>
                ${local.lastPose ? `
                    <div class="vde-highlight-box">
                        <div class="vde-row-title">🔥 抽中：${esc(local.lastPose.name)}</div>
                        <div class="vde-row-desc">${esc(local.lastPose.brief)}</div>
                        <button type="button" class="vde-btn-sm" data-vde-act="term-push-pose" data-id="${local.lastPose.id}">加入下一轮微操队列</button>
                    </div>
                ` : ''}
                <div class="vde-chip-wrap">
                    ${POSE_DECK_CATEGORIES.map(c => `<button type="button" class="vde-chip${c.id === activeCat ? ' is-on' : ''}" data-vde-act="term-pose-cat" data-cat="${c.id}">${esc(c.label)}</button>`).join('')}
                </div>
                <div class="vde-chip-wrap">
                    ${catObj.items.map(p => `<button type="button" class="vde-chip" data-vde-act="term-push-pose" data-id="${p.id}" title="${esc(p.brief)}">${esc(p.name)}</button>`).join('')}
                </div>
            </div>
        </div>
    `;
}

export function renderCurtainModule(local) {
    const s = getSettings();
    const cs = getChatState();
    const persona = getVanessaPersona();

    return `
        <div class="vde-mod-wrap vde-scroll" data-vde-scroll="mod-pane">
            <div class="vde-card">
                <div class="vde-card-head">
                    <span>幕后平行世界追踪 (&lt;parallel_world&gt;)</span>
                    <button type="button" class="vde-toggle${s.parallelWorldInMain ? ' is-on' : ''}" data-vde-act="toggle-setting" data-key="parallelWorldInMain"></button>
                </div>
                <div class="vde-row-desc">开启后请求正文附带场外关联角色隐秘动态，自动清洗正文标签并归档于此，严守知情权隔离。</div>
                <div class="vde-list">
                    ${(cs.parallelWorldLogs || []).slice(0, 6).map(log => `
                        <div class="vde-parallel-card">
                            <div class="vde-row-desc">楼层 #${log.floorId >= 0 ? log.floorId : '旁路'}</div>
                            <div>${esc(log.content)}</div>
                        </div>
                    `).join('') || '<div class="vde-empty">暂无幕后平行世界记录</div>'}
                </div>
            </div>

            <div class="vde-card">
                <div class="vde-card-head">
                    <span style="display:inline-flex;align-items:center;gap:6px;">
                        <img src="${persona.avatarUrl}" alt="${esc(persona.name)}" class="vde-mini-ava" />
                        <span>${esc(persona.name)} · ${esc(persona.title)}</span>
                    </span>
                    <button type="button" class="vde-btn-sm" data-vde-act="vanessa-clear-chat">清侧聊</button>
                </div>
                <div class="vde-slider-row">
                    <div class="vde-slider-top">
                        <span>梵妮莎联动·楼层低语触发概率</span>
                        <span class="vde-mini-badge is-lit">${s.vanessaWhisperProb}%</span>
                    </div>
                    <input type="range" min="0" max="100" step="5" value="${s.vanessaWhisperProb}" class="vde-range" data-vde-act="vanessa-prob" />
                </div>
                <div class="vde-chat-box vde-scroll" data-vde-scroll="vanessa-chat">
                    ${(cs.vanessaChat || []).map(msg => `
                        <div class="vde-chat-msg ${msg.role === 'user' ? 'is-user' : 'is-ai'}">
                            <div class="vde-chat-text">${esc(msg.text)}</div>
                            ${Array.isArray(msg.chips) && msg.chips.length > 0 ? `
                                <div class="vde-chip-wrap" style="margin-top:6px;">
                                    ${msg.chips.map(ch => `
                                        <button type="button" class="vde-chip is-on" data-vde-act="vanessa-use-chip" data-chip="${esc(ch)}">✦ ${esc(ch)}</button>
                                    `).join('')}
                                </div>
                            ` : ''}
                        </div>
                    `).join('') || '<div class="vde-empty">这里是独立于主线之外的帷幕侧窗，与梵妮莎商议剧本绝不写入主聊天记录。</div>'}
                </div>
                <div class="vde-inline-row">
                    <input type="text" class="vde-input" data-vde-role="vanessa-input" value="${esc(local.vanessaDraft || '')}" placeholder="问问梵妮莎下一步怎么撬开防线..." />
                    <button type="button" class="vde-btn vde-btn-primary" data-vde-act="vanessa-send"${local.vanessaBusy ? ' disabled' : ''}>${local.vanessaBusy ? '思索中' : '密谋'}</button>
                </div>
            </div>
        </div>
    `;
}
