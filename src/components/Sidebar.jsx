import Icon from './Icon.jsx';
import Seg from './Seg.jsx';

const NAV = [
  { id: 'overview', label: 'Overview', icon: 'shield' },
  { id: 'rules', label: 'Rules', icon: 'rules' },
  { id: 'activity', label: 'Activity', icon: 'activity' },
  { id: 'ports', label: 'Listening apps', icon: 'ports' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'about', label: 'About', icon: 'info' }
];

export default function Sidebar({ view, setView, counts, fw, info, theme, setTheme, showCommands, setShowCommands }) {
  const on = fw?.enabled;
  return (
    <nav aria-label="Main" className="side">
      <div className="brand">
        <div className="brand-mark"><Icon name="shield" width={2.2} /></div>
        <div><div style={{ fontWeight: 700, fontSize: 15 }}>Moat</div><div className="small muted">Firewall manager</div></div>
      </div>
      {NAV.map((n) => (
        <button key={n.id} type="button" className="nav-btn" aria-current={view === n.id ? 'page' : undefined} onClick={() => setView(n.id)}>
          <Icon name={n.icon} />
          <span>{n.label}</span>
          {counts[n.id] !== undefined && <span className="count">{counts[n.id]}</span>}
        </button>
      ))}
      <div style={{ flex: 1 }} />
      <div className="stack" style={{ gap: 6, padding: '0 4px 10px' }}>
        <span className="small muted">Appearance</span>
        <Seg label="Appearance" value={theme} onChange={setTheme} options={[
          { value: 'auto', label: 'Auto (follow Ubuntu)', icon: <Icon name="auto" /> },
          { value: 'light', label: 'Daylight', icon: <Icon name="sun" /> },
          { value: 'dark', label: 'Midnight', icon: <Icon name="moon" /> }
        ]} />
        <label className="small muted" style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 32 }}>
          <input type="checkbox" checked={showCommands} onChange={(e) => setShowCommands(e.target.checked)} />
          Show terminal commands
        </label>
      </div>
      <div className="side-foot">
        {fw && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text)', fontWeight: 600 }}>
            <span className="dot" style={{ background: on ? '#3fcf8e' : '#f5a524' }} />{on ? 'Protected' : 'Firewall off'}
          </div>
        )}
        {info?.demo && <div style={{ color: 'var(--amber)' }}>Demo mode · sample data</div>}
        <div>Moat {info?.version} · ufw</div>
      </div>
    </nav>
  );
}
