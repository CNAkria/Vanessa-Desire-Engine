// modules/ui_manager.js — A+C Desire Dock, Modal Drawer, Red-Lock Confirmation, Settings Page & Luker Topbar/Wand Entries

import {
    DISPLAY_NAME,
    EXTENSION_VERSION,
    EXT_BASE_URL,
    RUNTIME_MODE_META,
    QUICK_MODULES_META,
    MAIN_TABS_META,
    RED_LOCK_UIDS,
} from './config.js';
import {
    getSTContext,
    getSettings,
    saveSettings,
    getChatState,
    saveChatState,
    ensureCharacterDossier,
    resetSettingsToV9Baseline,
    getCurrentCharacterName,
} from './storage.js';
import {
    getBoundWorldbookStatus,
    detectAndBindV10Worldbook,
    toggleManagedUid,
    applyUidUpdates,
    pushAllSettingsToWorldbook,
} from './worldbook_sync.js';
import { syncAllExtensionPrompts } from './prompt_composer.js';
import { testSecondaryApiConnection, runPostGenDossierScan, evaluateTempoBaton } from './api_director.js';
import {
    advanceCycleDay,
    recordIntimateEjaculation,
    addCalendarEvent,
} from './desire_statusbar.js';
import {
    countActiveMicroDirectives,
    clearMicroState,
} from './micro_director.js';
import {
    OUTER_PRESETS,
    LINGERIE_PRESETS,
    HOSIERY_PRESETS,
    listSavedOutfits,
    saveNamedOutfit,
    deleteSavedOutfit,
    getActiveWardrobeSlot,
    setWardrobeSlotField,
} from './wardrobe_manager.js';
import {
    rollRandomGadget,
    rollRandomPose,
    pushGadgetToMicro,
    pushPoseToMicro,
} from './item_play_terminal.js';
import {
    sendVanessaSideMessage,
    generateVanessaFloorWhisper,
} from './vanessa_curtain.js';
import { getVanessaPersona } from './vanessa_persona.js';
import { PROSE_STYLES } from './v10_registry_data.js';
import {
    esc,
    countTabActiveSwitches,
    renderMainTabSplitView,
} from './ui_tabs_renderer.js';
import {
    renderStatusbarModule,
    renderMicroModule,
    renderWardrobeModule,
    renderTerminalModule,
    renderCurtainModule,
} from './ui_modules_renderer.js';

export const DOCK_ID = 'vde-core-dock';
export const MODAL_ID = 'vde-modal-overlay';
export const RED_LOCK_MODAL_ID = 'vde-redlock-modal';
export const TOPBAR_ID = 'vde-topbar-drawer';
export const WAND_ID = 'vde-wand-menu-btn';
export const SETTINGS_ID = 'vde-settings-drawer';
export const TOAST_ID = 'vde-toast-banner';

/**
 * Find the latest non-empty AI floor element while ignoring both Sigea-world's sw-void-core-dock
 * and Vanessa's vde-core-dock so dual-running causes zero interference.
 */
export function findLatestAiMessageElement() {
    if (typeof document === 'undefined') return null;
    const mesList = Array.from(document.querySelectorAll('#chat .mes'));
    for (let i = mesList.length - 1; i >= 0; i--) {
        const el = mesList[i];
        if (el.getAttribute('is_user') === 'true' || el.getAttribute('is_system') === 'true') continue;
        const textNode = el.querySelector('.mes_text');
        if (!textNode) continue;
        const clone = textNode.cloneNode(true);
        clone.querySelectorAll('[data-sw-void-core="1"], .sw-void-core-dock, [data-vde-core="1"], .vde-core-dock, .vde-whisper-card').forEach(n => n.remove());
        if ((clone.textContent || '').trim().length > 0 || el.getAttribute('mesid') !== null) {
            return el;
        }
    }
    return null;
}

