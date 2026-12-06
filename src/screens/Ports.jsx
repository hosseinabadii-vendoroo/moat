import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { serviceName } from '../lib/ufw.js';
import { exposure } from '../lib/view.js';

const COLOR = { local: 'var(--muted)', open: 'var(--amber)', blocked: 'var(--green)' };

const TABS = [
  { kind: 'open', label: 'Reachable', empty: 'No program can be reached from other devices.' },
  { kind: 'blocked', label: 'Blocked', empty: 'No listening program is blocked by the firewall.' },
  { kind: 'local', label: 'Only this computer', empty: 'No program is listening only for this computer.' }
];

export default function Ports({ fw, listening, act, busy, refresh, openAdd }) {
  const [tab, setTab] = useState('open');
  const rows = listening.map((p) => ({ p, e: exposure(p, fw) }));
  const count = (kind) => rows.filter((r) => r.e.kind === kind).length;
  const shown = rows.filter((r) => r.e.kind === tab);
  const current = TABS.find((t) => t.kind === tab);
  return (
    <>
      <header className="spread">
        <div><h1>Listening apps</h1><p className="muted" style={{ margin: '2px 0 0' }}>Programs on this computer waiting for connections, and whether other devices can reach them.</p></div>
        <button type="button" className="btn" onClick={refresh}><Icon name="refresh" size={14} />Refresh</button>
      </header>
      <div role="tablist" aria-label="Who can reach these programs" className="tabs">
        {TABS.map((t) => (
          <button key={t.kind} type="button" role="tab" className="tab" aria-selected={tab === t.kind} onClick={() => setTab(t.kind)}>
            {t.label}<span className="badge">{count(t.kind)}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <div className="list"><div className="empty">{listening.length ? current.empty : 'No programs are listening for connections.'}</div></div>}
      <div className="port-grid">
        {shown.map(({ p, e }) => {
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
