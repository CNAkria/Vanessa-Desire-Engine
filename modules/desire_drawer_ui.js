// modules/desire_drawer_ui.js — Void Core 4th Pill [🦋 引擎] Isomorphic In-Flow Drawer Renderer
// Shares the unified DesireWorkspace component (hostMode='dock') with floating panel #page-desire

import {
    DesireWorkspace,
    getDesireWorkspaceSignature,
    VDE_DOCK_TABS,
} from './desire_workspace_ui.js';

export { VDE_DOCK_TABS };

export function getDesireDrawerSignature() {
    return getDesireWorkspaceSignature();
}

export function renderDesireDrawerPane({ showToast, dock } = {}) {
    return DesireWorkspace.createDockElement({ showToast, dock });
}
