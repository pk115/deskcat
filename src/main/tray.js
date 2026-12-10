const { Tray, Menu, app } = require('electron');
const path = require('path');

// getState() -> { muted, autostart }; setState(patch) persists changes.
function createTray(win, getState, setState, showHome) {
  const tray = new Tray(path.join(__dirname, '../../assets/tabby/tray.png'));
  function rebuild() {
    const muted = getState().muted;
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'บ้านแมว', click: showHome },
      { label: 'แสดงเฉพาะแมว', type: 'checkbox', checked: getState().catOnly, click: (item) => {
        setState({ catOnly: item.checked });
        win.webContents.send('cat:display-only', item.checked);
      } },
      { label: '🍗 Feed', click: () => win.webContents.send('cat:action', 'feed') },
      { label: '😴 Sleep', click: () => win.webContents.send('cat:action', 'sleep') },
      { label: '🧶 Play', click: () => win.webContents.send('cat:action', 'play') },
      { type: 'separator' },
      { label: muted ? '🔈 Unmute' : '🔇 Mute', click: () => { const m = !muted; setState({ muted: m }); win.webContents.send('cat:mute', m); rebuild(); } },
      { label: 'Start with Windows', visible: app.isPackaged, type: 'checkbox', checked: getState().autostart, click: (item) => setState({ autostart: item.checked }) },
      { type: 'separator' },
      { label: 'ออกจาก DeskCat', click: () => app.quit() },
    ]));
  }
  tray.setToolTip('Desktop Cat');
  tray.on('click', showHome);
  rebuild();
  return tray;
}

module.exports = { createTray };

