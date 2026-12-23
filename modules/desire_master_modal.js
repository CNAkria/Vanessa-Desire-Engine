// modules/desire_master_modal.js — Compatibility facade routing DesireMasterModal.open(tab) directly into
// the floating panel (#lilith-panel-cn -> #page-desire) without spawning a second full-screen popup modal.

import { saveState } from './storage.js';
import { getDesireState } from './desire_engine.js';
import { detectAndBindDesireWorldbook } from './desire_worldbook_bridge.js';
import {
    DesireWorkspace,
    VDE_ENGINE_TABS,
    mapLegacyDesireTab,
    renderDesireWorkspaceHtml,
} from './desire_workspace_ui.js';

export const VDE_MASTER_MODAL_ID = 'vde-master-modal';
export const VDE_MASTER_BACKDROP_ID = 'vde-master-backdrop';
export { VDE_ENGINE_TABS, mapLegacyDesireTab };

export const DesireMasterModal = {
    isOpen: false,
    onRefreshHost: null,
    onOpenPanelTab: null,
    onClosePanel: null,

    configure({ onRefreshHost = null, onOpenPanelTab = null, onClosePanel = null } = {}) {
        if (onRefreshHost) this.onRefreshHost = onRefreshHost;
        if (onOpenPanelTab) this.onOpenPanelTab = onOpenPanelTab;
        if (onClosePanel) this.onClosePanel = onClosePanel;
        DesireWorkspace.configure({
            onRefreshHost: this.onRefreshHost,
            onOpenPanelTab: (tab) => this.open(tab),
        });
    },

    open(initialTab = null) {
        const de = getDesireState();
        const mapped = mapLegacyDesireTab(initialTab);
        if (mapped) {
            de.uiState.engineTab = mapped;
            saveState();
        }
        // Ensure no obsolete independent modal DOM lingers
        if (typeof document !== 'undefined') {
            document.getElementById(VDE_MASTER_MODAL_ID)?.remove();
            document.getElementById(VDE_MASTER_BACKDROP_ID)?.remove();
        }
        this.isOpen = true;
        if (typeof this.onOpenPanelTab === 'function') {
            this.onOpenPanelTab(mapped || de.uiState.engineTab || 'control');
        } else if (typeof document !== 'undefined') {
            const page = document.getElementById('page-desire');
            if (page) DesireWorkspace.mountPanel(page, { subTab: mapped });
        }
        detectAndBindDesireWorldbook({ forceRefresh: false }).then(() => {
            DesireWorkspace.refreshPanelIfMounted();
        }).catch(() => {});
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
        if (mapped) {
            getDesireState().uiState.engineTab = mapped;
        }
        return renderDesireWorkspaceHtml('panel');
    },
};
