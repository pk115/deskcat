const { companionPrompt } = require('./companion');
const { choices, sendChat } = require('./chat-providers');
const breeds = require('../renderer/breeds.json');
const { app, BrowserWindow, ipcMain, dialog, screen } = require('electron');
const path = require('node:path');
const Store = require('electron-store');
const { createOverlay } = require('./overlay-window');
const { wirePassthrough } = require('./passthrough');
const { createTray } = require('./tray');
const { applyAutostart } = require('./autostart');
const { openMemory } = require('./cat-memory');
const { ageStage, createCatLife, COATS, SHOP } = require('../renderer/cat-life');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  const store = new Store({ defaults: { catOnly: true, muted: false, autostart: false } });
  const getState = () => ({ catOnly: store.get('catOnly'), muted: store.get('muted'), autostart: store.get('autostart') });
  const setState = (patch) => {
    for (const [k, v] of Object.entries(patch)) store.set(k, v);
    if (app.isPackaged && 'autostart' in patch) applyAutostart(patch.autostart);
  };

  let win = null;
  let panel = null;
  let memory;
  let activeId;
  let loadedId;
  let switching = false;
  let tray = null; // keep a reference so the tray isn't garbage-collected
  let quitting = false;
  app.on('before-quit', () => { quitting = true; });
  function showHome() {
    if (panel) return panel.focus();
    panel = new BrowserWindow({
      width: 570, height: 730, title: 'บ้านแมว · DeskCat',
      backgroundColor: '#f6efe3',
      webPreferences: { backgroundThrottling: false, preload: path.join(__dirname, 'home-preload.js') },
    });
    panel.removeMenu();
    panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    panel.webContents.on('will-navigate', (event) => event.preventDefault());
    panel.on('closed', () => { panel = null; });
    panel.loadFile(path.join(__dirname, '../renderer/home.html'));
  }
  ipcMain.on('cat:load-life', (event) => {
    if (event.sender !== win?.webContents) {
      event.returnValue = {};
      return;
    }
    loadedId = activeId;
    event.returnValue = { ...memory.load(activeId).state, catOnly: store.get('catOnly'), muted: store.get('muted') };
  });
  ipcMain.on('cat:save-life', (event, life, notes = []) => {
    let saved = false;
    try {
      if (event.sender === win?.webContents && loadedId) {
        memory.save(loadedId, life, notes);
        saved = true;
      }
    } catch (error) {
      console.error('Could not save DeskCat memory', error);
    }
    event.returnValue = saved;
  });
  ipcMain.handle('home:read', (event) => {
    if (event.sender !== panel?.webContents) return null;
    const cat = memory.load(activeId);
    const age = ageStage(cat.state.life);
    return {
      ...cat, catOnly: store.get('catOnly'), providers: choices, cats: memory.cats(), notes: memory.recent(cat.id), shop: SHOP,
      age, stageKey: age.key, stage: age.name,
      breeds, filters: COATS.map(coat => coat.filter),
    };
  });
  ipcMain.handle('home:action', async (event, action, value) => {
    if (event.sender !== panel?.webContents) return;
    if (action === 'adopt' || action === 'select') {
      const rawName = typeof value === 'string' ? value : value?.name;
      const name = typeof rawName === 'string' ? rawName.trim().slice(0, 28) : '';
      if (switching) return;
            let id = Number(value);
      if (action === 'adopt' && name) {
        const life = createCatLife();
        if (typeof value === 'object') {
          if (!Object.hasOwn(breeds, value.breed) || !Number.isInteger(value.color) || !breeds[value.breed].colors[value.color]) return;
          if (value.growthMode !== undefined && !['real', 'fast'].includes(value.growthMode)) return;
          life.growthMode = value.growthMode ?? 'real';
          life.genes.breed = value.breed;
          life.genes.coat = value.color;
        }
        id = memory.adopt(name, { life });
      }
      if (id && id !== activeId && memory.load(id)) {
        switching = true;
        activeId = id;
        store.set('activeCat', id);
        const loaded = new Promise((resolve) => win.webContents.once('did-stop-loading', resolve));
        win.webContents.reload();
        await loaded;
        switching = false;
      }
      return;
    }
    if (action === 'heard' && value?.cat === activeId && loadedId === activeId && !switching &&
        ['name','come','eat','play'].includes(value.command)) {
      const cursor = screen.getCursorScreenPoint();
      const area = win.getContentBounds();
      win.webContents.send('cat:action','heard',{ command:value.command, x:cursor.x-area.x, y:cursor.y-area.y });
      return;
    }
    if (['feed', 'sleep', 'play', 'clean', 'meow', 'basicFood'].includes(action) ||
        (['buy', 'equip', 'remove'].includes(action) && Object.hasOwn(SHOP, value))) {
      win.webContents.send('cat:action', action, value);
    }
  });
  ipcMain.handle('home:chat', async (event, model, text, history = [], provider = 'ollama', key = '', mode = 'listen') => {
    if (event.sender !== panel?.webContents) return '';
    if (typeof model !== 'string' || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(model) ||
        (provider === 'ollama' && /(?:-cloud|:cloud)(?:$|:)/i.test(model)) || typeof key !== 'string' ||
        typeof text !== 'string' || !text.trim() || text.length > 1000) {
      throw new Error('ระบุชื่อโมเดลและข้อความที่ต้องการส่ง');
    }
    const { name, state } = memory.load(activeId);
    const previous = Array.isArray(history) ? history.slice(-4).flatMap((turn) => {
      if (typeof turn?.question !== 'string' || typeof turn.answer !== 'string') return [];
      return [
        { role: 'user', content: turn.question.slice(0, 1000) },
        { role: 'assistant', content: turn.answer.slice(0, 1000) },
      ];
    }) : [];
    return sendChat(provider, model, [

      { role: 'system', content: companionPrompt(mode, { name, genes: state.life?.genes, bond: state.life?.bond, events: memory.recent(activeId).slice(0, 4) }) },
        ...previous,
        { role: 'user', content: text },
    ], key);
  });
  app.whenReady().then(async () => {
    memory = await openMemory(path.join(app.getPath('userData'), 'cats.sqlite'), store.get('life', {}));
    activeId = store.get('activeCat', 1);
    if (!memory.load(activeId)) activeId = memory.cats()[0].id;
    if (app.isPackaged) applyAutostart(store.get('autostart'));
    win = createOverlay();
    win.on('session-end', () => { quitting = true; });
    win.on('close', (event) => {
      if (!quitting) event.preventDefault();
    });
    wirePassthrough(win);
    tray = createTray(win, getState, setState, showHome);
  }).catch((error) => {
    dialog.showErrorBox('DeskCat', error.message);
    app.quit();
  });
  app.on('second-instance', () => { if (win) win.show(); });
  app.on('window-all-closed', () => app.quit());
}