export const UIManager = {
    modalOpen: false,
    pendingRedLockUid: null,
    toastTimer: null,
    local: {
        proseSearch: '',
        openProseFolders: {},
        folderStates: {},
        statusSubTab: 'dual',
        dualCardFlipped: false,
        selectedContraception: 'raw_creampie',
        savedOutfits: [],
        terminalPoseCat: 'duo_poses',
        lastGadget: null,
        lastPose: null,
        vanessaDraft: '',
        vanessaBusy: false,
    },

    async init() {
        if (typeof document === 'undefined') return;
        this.local.savedOutfits = await listSavedOutfits().catch(() => []);
        this.mountTopbarEntry();
        this.mountWandEntry();
        await this.mountSettingsDrawer();
        this.mountOrUpdateDock();
        this.renderLatestFloorWhisper();
    },

    destroy() {
        if (typeof document === 'undefined') return;
        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        [DOCK_ID, MODAL_ID, RED_LOCK_MODAL_ID, TOPBAR_ID, WAND_ID, SETTINGS_ID, TOAST_ID].forEach(id => {
            document.getElementById(id)?.remove();
        });
        document.querySelectorAll('[data-vde-core="1"], .vde-whisper-card').forEach(n => n.remove());
        this.modalOpen = false;
    },

    notify(msg) {
        if (typeof document === 'undefined') return;
        let toast = document.getElementById(TOAST_ID);
        if (!toast) {
            toast = document.createElement('div');
            toast.id = TOAST_ID;
            toast.className = 'vde-toast';
            document.body.appendChild(toast);
        }
        toast.textContent = String(msg || '').replace(/[\uFF01\u0021]/g, '');
        toast.classList.add('is-show');
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            toast.classList.remove('is-show');
        }, 2300);
    },

    mountTopbarEntry() {
        if (typeof document === 'undefined') return;
        const holder = document.getElementById('top-settings-holder');
        if (!holder || document.getElementById(TOPBAR_ID)) return;
        const drawer = document.createElement('div');
        drawer.id = TOPBAR_ID;
        drawer.className = 'drawer vde-topbar-drawer';
        drawer.innerHTML = `
            <div class="drawer-toggle">
                <div id="vde-topbar-btn" class="drawer-icon closedIcon interactable vde-topbar-glyph" title="${DISPLAY_NAME}" role="button" tabindex="0">🦋</div>
            </div>
        `;
        const rightNav = document.getElementById('rightNavHolder');
        if (rightNav && rightNav.parentElement === holder) holder.insertBefore(drawer, rightNav);
        else holder.appendChild(drawer);

        const btn = drawer.querySelector('#vde-topbar-btn');
        btn?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.toggleModal();
        });
        btn?.addEventListener('contextmenu', (e) => e.preventDefault());
    },

    mountWandEntry() {
        if (typeof document === 'undefined') return;
        const menu = document.getElementById('extensionsMenu');
        if (!menu || document.getElementById(WAND_ID)) return;
        const btn = document.createElement('div');
        btn.id = WAND_ID;
        btn.className = 'list-group-item flex-container flexGap5 interactable';
        btn.tabIndex = 0;
        btn.title = `打开/关闭 ${DISPLAY_NAME}`;
        btn.innerHTML = `<span>🦋</span><span>梵妮莎的欲望引擎</span>`;
        btn.addEventListener('click', () => this.toggleModal());
        menu.appendChild(btn);
    },

    async mountSettingsDrawer() {
        if (typeof document === 'undefined') return;
        const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
        if (!container || document.getElementById(SETTINGS_ID)) return;

        let html = '';
        if (typeof fetch === 'function') {
            try {
                const resp = await fetch(`${EXT_BASE_URL}settings.html`);
                if (resp.ok) html = await resp.text();
            } catch {
                html = '';
            }
        }
        if (!html) return;

        const wrap = document.createElement('div');
        wrap.innerHTML = html.trim();
        const node = wrap.firstElementChild;
        if (!node) return;
        container.appendChild(node);
        this.bindSettingsDrawerEvents(node);
        this.syncSettingsDrawerValues();
    },

    syncSettingsDrawerValues() {
        if (typeof document === 'undefined') return;
        const node = document.getElementById(SETTINGS_ID);
        if (!node) return;
        const s = getSettings();
        const wbStatus = getBoundWorldbookStatus();

        const setChk = (id, v) => { const el = node.querySelector(id); if (el) el.checked = Boolean(v); };
        const setVal = (id, v) => { const el = node.querySelector(id); if (el) el.value = String(v ?? ''); };

        setChk('#vde-st-enabled', s.enabled);
        setChk('#vde-st-show-dock', s.showDesireDock);
        setVal('#vde-st-runtime-mode', s.runtimeMode);
        setVal('#vde-st-wb-name', s.boundWorldbookName || '');
        setVal('#vde-st-api-mode', s.apiConfig.mode);
        setVal('#vde-st-api-url', s.apiConfig.baseUrl);
        setVal('#vde-st-api-key', s.apiConfig.apiKey);
        setVal('#vde-st-api-model', s.apiConfig.model);
        setVal('#vde-st-api-temp', s.apiConfig.temperature);

        for (const qm of QUICK_MODULES_META) {
            setChk(`#vde-st-qm-${qm.id}`, s.quickModuleIcons[qm.id]);
        }

        const wbBadge = node.querySelector('#vde-st-wb-status');
        if (wbBadge) {
            wbBadge.textContent = wbStatus.linked
                ? `V10 已联动：${wbStatus.bookName}（已同步 ${wbStatus.syncedUidCount} 项）`
                : '独立指令模式（未检测到 V10 世界书，自动使用精简兜底指令）';
        }
    },

    bindSettingsDrawerEvents(node) {
        const s = () => getSettings();
        node.querySelector('#vde-st-open-modal')?.addEventListener('click', () => this.openModal());

        node.querySelector('#vde-st-enabled')?.addEventListener('change', (e) => {
            s().enabled = e.target.checked;
            saveSettings();
            syncAllExtensionPrompts();
            this.mountOrUpdateDock();
        });

        node.querySelector('#vde-st-show-dock')?.addEventListener('change', (e) => {
            s().showDesireDock = e.target.checked;
            saveSettings();
            this.mountOrUpdateDock();
        });

        node.querySelector('#vde-st-runtime-mode')?.addEventListener('change', (e) => {
            s().runtimeMode = e.target.value;
            saveSettings();
            syncAllExtensionPrompts();
            this.refreshAllUi();
        });

        node.querySelector('#vde-st-wb-bind')?.addEventListener('click', async () => {
            const inp = node.querySelector('#vde-st-wb-name');
            s().boundWorldbookName = String(inp?.value || '').trim();
            saveSettings();
            const st = await detectAndBindV10Worldbook(true);
            syncAllExtensionPrompts();
            this.syncSettingsDrawerValues();
            this.refreshAllUi();
            this.notify(st.linked ? `已联动世界书：${st.bookName}` : '已切换为独立指令兜底模式');
        });

        const saveApi = () => {
            const cfg = s().apiConfig;
            cfg.mode = node.querySelector('#vde-st-api-mode')?.value === 'openai' ? 'openai' : 'st_quiet';
            cfg.baseUrl = String(node.querySelector('#vde-st-api-url')?.value || '').trim();
            cfg.apiKey = String(node.querySelector('#vde-st-api-key')?.value || '').trim();
            cfg.model = String(node.querySelector('#vde-st-api-model')?.value || '').trim();
            cfg.temperature = Number(node.querySelector('#vde-st-api-temp')?.value) || 0.4;
            saveSettings();
        };

        ['#vde-st-api-mode', '#vde-st-api-url', '#vde-st-api-key', '#vde-st-api-model', '#vde-st-api-temp'].forEach(sel => {
            node.querySelector(sel)?.addEventListener('change', saveApi);
        });

        node.querySelector('#vde-st-api-test')?.addEventListener('click', async () => {
            saveApi();
            const outEl = node.querySelector('#vde-st-api-status');
            if (outEl) outEl.textContent = '正在检测连接…';
            const res = await testSecondaryApiConnection();
            if (outEl) outEl.textContent = res.message;
        });

        for (const qm of QUICK_MODULES_META) {
            node.querySelector(`#vde-st-qm-${qm.id}`)?.addEventListener('change', (e) => {
                s().quickModuleIcons[qm.id] = e.target.checked;
                saveSettings();
                this.refreshAllUi();
            });
        }

        node.querySelector('#vde-st-reset-v9')?.addEventListener('click', async () => {
            resetSettingsToV9Baseline();
            await pushAllSettingsToWorldbook();
            syncAllExtensionPrompts();
            this.refreshAllUi();
            this.notify('已一键恢复 V9 黄金基线默认态');
        });
    },

    buildShellInnerHtml(isModal = false) {
        const s = getSettings();
        const cs = getChatState();
        const wbStatus = getBoundWorldbookStatus();
        const microCount = countActiveMicroDirectives(cs.microState);
        const wardrobeOn = Boolean(cs.wardrobe?.lockInject);
        const expanded = isModal ? true : !s.dockCollapsed;
        const activeQuick = s.activeQuickModule || '';

        const statusDotText = wbStatus.linked
            ? `V10 已联动 (${wbStatus.bookName.slice(0, 12)})`
            : '独立指令模式';

        const quickButtonsHtml = QUICK_MODULES_META
            .filter(m => s.quickModuleIcons[m.id] !== false)
            .map(m => {
                const isAct = expanded && activeQuick === m.id;
                let badge = '';
                if (m.id === 'micro' && microCount > 0) badge = `<span class="vde-ico-badge">${microCount}</span>`;
                if (m.id === 'wardrobe' && wardrobeOn) badge = `<span class="vde-ico-badge">锁</span>`;
                return `
                    <button type="button" class="vde-qmod-btn${isAct ? ' is-active' : ''}" data-vde-act="open-quick-mod" data-mod="${m.id}" title="${esc(m.title)}">
                        <span>${m.icon}</span><span class="vde-qmod-lbl">${esc(m.label)}</span>${badge}
                    </button>
                `;
            }).join('');

        let bodyHtml = '';
        if (expanded) {
            if (activeQuick) {
                const qmMeta = QUICK_MODULES_META.find(x => x.id === activeQuick);
                let modHtml = '';
                if (activeQuick === 'statusbar') modHtml = renderStatusbarModule(this.local);
                else if (activeQuick === 'micro') modHtml = renderMicroModule();
                else if (activeQuick === 'wardrobe') modHtml = renderWardrobeModule(this.local);
                else if (activeQuick === 'terminal') modHtml = renderTerminalModule(this.local);
                else modHtml = renderCurtainModule(this.local);

                bodyHtml = `
                    <div class="vde-panel-body">
                        <div class="vde-mod-topbar">
                            <span class="vde-mod-title">${qmMeta ? `${qmMeta.icon} ${esc(qmMeta.title)}` : ''}</span>
                            <button type="button" class="vde-btn-sm" data-vde-act="close-quick-mod">← 返回四大主控</button>
                        </div>
                        ${modHtml}
                    </div>
                `;
            } else {
                const activeTab = MAIN_TABS_META.some(t => t.id === s.activeMainTab) ? s.activeMainTab : 'tab1';
                bodyHtml = `
                    <div class="vde-panel-body">
                        <div class="vde-main-tabs-bar">
                            <div class="vde-main-tabs">
                                ${MAIN_TABS_META.map(t => {
                                    const cnt = countTabActiveSwitches(t.id);
                                    return `
                                        <button type="button" class="vde-main-tab${activeTab === t.id ? ' is-active' : ''}" data-vde-act="set-main-tab" data-tab="${t.id}">
                                            <span>${t.code} ${esc(t.label)}</span>
                                            <span class="vde-tab-cnt">${cnt}</span>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                            <button type="button" class="vde-btn-sm" data-vde-act="reset-v9" title="恢复 V9 默认基线">↺ V9</button>
                        </div>
                        ${renderMainTabSplitView(activeTab, this.local)}
                    </div>
                `;
            }
        }

        return `
            <div class="vde-bar-row">
                <div class="vde-bar-left">
                    <span class="vde-brand">🦋 欲望引擎</span>
                    <div class="vde-mode-pills">
                        ${Object.values(RUNTIME_MODE_META).map(m => `
                            <button type="button" class="vde-mode-pill${s.runtimeMode === m.id ? ' is-active' : ''}" data-vde-act="set-runtime" data-val="${m.id}" title="${esc(m.desc)}">${esc(m.label)}</button>
                        `).join('')}
                    </div>
                    <span class="vde-wb-dot${wbStatus.linked ? ' is-linked' : ''}" title="${esc(statusDotText)}">${esc(statusDotText)}</span>
                </div>
                <div class="vde-bar-right">
                    ${quickButtonsHtml}
                    ${isModal
                        ? '<button type="button" class="vde-icon-ctrl" data-vde-act="close-modal" title="关闭面板">✕</button>'
                        : `<button type="button" class="vde-icon-ctrl" data-vde-act="open-modal" title="居中大窗展开">⚙</button>
                           <button type="button" class="vde-icon-ctrl" data-vde-act="toggle-dock" title="折叠或展开主控">${expanded ? '▴' : '▾'}</button>`
                    }
                </div>
            </div>
            ${bodyHtml}
        `;
    },

    captureScrollPositions(container) {
        const map = {};
        if (!container || typeof container.querySelectorAll !== 'function') return map;
        container.querySelectorAll('[data-vde-scroll]').forEach(el => {
            map[el.dataset.vdeScroll] = el.scrollTop || 0;
        });
        return map;
    },

    restoreScrollPositions(container, map) {
        if (!container || !map || typeof container.querySelectorAll !== 'function') return;
        container.querySelectorAll('[data-vde-scroll]').forEach(el => {
            const k = el.dataset.vdeScroll;
            if (Object.prototype.hasOwnProperty.call(map, k)) {
                el.scrollTop = map[k];
            }
        });
    },

    captureFolderStates(container) {
        if (!container || typeof container.querySelectorAll !== 'function') return;
        container.querySelectorAll('details[data-vde-fid]').forEach(el => {
            const fid = el.dataset.vdeFid;
            if (fid) this.local.folderStates[fid] = Boolean(el.open);
        });
    },

    restoreFolderStates(container) {
        if (!container || typeof container.querySelectorAll !== 'function') return;
        container.querySelectorAll('details[data-vde-fid]').forEach(el => {
            if (el.dataset.vdeForceOpen === '1') {
                el.open = true;
                return;
            }
            const fid = el.dataset.vdeFid;
            if (fid && Object.prototype.hasOwnProperty.call(this.local.folderStates, fid)) {
                el.open = Boolean(this.local.folderStates[fid]);
            }
        });
    },

    /**
     * Mount or refresh the A+C desire dock at the bottom of the latest non-empty AI floor.
     * Strictly coexists alongside Sigea-world's [data-sw-void-core="1"] without touching or removing it.
     */
    mountOrUpdateDock() {
        if (typeof document === 'undefined') return null;
        const s = getSettings();
        if (!s.enabled || !s.showDesireDock) {
            document.querySelectorAll('[data-vde-core="1"]').forEach(n => n.remove());
            return null;
        }

        const latestMes = findLatestAiMessageElement();
        if (!latestMes) {
            document.querySelectorAll('[data-vde-core="1"]').forEach(n => n.remove());
            return null;
        }

        const host = latestMes.querySelector('.mes_text') || latestMes.querySelector('.mes_block') || latestMes;
        let dock = document.getElementById(DOCK_ID);
        let savedScrolls = {};

        // Remove stale docks on older floors without touching any other extension's nodes
        document.querySelectorAll('[data-vde-core="1"]').forEach(n => {
            if (n !== dock) n.remove();
        });

        if (dock) {
            savedScrolls = this.captureScrollPositions(dock);
            this.captureFolderStates(dock);
        } else {
            dock = document.createElement('div');
            dock.id = DOCK_ID;
            dock.className = 'vde-core-dock notranslate';
            dock.setAttribute('translate', 'no');
            dock.setAttribute('data-vde-core', '1');
            this.bindContainerDelegation(dock, false);
        }

        // If Sigea-world void core dock exists in same host, insert right AFTER it (never remove/overlap)
        const swDock = host.querySelector('[data-sw-void-core="1"], .sw-void-core-dock');
        if (swDock && swDock.parentElement === host) {
            if (dock.parentElement !== host || dock.previousElementSibling !== swDock) {
                swDock.insertAdjacentElement('afterend', dock);
            }
        } else if (dock.parentElement !== host) {
            host.appendChild(dock);
        }

        dock.innerHTML = this.buildShellInnerHtml(false);
        this.restoreFolderStates(dock);
        this.restoreScrollPositions(dock, savedScrolls);
        return dock;
    },

    openModal() {
        if (typeof document === 'undefined') return;
        this.modalOpen = true;
        let overlay = document.getElementById(MODAL_ID);
        let savedScrolls = {};
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = MODAL_ID;
            overlay.className = 'vde-modal-overlay notranslate';
            overlay.setAttribute('translate', 'no');
            overlay.innerHTML = '<div class="vde-modal-shell" data-vde-modal-shell="1"></div>';
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) this.closeModal();
            });
            document.body.appendChild(overlay);
            this.bindContainerDelegation(overlay.querySelector('[data-vde-modal-shell="1"]'), true);
        } else {
            savedScrolls = this.captureScrollPositions(overlay);
            this.captureFolderStates(overlay);
        }
        const shell = overlay.querySelector('[data-vde-modal-shell="1"]');
        if (shell) {
            shell.innerHTML = this.buildShellInnerHtml(true);
            this.restoreFolderStates(shell);
            this.restoreScrollPositions(shell, savedScrolls);
        }
    },

    closeModal() {
        this.modalOpen = false;
        if (typeof document !== 'undefined') {
            document.getElementById(MODAL_ID)?.remove();
        }
    },

    toggleModal() {
        if (this.modalOpen) this.closeModal();
        else this.openModal();
    },

    refreshAllUi() {
        this.mountOrUpdateDock();
        if (this.modalOpen) this.openModal();
        this.syncSettingsDrawerValues();
        this.renderLatestFloorWhisper();
    },

    showRedLockConfirm(uid) {
        if (typeof document === 'undefined') return;
        this.pendingRedLockUid = Number(uid);
        document.getElementById(RED_LOCK_MODAL_ID)?.remove();
        const modal = document.createElement('div');
        modal.id = RED_LOCK_MODAL_ID;
        modal.className = 'vde-modal-overlay vde-redlock-overlay';
        modal.innerHTML = `
            <div class="vde-redlock-dialog" role="dialog" aria-modal="true">
                <div class="vde-redlock-title">二级红锁高危确认</div>
                <div class="vde-redlock-msg">该选项包含极端猎奇/残酷处刑内容，确认在本局解锁吗</div>
                <div class="vde-redlock-actions">
                    <button type="button" class="vde-btn" data-vde-redlock-act="cancel">取消并保持关闭</button>
                    <button type="button" class="vde-btn vde-btn-danger" data-vde-redlock-act="confirm">确认解锁开启</button>
                </div>
            </div>
        `;
        modal.addEventListener('click', async (e) => {
            const act = e.target?.dataset?.vdeRedlockAct;
            if (act === 'cancel' || e.target === modal) {
                this.pendingRedLockUid = null;
                modal.remove();
            } else if (act === 'confirm') {
                const targetUid = this.pendingRedLockUid;
                this.pendingRedLockUid = null;
                modal.remove();
                if (targetUid !== null) {
                    await toggleManagedUid(targetUid, { forceValue: true, redLockConfirmed: true });
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                    this.notify('已通过二级红锁确认并解锁该条目');
                }
            }
        });
        document.body.appendChild(modal);
    },

    renderLatestFloorWhisper() {
        if (typeof document === 'undefined') return;
        document.querySelectorAll('.vde-whisper-card').forEach(n => n.remove());
        const s = getSettings();
        if (!s.enabled || s.runtimeMode !== 'vanessa') return;

        const latestMes = findLatestAiMessageElement();
        if (!latestMes) return;
        const mesId = latestMes.getAttribute('mesid') ?? 'latest';
        const cs = getChatState();
        const rec = cs.vanessaWhispers?.[String(mesId)];
        if (!rec || !rec.text) return;

        const persona = getVanessaPersona();
        const card = document.createElement('div');
        card.className = `vde-whisper-card notranslate${rec.collapsed ? ' is-collapsed' : ''}`;
        card.setAttribute('translate', 'no');
        card.innerHTML = `
            <div class="vde-whisper-head">
                <span style="display:inline-flex;align-items:center;gap:6px;">
                    <img src="${persona.avatarUrl}" alt="${esc(persona.name)}" class="vde-mini-ava" />
                    <strong>${esc(persona.name)} · 帷幕低语</strong>
                </span>
                <div class="vde-inline-row">
                    <button type="button" class="vde-btn-sm" data-vde-whisper-act="reroll">重Roll</button>
                    <button type="button" class="vde-btn-sm" data-vde-whisper-act="fold">${rec.collapsed ? '展开' : '收起'}</button>
                </div>
            </div>
            ${rec.collapsed ? '' : `<div class="vde-whisper-body">${esc(rec.text)}</div>`}
        `;
        card.addEventListener('click', async (e) => {
            const act = e.target?.dataset?.vdeWhisperAct;
            if (act === 'fold') {
                rec.collapsed = !rec.collapsed;
                saveChatState();
                this.renderLatestFloorWhisper();
            } else if (act === 'reroll') {
                const ctx = getSTContext();
                const numId = parseInt(mesId, 10);
                const rawMes = Number.isFinite(numId) ? (ctx?.chat?.[numId]?.mes || '') : '';
                await generateVanessaFloorWhisper(mesId, rawMes, { force: true });
                this.renderLatestFloorWhisper();
            }
        });

        const dock = document.getElementById(DOCK_ID);
        if (dock && dock.parentElement) {
            dock.insertAdjacentElement('afterend', card);
        } else {
            const host = latestMes.querySelector('.mes_text') || latestMes;
            host.appendChild(card);
        }
    },

    bindContainerDelegation(rootEl, isModal) {
        if (!rootEl) return;

        // Track native <details> toggle events so folder state stays accurate even before next render
        rootEl.addEventListener('toggle', (e) => {
            const target = e.target;
            if (target?.tagName === 'DETAILS' && target.dataset?.vdeFid) {
                this.local.folderStates[target.dataset.vdeFid] = Boolean(target.open);
            }
        }, true);

        // Mobile virtual keyboard Enter key direct submission for single-line inputs
        rootEl.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            const t = e.target;
            const role = t?.dataset?.vdeRole;
            if (!role) return;
            const roleToBtnSelector = {
                'vanessa-input': '[data-vde-act="vanessa-send"]',
                'add-role-input': '[data-vde-act="add-custom-role"]',
                'cal-summary': '[data-vde-act="sb-add-cal"][data-status="done"]',
                'wd-save-name': '[data-vde-act="wd-save-outfit"]',
            };
            const sel = roleToBtnSelector[role];
            if (sel) {
                e.preventDefault();
                rootEl.querySelector(sel)?.click();
            }
        });

        // Input events (search, sliders, text fields)
        rootEl.addEventListener('input', (e) => {
            const t = e.target;
            if (!t) return;
            const s = getSettings();
            const cs = getChatState();

            if (t.dataset.vdeRole === 'prose-search') {
                this.local.proseSearch = t.value;
                this.refreshAllUi();
                const ref = rootEl.querySelector('[data-vde-role="prose-search"]');
                if (ref) {
                    ref.focus();
                    ref.setSelectionRange(ref.value.length, ref.value.length);
                }
                return;
            }
            if (t.dataset.vdeAct === 'contrast-axis') {
                const ax = t.dataset.axis;
                const val = Number(t.value) || 0;
                s.contrastAxes[ax] = val;
                saveSettings();
                syncAllExtensionPrompts();
                const badge = rootEl.querySelector(`[data-vde-axis-val="${ax}"]`);
                if (badge) {
                    badge.textContent = ['关闭', '1 轻度', '2 显著', '3 极致'][val] || '关闭';
                    badge.classList.toggle('is-lit', val > 0);
                }
                return;
            }
            if (t.dataset.vdeAct === 'peach-prob') {
                s.systemParams.peachDice.probability = Number(t.value) || 25;
                saveSettings();
                const badge = rootEl.querySelector('[data-vde-peach-val]');
                if (badge) badge.textContent = `${s.systemParams.peachDice.probability}%`;
                return;
            }
            if (t.dataset.vdeAct === 'vanessa-prob') {
                s.vanessaWhisperProb = Number(t.value) || 0;
                saveSettings();
                return;
            }
            if (t.dataset.vdeSysInput) {
                const [grp, key] = t.dataset.vdeSysInput.split('.');
                if (s.systemParams[grp]) {
                    s.systemParams[grp][key] = t.value;
                    saveSettings();
                    syncAllExtensionPrompts();
                }
                return;
            }
            if (t.dataset.vdeDossier) {
                const [sec, field] = t.dataset.vdeDossier.split('.');
                const dossier = ensureCharacterDossier(cs.activeDossierChar);
                if (dossier[sec]) {
                    dossier[sec][field] = t.type === 'range' || t.type === 'number' ? (Number(t.value) || 0) : t.value;
                    saveChatState();
                }
                return;
            }
            if (t.dataset.vdePartCur) {
                const dossier = ensureCharacterDossier(cs.activeDossierChar);
                const part = t.dataset.vdePartCur;
                if (dossier.bodyParts[part]) {
                    dossier.bodyParts[part].current = t.value;
                    saveChatState();
                }
                return;
            }
            if (t.dataset.vdeRole === 'micro-custom-note') {
                cs.microState.customNote = t.value;
                saveChatState();
                syncAllExtensionPrompts();
                return;
            }
            if (t.dataset.vdeWdField) {
                setWardrobeSlotField(t.dataset.vdeWdField, t.value);
                syncAllExtensionPrompts();
                return;
            }
            if (t.dataset.vdeRole === 'vanessa-input') {
                this.local.vanessaDraft = t.value;
            }
        });

        // Click delegation
        rootEl.addEventListener('click', async (e) => {
            const btn = e.target?.closest?.('[data-vde-act]');
            if (!btn) return;
            const act = btn.dataset.vdeAct;
            const s = getSettings();
            const cs = getChatState();

            if (act === 'toggle-dock') {
                s.dockCollapsed = !s.dockCollapsed;
                saveSettings();
                this.mountOrUpdateDock();
                return;
            }
            if (act === 'open-modal') {
                this.openModal();
                return;
            }
            if (act === 'close-modal') {
                this.closeModal();
                return;
            }
            if (act === 'set-runtime') {
                s.runtimeMode = btn.dataset.val;
                saveSettings();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                this.notify(`运行档位已切至：${RUNTIME_MODE_META[s.runtimeMode]?.label || s.runtimeMode}`);
                return;
            }
            if (act === 'open-quick-mod') {
                const mod = btn.dataset.mod;
                if (!isModal && !s.dockCollapsed && s.activeQuickModule === mod) {
                    s.dockCollapsed = true;
                } else {
                    s.activeQuickModule = mod;
                    s.dockCollapsed = false;
                }
                if (mod === 'wardrobe') {
                    this.local.savedOutfits = await listSavedOutfits().catch(() => []);
                }
                saveSettings();
                this.refreshAllUi();
                return;
            }
            if (act === 'close-quick-mod') {
                s.activeQuickModule = '';
                saveSettings();
                this.refreshAllUi();
                return;
            }
            if (act === 'set-main-tab') {
                s.activeMainTab = btn.dataset.tab;
                s.activeQuickModule = '';
                saveSettings();
                this.refreshAllUi();
                return;
            }
            if (act === 'set-sub-rail') {
                s.activeSubRail[btn.dataset.tab] = btn.dataset.rail;
                saveSettings();
                this.refreshAllUi();
                return;
            }
            if (act === 'reset-v9') {
                resetSettingsToV9Baseline();
                await pushAllSettingsToWorldbook();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                this.notify('已恢复 V9 默认基线配置');
                return;
            }
            if (act === 'toggle-uid' || act === 'toggle-uid-stop') {
                if (act === 'toggle-uid-stop') e.stopPropagation();
                const uid = Number(btn.dataset.uid);
                const isRedLock = btn.dataset.vdeRedlock === '1' || RED_LOCK_UIDS.includes(uid);
                const curOn = Boolean(s.uidStates[uid]);
                if (!curOn && isRedLock) {
                    this.showRedLockConfirm(uid);
                    return;
                }
                await toggleManagedUid(uid);
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'toggle-setting') {
                const k = btn.dataset.key;
                s[k] = !s[k];
                saveSettings();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'toggle-quick-icon') {
                const k = btn.dataset.key;
                s.quickModuleIcons[k] = !s.quickModuleIcons[k];
                saveSettings();
                this.refreshAllUi();
                return;
            }
            if (act === 'toggle-sys-param') {
                const [grp, key] = String(btn.dataset.path || '').split('.');
                if (s.systemParams[grp]) {
                    s.systemParams[grp][key] = !s.systemParams[grp][key];
                    saveSettings();
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                }
                return;
            }
            if (act === 'set-sys-param') {
                const [grp, key] = String(btn.dataset.path || '').split('.');
                if (s.systemParams[grp]) {
                    s.systemParams[grp][key] = btn.dataset.val;
                    saveSettings();
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                }
                return;
            }
            if (act === 'toggle-ntr-master') {
                const activeBranchUid = s.systemParams.ntr.branch === 'inevitable' ? 9436 : 9435;
                const isCurrentlyOn = Boolean(s.uidStates[9435] || s.uidStates[9436]);
                if (isCurrentlyOn) {
                    await applyUidUpdates({ 9435: false, 9436: false });
                } else {
                    await toggleManagedUid(activeBranchUid, { forceValue: true });
                }
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'set-ntr-branch') {
                s.systemParams.ntr.branch = btn.dataset.val === 'inevitable' ? 'inevitable' : 'reversible';
                const isCurrentlyOn = Boolean(s.uidStates[9435] || s.uidStates[9436]);
                if (isCurrentlyOn) {
                    await applyUidUpdates({
                        9435: s.systemParams.ntr.branch === 'reversible',
                        9436: s.systemParams.ntr.branch === 'inevitable',
                    });
                }
                saveSettings();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'eval-tempo-now') {
                this.notify('正在调用副 API 重判 NTR/NTL 节奏档位…');
                const res = await evaluateTempoBaton({ force: true });
                syncAllExtensionPrompts();
                this.refreshAllUi();
                const tierMap = { lurk: '暗流潜伏', interlude: '调味穿插', push: '强推进' };
                this.notify(res ? `已判定本轮节奏：${tierMap[res.tier] || res.tier}` : '副 API 暂未返回新节奏判定');
                return;
            }
            if (act === 'set-wb-outfit') {
                const val = btn.dataset.val;
                await applyUidUpdates({
                    2: val === '2',
                    4881: val === '4881',
                    4882: val === '4882',
                });
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'clear-prose') {
                const patch = {};
                PROSE_STYLES.forEach(p => { if (s.uidStates[p.uid]) patch[p.uid] = false; });
                await applyUidUpdates(patch);
                syncAllExtensionPrompts();
                this.refreshAllUi();
                this.notify('已清空全部已选文风');
                return;
            }
            if (act === 'clear-contrast') {
                s.contrastAxes = {};
                saveSettings();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                this.notify('17 组反差轴已归零');
                return;
            }
            if (act === 'add-custom-role') {
                const inp = rootEl.querySelector('[data-vde-role="add-role-input"]');
                const name = String(inp?.value || '').trim();
                if (name) {
                    if (!cs.customRoles.includes(name)) cs.customRoles.push(name);
                    if (!cs.roleTags[name]) cs.roleTags[name] = 'normal';
                    saveChatState();
                    this.refreshAllUi();
                }
                return;
            }
            if (act === 'cycle-role-tag') {
                const name = btn.dataset.roleName;
                const order = ['normal', 'focus', 'block'];
                const cur = cs.roleTags[name] || 'normal';
                cs.roleTags[name] = order[(order.indexOf(cur) + 1) % order.length];
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }

            // Statusbar actions
            if (act === 'sb-tab') {
                this.local.statusSubTab = btn.dataset.val;
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-pick-char') {
                cs.activeDossierChar = btn.dataset.char;
                ensureCharacterDossier(cs.activeDossierChar);
                saveChatState();
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-flip-card') {
                this.local.dualCardFlipped = !this.local.dualCardFlipped;
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-part-lv') {
                const dossier = ensureCharacterDossier(cs.activeDossierChar);
                const part = btn.dataset.part;
                if (dossier.bodyParts[part]) {
                    dossier.bodyParts[part].level = (dossier.bodyParts[part].level + 1) % 6;
                    saveChatState();
                    this.refreshAllUi();
                }
                return;
            }
            if (act === 'sb-advance-day') {
                advanceCycleDay(cs.activeDossierChar, 1);
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-set-const') {
                const dossier = ensureCharacterDossier(cs.activeDossierChar);
                dossier.cycle.constitution = btn.dataset.val;
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-pick-method') {
                this.local.selectedContraception = btn.dataset.val;
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-record-ejac') {
                const res = recordIntimateEjaculation(cs.activeDossierChar, this.local.selectedContraception);
                syncAllExtensionPrompts();
                this.refreshAllUi();
                this.notify(res.conceived ? `受孕检定命中（概率 ${res.percentText}）` : `已记录排精，本次未受孕（概率 ${res.percentText}）`);
                return;
            }
            if (act === 'sb-toggle-preg') {
                const dossier = ensureCharacterDossier(cs.activeDossierChar);
                dossier.cycle.pregnant = !dossier.cycle.pregnant;
                if (dossier.cycle.pregnant && !dossier.cycle.pregnantWeeks) dossier.cycle.pregnantWeeks = 1;
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-add-cal') {
                const inp = rootEl.querySelector('[data-vde-role="cal-summary"]');
                const txt = String(inp?.value || '').trim();
                if (txt) {
                    addCalendarEvent({ summary: txt, status: btn.dataset.status, partner: cs.activeDossierChar || getCurrentCharacterName() });
                    this.refreshAllUi();
                }
                return;
            }
            if (act === 'sb-toggle-ach') {
                const achId = btn.dataset.ach;
                const idx = cs.unlockedAchievements.indexOf(achId);
                if (idx === -1) cs.unlockedAchievements.push(achId);
                else cs.unlockedAchievements.splice(idx, 1);
                saveChatState();
                this.refreshAllUi();
                return;
            }
            if (act === 'sb-api-scan') {
                const ctx = getSTContext();
                const chat = ctx?.chat || [];
                const last = chat[chat.length - 1];
                this.notify('正在调用副 API 扫描更新状态档案…');
                const res = await runPostGenDossierScan(last?.mes || '', chat.length - 1, { force: true });
                this.refreshAllUi();
                this.notify(res.ok ? '档案扫描刷新完成' : '副 API 暂未返回增量变化');
                return;
            }

            // Micro Director actions
            if (act === 'micro-toggle-lock') {
                cs.microState.locked = !cs.microState.locked;
                saveChatState();
                this.refreshAllUi();
                return;
            }
            if (act === 'micro-clear') {
                clearMicroState(true);
                syncAllExtensionPrompts();
                this.refreshAllUi();
                this.notify('已清空本轮微操指令');
                return;
            }
            if (act === 'micro-set') {
                const field = btn.dataset.field;
                const val = btn.dataset.val;
                cs.microState[field] = cs.microState[field] === val ? '' : val;
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'micro-toggle-bool') {
                const field = btn.dataset.field;
                cs.microState[field] = !cs.microState[field];
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'micro-rm-item') {
                cs.microState.queuedItems = cs.microState.queuedItems.filter(x => x.id !== btn.dataset.id);
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'micro-rm-pose') {
                cs.microState.queuedPoses = cs.microState.queuedPoses.filter(x => x.id !== btn.dataset.id);
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }

            // Wardrobe actions
            if (act === 'wd-toggle-lock') {
                cs.wardrobe.lockInject = !cs.wardrobe.lockInject;
                saveChatState();
                syncAllExtensionPrompts();
                this.refreshAllUi();
                this.notify(cs.wardrobe.lockInject ? '衣柜着装锁定已开启' : '衣柜着装锁定已关闭，恢复零注入');
                return;
            }
            if (act === 'wd-target') {
                cs.wardrobe.target = btn.dataset.val === 'user' ? 'user' : 'character';
                saveChatState();
                this.refreshAllUi();
                return;
            }
            if (act === 'wd-preset') {
                const slotName = btn.dataset.slot;
                const id = btn.dataset.id;
                const src = slotName === 'outer' ? OUTER_PRESETS : (slotName === 'lingerie' ? LINGERIE_PRESETS : HOSIERY_PRESETS);
                const found = src.find(x => x.id === id);
                if (found) {
                    setWardrobeSlotField(slotName, found.text);
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                }
                return;
            }
            if (act === 'wd-cond') {
                setWardrobeSlotField('condition', btn.dataset.val);
                syncAllExtensionPrompts();
                this.refreshAllUi();
                return;
            }
            if (act === 'wd-save-outfit') {
                const inp = rootEl.querySelector('[data-vde-role="wd-save-name"]');
                const name = String(inp?.value || '').trim();
                if (!name) {
                    this.notify('请先输入套装名称');
                    return;
                }
                await saveNamedOutfit(name, getActiveWardrobeSlot());
                this.local.savedOutfits = await listSavedOutfits();
                this.refreshAllUi();
                this.notify(`已保存命名套装：${name}`);
                return;
            }
            if (act === 'wd-load-outfit') {
                const found = this.local.savedOutfits.find(o => o.id === btn.dataset.id);
                if (found) {
                    setWardrobeSlotField('outer', found.outer);
                    setWardrobeSlotField('lingerie', found.lingerie);
                    setWardrobeSlotField('hosiery', found.hosiery);
                    setWardrobeSlotField('condition', found.condition);
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                    this.notify(`已载入套装：${found.name}`);
                }
                return;
            }
            if (act === 'wd-del-outfit') {
                await deleteSavedOutfit(btn.dataset.id);
                this.local.savedOutfits = await listSavedOutfits();
                this.refreshAllUi();
                return;
            }

            // Terminal actions
            if (act === 'term-roll-gadget') {
                this.local.lastGadget = rollRandomGadget();
                this.refreshAllUi();
                return;
            }
            if (act === 'term-push-gadget') {
                const item = pushGadgetToMicro(btn.dataset.id);
                if (item) {
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                    this.notify(`已将「${item.name}」推入下一轮微操队列`);
                }
                return;
            }
            if (act === 'term-pose-cat') {
                this.local.terminalPoseCat = btn.dataset.cat;
                this.refreshAllUi();
                return;
            }
            if (act === 'term-roll-pose') {
                this.local.lastPose = rollRandomPose(this.local.terminalPoseCat);
                this.refreshAllUi();
                return;
            }
            if (act === 'term-push-pose') {
                const pose = pushPoseToMicro(btn.dataset.id);
                if (pose) {
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                    this.notify(`已将「${pose.name}」加入下一轮微操队列`);
                }
                return;
            }

            // Vanessa Curtain actions
            if (act === 'vanessa-clear-chat') {
                cs.vanessaChat = [];
                saveChatState();
                this.refreshAllUi();
                return;
            }
            if (act === 'vanessa-send') {
                const text = String(this.local.vanessaDraft || '').trim();
                if (!text || this.local.vanessaBusy) return;
                this.local.vanessaBusy = true;
                this.local.vanessaDraft = '';
                this.refreshAllUi();
                await sendVanessaSideMessage(text);
                this.local.vanessaBusy = false;
                this.refreshAllUi();
                return;
            }
            if (act === 'vanessa-use-chip') {
                const chip = btn.dataset.chip || '';
                if (chip) {
                    cs.microState.customNote = cs.microState.customNote
                        ? `${cs.microState.customNote}；${chip}`
                        : chip;
                    saveChatState();
                    syncAllExtensionPrompts();
                    this.refreshAllUi();
                    this.notify('鬼点子已填入微操台单轮导演暗令');
                }
            }
        });
    },
};
