import { useEffect, useState, version as reactVersion } from 'react';
import Icon from '../components/Icon.jsx';
import { api } from '../api.js';

/* global __VITE_VERSION__ */

const USES = [
  ['See what your firewall is doing', 'Which connections it stopped or let through, in plain words, without reading logs.'],
  ['Open a port for one device', 'Let your phone reach a dev server on your laptop, and nobody else.'],
  ['Keep a service private', 'Make sure a database or other program can’t be reached from the network.'],
  ['Run a VPN kill switch', 'Block everything outgoing except the VPN, so nothing leaks if the VPN drops.'],
  ['Undo a mistake', 'Every change is saved first, so you can go back to any earlier set of rules.'],
  ['Learn ufw', 'Each change shows the exact terminal command it runs.']
];

const SAFETY = [
  'You type your password once when Moat opens. Ubuntu asks for it, not Moat.',
  'Only a small helper runs as root. It accepts a fixed list of firewall commands and checks every word of a rule.',
  'Moat saves your rules before every change.',
  'Undo and Restore change only what differs and never switch the firewall off.',
  'When a change blocks more, Moat also cuts off connections that are already open, so nothing keeps slipping through.'
];

const MODE = {
  installed: 'Installed from the .deb package',
  project: 'Running from the project folder',
  demo: 'Demo mode, with sample data (your firewall is not touched)'
};

export default function About({ showToast }) {
  const [a, setA] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.about().then(setA).catch((e) => setErr(e.message)); }, []);

  const built = a ? [
    ['Moat', a.version],
    ['Electron', a.electron, 'Desktop app shell'],
    ['Chromium', a.chrome, 'Draws the window'],
    ['Node.js', a.node, 'Runs the app’s main process'],
    ['React', reactVersion, 'User interface'],
    ['Vite', __VITE_VERSION__, 'Builds the interface'],
    ['Python', a.python, 'Runs the root helper'],
    ['ufw', a.ufw.replace(/^ufw\s*/, ''), 'Ubuntu’s firewall, which Moat controls']
  ] : [];

  function copy() {
    const text = [
      `Moat ${a.version} (${MODE[a.mode]})`,
      `${a.os}, ${a.arch}`,
      ...built.slice(1).map(([name, v]) => `${name} ${v}`)
    ].join('\n');
    navigator.clipboard.writeText(text)
      .then(() => showToast({ msg: 'Version details copied' }))
      .catch(() => showToast({ error: true, msg: 'Could not copy to the clipboard.' }));
  }

  return (
    <>
      <header className="spread">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="brand-mark" style={{ width: 56, height: 56, borderRadius: 14 }}><Icon name="shield" size={30} width={2.2} /></div>
          <div>
            <h1>Moat</h1>
            <p className="muted" style={{ margin: '2px 0 0' }}>A friendly firewall manager for Ubuntu{a ? ` · version ${a.version}` : ''}</p>
          </div>
        </div>
        {a && <button type="button" className="btn" onClick={copy}>Copy version details</button>}
      </header>

      {err && <div className="card">Could not load the details: {err}</div>}

      <section className="card stack">
        <h2>What it is</h2>
        <p style={{ margin: 0 }}>
          Moat is a desktop app for <b>ufw</b>, the firewall built into Ubuntu. It shows what your firewall is doing and lets you
          change it with buttons and plain words instead of terminal commands. It doesn’t replace ufw: every change is an
          ordinary ufw command, so your rules keep working with or without Moat.
        </p>
      </section>

      <section className="card stack">
        <h2>What you can use it for</h2>
        <div className="about-grid">
          {USES.map(([title, body]) => (
            <div key={title}><div style={{ fontWeight: 600 }}>{title}</div><div className="small muted">{body}</div></div>
          ))}
        </div>
      </section>

      <section className="card stack">
        <h2>How it keeps you safe</h2>
        <ul style={{ margin: 0, paddingLeft: 20 }} className="stack">
          {SAFETY.map((s) => <li key={s}>{s}</li>)}
        </ul>
      </section>

      {a && (
        <div className="row" style={{ alignItems: 'stretch' }}>
          <section className="card stack" style={{ flex: '1 1 340px' }}>
            <h2>Built with</h2>
            <table className="kv">
              <tbody>
                {built.map(([name, v, what]) => (
                  <tr key={name}><th scope="row">{name}</th><td className="mono">{v}</td><td className="small muted">{what || ''}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="card stack" style={{ flex: '1 1 300px' }}>
            <h2>This computer</h2>
            <table className="kv">
              <tbody>
                <tr><th scope="row">System</th><td>{a.os}</td></tr>
                <tr><th scope="row">Architecture</th><td className="mono">{a.arch}</td></tr>
                <tr><th scope="row">Running as</th><td>{MODE[a.mode]}</td></tr>
                <tr><th scope="row">Saved data</th><td className="mono small" style={{ overflowWrap: 'anywhere' }}>{a.dataDir}</td></tr>
                <tr><th scope="row">License</th><td>{a.license}</td></tr>
                {a.homepage && <tr><th scope="row">Source code</th><td><a href={a.homepage} target="_blank" rel="noreferrer">GitHub</a></td></tr>}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </>
  );
}
