import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HelperClient, INSTALLED_HELPER } from './helper-client.js';
import { History } from './history.js';
import {
  parseAdded, parseVerbose, parseLog, parseSs, specToCommand, ACTIONS, POLICIES
} from '../src/lib/ufw.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const DEMO = process.env.MOAT_DEMO === '1';
const DEV = process.env.MOAT_DEV === '1';

app.setName('Moat');
const userData = app.getPath('userData');
fs.mkdirSync(userData, { recursive: true });

// Packaged: the helper sits next to the moat binary. When that is the .deb's
// /usr/lib/moat, it is the root-owned copy the polkit policy names.
// Running from the project folder: use the copy in helper/.
const helperPath = app.isPackaged
  ? path.join(path.dirname(fs.realpathSync(process.execPath)), 'moat-helper')
  : path.join(root, 'helper', 'moat_helper.py');
const INSTALLED = helperPath === INSTALLED_HELPER;
const helper = new HelperClient({
  helperPath,
  demoStatePath: DEMO ? path.join(userData, 'demo-firewall.json') : null,
  installed: INSTALLED
});
const history = new History(path.join(userData, DEMO ? 'history-demo.json' : 'history.json'));

// ---------- window ----------

const boundsFile = path.join(userData, 'window.json');
function loadBounds() {
  try { return JSON.parse(fs.readFileSync(boundsFile, 'utf8')); } catch { return {}; }
}

// Installed icon first, then the one in the project folder.
const ICON = ['/usr/share/icons/hicolor/512x512/apps/moat.png', path.join(root, 'build', 'icons', '512x512.png')]
  .find((f) => fs.existsSync(f));

function createWindow() {
  const saved = loadBounds();
  const win = new BrowserWindow({
    width: saved.width || 1280,
    height: saved.height || 800,
    x: saved.x,
    y: saved.y,
    minWidth: 760,
    minHeight: 560,
    title: 'Moat',
    icon: ICON,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e1116' : '#f6f7f9',
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });
  if (saved.maximized) win.maximize();
  const saveBounds = () => {
    const b = win.getNormalBounds();
    fs.writeFileSync(boundsFile, JSON.stringify({ ...b, maximized: win.isMaximized() }));
  };
  win.on('close', saveBounds);
  // Links open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (DEV) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(root, 'dist', 'index.html'));
  return win;
}

// ---------- firewall reads ----------

async function readState() {
  const s = await helper.request('status');
  const v = parseVerbose(s.verbose);
  return { ...v, rules: parseAdded(s.added) };
}

function snapshotOf(state) {
  return {
    enabled: state.enabled,
    incoming: state.incoming,
    outgoing: state.outgoing,
    rules: state.rules.map((r) => r.tokens)
  };
}

function withoutComment(spec) {
  const i = spec.indexOf('comment');
  return i < 0 ? spec : [...spec.slice(0, i), ...spec.slice(i + 2)];
}

function checkSpec(spec) {
  if (!Array.isArray(spec) || !spec.length || !ACTIONS.includes(spec[0]) || !spec.every((t) => typeof t === 'string')) {
    throw new Error('Invalid rule');
  }
  return spec;
}

function checkSnapshot(s) {
  if (!s || !POLICIES.includes(s.incoming) || !POLICIES.includes(s.outgoing) || !Array.isArray(s.rules)) {
    throw new Error('This file is not a valid set of Moat rules.');
  }
  s.rules.forEach(checkSpec);
  return { enabled: Boolean(s.enabled), incoming: s.incoming, outgoing: s.outgoing, rules: s.rules };
}

async function applySnapshot(snap) {
  await helper.request('reset_and_apply', {
    enabled: snap.enabled, incoming: snap.incoming, outgoing: snap.outgoing, rules: snap.rules
  });
}

function restoreCommand(snap) {
  return `sudo ufw --force reset && sudo ufw default ${snap.incoming} incoming && sudo ufw default ${snap.outgoing} outgoing`
    + ` && … re-add ${snap.rules.length} rule${snap.rules.length === 1 ? '' : 's'}`
    + (snap.enabled ? ' && sudo ufw enable' : '');
}

// ---------- IPC ----------

