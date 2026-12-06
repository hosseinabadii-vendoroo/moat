import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { formFromRule } from '../lib/ufw.js';
import { actionChip, actionLabel, remoteLabel, ruleName, rulePortLabel } from '../lib/view.js';

export default function Rules({ fw, tab, setTab, act, busy, openAdd, openEdit }) {
  const [q, setQ] = useState('');
  const inTab = fw.rules.filter((r) => r.dir === tab);
  const needle = q.trim().toLowerCase();
  const shown = inTab
    .map((r, k) => ({ r, num: k + 1 }))
    .filter(({ r }) => !needle || [ruleName(r), r.port, r.remote, r.comment, r.app].join(' ').toLowerCase().includes(needle));
  const count = (d) => fw.rules.filter((r) => r.dir === d).length;

  return (
    <>
      <header className="spread">
        <div><h1>Rules</h1><p className="muted" style={{ margin: '2px 0 0' }}>Checked top to bottom. The first rule that matches wins.</p></div>
        <button type="button" className="btn btn-primary" onClick={openAdd}><Icon name="plus" size={16} width={2.5} />Add rule</button>
      </header>

      <div role="tablist" aria-label="Rule direction" className="tabs">
        {[['in', 'Incoming'], ['out', 'Outgoing']].map(([d, label]) => (
          <button key={d} type="button" role="tab" className="tab" aria-selected={tab === d} onClick={() => { setTab(d); setQ(''); }}>
            {label}<span className="badge">{count(d)}</span>
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <label htmlFor="rule-q" className="sr-only">Search rules</label>
        <input id="rule-q" type="search" className="input" style={{ flex: '1 1 280px', width: 'auto', minHeight: 44, background: 'var(--card)' }}
          value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by port, app, address or note" />
        <span className="muted" style={{ fontSize: 13 }}>{shown.length} of {inTab.length} rules</span>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>#</th><th>Action</th><th>Service / port</th><th>{tab === 'in' ? 'From' : 'To'}</th><th>Note</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {shown.map(({ r, num }) => (
              <tr key={r.tokens.join(' ')}>
                <td className="muted">{num}</td>
                <td><span className={'chip ' + actionChip(r.action)}>{actionLabel(r.action)}</span></td>
                <td><div style={{ fontWeight: 600 }}>{ruleName(r)}</div><div className="mono small muted">{rulePortLabel(r)}{r.iface ? ' · on ' + r.iface : ''}</div></td>
                <td className="mono" style={{ fontSize: 13, color: 'var(--text2)' }}>{remoteLabel(r.remote)}</td>
                <td className="muted">{r.comment || '—'}</td>
                <td><div className="row-actions">
                  {(() => {
                    const form = formFromRule(r);
                    return (
                      <button type="button" className="icon-btn" disabled={busy || !form}
                        aria-label={`Edit rule ${num}, ${ruleName(r)}`}
                        title={form ? 'Edit' : 'This rule uses options the form can’t show (like a network interface). Delete it and add a new one instead.'}
                        onClick={() => openEdit(r, form)}>
                        <Icon name="edit" size={16} />
                      </button>
                    );
                  })()}
                  <button type="button" className="icon-btn" style={{ color: 'var(--red)' }} disabled={busy}
                    aria-label={`Delete rule ${num}, ${ruleName(r)}`}
                    onClick={() => act({ kind: 'deleteRule', spec: r.tokens, what: `Deleted rule: ${ruleName(r)}${r.comment ? ' (' + r.comment + ')' : ''}` })}>
                    <Icon name="trash" size={16} />
                  </button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <div className="empty">{inTab.length ? 'No rules match your search.' : `No ${tab === 'in' ? 'incoming' : 'outgoing'} rules yet.`}</div>}
      </div>
    </>
  );
}
