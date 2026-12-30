// tests/v1_4_4_topbar_and_drawer_theme.test.mjs — Regression suite for v1.4.4 topbar full-icon busy theme color & themed extension drawer bar

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function makeMockEl(id = '') {
    const classes = new Set();
    const attrs = new Map();
    return {
        id,
        dataset: {},
        textContent: '',
        style: {
            setProperty() {},
            removeProperty() {},
        },
        classList: {
            add: (...xs) => xs.forEach(x => classes.add(x)),
            remove: (...xs) => xs.forEach(x => classes.delete(x)),
            toggle: (x, force) => {
                if (force === undefined) {
                    if (classes.has(x)) { classes.delete(x); return false; }
                    classes.add(x); return true;
                }
                if (force) classes.add(x);
                else classes.delete(x);
                return Boolean(force);
            },
            contains: (x) => classes.has(x),
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k) ?? null,
    };
}

const domMap = new Map();
const avatarEl = makeMockEl('lilith-avatar-cn');
const topbarBtnEl = makeMockEl('sigea-world-topbar-btn');
const drawerPillEl = makeMockEl('sw-st-drawer-pill');
domMap.set(avatarEl.id, avatarEl);
domMap.set(topbarBtnEl.id, topbarBtnEl);
domMap.set(drawerPillEl.id, drawerPillEl);

const stContext = {
    chatId: 'v144_test_chat',
    characterId: 0,
    name1: '希恩',
    name2: '艾薇尔',
    characters: [{ name: '艾薇尔' }],
    chat: [],
    chatMetadata: {},
    extensionSettings: {},
    saveSettingsDebounced: () => {},
    saveMetadataDebounced: () => {},
};

globalThis.window = {
    innerWidth: 394,
    innerHeight: 853,
    SillyTavern: { getContext: () => stContext },
};
globalThis.SillyTavern = globalThis.window.SillyTavern;
globalThis.document = {
    getElementById: (id) => domMap.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
};

const { EXTENSION_VERSION } = await import('../modules/config.js');
const { validateState } = await import('../modules/storage.js');
const { UIManager } = await import('../modules/ui_manager.js');
const { FastChannel } = await import('../modules/fast_channel.js');
const { getDesireState } = await import('../modules/desire_engine.js');

validateState();

// 1. Version & manifest parity
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
assert.equal(EXTENSION_VERSION, '1.4.5');
assert.equal(manifest.version, '1.4.5');

// 2. Settings HTML themed bar & intact inline-drawer structure
const settingsHtml = fs.readFileSync(path.join(rootDir, 'settings.html'), 'utf8');
assert.match(settingsHtml, /class="inline-drawer-toggle inline-drawer-header sw-ext-theme-bar"/);
assert.match(settingsHtml, /id="sw-st-drawer-pill"/);
assert.match(settingsHtml, /inline-drawer-icon fa-solid fa-circle-chevron-down down sw-ext-bar-icon/);
assert.match(settingsHtml, /inline-drawer-content/);

// 3. CSS rules: full-icon busy color pulse (no legacy tiny dot) & themed drawer bar
const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
assert.match(css, /#sigea-world-topbar-btn\.sw-busy\s*\{[\s\S]*color:\s*var\(--vde-accent-strong/);
assert.match(css, /animation:\s*sw-topbar-pulse/);
assert.doesNotMatch(css, /#sigea-world-topbar-btn\.sw-busy::after/);
assert.match(css, /#sigea-world-settings\s*>\s*\.inline-drawer-toggle\.inline-drawer-header\.sw-ext-theme-bar/);
assert.match(css, /#sigea-world-settings\s+\.sw-ext-bar-pill/);

// 4. Multi-channel busy aggregation: assistant + fast_channel independently & concurrently
UIManager._busyChannels.clear();
assert.equal(UIManager.setChannelBusy('fast_channel', true), true);
assert.equal(topbarBtnEl.classList.contains('sw-busy'), true);
assert.equal(topbarBtnEl.dataset.busyChannels, 'fast_channel');
assert.equal(drawerPillEl.classList.contains('is-busy'), true);
assert.equal(drawerPillEl.textContent, '快通道运行中');

// Assistant starts concurrently while FastChannel is still running
assert.equal(UIManager.setLoadingState(true), true);
assert.equal(topbarBtnEl.classList.contains('sw-busy'), true);
assert.equal(drawerPillEl.textContent, '双通道运行中');

// FastChannel finishes -> topbar MUST stay busy while assistant is still running
assert.equal(UIManager.setChannelBusy('fast_channel', false), true);
assert.equal(topbarBtnEl.classList.contains('sw-busy'), true);
assert.equal(drawerPillEl.textContent, '伴生运行中');

// Assistant finishes -> topbar returns idle & pill returns normal
assert.equal(UIManager.setLoadingState(false), false);
assert.equal(topbarBtnEl.classList.contains('sw-busy'), false);
assert.equal(topbarBtnEl.dataset.busyChannels, undefined);
assert.equal(drawerPillEl.classList.contains('is-busy'), false);
assert.match(drawerPillEl.textContent, /^已开启 · v1\.4\.5$/);

// 5. Desire paused state reflects in drawer pill
const de = getDesireState();
de.enabled = false;
UIManager.syncDrawerSummaryPill();
assert.equal(drawerPillEl.classList.contains('is-paused'), true);
assert.match(drawerPillEl.textContent, /^已暂停 · v1\.4\.5$/);
de.enabled = true;
UIManager.syncDrawerSummaryPill();
assert.equal(drawerPillEl.classList.contains('is-paused'), false);

// 6. FastChannel listener hookup smoke check
const handler = () => UIManager.setChannelBusy('fast_channel', FastChannel.inFlightKeys.size > 0);
FastChannel.statusListeners.add(handler);
FastChannel.inFlightKeys.add('test:1:0:both');
FastChannel.notifyStatus({ busy: true });
assert.equal(topbarBtnEl.classList.contains('sw-busy'), true);
FastChannel.inFlightKeys.delete('test:1:0:both');
FastChannel.notifyStatus({ busy: false });
assert.equal(topbarBtnEl.classList.contains('sw-busy'), false);
FastChannel.statusListeners.delete(handler);

console.log('=== Vanessa Desire Engine v1.4.4 Topbar & Drawer Theme Suite: 6/6 PASSED ===');
