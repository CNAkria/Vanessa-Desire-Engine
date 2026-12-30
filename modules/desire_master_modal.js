// modules/desire_master_modal.js — Compatibility facade routing DesireMasterModal.open(tab) directly into
// the floating panel (#lilith-panel-cn -> #page-desire / #page-worldbook / #page-achievements) without spawning a second modal.

import { saveState } from './storage.js';
import { getDesireState } from './desire_engine.js';
import { detectAndBindDesireWorldbook } from './desire_worldbook_bridge.js';
import {
    DesireWorkspace,
    VDE_ENGINE_TABS,
    mapLegacyDesireTab,
    renderDesireWorkspaceHtml,
    renderStandaloneWorldbookHtml,
    renderStandaloneAchievementsHtml,
    renderStandaloneFetishHtml,
} from './desire_workspace_ui.js';

export const VDE_MASTER_MODAL_ID = 'vde-master-modal';
export const VDE_MASTER_BACKDROP_ID = 'vde-master-backdrop';
export { VDE_ENGINE_TABS, mapLegacyDesireTab };

export const DesireMasterModal = {
    isOpen: false,
    onRefreshHost: null,
    onOpenPanelTab: null,
    onOpenPrimaryTab: null,
    onClosePanel: null,

    configure({ onRefreshHost = null, onOpenPanelTab = null, onOpenPrimaryTab = null, onClosePanel = null } = {}) {
        if (onRefreshHost) this.onRefreshHost = onRefreshHost;
        if (onOpenPanelTab) this.onOpenPanelTab = onOpenPanelTab;
        if (onOpenPrimaryTab) this.onOpenPrimaryTab = onOpenPrimaryTab;
        if (onClosePanel) this.onClosePanel = onClosePanel;
        DesireWorkspace.configure({
            onRefreshHost: this.onRefreshHost,
            onOpenPanelTab: (tab) => this.open(tab),
            onOpenPrimaryTab: (tab) => {
                if (typeof this.onOpenPrimaryTab === 'function') this.onOpenPrimaryTab(tab);
                else this.open(tab);
            },
        });
    },

    open(initialTab = null) {
        const de = getDesireState();
        const mapped = mapLegacyDesireTab(initialTab);
        if (typeof document !== 'undefined') {
            document.getElementById(VDE_MASTER_MODAL_ID)?.remove();
            document.getElementById(VDE_MASTER_BACKDROP_ID)?.remove();
        }
        this.isOpen = true;

        if (mapped === 'worldbook' || mapped === 'achievements' || mapped === 'fetish') {
            if (typeof this.onOpenPrimaryTab === 'function') {
                this.onOpenPrimaryTab(mapped);
            } else if (typeof this.onOpenPanelTab === 'function') {
                this.onOpenPanelTab(mapped);
            }
            if (de.engineMasterEnabled !== false && de.worldbookEngineMode === 'native_worldbook') {
                detectAndBindDesireWorldbook({ forceRefresh: false }).then(() => {
                    DesireWorkspace.refreshAllMounted();
                }).catch(() => {});
            }
            return;
        }

        if (mapped) {
            de.uiState.engineTab = mapped;
            saveState();
        }
        if (typeof this.onOpenPanelTab === 'function') {
            this.onOpenPanelTab(mapped || de.uiState.engineTab || 'control');
        } else if (typeof document !== 'undefined') {
            const page = document.getElementById('page-desire');
            if (page) DesireWorkspace.mountPanel(page, { subTab: mapped });
        }
        if (de.engineMasterEnabled !== false && de.worldbookEngineMode === 'native_worldbook') {
            detectAndBindDesireWorldbook({ forceRefresh: false }).then(() => {
                DesireWorkspace.refreshAllMounted();
            }).catch(() => {});
        }
    },

    close() {
        this.isOpen = false;
        if (typeof document !== 'undefined') {
            document.getElementById(VDE_MASTER_MODAL_ID)?.remove();
            document.getElementById(VDE_MASTER_BACKDROP_ID)?.remove();
        }
        this.onClosePanel?.();
        this.onRefreshHost?.();
    },

    destroy() {
        this.isOpen = false;
        if (typeof document !== 'undefined') {
            document.getElementById(VDE_MASTER_MODAL_ID)?.remove();
            document.getElementById(VDE_MASTER_BACKDROP_ID)?.remove();
        }
    },

    buildMasterHtml(tabOverride = null) {
        const mapped = mapLegacyDesireTab(tabOverride);
        if (mapped === 'worldbook') {
            return renderStandaloneWorldbookHtml();
        }
        if (mapped === 'achievements') {
            return renderStandaloneAchievementsHtml();
        }
        if (mapped === 'fetish') {
            return renderStandaloneFetishHtml();
        }
        if (mapped) {
            getDesireState().uiState.engineTab = mapped;
        }
        return renderDesireWorkspaceHtml('panel');
    },
};
