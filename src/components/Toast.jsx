import Icon from './Icon.jsx';

export default function Toast({ toast, showCommands }) {
  if (!toast) return null;
  return (
    <div role={toast.error ? 'alert' : 'status'} className={'toast' + (toast.error ? ' error' : '')}>
      <div style={{ fontWeight: 600, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <span style={{ color: toast.error ? 'var(--red)' : 'var(--green)', marginTop: 2 }}><Icon name={toast.error ? 'warn' : 'ok'} size={16} width={2.5} /></span>
        <span>{toast.msg}</span>
      </div>
      {showCommands && toast.cmd && <code className="cmd" style={{ display: 'block', marginTop: 6 }}>{toast.cmd}</code>}
    </div>
  );
}
