import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import Seg from '../components/Seg.jsx';
import { findMatchingRule, serviceName } from '../lib/ufw.js';
import { formatTime } from '../lib/view.js';

function specFor(action, l) {
  return l.dir === 'out'
    ? [action, 'out', 'to', l.remote, 'port', l.port, 'proto', l.proto]
    : [action, 'from', l.remote, 'to', 'any', 'port', l.port, 'proto', l.proto];
}

export default function Activity({ fw, logs, act, busy, refreshLogs, goToRules }) {
  const [filter, setFilter] = useState('all');
  const [confirm, setConfirm] = useState(null);
  const shown = logs.filter((l) => filter === 'all' || l.verdict === filter);
  const actionable = (l) => (l.proto === 'tcp' || l.proto === 'udp') && l.port && l.remote;

  const block = (l) => act({
    kind: 'addRule', insert: 1, spec: [...specFor('deny', l), 'comment', 'Blocked from activity'],
    what: `Blocked ${l.remote} from ${serviceName(l.port) || 'port ' + l.port}`
  }).then(() => setConfirm(null));

  return (
    <>
      <header className="spread">
        <div><h1>Activity</h1><p className="muted" style={{ margin: '2px 0 0' }}>Connections the firewall stopped or let through, newest first. Read from the ufw log.</p></div>
        <button type="button" className="btn" onClick={refreshLogs}><Icon name="refresh" size={14} />Refresh</button>
      </header>

      {fw.logging === 'off' && (
        <div className="alert">
          <span style={{ flex: '1 1 260px' }}><strong>Logging is off,</strong> so the firewall doesn’t record what it blocks and this list stays empty.</span>
          <button type="button" className="btn" disabled={busy} onClick={() => act({ kind: 'setLogging', level: 'low', what: 'Turned on firewall logging' })}>Turn on logging</button>
        </div>
      )}

      <div style={{ maxWidth: 360 }}>
        <Seg label="Filter activity" value={filter} onChange={setFilter}
          options={[{ value: 'all', label: 'All' }, { value: 'block', label: 'Blocked' }, { value: 'allow', label: 'Allowed' }]} />
      </div>

      <div className="list">
        {shown.length === 0 && <div className="empty">Nothing to show yet.</div>}
        {shown.map((l, i) => {
          const blocked = l.verdict === 'block';
          const match = blocked ? null : findMatchingRule(fw.rules, l);
          const pos = match ? fw.rules.filter((r) => r.dir === l.dir).indexOf(match.rule) + 1 : 0;
          const key = l.at + l.remote + l.port + i;
          const name = serviceName(l.port) || 'Port ' + l.port;
          return (
            <div key={key} className="list-row">
              <span className="mono small muted" style={{ width: 70 }}>{formatTime(l.at)}</span>
              <span className={'chip ' + (blocked ? 'chip-block' : 'chip-allow')} style={{ width: 70, textAlign: 'center' }}>{blocked ? 'Blocked' : 'Allowed'}</span>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>{name} <span className="muted" style={{ fontWeight: 400 }}>· {l.dir === 'in' ? 'incoming to' : 'outgoing to'} port {l.port}/{l.proto}</span></div>
                <div className="mono small muted">{l.dir === 'in' ? `${l.remote} → this computer (${l.iface})` : `this computer (${l.iface}) → ${l.remote}`}</div>
                {match && (
                  <button type="button" className="link small" onClick={() => goToRules(l.dir)}>
                    Allowed by {l.dir === 'in' ? 'incoming' : 'outgoing'} rule {pos}{match.rule.comment ? ' · ' + match.rule.comment : ''}
                  </button>
                )}
              </div>
              {actionable(l) && blocked && (
                <button type="button" className="btn" disabled={busy}
                  onClick={() => act({ kind: 'addRule', spec: [...specFor('allow', l), 'comment', 'Allowed from activity'], what: `Allowed ${name} ${l.dir === 'in' ? 'from' : 'to'} ${l.remote}` })}>
                  Allow this
                </button>
              )}
              {actionable(l) && !blocked && confirm !== key && (
                <button type="button" className="btn" disabled={busy}
                  onClick={() => (l.dir === 'in' && l.port === '22' ? setConfirm(key) : block(l))}>Block this</button>
              )}
              {confirm === key && (
                <div role="alert" className="alert">
                  <span style={{ flex: '1 1 260px', fontSize: 13 }}><strong style={{ color: 'var(--amber)' }}>Careful:</strong> this may be your own SSH connection. Blocking {l.remote} could lock you out of this computer.</span>
                  <button type="button" className="btn" onClick={() => setConfirm(null)}>Cancel</button>
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={() => block(l)}>Block anyway</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
