// Small display helpers used by several screens.
import { serviceName, portMatches } from './ufw.js';

export function ruleName(r) {
  if (r.app) return r.app;
  if (!r.port) return 'All ports';
  return serviceName(r.port) || 'Port ' + r.port;
}

export function rulePortLabel(r) {
  if (r.app) return 'app profile';
  if (!r.port) return 'all ports';
  return r.port + '/' + (r.proto === 'both' ? 'tcp+udp' : r.proto);
}

export function remoteLabel(addr) {
  return !addr || addr === 'any' ? 'Anywhere' : addr;
}

export function actionLabel(a) {
  return { allow: 'Allow', deny: 'Block', reject: 'Refuse', limit: 'Limit' }[a] || a;
}

export function actionChip(a) {
  return a === 'allow' ? 'chip-allow' : a === 'limit' ? 'chip-limit' : 'chip-block';
}

export function policyWord(p) {
  return { deny: 'blocked', reject: 'refused', allow: 'allowed' }[p] || p;
}

export function formatTime(iso, now = new Date()) {
  if (!iso) return '';
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  return sameDay ? time : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + time.slice(0, 5);
}

export function formatWhen(iso, now = new Date()) {
  const d = new Date(iso);
  const mins = Math.round((now - d) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (d.toDateString() === now.toDateString()) return 'Today ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function snapshotSummary(s) {
  if (!s) return '';
  const n = s.rules.length;
  return `${n} rule${n === 1 ? '' : 's'} · incoming ${policyWord(s.incoming)}` + (s.enabled ? '' : ' · firewall off');
}

// How reachable a listening program is from other devices.
export function exposure(p, fw) {
  if (p.localOnly) return { kind: 'local', text: 'Only this computer', detail: `Listens on ${p.addr}, so other devices can't reach it anyway.` };
  if (!fw.enabled) return { kind: 'open', text: 'Reachable · firewall is off', detail: 'Turn the firewall on to protect it.' };
  const rule = fw.rules.find((r) => r.dir === 'in' && (r.action === 'allow' || r.action === 'limit') && !r.app
    && r.port && portMatches(p.port, r.port) && (r.proto === 'both' || r.proto === p.proto));
  if (rule) {
    return rule.remote === 'any'
      ? { kind: 'open', text: 'Reachable from any network', detail: 'A rule allows everyone to connect.' }
      : { kind: 'open', text: `Reachable from ${rule.remote}`, detail: 'A rule allows these devices to connect.' };
  }
  if (fw.incoming === 'allow') return { kind: 'open', text: 'Reachable from any network', detail: 'Incoming connections are allowed by default.' };
  return { kind: 'blocked', text: 'Blocked by firewall', detail: 'Nobody else can connect. Allow it if you want to use it from another device.' };
}
