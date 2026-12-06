import Icon from '../components/Icon.jsx';
import Seg from '../components/Seg.jsx';
import { TIPS } from '../lib/tips.js';
import { serviceName } from '../lib/ufw.js';
import { exposure, formatTime, formatWhen, policyWord } from '../lib/view.js';

const POLICY_LABEL = { deny: 'Block', reject: 'Refuse', allow: 'Allow' };

export default function Overview({ fw, logs, listening, history, act, undo, busy, setView, showCommands }) {
  const on = fw.enabled;
  const reachable = listening.filter((p) => exposure(p, fw).kind === 'open').length;
  const today = new Date().toDateString();
  const blockedToday = logs.filter((l) => l.verdict === 'block' && l.at && new Date(l.at).toDateString() === today).length;
  const recentBlocked = logs.filter((l) => l.verdict === 'block').slice(0, 4);
  const policyOptions = (dir, order) => order.map((p) => ({ value: p, label: POLICY_LABEL[p], tip: TIPS[dir][p] }));

  return (
    <>
      <section aria-label="Firewall status" className={'hero ' + (on ? 'on' : 'off')}>
        <div className="hero-icon" style={{ color: on ? 'var(--green)' : 'var(--amber)' }}>
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d={on ? 'M9 12l2 2 4-4' : 'M12 8v4M12 16h.01'} />
          </svg>
        </div>
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <h1 style={{ fontSize: 22, color: on ? 'var(--green)' : 'var(--amber)' }}>{on ? 'You are protected' : 'Your firewall is off'}</h1>
          <div style={{ color: 'var(--text2)' }}>
            {on
              ? `Unknown incoming connections are ${policyWord(fw.incoming)}. ${reachable} app${reachable === 1 ? ' is' : 's are'} reachable from other devices.`
              : 'Every program listening on this computer can be reached by other devices on the network.'}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <label htmlFor="fw-toggle" style={{ fontWeight: 600 }}>Firewall</label>
          <button id="fw-toggle" type="button" role="switch" aria-checked={on} className="switch" disabled={busy}
            onClick={() => act({ kind: 'setEnabled', on: !on, what: on ? 'Firewall turned off' : 'Firewall turned on' })}>
            <span />
          </button>
        </div>
      </section>

      <div className="stats">
        <button type="button" className="stat" onClick={() => setView('rules')}><div className="stat-label">Rules</div><div className="stat-value">{fw.rules.length}</div><div className="small muted">Manage rules</div></button>
        <button type="button" className="stat" onClick={() => setView('activity')}><div className="stat-label">Blocked today</div><div className="stat-value">{blockedToday}</div><div className="small muted">Connections stopped</div></button>
        <button type="button" className="stat" onClick={() => setView('ports')}><div className="stat-label">Reachable apps</div><div className="stat-value">{reachable}</div><div className="small muted">of {listening.length} listening</div></button>
      </div>

      <div className="row">
        <section aria-labelledby="pol-h" className="card stack" style={{ flex: '1 1 340px', minWidth: 0, gap: 16 }}>
          <div><h2 id="pol-h">Default behaviour</h2><p className="muted" style={{ margin: '2px 0 0', fontSize: 13 }}>What happens to traffic that no rule mentions. Hover an option to learn more.</p></div>
          <div className="stack" style={{ gap: 6 }}>
            <div style={{ fontWeight: 600 }}>Incoming connections</div>
            <Seg label="Incoming default" value={fw.incoming} disabled={busy} options={policyOptions('incoming', ['deny', 'reject', 'allow'])}
              onChange={(p) => act({ kind: 'setDefault', direction: 'incoming', policy: p, what: `Incoming default set to ${POLICY_LABEL[p].toLowerCase()}` })} />
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <div style={{ fontWeight: 600 }}>Outgoing connections</div>
            <Seg label="Outgoing default" value={fw.outgoing} disabled={busy} options={policyOptions('outgoing', ['allow', 'reject', 'deny'])}
              onChange={(p) => act({ kind: 'setDefault', direction: 'outgoing', policy: p, what: `Outgoing default set to ${POLICY_LABEL[p].toLowerCase()}` })} />
          </div>
        </section>

        <section aria-labelledby="blk-h" className="card stack" style={{ flex: '1 1 340px', minWidth: 0 }}>
          <div className="spread"><h2 id="blk-h">Recently blocked</h2><button type="button" className="link" onClick={() => setView('activity')}>See all activity</button></div>
          {recentBlocked.length === 0 && <div className="muted">Nothing blocked recently.</div>}
          {recentBlocked.map((l, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderTop: '1px solid var(--line)' }}>
              <span className="dot" style={{ background: 'var(--red)' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>{serviceName(l.port) || 'Port ' + l.port} <span className="muted" style={{ fontWeight: 400 }}>· {l.dir === 'in' ? 'incoming' : 'outgoing'} port {l.port}/{l.proto}</span></div>
                <div className="mono small muted">{l.dir === 'in' ? 'from' : 'to'} {l.remote}</div>
              </div>
              <span className="small muted">{formatTime(l.at)}</span>
            </div>
          ))}
        </section>
      </div>

      <section aria-labelledby="hist-h" className="card stack">
        <div className="spread">
          <div><h2 id="hist-h">Recent changes</h2><p className="muted" style={{ margin: '2px 0 0', fontSize: 13 }}>Moat saves your rules before every change, so you can always go back.</p></div>
          <button type="button" className="link" onClick={() => setView('history')}>See full history</button>
        </div>
        {history.length === 0 && <div className="muted">No changes yet. Changes you make in Moat will show up here.</div>}
        {history.slice(0, 3).map((h, i) => (
          <div key={h.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '10px 12px', background: 'var(--well)', border: '1px solid var(--line)', borderRadius: 10 }}>
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <div>{h.what}</div>
              {showCommands && <code className="cmd small">{h.cmd}</code>}
            </div>
            <span className="small muted">{formatWhen(h.at)}</span>
            {i === 0 && <button type="button" className="btn" disabled={busy} onClick={() => undo(h)}><Icon name="undo" size={14} width={2.2} />Undo</button>}
          </div>
        ))}
      </section>
    </>
  );
}
