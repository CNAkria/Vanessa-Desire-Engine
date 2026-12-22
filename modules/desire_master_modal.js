// modules/desire_master_modal.js — Centered safe-area A+C Desire Master Control Modal (#vde-master-modal)
// Includes: 4-mode API bar, 4 master tabs, 14 system suites with expandable sub-entries,
// 11x50 worldbook outlet tree + live reader/editor + decoupled outfit/accessory pinning + 575 outfit search + red-lock confirm

import { userState, saveState } from './storage.js';
import {
    TAB1_SUBJECT_SPEC,
    PROSE_STYLE_FOLDERS,
    PROSE_STYLES,
    PERSONA_VOICES,
    FLIRT_TONES,
    CONTRAST_AXES_GROUPS,
    BODY_CLOSEUPS,
    VOICE_AND_SYMBOL_FX,
    SYSTEM_SUITES_14,
    OUTFIT_MODES_4,
    OUTLET_TREE_11X50,
    ABYSS_POOLS_4,
    V10_4_UID_LABELS,
} from './desire_data/v10_4_registry.js';
import { OUTFIT_MANAGER_575 } from './desire_data/x15_and_gacha_data.js';
import {
    DesireEngine,
    DESIRE_API_MODE_META,
    getDesireState,
} from './desire_engine.js';
import {
    getDesireWorldbookStatus,
    detectAndBindDesireWorldbook,
    setManualDesireWorldbook,
    readEntryByUid,
    updateEntryByUid,
    listDesireWorldbookEntries,
} from './desire_worldbook_bridge.js';
import { syncDesirePrompts } from './desire_prompt_composer.js';

export const VDE_MASTER_MODAL_ID = 'vde-master-modal';
export const VDE_MASTER_BACKDROP_ID = 'vde-master-backdrop';

const EMOJI_SUB_UIDS = [4952, 4953, 4954];
const CONTRAST_LVL_NAMES = ['关', '轻', '明', '极'];
const ACCESSORY_HINT_RE = /手套|袖套|眼镜|眼罩|头纱|发箍|丝袜|连裤袜|过膝袜|鞋|靴|高跟|项圈|口球|腿环|脚链|足|配饰/;

