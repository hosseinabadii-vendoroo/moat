import Icon from '../components/Icon.jsx';
import { serviceName } from '../lib/ufw.js';
import { exposure } from '../lib/view.js';

const COLOR = { local: 'var(--muted)', open: 'var(--amber)', blocked: 'var(--green)' };

export default function Ports({ fw, listening, act, busy, refresh, openAdd }) {
  return (
    <>
      <header className="spread">
        <div><h1>Listening apps</h1><p className="muted" style={{ margin: '2px 0 0' }}>Programs on this computer waiting for connections, and whether other devices can reach them.</p></div>
        <button type="button" className="btn" onClick={refresh}><Icon name="refresh" size={14} />Refresh</button>
      </header>
      {listening.length === 0 && <div className="list"><div className="empty">No programs are listening for connections.</div></div>}
      <div className="port-grid">
        {listening.map((p) => {
          const e = exposure(p, fw);
          const app = p.proc || serviceName(p.port) || 'Unknown program';
          return (
            <div key={p.proto + p.port + p.proc + p.addr} className="card stack">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--well)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: 'var(--accent)' }}>{app[0].toUpperCase()}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{app}</div>
                  <div className="mono small muted">{serviceName(p.port) ? serviceName(p.port) + ' · ' : ''}{p.port}/{p.proto} · {p.addr}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: COLOR[e.kind] }}><span className="dot" style={{ background: COLOR[e.kind] }} />{e.text}</div>
              <div className="small muted">{e.detail}</div>
              {e.kind === 'blocked' && (
                <button type="button" className="btn" disabled={busy} onClick={() => openAdd({ port: p.port, proto: p.proto, comment: app })}>Allow access…</button>
              )}
              {e.kind === 'open' && fw.enabled && (
                <button type="button" className="btn" disabled={busy}
                  onClick={() => act({ kind: 'addRule', insert: 1, spec: ['deny', `${p.port}/${p.proto}`, 'comment', `Block ${app}`], what: `Blocked access to ${app} (port ${p.port})` })}>
                  Block access
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
