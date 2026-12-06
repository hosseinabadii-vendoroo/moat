import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Seg from '../components/Seg.jsx';
import { TIPS } from '../lib/tips.js';
import { buildSpec, serviceName, specToCommand, validateForm } from '../lib/ufw.js';

const ACTION_LABEL = { allow: 'Allow', deny: 'Block', reject: 'Refuse', limit: 'Limit' };

function sentence(f) {
  const ip = f.ip.trim();
  const port = f.port.trim();
  const proto = f.proto === 'both' ? 'TCP and UDP' : f.proto.toUpperCase();
  const portPart = port ? `port ${port} (${proto})` : 'any port';
  const verb = { allow: 'Let', deny: 'Silently drop', reject: 'Refuse (and tell the sender)', limit: 'Allow but slow down repeated attempts from' }[f.action];
  if (f.dir === 'in') {
    const who = ip || 'any device';
    return f.action === 'allow'
      ? `Let ${who} connect to ${portPart} on this computer.`
      : `${verb} ${f.action === 'limit' ? who + ' to' : 'connections from ' + who + ' to'} ${portPart} on this computer.`;
  }
  return `${f.action === 'allow' ? 'Let' : verb} connections from this computer out to ${ip || 'any address'} on ${portPart}.`;
}

export default function AddRule({ dir, initial, onClose, act, busy, showCommands }) {
  const [f, setF] = useState({ action: 'allow', dir, ip: '', port: '', proto: 'tcp', comment: '', ...initial });
  const [tried, setTried] = useState(false);
  const errors = validateForm(f);
  const ok = Object.keys(errors).length === 0;
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const hint = serviceName(f.port.trim());

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function save() {
    setTried(true);
    if (!ok) return;
    const name = hint || (f.port ? 'port ' + f.port : f.ip);
    const done = await act({ kind: 'addRule', spec: buildSpec(f), what: `Rule added: ${ACTION_LABEL[f.action].toLowerCase()} ${name}${f.ip ? (f.dir === 'in' ? ' from ' : ' to ') + f.ip : ''}` });
    if (done) onClose();
  }

  const show = (k) => tried && errors[k];

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-h" className="dialog">
        <div className="spread">
          <h2 id="add-h" style={{ fontSize: 18 }}>{f.dir === 'in' ? 'Add an incoming rule' : 'Add an outgoing rule'}</h2>
          <button type="button" className="icon-btn" style={{ border: 0 }} aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600 }}>What do you want to do?</div>
          <Seg label="Action" value={f.action} onChange={(v) => set({ action: v })}
            options={['allow', 'deny', 'reject', 'limit'].map((a) => ({ value: a, label: ACTION_LABEL[a], tip: TIPS.action[a] }))} />
        </div>

        <div className="row" style={{ gap: 10 }}>
          <div className="field" style={{ flex: '1 1 230px' }}>
            <label htmlFor="f-ip">{f.dir === 'in' ? 'From IP address' : 'To IP address'}</label>
            <input id="f-ip" className="input mono" value={f.ip} onChange={(e) => set({ ip: e.target.value })} aria-invalid={Boolean(show('ip'))}
              placeholder="e.g. 203.0.113.7 or 192.168.1.0/24" autoFocus />
            {show('ip') ? <span className="err">{errors.ip}</span> : <span className="small muted">Leave empty to match any address.</span>}
          </div>
          <div className="field" style={{ flex: '1 1 150px' }}>
            <label htmlFor="f-port">Port</label>
            <input id="f-port" className="input mono" value={f.port} onChange={(e) => set({ port: e.target.value })} aria-invalid={Boolean(show('port'))}
              placeholder="e.g. 22 or 6000:6010" />
            {show('port') ? <span className="err">{errors.port}</span> : <span className="small muted">{hint ? 'Known as: ' + hint : 'One port, a list (80,443) or a range (6000:6010).'}</span>}
          </div>
        </div>

        <div className="field">
          <span className="small muted">Protocol</span>
          <Seg label="Protocol" value={f.proto} onChange={(v) => set({ proto: v })}
            options={[{ value: 'tcp', label: 'TCP' }, { value: 'udp', label: 'UDP' }, { value: 'both', label: 'Both' }]} />
          {show('proto') && <span className="err">{errors.proto}</span>}
        </div>

        <div className="field">
          <label htmlFor="f-note" className="small muted" style={{ fontWeight: 400 }}>Note (optional)</label>
          <input id="f-note" className="input" value={f.comment} onChange={(e) => set({ comment: e.target.value })} aria-invalid={Boolean(show('comment'))} placeholder="Why this rule exists" />
          {show('comment') && <span className="err">{errors.comment}</span>}
        </div>

        <div className="preview">
          <div className="small muted" style={{ marginBottom: 4 }}>In plain words</div>
          <div style={{ fontWeight: 500 }}>{sentence(f)}</div>
          {showCommands && ok && <><div className="small muted" style={{ margin: '10px 0 4px' }}>Command that will run</div><code className="cmd">{specToCommand(buildSpec(f))}</code></>}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn" style={{ minHeight: 44 }} onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>Add rule</button>
        </div>
      </div>
    </div>
  );
}