function esc(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function isOutfitOrAccessoryEntry(entry) {
    if (!entry) return { isOutfit: false, isAccessory: false };
    const title = String(entry.comment || '');
    const keys = [...(entry.key || []), ...(entry.keysecondary || [])].join(' ');
    const isL1_2 = keys.includes('⟦L1_2⟧') || keys.includes('⟦L2_2_');
    const isL1_3 = keys.includes('⟦L1_3⟧') || keys.includes('⟦L2_3_');
    const hitAcc = isL1_3 || ACCESSORY_HINT_RE.test(title);
    const hitOut = isL1_2 || /服装|穿搭|制服|裙|衣|旗袍|女仆|水手|泳装|睡衣|外穿|着装/.test(title);
    return { isOutfit: hitOut || hitAcc, isAccessory: hitAcc || hitOut };
}

export const DesireMasterModal = {
    isOpen: false,
    vvHandler: null,
    toastTimer: null,
    onRefreshHost: null,
    local: {
        proseQuery: '',
        outfit575Open: false,
        outfit575Query: '',
        wbQuery: '',
        wbL2Token: '',
        wbL2Label: '',
        wbPage: 1,
        wbListResult: null,
        wbLoading: false,
        editorOpen: false,
        editorEntry: null,
        editorStatus: '',
        redLockPrompt: null, // { title, desc, onConfirm }
        expandedSuites: {},
        expandedL1: {},
        apiTestStatus: '',
        apiModelList: [],
    },

    configure({ onRefreshHost = null } = {}) {
        this.onRefreshHost = onRefreshHost;
    },

    open(initialTab = null) {
        if (typeof document === 'undefined') return;
        const de = getDesireState();
        if (initialTab && ['tab1', 'tab2', 'tab3', 'tab4'].includes(initialTab)) {
            de.uiState.masterTab = initialTab;
        }
        this.isOpen = true;
        this.mountAndRender();
        this.bindVisualViewport();
        detectAndBindDesireWorldbook({ forceRefresh: false }).then(() => {
            if (this.isOpen) this.renderBody();
        }).catch(() => {});
    },

    close() {
        this.isOpen = false;
        this.unbindVisualViewport();
        if (typeof document !== 'undefined') {
            document.getElementById(VDE_MASTER_MODAL_ID)?.remove();
            document.getElementById(VDE_MASTER_BACKDROP_ID)?.remove();
        }
        this.onRefreshHost?.();
    },

    destroy() {
        this.close();
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
    },

    showToast(msg) {
        if (typeof document === 'undefined') return;
        const el = document.getElementById('vde-master-toast');
        if (!el) return;
        el.textContent = String(msg || '').replace(/[\uFF01\u0021]/g, '');
        el.classList.add('is-show');
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            this.toastTimer = null;
            el.classList.remove('is-show');
        }, 2000);
    },

    bindVisualViewport() {
        if (typeof window === 'undefined' || !window.visualViewport) return;
        this.unbindVisualViewport();
        this.vvHandler = () => this.applySafeAreaViewport();
        window.visualViewport.addEventListener('resize', this.vvHandler);
        window.visualViewport.addEventListener('scroll', this.vvHandler);
        this.applySafeAreaViewport();
    },

    unbindVisualViewport() {
        if (typeof window !== 'undefined' && window.visualViewport && this.vvHandler) {
            window.visualViewport.removeEventListener('resize', this.vvHandler);
            window.visualViewport.removeEventListener('scroll', this.vvHandler);
        }
        this.vvHandler = null;
    },

    applySafeAreaViewport() {
        if (typeof document === 'undefined' || typeof window === 'undefined') return;
        const modal = document.getElementById(VDE_MASTER_MODAL_ID);
        if (!modal) return;
        const vv = window.visualViewport;
        if (!vv) return;
        const topSafe = Math.max(52, Math.round(vv.offsetTop + 10));
        const availH = Math.max(260, Math.round(vv.height - topSafe - 12));
        modal.style.top = `${topSafe}px`;
        modal.style.maxHeight = `${availH}px`;
        modal.style.height = `${availH}px`;
    },

    mountAndRender() {
        if (typeof document === 'undefined') return;
        let backdrop = document.getElementById(VDE_MASTER_BACKDROP_ID);
        if (!backdrop) {
            backdrop = document.createElement('div');
            backdrop.id = VDE_MASTER_BACKDROP_ID;
            backdrop.className = 'vde-modal-backdrop';
            backdrop.addEventListener('click', () => this.close());
            document.body.appendChild(backdrop);
        }

        let modal = document.getElementById(VDE_MASTER_MODAL_ID);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = VDE_MASTER_MODAL_ID;
            modal.className = 'vde-master-modal notranslate';
            modal.setAttribute('translate', 'no');
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.addEventListener('click', (e) => e.stopPropagation());
            this.bindDelegatedEvents(modal);
            document.body.appendChild(modal);
        }
        this.renderBody();
    },

    getLeftRailItems(tabId) {
        if (tabId === 'tab1') {
            return [
                { id: 'gaze',  label: '凝视主动' },
                { id: 'power', label: '权力护栏' },
                { id: 'cot',   label: '思维立场' },
                { id: 'block', label: '禁涩名单' },
            ];
        }
        if (tabId === 'tab2') {
            return [
                { id: 'prose',    label: '文风底色' },
                { id: 'voice',    label: '12语态' },
                { id: 'flirt',    label: '情话反差' },
                { id: 'closeup',  label: '部位声线' },
            ];
        }
        if (tabId === 'tab3') {
            return [
                { id: 'shelfA', label: '架A·剧情(7)' },
                { id: 'shelfB', label: '架B·法则(7)' },
                { id: 'all14',  label: '全部(14)' },
            ];
        }
        return [
            { id: 'outfit', label: '服装换装' },
            { id: 'outlet', label: '11×50词库' },
            { id: 'abyss',  label: '深渊四池' },
        ];
    },

    buildMasterHtml() {
        const de = getDesireState();
        const wb = getDesireWorldbookStatus();
        const tabId = de.uiState.masterTab || 'tab1';
        const leftItems = this.getLeftRailItems(tabId);
        let leftId = de.uiState.masterLeft?.[tabId] || leftItems[0].id;
        if (!leftItems.some(x => x.id === leftId)) leftId = leftItems[0].id;

        const bookOpts = [
            `<option value="">自动探测 (${esc(wb.linked ? wb.bookName : '未挂载V10书')})</option>`,
            ...wb.availableBooks.map(n => `<option value="${esc(n)}"${de.boundWorldbookName === n ? ' selected' : ''}>${esc(n)}</option>`),
        ].join('');

        const apiModeHtml = Object.entries(DESIRE_API_MODE_META).map(([modeId, meta]) => `
            <button type="button" class="vde-api-pill${de.apiMode === modeId ? ' is-on' : ''}" data-vde-act="set-api-mode" data-val="${modeId}" title="${esc(meta.label)}">${esc(meta.short)}</button>
        `).join('');

        const dedicatedBox = de.apiMode === 'dedicated' ? `
            <div class="vde-ded-api-bar">
                <select class="vde-input-sm" data-vde-field="dedicatedApi.apiType" style="width:94px;">
                    <option value="openai"${de.dedicatedApi.apiType !== 'native' ? ' selected' : ''}>OpenAI</option>
                    <option value="native"${de.dedicatedApi.apiType === 'native' ? ' selected' : ''}>Gemini原生</option>
                </select>
                <input type="text" class="vde-input-sm" data-vde-field="dedicatedApi.baseUrl" value="${esc(de.dedicatedApi.baseUrl)}" placeholder="Base URL (https://.../v1)" style="flex:1.2; min-width:110px;" />
                <input type="password" class="vde-input-sm" data-vde-field="dedicatedApi.apiKey" value="${esc(de.dedicatedApi.apiKey)}" placeholder="API Key" style="flex:1; min-width:90px;" />
                <input type="text" class="vde-input-sm" data-vde-field="dedicatedApi.model" value="${esc(de.dedicatedApi.model)}" placeholder="模型名" style="flex:0.9; min-width:90px;" />
                <button type="button" class="vde-btn-xs" data-vde-act="ded-fetch-models">拉取模型</button>
                <button type="button" class="vde-btn-xs" data-vde-act="ded-test-api">测试连接</button>
                ${this.local.apiModelList.length > 0 ? `
                    <select class="vde-input-sm" data-vde-act-change="ded-pick-model" style="width:100%;">
                        <option value="">-- 选择已拉取模型 (${this.local.apiModelList.length}) --</option>
                        ${this.local.apiModelList.map(m => `<option value="${esc(m)}"${de.dedicatedApi.model === m ? ' selected' : ''}>${esc(m)}</option>`).join('')}
                    </select>
                ` : ''}
                ${this.local.apiTestStatus ? `<div class="vde-hint-line" style="width:100%;">${esc(this.local.apiTestStatus)}</div>` : ''}
            </div>
        ` : '';

        return `
            <div class="vde-mm-header">
                <div class="vde-mm-title-row">
                    <span class="vde-mm-title">🦋 梵妮莎的欲望引擎 <small>v1.1.1</small></span>
                    <div class="vde-mm-head-actions">
                        <button type="button" class="vde-btn-xs vde-btn-warn" data-vde-act="reset-v9">↺ 一键恢复 V9 默认基线</button>
                        <button type="button" class="vde-mm-close" data-vde-act="close-modal" aria-label="关闭总控台">✕</button>
                    </div>
                </div>
                <div class="vde-mm-wb-row">
                    <span class="vde-wb-dot ${wb.linked ? 'is-ok' : ''}"></span>
                    <select class="vde-input-sm" data-vde-act-change="select-wb" style="flex:1; min-width:0;">${bookOpts}</select>
                    <button type="button" class="vde-btn-xs" data-vde-act="rescan-wb">重扫世界书</button>
                </div>
                <div class="vde-mm-api-row">
                    <span class="vde-mm-lbl">后台API:</span>
                    <div class="vde-api-pill-group">${apiModeHtml}</div>
                </div>
                ${dedicatedBox}
                <div class="vde-mm-tabs">
                    <button type="button" class="vde-mm-tab${tabId === 'tab1' ? ' is-active' : ''}" data-vde-act="set-master-tab" data-val="tab1">① 主体与护栏</button>
                    <button type="button" class="vde-mm-tab${tabId === 'tab2' ? ' is-active' : ''}" data-vde-act="set-master-tab" data-val="tab2">② 风格·情话·镜头</button>
                    <button type="button" class="vde-mm-tab${tabId === 'tab3' ? ' is-active' : ''}" data-vde-act="set-master-tab" data-val="tab3">③ 十四大系统</button>
                    <button type="button" class="vde-mm-tab${tabId === 'tab4' ? ' is-active' : ''}" data-vde-act="set-master-tab" data-val="tab4">④ 词库·原文·深渊</button>
                </div>
            </div>
            <div class="vde-mm-ac-body">
                <nav class="vde-mm-left-rail">
                    ${leftItems.map(it => `
                        <button type="button" class="vde-left-btn${leftId === it.id ? ' is-active' : ''}" data-vde-act="set-left-tab" data-val="${it.id}">${esc(it.label)}</button>
                    `).join('')}
                </nav>
                <main class="vde-mm-canvas" id="vde-mm-canvas">
                    ${this.renderCanvasContent(tabId, leftId)}
                </main>
            </div>
            ${this.local.editorOpen && this.local.editorEntry ? this.renderEntryEditorSheet() : ''}
            ${this.local.redLockPrompt ? this.renderRedLockConfirm() : ''}
            <div id="vde-master-toast" class="vde-master-toast"></div>
        `;
    },

    renderUidRow(uid, title, desc = '') {
        const on = DesireEngine.isUidEnabled(uid);
        return `
            <div class="vde-uid-row${on ? ' is-on' : ''}">
                <div class="vde-uid-main">
                    <div class="vde-uid-title">${esc(title)} <span class="vde-uid-num">#${uid}</span></div>
                    ${desc ? `<div class="vde-uid-desc">${esc(desc)}</div>` : ''}
                </div>
                <div class="vde-uid-ops">
                    <button type="button" class="vde-btn-xs" data-vde-act="open-uid-reader" data-uid="${uid}" title="查看或编辑世界书原文">📖 原文</button>
                    <button type="button" class="vde-switch${on ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${uid}" aria-pressed="${on ? 'true' : 'false'}"></button>
                </div>
            </div>
        `;
    },

    renderCanvasContent(tabId, leftId) {
        if (tabId === 'tab1') return this.renderTab1(leftId);
        if (tabId === 'tab2') return this.renderTab2(leftId);
        if (tabId === 'tab3') return this.renderTab3(leftId);
        return this.renderTab4(leftId);
    },

    renderTab1(leftId) {
        const de = getDesireState();
        if (leftId === 'gaze') {
            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">凝视镜头（单选可取消）</div>
                    ${TAB1_SUBJECT_SPEC.gazeLens.map(it => this.renderUidRow(it.uid, it.label, it.desc)).join('')}
                </div>
                <div class="vde-sec-card">
                    <div class="vde-sec-head">欲望与主动权（主动项与 AI 矜持慢热 #9407 自动互斥）</div>
                    ${TAB1_SUBJECT_SPEC.agency.map(it => this.renderUidRow(it.uid, it.label, it.desc)).join('')}
                </div>
            `;
        }
        if (leftId === 'power') {
            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">权力上位结构（纯加法可叠开）</div>
                    ${TAB1_SUBJECT_SPEC.powerStructure.map(it => this.renderUidRow(it.uid, it.label, it.desc)).join('')}
                </div>
                <div class="vde-sec-card">
                    <div class="vde-sec-head">叙事护栏 5 项</div>
                    ${TAB1_SUBJECT_SPEC.guardrails.map(it => this.renderUidRow(it.uid, it.label, it.desc)).join('')}
                </div>
            `;
        }
        if (leftId === 'cot') {
            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">RP 思维链引擎 V6（三款）</div>
                    ${TAB1_SUBJECT_SPEC.rpCotEngines.map(it => this.renderUidRow(it.uid, it.label)).join('')}
                </div>
                <div class="vde-sec-card">
                    <div class="vde-sec-head">视角与世界立场辅助 5 项</div>
                    ${TAB1_SUBJECT_SPEC.povHelpers.map(it => this.renderUidRow(it.uid, it.label)).join('')}
                </div>
            `;
        }
        const roles = DesireEngine.scanPresentRoles();
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head">在场角色禁涩 BLOCK 名单（最高优先级 @D0 隔离）</div>
                <div class="vde-inline-form">
                    <input type="text" id="vde-add-role-inp" class="vde-input-sm" placeholder="手动输入角色名并添加…" style="flex:1;" />
                    <button type="button" class="vde-btn-xs" data-vde-act="add-guard-role">添加人名</button>
                </div>
                <div class="vde-role-list">
                    ${roles.length === 0 ? '<div class="vde-empty">暂无检测到的在场角色，可手动输入人名</div>' : roles.map(nm => {
                        const tag = de.roleGuardrails[nm] || 'normal';
                        return `
                            <div class="vde-role-row">
                                <span class="vde-role-nm">${esc(nm)}</span>
                                <div class="vde-seg-group">
                                    <button type="button" class="vde-seg-btn${tag === 'normal' ? ' is-on' : ''}" data-vde-act="set-role-guard" data-role="${esc(nm)}" data-val="normal">正常</button>
                                    <button type="button" class="vde-seg-btn${tag === 'focus' ? ' is-on is-focus' : ''}" data-vde-act="set-role-guard" data-role="${esc(nm)}" data-val="focus">焦点特写</button>
                                    <button type="button" class="vde-seg-btn${tag === 'block' ? ' is-on is-block' : ''}" data-vde-act="set-role-guard" data-role="${esc(nm)}" data-val="block">BLOCK禁涩</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    },

    renderTab2(leftId) {
        const de = getDesireState();
        if (leftId === 'prose') {
            const q = String(this.local.proseQuery || '').trim().toLowerCase();
            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">
                        <span>文风底色库（84 款 · 7 大分类夹）</span>
                        <div class="vde-seg-group">
                            <button type="button" class="vde-seg-btn${de.proseMixMode === 'single' ? ' is-on' : ''}" data-vde-act="set-prose-mix" data-val="single">单选覆盖</button>
                            <button type="button" class="vde-seg-btn${de.proseMixMode === 'dual' ? ' is-on' : ''}" data-vde-act="set-prose-mix" data-val="dual">双文风混搭(上限2)</button>
                        </div>
                    </div>
                    <input type="search" class="vde-input-sm" data-vde-search="prose" value="${esc(this.local.proseQuery)}" placeholder="搜索 84 款文风关键词或 UID…" style="width:100%; margin-bottom:6px;" />
                    ${PROSE_STYLE_FOLDERS.map(folder => {
                        const list = PROSE_STYLES.filter(p => p.folder === folder.id && (!q || p.label.toLowerCase().includes(q) || String(p.uid).includes(q)));
                        if (q && list.length === 0) return '';
                        const onCnt = list.filter(p => DesireEngine.isUidEnabled(p.uid)).length;
                        const openAttr = (q || onCnt > 0 || folder.id === 'folder_a_slowburn') ? ' open' : '';
                        return `
                            <details class="vde-folder"${openAttr}>
                                <summary class="vde-folder-sum"><span>${esc(folder.label)} (${list.length})</span><span class="vde-badge-sm">${onCnt > 0 ? `已选 ${onCnt}` : '▾'}</span></summary>
                                <div class="vde-folder-body">
                                    ${list.map(p => this.renderUidRow(p.uid, p.label, p.orientalOnly ? '东方语境特化' : '')).join('')}
                                </div>
                            </details>
                        `;
                    }).join('')}
                </div>
            `;
        }
        if (leftId === 'voice') {
            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">人设床榻语态（12 款 · UID 8..19）</div>
                    ${PERSONA_VOICES.map(v => this.renderUidRow(v.uid, v.label)).join('')}
                </div>
            `;
        }
        if (leftId === 'flirt') {
            const activeAx = Object.values(de.contrastAxes || {}).filter(v => Number(v) > 0).length;
            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">情话 6.4.3 · 8 档撩拨调性</div>
                    ${FLIRT_TONES.map(t => this.renderUidRow(t.uid, t.label, t.desc)).join('')}
                </div>
                <div class="vde-sec-card">
                    <div class="vde-sec-head">
                        <span>17 组表里反差轴（已开 ${activeAx}/17 · 注入 @D2）</span>
                        <button type="button" class="vde-btn-xs" data-vde-act="clear-contrast">全部归零</button>
                    </div>
                    ${CONTRAST_AXES_GROUPS.map((grp, idx) => `
                        <details class="vde-folder"${idx === 0 ? ' open' : ''}>
                            <summary class="vde-folder-sum"><span>${esc(grp.label)} (${grp.axes.length} 轴)</span><span>▾</span></summary>
                            <div class="vde-folder-body">
                                ${grp.axes.map(ax => {
                                    const lv = Number(de.contrastAxes?.[ax.id] || 0);
                                    return `
                                        <div class="vde-axis-row">
                                            <div class="vde-axis-lbl"><b>${esc(ax.label)}</b> <span>${esc(ax.low)} ⇄ ${esc(ax.high)}</span></div>
                                            <div class="vde-seg-group">
                                                ${[0, 1, 2, 3].map(n => `
                                                    <button type="button" class="vde-seg-btn${lv === n ? ' is-on' : ''}" data-vde-act="set-contrast" data-axis="${ax.id}" data-val="${n}">${CONTRAST_LVL_NAMES[n]}</button>
                                                `).join('')}
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </details>
                    `).join('')}
                </div>
            `;
        }
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head">7 项身体部位微距特化 (#9425..#9431)</div>
                ${BODY_CLOSEUPS.map(b => this.renderUidRow(b.uid, b.label, b.desc)).join('')}
            </div>
            <div class="vde-sec-card">
                <div class="vde-sec-head">声线特效与 Emoji 符号总闸</div>
                ${VOICE_AND_SYMBOL_FX.map(v => this.renderUidRow(v.uid, v.label)).join('')}
                <div class="vde-sub-group">
                    <div class="vde-sub-lbl">Emoji 细分规则子项 (#4952..#4954)</div>
                    ${EMOJI_SUB_UIDS.map(u => this.renderUidRow(u, V10_4_UID_LABELS[String(u)] || `Emoji 子项 #${u}`)).join('')}
                </div>
            </div>
        `;
    },

    renderTab3(leftId) {
        const de = getDesireState();
        const suites = Object.values(SYSTEM_SUITES_14).filter(s => {
            if (leftId === 'shelfA') return s.shelf === 'A';
            if (leftId === 'shelfB') return s.shelf === 'B';
            return true;
        });
        return `
            <div class="vde-suite-list">
                ${suites.map(s => {
                    const isOn = Boolean(de.enabledSystems?.[s.id]);
                    const hasEntries = Array.isArray(s.entries) && s.entries.length > 0;
                    const expanded = Boolean(this.local.expandedSuites[s.id]);
                    const activeSubCount = hasEntries ? s.entries.filter(e => DesireEngine.isUidEnabled(e.uid)).length : 0;
                    return `
                        <div class="vde-suite-card${isOn ? ' is-on' : ''}${s.redLock ? ' is-redlock' : ''}">
                            <div class="vde-suite-head">
                                <div class="vde-suite-title-wrap">
                                    <span class="vde-suite-title">${esc(s.title)}</span>
                                    <span class="vde-badge-sm">${esc(s.badge)}</span>
                                    ${s.statusbar ? '<span class="vde-badge-sm is-sb">附状态卡</span>' : ''}
                                    ${s.redLock ? '<span class="vde-badge-sm is-red">二级红锁</span>' : ''}
                                </div>
                                <button type="button" class="vde-switch${isOn ? ' is-on' : ''}" data-vde-act="toggle-suite" data-sys="${s.id}" aria-pressed="${isOn ? 'true' : 'false'}"></button>
                            </div>
                            <div class="vde-suite-desc">${esc(s.desc)}</div>
                            ${s.id === 'A3_ntr_progression' ? `
                                <div class="vde-ntr-var-row">
                                    <span>版本切换：</span>
                                    <button type="button" class="vde-seg-btn${de.ntrVariant === 'reversible' ? ' is-on' : ''}" data-vde-act="set-ntr-var" data-val="reversible">普通可逆版</button>
                                    <button type="button" class="vde-seg-btn${de.ntrVariant === 'inevitable' ? ' is-on' : ''}" data-vde-act="set-ntr-var" data-val="inevitable">宿命必然版</button>
                                </div>
                            ` : ''}
                            ${hasEntries ? `
                                <button type="button" class="vde-suite-expand-btn" data-vde-act="toggle-suite-expand" data-sys="${s.id}">
                                    ${expanded ? '▴ 收起' : '▾ 展开'}原版分立子条目 (${activeSubCount}/${s.entries.length} 条已开)
                                </button>
                                ${expanded ? `
                                    <div class="vde-suite-sublist">
                                        ${s.entries.map(e => this.renderUidRow(e.uid, e.label, e.core ? '系统核心条目' : '可选扩展子开关')).join('')}
                                    </div>
                                ` : ''}
                            ` : '<div class="vde-hint-line">纯插件追踪引擎，开启后在底部轻抽屉「📊 状态看板」实时显示交互卡片</div>'}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    },

    renderTab4(leftId) {
        const de = getDesireState();
        if (leftId === 'outfit') {
            const q = String(this.local.outfit575Query || '').trim().toLowerCase();
            const filtered575 = q
                ? OUTFIT_MANAGER_575.filter(o =>
                    String(o.name || '').toLowerCase().includes(q) ||
                    String(o.category || '').toLowerCase().includes(q) ||
                    String(o.style || '').toLowerCase().includes(q) ||
                    String(o.description || '').toLowerCase().includes(q)
                ).slice(0, 30)
                : OUTFIT_MANAGER_575.slice(0, 20);

            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">4-1 服装换装模式四态单选</div>
                    <div class="vde-mode-list">
                        ${OUTFIT_MODES_4.map(m => `
                            <button type="button" class="vde-mode-item${de.outfitMode === m.id ? ' is-on' : ''}" data-vde-act="set-outfit-mode" data-val="${m.id}">
                                <span>${de.outfitMode === m.id ? '●' : '○'} ${esc(m.label)}</span>
                                ${m.uid !== null ? `<span class="vde-uid-num">#${m.uid}</span>` : ''}
                            </button>
                        `).join('')}
                    </div>
                </div>
                <div class="vde-sec-card">
                    <div class="vde-sec-head">
                        <span>已存 575 套纯文本穿搭速搜（钉入外穿槽）</span>
                        <button type="button" class="vde-btn-xs" data-vde-act="toggle-575">${this.local.outfit575Open ? '收起' : '展开搜衣'}</button>
                    </div>
                    ${de.pinnedOuterOutfit ? `
                        <div class="vde-pin-banner">
                            <span>📌 当前外穿：${esc(de.pinnedOuterOutfit.title)}</span>
                            <button type="button" class="vde-btn-xs" data-vde-act="unpin-outer">✕ 解除</button>
                        </div>
                    ` : ''}
                    ${de.pinnedAccessories.length > 0 ? `
                        <div class="vde-pin-tags">
                            ${de.pinnedAccessories.map(a => `
                                <span class="vde-pin-tag">📎 ${esc(a.title)} <button type="button" data-vde-act="unpin-acc" data-id="${esc(a.id)}">✕</button></span>
                            `).join('')}
                        </div>
                    ` : ''}
                    ${this.local.outfit575Open ? `
                        <input type="search" class="vde-input-sm" data-vde-search="outfit575" value="${esc(this.local.outfit575Query)}" placeholder="搜 575 套穿搭（如 旗袍/黑丝/女仆/居家/Polo）…" style="width:100%; margin:6px 0;" />
                        <div class="vde-outfit575-list">
                            ${filtered575.map(o => `
                                <div class="vde-outfit575-row">
                                    <div class="vde-uid-main">
                                        <div class="vde-uid-title">${esc(o.name)} <span class="vde-badge-sm">${esc(o.category || o.style || '')}</span></div>
                                        <div class="vde-uid-desc">${esc(String(o.description || '').slice(0, 88))}</div>
                                    </div>
                                    <button type="button" class="vde-btn-xs" data-vde-act="pin-575" data-id="${esc(o.id)}">📌 钉外穿</button>
                                </div>
                            `).join('')}
                        </div>
                    ` : ''}
                </div>
            `;
        }

        if (leftId === 'abyss') {
            return `
                <div class="vde-sec-card">
                    <div class="vde-sec-head">4-3 深渊特癖分池开关（4 项 · R18G 带二级红锁）</div>
                    ${ABYSS_POOLS_4.map(pool => {
                        const on = pool.uids.every(u => DesireEngine.isUidEnabled(u));
                        return `
                            <div class="vde-uid-row${on ? ' is-on' : ''}${pool.redLock ? ' is-redlock' : ''}">
                                <div class="vde-uid-main">
                                    <div class="vde-uid-title">${esc(pool.label)} ${pool.redLock ? '<span class="vde-badge-sm is-red">二级红锁</span>' : ''}</div>
                                    <div class="vde-uid-desc">受控 UID：${pool.uids.map(u => `#${u}`).join('、')}</div>
                                </div>
                                <button type="button" class="vde-switch${on ? ' is-on' : ''}" data-vde-act="toggle-abyss" data-pool="${pool.id}" aria-pressed="${on ? 'true' : 'false'}"></button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }

        // 4-2 V10 11x50 Outlet Tree + Built-in Live Worldbook Reader/Editor
        const wbRes = this.local.wbListResult;
        return `
            <div class="vde-sec-card">
                <div class="vde-sec-head">4-2 V10 基础词库 11×50 总闸与内置原文阅读器</div>
                <div class="vde-inline-form">
                    <input type="search" id="vde-wb-search-inp" class="vde-input-sm" value="${esc(this.local.wbQuery)}" placeholder="全文搜世界书标题 / 触发词 / UID / 正文…" style="flex:1;" />
                    <button type="button" class="vde-btn-xs" data-vde-act="wb-search-run">检索</button>
                    ${(this.local.wbL2Token || this.local.wbQuery) ? '<button type="button" class="vde-btn-xs" data-vde-act="wb-clear-list">清空列表</button>' : ''}
                </div>
                ${wbRes ? `
                    <div class="vde-wb-browser">
                        <div class="vde-wb-browser-head">
                            <span>📖 ${esc(this.local.wbL2Label || `全文检索「${this.local.wbQuery}」`)} · 共 ${wbRes.total} 条（第 ${wbRes.page}/${wbRes.pageCount} 页）</span>
                            <div class="vde-seg-group">
                                <button type="button" class="vde-btn-xs" data-vde-act="wb-page" data-page="${Math.max(1, wbRes.page - 1)}"${wbRes.page <= 1 ? ' disabled' : ''}>上一页</button>
                                <button type="button" class="vde-btn-xs" data-vde-act="wb-page" data-page="${Math.min(wbRes.pageCount, wbRes.page + 1)}"${wbRes.page >= wbRes.pageCount ? ' disabled' : ''}>下一页</button>
                            </div>
                        </div>
                        <div class="vde-wb-entry-list">
                            ${wbRes.items.length === 0 ? '<div class="vde-empty">未匹配到词条，请确认已绑定正确的 V10 主世界书</div>' : wbRes.items.map(it => `
                                <div class="vde-wb-entry-row" data-vde-act="open-uid-reader" data-uid="${it.uid}">
                                    <div class="vde-uid-main">
                                        <div class="vde-uid-title">
                                            <span class="vde-lamp ${it.constant ? 'is-blue' : 'is-green'}"></span>
                                            ${esc(it.comment || `条目 #${it.uid}`)} <span class="vde-uid-num">#${it.uid}</span>
                                        </div>
                                        <div class="vde-uid-desc">${esc(it.contentPreview)}</div>
                                    </div>
                                    <span class="vde-badge-sm">${it.disable ? '已关' : '开启'}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
                <div class="vde-outlet-tree">
                    ${OUTLET_TREE_11X50.map(l1 => {
                        const l1On = DesireEngine.isUidEnabled(l1.uid);
                        const subOn = l1.l2.filter(x => l1On && DesireEngine.isUidEnabled(x.uid)).length;
                        const isOpen = Boolean(this.local.expandedL1[l1.uid]);
                        return `
                            <div class="vde-l1-block">
                                <div class="vde-l1-head">
                                    <button type="button" class="vde-l1-title-btn" data-vde-act="toggle-l1-expand" data-uid="${l1.uid}">
                                        <span>${isOpen ? '▾' : '▸'} ${esc(l1.comment)}</span>
                                        <span class="vde-badge-sm">${subOn}/${l1.l2.length} · ${l1.totalCount}条</span>
                                    </button>
                                    <button type="button" class="vde-switch${l1On ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${l1.uid}"></button>
                                </div>
                                ${isOpen ? `
                                    <div class="vde-l2-list">
                                        ${l1.l2.map(l2 => {
                                            const on2 = DesireEngine.isUidEnabled(l2.uid);
                                            return `
                                                <div class="vde-l2-row${on2 ? ' is-on' : ''}">
                                                    <button type="button" class="vde-l2-browse-btn" data-vde-act="wb-browse-l2" data-token="${esc(l2.token)}" data-label="${esc(l2.comment)}">
                                                        <span>${esc(l2.comment)}</span>
                                                        <span class="vde-uid-num">${l2.count}条 · 点击看词条</span>
                                                    </button>
                                                    <button type="button" class="vde-switch${on2 ? ' is-on' : ''}" data-vde-act="toggle-uid" data-uid="${l2.uid}"></button>
                                                </div>
                                            `;
                                        }).join('')}
                                    </div>
                                ` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    },

    renderEntryEditorSheet() {
        const e = this.local.editorEntry;
        if (!e) return '';
        const { isOutfit, isAccessory } = isOutfitOrAccessoryEntry(e);
        const keyStr = Array.isArray(e.key) ? e.key.join(', ') : String(e.key || '');
        const key2Str = Array.isArray(e.keysecondary) ? e.keysecondary.join(', ') : String(e.keysecondary || '');
        return `
            <div class="vde-editor-overlay">
                <div class="vde-editor-sheet">
                    <div class="vde-editor-head">
                        <span>📖 词条原文阅读与微调 · UID #${esc(e.uid)}</span>
                        <div class="vde-editor-head-ops">
                            ${isOutfit ? `<button type="button" class="vde-btn-xs" data-vde-act="editor-pin-outer">📌 钉为当前外穿</button>` : ''}
                            ${isAccessory ? `<button type="button" class="vde-btn-xs" data-vde-act="editor-pin-acc">📎 叠挂局部单品</button>` : ''}
                            <button type="button" class="vde-btn-xs" data-vde-act="close-editor">✕ 关闭</button>
                        </div>
                    </div>
                    <div class="vde-editor-body">
                        <div class="vde-editor-meta-grid">
                            <label>标题 (comment)<input type="text" id="vde-ed-comment" class="vde-input-sm" value="${esc(e.comment || '')}" /></label>
                            <label>主触发词 (key)<input type="text" id="vde-ed-key" class="vde-input-sm" value="${esc(keyStr)}" /></label>
                            <label>次触发词 (keysecondary)<input type="text" id="vde-ed-key2" class="vde-input-sm" value="${esc(key2Str)}" /></label>
                            <div class="vde-editor-num-row">
                                <label><input type="checkbox" id="vde-ed-constant"${e.constant ? ' checked' : ''} /> 蓝灯常驻</label>
                                <label><input type="checkbox" id="vde-ed-disable"${e.disable ? ' checked' : ''} /> 禁用 (disable)</label>
                                <label>Pos<input type="number" id="vde-ed-pos" class="vde-input-sm" style="width:52px;" value="${esc(e.position ?? 0)}" /></label>
                                <label>Depth<input type="number" id="vde-ed-depth" class="vde-input-sm" style="width:52px;" value="${esc(e.depth ?? 4)}" /></label>
                                <label>Order<input type="number" id="vde-ed-order" class="vde-input-sm" style="width:62px;" value="${esc(e.order ?? 100)}" /></label>
                            </div>
                            <div class="vde-bypass-img-slot" data-uid-img-slot="${esc(e.uid)}">🖼️ 旁路配图预留槽位（UID #${esc(e.uid)} · 零污染纯文本世界书）</div>
                        </div>
                        <textarea id="vde-ed-content" class="vde-editor-textarea" rows="10">${esc(e.content || '')}</textarea>
                        <div class="vde-editor-foot">
                            <span class="vde-hint-line">${esc(this.local.editorStatus || '保存时 100% 保留 delayUntilRecursion 等全部原始未知字段')}</span>
                            <button type="button" class="vde-btn-primary" data-vde-act="save-editor">💾 保存修改回世界书</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    renderRedLockConfirm() {
        const p = this.local.redLockPrompt;
        if (!p) return '';
        return `
            <div class="vde-editor-overlay">
                <div class="vde-redlock-dialog">
                    <div class="vde-redlock-title">🔒 二级红锁安全确认</div>
                    <div class="vde-redlock-body">即将开启重口或极端题材词池「${esc(p.title)}」。${esc(p.desc || '开启后会同步解除对应世界书词条的禁用锁，请再次确认是否继续。')}</div>
                    <div class="vde-redlock-actions">
                        <button type="button" class="vde-btn-xs" data-vde-act="redlock-cancel">取消返回</button>
                        <button type="button" class="vde-btn-xs vde-btn-danger" data-vde-act="redlock-confirm">确认解锁开启</button>
                    </div>
                </div>
            </div>
        `;
    },

    renderBody() {
        if (typeof document === 'undefined') return;
        const modal = document.getElementById(VDE_MASTER_MODAL_ID);
        if (!modal) return;
        const prevCanvasScroll = modal.querySelector('#vde-mm-canvas')?.scrollTop || 0;
        modal.innerHTML = this.buildMasterHtml();
        const nextCanvas = modal.querySelector('#vde-mm-canvas');
        if (nextCanvas) nextCanvas.scrollTop = prevCanvasScroll;
        this.applySafeAreaViewport();
    },

    async openUidReader(uid) {
        const res = await readEntryByUid(uid);
        if (res && res.entry) {
            this.local.editorEntry = res.entry;
            this.local.editorStatus = `来源：${res.bookName}`;
        } else {
            this.local.editorEntry = {
                uid: Number(uid),
                comment: V10_4_UID_LABELS[String(uid)] || `条目 #${uid}`,
                key: [],
                keysecondary: [],
                constant: false,
                disable: !DesireEngine.isUidEnabled(uid),
                position: 0,
                depth: 4,
                order: 100,
                content: '当前未连接到包含该 UID 的本地世界书，无法读取正文；请先在顶栏选择正确的 V10 世界书后重试。',
            };
            this.local.editorStatus = '离线元数据预览（未绑定世界书）';
        }
        this.local.editorOpen = true;
        this.renderBody();
    },

    async runWorldbookList(page = 1) {
        this.local.wbPage = page;
        this.local.wbLoading = true;
        const res = await listDesireWorldbookEntries({
            l2Token: this.local.wbL2Token,
            query: this.local.wbQuery,
            page,
            pageSize: 25,
        });
        this.local.wbLoading = false;
        this.local.wbListResult = res;
        this.renderBody();
    },

    bindDelegatedEvents(modal) {
        modal.addEventListener('change', async (e) => {
            const t = e.target;
            if (!t) return;
            const de = getDesireState();

            if (t.dataset?.vdeActChange === 'select-wb') {
                const st = await setManualDesireWorldbook(t.value);
                this.showToast(st.linked ? `已绑定世界书：${st.bookName}` : '已切换世界书选择');
                this.renderBody();
                return;
            }
            if (t.dataset?.vdeActChange === 'ded-pick-model' && t.value) {
                de.dedicatedApi.model = t.value;
                saveState();
                this.renderBody();
                return;
            }
            if (t.dataset?.vdeField) {
                const [objKey, propKey] = t.dataset.vdeField.split('.');
                if (objKey === 'dedicatedApi' && propKey) {
                    de.dedicatedApi[propKey] = t.value;
                    saveState();
                }
            }
        });

        modal.addEventListener('input', (e) => {
            const t = e.target;
            if (!t) return;
            const de = getDesireState();
            if (t.dataset?.vdeField) {
                const [objKey, propKey] = t.dataset.vdeField.split('.');
                if (objKey === 'dedicatedApi' && propKey) {
                    de.dedicatedApi[propKey] = t.value;
                    saveState();
                }
                return;
            }
            if (t.dataset?.vdeSearch === 'prose') {
                this.local.proseQuery = t.value;
                this.renderBody();
                const inp = modal.querySelector('[data-vde-search="prose"]');
                if (inp) { inp.focus(); inp.selectionStart = inp.selectionEnd = inp.value.length; }
                return;
            }
            if (t.dataset?.vdeSearch === 'outfit575') {
                this.local.outfit575Query = t.value;
                this.renderBody();
                const inp = modal.querySelector('[data-vde-search="outfit575"]');
                if (inp) { inp.focus(); inp.selectionStart = inp.selectionEnd = inp.value.length; }
            }
        });

        modal.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            if (e.target?.id === 'vde-add-role-inp') {
                e.preventDefault();
                modal.querySelector('[data-vde-act="add-guard-role"]')?.click();
            } else if (e.target?.id === 'vde-wb-search-inp') {
                e.preventDefault();
                modal.querySelector('[data-vde-act="wb-search-run"]')?.click();
            }
        });

        modal.addEventListener('click', async (e) => {
            const btn = e.target?.closest?.('[data-vde-act]');
            if (!btn) return;
            const act = btn.dataset.vdeAct;
            const de = getDesireState();

            if (act === 'close-modal') {
                this.close();
                return;
            }
            if (act === 'set-master-tab') {
                de.uiState.masterTab = btn.dataset.val;
                saveState();
                this.renderBody();
                return;
            }
            if (act === 'set-left-tab') {
                de.uiState.masterLeft[de.uiState.masterTab] = btn.dataset.val;
                saveState();
                this.renderBody();
                return;
            }
            if (act === 'set-api-mode') {
                de.apiMode = btn.dataset.val;
                saveState();
                this.showToast(`已切换欲望后台通道：${DESIRE_API_MODE_META[de.apiMode]?.short || de.apiMode}`);
                this.renderBody();
                this.onRefreshHost?.();
                return;
            }
            if (act === 'rescan-wb') {
                const st = await detectAndBindDesireWorldbook({ forceRefresh: true });
                this.showToast(st.linked ? `已联动：${st.bookName}` : '暂未检测到可用的 V10 主世界书');
                this.renderBody();
                return;
            }
            if (act === 'reset-v9') {
                await DesireEngine.resetToV9Baseline({ immediateSync: true });
                syncDesirePrompts();
                this.showToast('已一键恢复 V9 默认 56 UID 黄金基线');
                this.renderBody();
                this.onRefreshHost?.();
                return;
            }
            if (act === 'toggle-uid') {
                const uid = Number(btn.dataset.uid);
                const res = await DesireEngine.toggleUid(uid);
                if (res.requireRedLock) {
                    this.local.redLockPrompt = {
                        title: V10_4_UID_LABELS[String(uid)] || `UID #${uid}`,
                        desc: '该条目属于 R18G 重口词池，受二级红锁保护。',
                        onConfirm: async () => {
                            await DesireEngine.toggleUid(uid, true, { redLockConfirmed: true, immediateSync: true });
                            syncDesirePrompts();
                            this.showToast(`已解锁开启 #${uid}`);
                        },
                    };
                } else {
                    syncDesirePrompts();
                }
                this.renderBody();
                this.onRefreshHost?.();
                return;
            }
            if (act === 'toggle-suite') {
                const sysId = btn.dataset.sys;
                const res = await DesireEngine.toggleSystemSuite(sysId);
                if (res.requireRedLock) {
                    this.local.redLockPrompt = {
                        title: res.title || sysId,
                        desc: '开启后将同步激活对应重口世界法则条目，请二次确认。',
                        onConfirm: async () => {
                            await DesireEngine.toggleSystemSuite(sysId, true, { redLockConfirmed: true, immediateSync: true });
                            syncDesirePrompts();
                            this.showToast(`已解锁并开启 ${res.title || sysId}`);
                        },
                    };
                } else {
                    syncDesirePrompts();
                    this.showToast(`${SYSTEM_SUITES_14[sysId]?.title || sysId}：${res.enabled ? '已开启' : '已关闭'}`);
                }
                this.renderBody();
                this.onRefreshHost?.();
                return;
            }
            if (act === 'toggle-suite-expand') {
                const sysId = btn.dataset.sys;
                this.local.expandedSuites[sysId] = !this.local.expandedSuites[sysId];
                this.renderBody();
                return;
            }
            if (act === 'set-ntr-var') {
                await DesireEngine.switchNtrVariant(btn.dataset.val, { immediateSync: true });
                syncDesirePrompts();
                this.showToast(`NTR 版本已切换为：${btn.dataset.val === 'inevitable' ? '宿命必然版' : '普通可逆版'}`);
                this.renderBody();
                return;
            }
            if (act === 'set-prose-mix') {
                DesireEngine.setProseMixMode(btn.dataset.val);
                this.renderBody();
                return;
            }
            if (act === 'set-contrast') {
                DesireEngine.setContrastAxis(btn.dataset.axis, Number(btn.dataset.val));
                syncDesirePrompts();
                this.renderBody();
                return;
            }
            if (act === 'clear-contrast') {
                DesireEngine.clearContrastAxes();
                syncDesirePrompts();
                this.showToast('已将 17 组表里反差轴全部归零');
                this.renderBody();
                return;
            }
            if (act === 'add-guard-role') {
                const inp = modal.querySelector('#vde-add-role-inp');
                if (inp && inp.value.trim()) {
                    DesireEngine.addCustomRole(inp.value.trim());
                    syncDesirePrompts();
                    this.renderBody();
                }
                return;
            }
            if (act === 'set-role-guard') {
                DesireEngine.setRoleGuardrail(btn.dataset.role, btn.dataset.val);
                syncDesirePrompts();
                this.renderBody();
                return;
            }
            if (act === 'set-outfit-mode') {
                await DesireEngine.setOutfitMode(btn.dataset.val);
                this.showToast('已切换服装换装模式');
                this.renderBody();
                return;
            }
            if (act === 'toggle-575') {
                this.local.outfit575Open = !this.local.outfit575Open;
                this.renderBody();
                return;
            }
            if (act === 'pin-575') {
                const hit = OUTFIT_MANAGER_575.find(o => o.id === btn.dataset.id);
                if (hit) {
                    DesireEngine.pinOuterOutfit({ title: hit.name, content: hit.description, source: 'outfit_575' });
                    syncDesirePrompts();
                    this.showToast(`已钉选当前外穿：${hit.name}`);
                    this.renderBody();
                    this.onRefreshHost?.();
                }
                return;
            }
            if (act === 'unpin-outer') {
                DesireEngine.unpinOuterOutfit();
                syncDesirePrompts();
                this.renderBody();
                this.onRefreshHost?.();
                return;
            }
            if (act === 'unpin-acc') {
                DesireEngine.unpinAccessoryItem(btn.dataset.id);
                syncDesirePrompts();
                this.renderBody();
                this.onRefreshHost?.();
                return;
            }
            if (act === 'toggle-l1-expand') {
                const uid = btn.dataset.uid;
                this.local.expandedL1[uid] = !this.local.expandedL1[uid];
                this.renderBody();
                return;
            }
            if (act === 'wb-browse-l2') {
                this.local.wbL2Token = btn.dataset.token || '';
                this.local.wbL2Label = btn.dataset.label || '';
                this.local.wbQuery = '';
                await this.runWorldbookList(1);
                return;
            }
            if (act === 'wb-search-run') {
                const inp = modal.querySelector('#vde-wb-search-inp');
                this.local.wbQuery = inp ? inp.value.trim() : '';
                this.local.wbL2Token = '';
                this.local.wbL2Label = '';
                await this.runWorldbookList(1);
                return;
            }
            if (act === 'wb-clear-list') {
                this.local.wbQuery = '';
                this.local.wbL2Token = '';
                this.local.wbL2Label = '';
                this.local.wbListResult = null;
                this.renderBody();
                return;
            }
            if (act === 'wb-page') {
                await this.runWorldbookList(Number(btn.dataset.page) || 1);
                return;
            }
            if (act === 'open-uid-reader') {
                await this.openUidReader(Number(btn.dataset.uid));
                return;
            }
            if (act === 'close-editor') {
                this.local.editorOpen = false;
                this.local.editorEntry = null;
                this.renderBody();
                return;
            }
            if (act === 'editor-pin-outer' && this.local.editorEntry) {
                const en = this.local.editorEntry;
                DesireEngine.pinOuterOutfit({ uid: en.uid, title: en.comment || `条目#${en.uid}`, content: en.content, source: 'worldbook' });
                syncDesirePrompts();
                this.showToast(`已钉为当前外穿：${en.comment || `#${en.uid}`}`);
                this.onRefreshHost?.();
                return;
            }
            if (act === 'editor-pin-acc' && this.local.editorEntry) {
                const en = this.local.editorEntry;
                DesireEngine.pinAccessoryItem({ uid: en.uid, title: en.comment || `条目#${en.uid}`, content: en.content });
                syncDesirePrompts();
                this.showToast(`已叠挂局部单品：${en.comment || `#${en.uid}`}`);
                this.onRefreshHost?.();
                return;
            }
            if (act === 'save-editor' && this.local.editorEntry) {
                const patch = {
                    comment: modal.querySelector('#vde-ed-comment')?.value ?? this.local.editorEntry.comment,
                    key: modal.querySelector('#vde-ed-key')?.value ?? '',
                    keysecondary: modal.querySelector('#vde-ed-key2')?.value ?? '',
                    constant: Boolean(modal.querySelector('#vde-ed-constant')?.checked),
                    disable: Boolean(modal.querySelector('#vde-ed-disable')?.checked),
                    position: Number(modal.querySelector('#vde-ed-pos')?.value ?? 0),
                    depth: Number(modal.querySelector('#vde-ed-depth')?.value ?? 4),
                    order: Number(modal.querySelector('#vde-ed-order')?.value ?? 100),
                    content: modal.querySelector('#vde-ed-content')?.value ?? '',
                };
                const res = await updateEntryByUid(this.local.editorEntry.uid, patch);
                if (res.ok) {
                    this.local.editorEntry = res.entry;
                    this.local.editorStatus = '已保存回世界书并保留全部原始未知字段';
                    this.showToast('世界书原文已保存');
                } else {
                    this.local.editorStatus = res.error || '保存失败';
                }
                this.renderBody();
                return;
            }
            if (act === 'toggle-abyss') {
                const poolId = btn.dataset.pool;
                const res = await DesireEngine.toggleAbyssPool(poolId);
                if (res.requireRedLock) {
                    this.local.redLockPrompt = {
                        title: res.label || poolId,
                        desc: '该深渊词池包含 R18G 极端内容，需二级红锁二次确认。',
                        onConfirm: async () => {
                            await DesireEngine.toggleAbyssPool(poolId, true, { redLockConfirmed: true, immediateSync: true });
                            this.showToast(`已解锁开启 ${res.label}`);
                        },
                    };
                }
                this.renderBody();
                return;
            }
            if (act === 'redlock-cancel') {
                this.local.redLockPrompt = null;
                this.renderBody();
                return;
            }
            if (act === 'redlock-confirm') {
                const cb = this.local.redLockPrompt?.onConfirm;
                this.local.redLockPrompt = null;
                if (typeof cb === 'function') await cb();
                this.renderBody();
                this.onRefreshHost?.();
                return;
            }
            if (act === 'ded-fetch-models') {
                this.local.apiTestStatus = '正在拉取模型列表…';
                this.renderBody();
                try {
                    const models = await DesireEngine.fetchDedicatedModels();
                    this.local.apiModelList = models;
                    this.local.apiTestStatus = `已拉取 ${models.length} 个可用模型`;
                } catch (err) {
                    this.local.apiTestStatus = `拉取失败：${err?.message || err}`;
                }
                this.renderBody();
                return;
            }
            if (act === 'ded-test-api') {
                this.local.apiTestStatus = '正在测试独立 API 连接…';
                this.renderBody();
                const res = await DesireEngine.testDedicatedApiConnection();
                this.local.apiTestStatus = res.ok ? `连接正常：${res.reply || '响应有效'}` : `连接失败：${res.error || '请检查配置'}`;
                this.renderBody();
            }
        });
    },
};