function handle(name, fn) {
  ipcMain.handle(name, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });
}

handle('moat:info', async () => ({ version: pkg.version, demo: DEMO }));

handle('moat:connect', async () => {
  await helper.start();
  return true;
});

handle('moat:state', readState);

// Count today's blocks over a long stretch of the log, but send only the newest
// entries to the window. capped = the stretch ran out while still in today.
const LOG_LINES = 5000;
handle('moat:logs', async () => {
  const text = await helper.request('logs', { lines: LOG_LINES });
  const all = parseLog(text);
  const today = new Date().toDateString();
  const isToday = (l) => l.at && new Date(l.at).toDateString() === today;
  const blockedToday = all.filter((l) => l.verdict === 'block' && isToday(l)).length;
  const lineCount = text.split('\n').filter(Boolean).length;
  const capped = lineCount >= LOG_LINES && all.length > 0 && isToday(all[all.length - 1]);
  return { entries: all.slice(0, 300), blockedToday, capped };
});

handle('moat:listening', async () => parseSs(await helper.request('listening')));

handle('moat:history', async () => history.list());

// change: { kind, what, ...args }
handle('moat:change', async (change) => {
  const before = snapshotOf(await readState());
  const what = String(change.what || 'Changed the firewall').slice(0, 200);
  let cmd;
  switch (change.kind) {
    case 'setEnabled':
      await helper.request('set_enabled', { on: Boolean(change.on) });
      cmd = change.on ? 'sudo ufw enable' : 'sudo ufw disable';
      break;
    case 'setDefault':
      await helper.request('set_default', { direction: change.direction, policy: change.policy });
      cmd = `sudo ufw default ${change.policy} ${change.direction}`;
      break;
    case 'setLogging':
      await helper.request('set_logging', { level: change.level });
      cmd = `sudo ufw logging ${change.level}`;
      break;
    case 'addRule': {
      const spec = checkSpec(change.spec);
      const insert = Number.isInteger(change.insert) ? change.insert : undefined;
      await helper.request('add_rule', { spec, insert });
      cmd = insert ? specToCommand(['insert', String(insert), ...spec]) : specToCommand(spec);
      break;
    }
    case 'deleteRule': {
      const spec = checkSpec(change.spec);
      await helper.request('delete_rule', { spec });
      cmd = specToCommand(['delete', ...withoutComment(spec)]);
      break;
    }
    default:
      throw new Error('Unknown change');
  }
  return history.add({ what, cmd, before });
});

handle('moat:restore', async (id) => {
  const entry = history.get(Number(id));
  if (!entry) throw new Error('That saved copy no longer exists.');
  const before = snapshotOf(await readState());
  const target = checkSnapshot(entry.before);
  await applySnapshot(target);
  return history.add({ what: 'Restored rules to before: ' + entry.what, cmd: restoreCommand(target), before });
});

handle('moat:export', async () => {
  const state = await readState();
  const stamp = new Date().toISOString().slice(0, 10);
  const res = await dialog.showSaveDialog({
    title: 'Export firewall rules',
    defaultPath: path.join(app.getPath('documents'), `moat-rules-${stamp}.json`),
    filters: [{ name: 'Moat rules', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePath) return null;
  const data = { app: 'moat', format: 1, appVersion: pkg.version, exportedAt: new Date().toISOString(), ...snapshotOf(state) };
  fs.writeFileSync(res.filePath, JSON.stringify(data, null, 2));
  return res.filePath;
});

handle('moat:import', async () => {
  const res = await dialog.showOpenDialog({
    title: 'Import firewall rules',
    properties: ['openFile'],
    filters: [{ name: 'Moat rules', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePaths[0]) return null;
  let data;
  try { data = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8')); } catch { throw new Error('This file is not a valid set of Moat rules.'); }
  if (data.app !== 'moat') throw new Error('This file was not exported by Moat.');
  const target = checkSnapshot(data);
  const before = snapshotOf(await readState());
  await applySnapshot(target);
  return history.add({ what: 'Imported rules from ' + path.basename(res.filePaths[0]), cmd: restoreCommand(target), before });
});

// ---------- lifecycle ----------

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
  helper.stop();
  app.quit();
});
