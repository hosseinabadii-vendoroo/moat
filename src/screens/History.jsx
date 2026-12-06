import { formatWhen, snapshotSummary } from '../lib/view.js';

export default function History({ fw, history, restore, exportRules, importRules, busy, showCommands }) {
  const now = { enabled: fw.enabled, incoming: fw.incoming, rules: fw.rules };
  return (
    <>
      <header className="spread">
        <div><h1>History</h1><p className="muted" style={{ margin: '2px 0 0' }}>Before every change, Moat saves a copy of your rules. Restore any copy to undo what came after it.</p></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" style={{ minHeight: 44 }} disabled={busy} onClick={exportRules}>Export rules</button>
          <button type="button" className="btn" style={{ minHeight: 44 }} disabled={busy} onClick={importRules}>Import rules</button>
        </div>
      </header>
      <div className="list">
        <div className="list-row">
          <span className="dot" style={{ width: 10, height: 10, background: 'var(--green)' }} />
          <div style={{ flex: '1 1 260px' }}><div style={{ fontWeight: 600 }}>Now</div><div className="small muted">{snapshotSummary(now)}</div></div>
        </div>
        {history.map((h) => (
          <div key={h.id} className="list-row">
            <span className="dot" style={{ width: 10, height: 10, border: '2px solid var(--muted)' }} />
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{h.what}</div>
              <div className="small muted">{formatWhen(h.at)} · saved copy before this: {snapshotSummary(h.before)}</div>
              {showCommands && <code className="cmd small">{h.cmd}</code>}
            </div>
            <button type="button" className="btn" disabled={busy} onClick={() => restore(h)}>Restore to before this</button>
          </div>
        ))}
        {history.length === 0 && <div className="empty">No changes yet. Every change you make in Moat is saved here.</div>}
      </div>
    </>
  );
}
