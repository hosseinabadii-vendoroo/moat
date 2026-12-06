import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import Icon from './components/Icon.jsx';
import Sidebar from './components/Sidebar.jsx';
import Toast from './components/Toast.jsx';
import Activity from './screens/Activity.jsx';
import About from './screens/About.jsx';
import AddRule from './screens/AddRule.jsx';
import History from './screens/History.jsx';
import Overview from './screens/Overview.jsx';
import Ports from './screens/Ports.jsx';
import Rules from './screens/Rules.jsx';

function useStored(key, initial) {
  const [v, setV] = useState(() => {
    const s = localStorage.getItem(key);
    return s === null ? initial : JSON.parse(s);
  });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(v)); }, [key, v]);
  return [v, setV];
}

function useTheme(pref) {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = pref === 'auto' ? (mq.matches ? 'dark' : 'light') : pref;
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
}

export default function App() {
  const [info, setInfo] = useState(null);
  const [conn, setConn] = useState({ status: 'connecting', error: '' });
  const [fw, setFw] = useState(null);
  const [history, setHistory] = useState([]);
  const [logInfo, setLogInfo] = useState({ entries: [], blockedToday: 0, capped: false });
  const logs = logInfo.entries;
  const [listening, setListening] = useState([]);
  const [view, setView] = useState('overview');
  const [ruleTab, setRuleTab] = useState('in');
  const [add, setAdd] = useState(null); // null or initial form values
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useStored('moat.theme', 'auto');
  const [showCommands, setShowCommands] = useStored('moat.showCommands', true);
  const toastTimer = useRef(null);
  useTheme(theme);

  const showToast = useCallback((t) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), t.error ? 8000 : 4000);
  }, []);

  const refresh = useCallback(async () => {
    const [s, h] = await Promise.all([api.state(), api.history()]);
    setFw(s);
    setHistory(h);
  }, []);
  const refreshLogs = useCallback(() => api.logs().then(setLogInfo).catch((e) => showToast({ error: true, msg: 'Could not read the firewall log: ' + e.message })), [showToast]);
  const refreshPorts = useCallback(() => api.listening().then(setListening).catch((e) => showToast({ error: true, msg: 'Could not list listening apps: ' + e.message })), [showToast]);

  const connect = useCallback(async () => {
    setConn({ status: 'connecting', error: '' });
    try {
      setInfo(await api.info());
      await api.connect();
      await refresh();
      setConn({ status: 'ok', error: '' });
      refreshLogs();
      refreshPorts();
    } catch (e) {
      setConn({ status: 'error', error: e.message });
    }
  }, [refresh, refreshLogs, refreshPorts]);

  useEffect(() => { connect(); }, [connect]);

  // Keep activity and ports fresh while the app is open.
  useEffect(() => {
    if (conn.status !== 'ok') return undefined;
    const t = setInterval(() => {
      if (view === 'activity' || view === 'overview') refreshLogs();
      if (view === 'ports' || view === 'overview') refreshPorts();
    }, 10000);
    return () => clearInterval(t);
  }, [conn.status, view, refreshLogs, refreshPorts]);

  // Runs one change, shows what happened, and reloads. Returns true on success.
  const act = useCallback(async (change) => {
    setBusy(true);
    try {
      const entry = await api.change(change);
      showToast({ msg: entry.what, cmd: entry.cmd });
      await refresh();
      if (change.kind === 'addRule' || change.kind === 'deleteRule') refreshPorts();
      return true;
    } catch (e) {
      showToast({ error: true, msg: 'That didn’t work: ' + e.message });
      return false;
    } finally {
      setBusy(false);
    }
  }, [refresh, refreshPorts, showToast]);

  const restore = useCallback(async (h, label) => {
    setBusy(true);
    try {
      const entry = await api.restore(h.id);
      showToast({ msg: label || entry.what, cmd: entry.cmd });
      await refresh();
      refreshPorts();
    } catch (e) {
      showToast({ error: true, msg: 'Could not restore: ' + e.message });
    } finally {
      setBusy(false);
    }
  }, [refresh, refreshPorts, showToast]);

  const fileAction = useCallback(async (fn, okMsg) => {
    setBusy(true);
    try {
      const res = await fn();
      if (res) { showToast({ msg: okMsg(res) }); await refresh(); }
    } catch (e) {
      showToast({ error: true, msg: e.message });
    } finally {
      setBusy(false);
    }
  }, [refresh, showToast]);

  if (conn.status !== 'ok' || !fw) {
    return (
      <div className="center-screen">
        <div className="card stack" style={{ maxWidth: 440, textAlign: 'center', alignItems: 'center', padding: 32 }}>
          <div className="brand-mark" style={{ width: 56, height: 56, borderRadius: 14 }}><Icon name="shield" size={28} /></div>
          <h1 style={{ fontSize: 20 }}>{conn.status === 'error' ? 'Moat needs your permission' : 'Connecting to the firewall…'}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {conn.status === 'error'
              ? 'Managing the firewall needs administrator rights. Ubuntu asks for your password once each time Moat starts.'
              : 'Ubuntu will ask for your password so Moat can manage the firewall.'}
          </p>
          {conn.status === 'error' && <p className="small" style={{ color: 'var(--red)', margin: 0 }}>{conn.error}</p>}
          {conn.status === 'error' && <button type="button" className="btn btn-primary" onClick={connect}>Try again</button>}
        </div>
      </div>
    );
  }

  const counts = { rules: fw.rules.length, ports: listening.length };
  const shared = { fw, act, busy, showCommands };

  return (
    <div className="app">
      <Sidebar view={view} setView={setView} counts={counts} fw={fw} info={info} theme={theme} setTheme={setTheme}
        showCommands={showCommands} setShowCommands={setShowCommands} />
      <main className="main">
        {view === 'overview' && <Overview {...shared} logs={logs} todayInfo={logInfo} listening={listening} history={history} setView={setView}
          undo={(h) => restore(h, 'Undid: ' + h.what)} />}
        {view === 'rules' && <Rules {...shared} tab={ruleTab} setTab={setRuleTab} openAdd={() => setAdd({ dir: ruleTab })}
          openEdit={(rule, form) => setAdd({ ...form, editing: rule })} />}
        {view === 'activity' && <Activity {...shared} logs={logs} refreshLogs={refreshLogs} goToRules={(d) => { setRuleTab(d); setView('rules'); }} />}
        {view === 'ports' && <Ports {...shared} listening={listening} refresh={refreshPorts} openAdd={(init) => setAdd({ dir: 'in', ...init })} />}
        {view === 'about' && <About showToast={showToast} />}
        {view === 'history' && <History {...shared} history={history} restore={(h) => restore(h)}
          exportRules={() => fileAction(api.exportRules, (p) => 'Rules exported to ' + p)}
          importRules={() => fileAction(api.importRules, (e) => e.what)} />}
      </main>
      {add && <AddRule {...shared} dir={add.dir} initial={add} editing={add.editing} onClose={() => setAdd(null)} />}
      <Toast toast={toast} showCommands={showCommands} />
    </div>
  );
}
