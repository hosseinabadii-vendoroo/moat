// Pure helpers shared by the Electron main process and the React UI.
// Nothing here touches the system: it only builds and parses ufw text.

export const ACTIONS = ['allow', 'deny', 'reject', 'limit'];
export const POLICIES = ['allow', 'deny', 'reject'];

export const SERVICES = {
  '20': 'FTP data', '21': 'FTP', '22': 'SSH', '23': 'Telnet', '25': 'Email (SMTP)', '53': 'DNS',
  '67': 'DHCP', '68': 'DHCP', '80': 'Web (HTTP)', '110': 'Email (POP3)', '123': 'Time (NTP)',
  '137': 'NetBIOS', '138': 'NetBIOS', '139': 'File sharing', '143': 'Email (IMAP)', '443': 'Web (HTTPS)',
  '445': 'File sharing', '465': 'Email (SMTPS)', '587': 'Email (submission)', '631': 'Printing',
  '993': 'Email (IMAPS)', '995': 'Email (POP3S)', '1194': 'OpenVPN', '1714:1764': 'KDE Connect',
  '3000': 'Dev server', '3306': 'MySQL', '3389': 'Remote desktop', '5353': 'mDNS', '5432': 'PostgreSQL',
  '5900': 'VNC', '6379': 'Redis', '8000': 'Dev server', '8080': 'Web (alt)', '8443': 'Web (alt)',
  '22000': 'Syncthing', '27017': 'MongoDB', '51820': 'WireGuard', '80,443': 'Web server'
};

export function serviceName(port) {
  if (!port) return '';
  return SERVICES[String(port)] || '';
}

// ---------- validation ----------

export function isValidPort(p) {
  if (typeof p !== 'string' || !p.trim()) return false;
  const parts = p.trim().split(',');
  if (parts.length > 15) return false;
  return parts.every((part) => {
    const m = /^(\d{1,5})(?::(\d{1,5}))?$/.exec(part);
    if (!m) return false;
    const a = Number(m[1]);
    const b = m[2] === undefined ? a : Number(m[2]);
    return a >= 1 && a <= 65535 && b >= 1 && b <= 65535 && a <= b;
  });
}

export function isMultiPort(p) {
  return /[,:]/.test(p || '');
}

function isIPv4(ip) {
  const parts = ip.split('.');
  return parts.length === 4 && parts.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 255);
}

export function isValidAddress(a) {
  if (typeof a !== 'string') return false;
  const s = a.trim();
  if (!s) return false;
  const [ip, cidr, extra] = s.split('/');
  if (extra !== undefined) return false;
  if (isIPv4(ip)) return cidr === undefined || (/^\d{1,2}$/.test(cidr) && Number(cidr) <= 32);
  if (/^[0-9a-fA-F:]+$/.test(ip) && ip.includes(':') && ip.length <= 39) {
    return cidr === undefined || (/^\d{1,3}$/.test(cidr) && Number(cidr) <= 128);
  }
  return false;
}

// ---------- building rules ----------

// form: { action, dir: 'in'|'out', ip, port, proto: 'tcp'|'udp'|'both', comment }
export function validateForm(form) {
  const errors = {};
  if (!ACTIONS.includes(form.action)) errors.action = 'Pick what to do.';
  const port = (form.port || '').trim();
  const ip = (form.ip || '').trim();
  if (!port && !ip) errors.port = 'Enter a port, an IP address, or both.';
  if (port && !isValidPort(port)) errors.port = 'Use a number from 1 to 65535, a list (80,443) or a range (6000:6010).';
  if (port && isMultiPort(port) && form.proto === 'both') errors.proto = 'For a list or range of ports, pick TCP or UDP.';
  if (ip && !isValidAddress(ip)) errors.ip = 'Use an address like 203.0.113.7 or a network like 192.168.1.0/24.';
  if ((form.comment || '').length > 120) errors.comment = 'Keep the note under 120 characters.';
  if (/[\n\r'"\\]/.test(form.comment || '')) errors.comment = 'Notes can’t contain quotes or line breaks.';
  return errors;
}

export function buildSpec(form) {
  const port = (form.port || '').trim();
  const ip = (form.ip || '').trim();
  const proto = form.proto === 'both' ? '' : form.proto;
  const t = [form.action];
  if (form.dir === 'out') t.push('out');
  if (ip) {
    if (form.dir === 'out') t.push('to', ip);
    else t.push('from', ip, 'to', 'any');
    if (port) t.push('port', port);
    if (proto && port) t.push('proto', proto);
  } else {
    t.push(port + (proto ? '/' + proto : ''));
  }
  const comment = (form.comment || '').trim();
  if (comment) t.push('comment', comment);
  return t;
}

// The form values for an existing rule, or null if the form can't show every
// part of it (an interface, an app profile, a routed rule...). Checked by
// rebuilding the rule from the form and comparing word for word.
export function formFromRule(rule) {
  if (!rule || rule.iface || rule.app) return null;
  const form = {
    action: rule.action,
    dir: rule.dir,
    ip: rule.remote && rule.remote !== 'any' ? rule.remote : '',
    port: rule.port || '',
    proto: rule.proto || 'both',
    comment: rule.comment || ''
  };
  const same = (a, b) => a.length === b.length && a.every((t, i) => t === b[i]);
  return same(buildSpec(form), rule.tokens) ? form : null;
}

function isIPv6Token(tok) {
  return isValidAddress(tok) && !isIPv4(tok.split('/')[0]);
}

// True if the rule only applies to IPv6 (it names an IPv6 address).
export function isV6Only(tokens) {
  return tokens.some((t, i) => (tokens[i - 1] === 'from' || tokens[i - 1] === 'to') && isIPv6Token(t));
}

// ufw numbers IPv4 rules first (1..n), then IPv6-only ones. A rule with no
// address counts as IPv4 for this. Returns the number `ufw insert` would use
// for the rule at `index` in the `ufw show added` list, or null for IPv6-only.
export function insertPosition(specs, index) {
  if (isV6Only(specs[index])) return null;
  return specs.slice(0, index).filter((s) => !isV6Only(s)).length + 1;
}

export function withoutComment(spec) {
  const i = spec.indexOf('comment');
  return i < 0 ? spec : [...spec.slice(0, i), ...spec.slice(i + 2)];
}

// How to edit a rule, as ordered steps. ufw has no edit command, so the new
// rule goes where the old one was and the old one is removed. For a kill switch
// the order matters:
//  - old rule allows: remove it first. The moment in between only blocks more.
//  - old rule blocks/refuses/limits: add the new one first, so nothing slips through.
//  - only the note changed: ufw sees the same rule, so remove first.
// Steps: { op: 'delete', spec } and { op: 'add', spec, insert? }.
export function replacePlan(specs, oldSpec, spec) {
  const key = (s) => JSON.stringify(s);
  const index = specs.findIndex((s) => key(s) === key(oldSpec));
  if (index < 0) return null;
  const sameRule = key(withoutComment(oldSpec)) === key(withoutComment(spec));
  const removeFirst = oldSpec[0] === 'allow' || sameRule;
  let pos = isV6Only(oldSpec) || isV6Only(spec) ? null : insertPosition(specs, index);
  if (removeFirst) {
    const numV4 = specs.filter((s) => !isV6Only(s)).length;
    if (pos && pos > numV4 - 1) pos = null; // it was the last one: append
  }
  const add = pos ? { op: 'add', spec, insert: pos } : { op: 'add', spec };
  const del = { op: 'delete', spec: oldSpec };
  return removeFirst ? [del, add] : [add, del];
}

const OPENS = new Set(['allow', 'limit']);

// How to move the firewall from `cur` to `target` (both { enabled, incoming,
// outgoing, rules }) without ever turning it off or letting through anything
// that neither of them lets through. Used for Undo, Restore and Import.
//  1. Rules at the top that both share stay as they are.
//  2. While the rest change, a default of "allow" becomes "deny".
//  3. The old rules below that point go: the ones that let traffic through
//     first, then the ones that block. So removing a block never uncovers an allow.
//  4. The new rules are added top to bottom, so at every moment the list is
//     the start of the new list with "deny" for everything else.
//  5. Then the new defaults, then on/off.
// Steps: delete, add (as in replacePlan), { op: 'default', direction, policy },
// { op: 'enable', on }.
export function restorePlan(cur, target) {
  const key = (s) => JSON.stringify(s);
  let k = 0;
  while (k < cur.rules.length && k < target.rules.length && key(cur.rules[k]) === key(target.rules[k])) k++;
  const oldTail = cur.rules.slice(k);
  const newTail = target.rules.slice(k);
  const steps = [];
  const policy = { incoming: cur.incoming, outgoing: cur.outgoing };
  if (cur.enabled && (oldTail.length || newTail.length)) {
    for (const direction of ['incoming', 'outgoing']) {
      if (policy[direction] === 'allow') {
        steps.push({ op: 'default', direction, policy: 'deny' });
        policy[direction] = 'deny';
      }
    }
  }
  const opens = (s) => OPENS.has(s[0]);
  for (const spec of [...oldTail.filter(opens), ...oldTail.filter((s) => !opens(s))]) {
    steps.push({ op: 'delete', spec });
  }
  for (const spec of newTail) steps.push({ op: 'add', spec });
  for (const direction of ['incoming', 'outgoing']) {
    if (policy[direction] !== target[direction]) steps.push({ op: 'default', direction, policy: target[direction] });
  }
  if (Boolean(cur.enabled) !== Boolean(target.enabled)) steps.push({ op: 'enable', on: Boolean(target.enabled) });
  return steps;
}

// Does this change block something that was let through before? If so, and
// the firewall ends up on, Moat clears the open connections afterwards:
// otherwise ufw keeps letting through connections it already knows about,
// such as ones opened while the firewall was off.
// change: as sent to moat:change, or { kind: 'restore' } for Undo/Restore/Import.
export function tightens(change) {
  switch (change.kind) {
    case 'setEnabled': return Boolean(change.on);
    case 'setDefault': return change.policy !== 'allow';
    case 'addRule': return !OPENS.has(change.spec?.[0]);
    case 'deleteRule': return OPENS.has(change.spec?.[0]);
    case 'replaceRule':
    case 'restore': return true;
    default: return false;
  }
}

export const FLUSH_COMMAND = 'sudo conntrack -F';

export function stepCommand(step) {
  if (step.op === 'default') return `sudo ufw default ${step.policy} ${step.direction}`;
  if (step.op === 'enable') return step.on ? 'sudo ufw enable' : 'sudo ufw disable';
  if (step.op === 'delete') return specToCommand(['delete', ...withoutComment(step.spec)]);
  return step.insert ? specToCommand(['insert', String(step.insert), ...step.spec]) : specToCommand(step.spec);
}

export function quoteToken(tok) {
  return /^[A-Za-z0-9._:/,@%+=-]+$/.test(tok) ? tok : "'" + tok.replace(/'/g, "'\\''") + "'";
}

export function specToCommand(tokens, prefix = 'sudo ufw') {
  return prefix + ' ' + tokens.map(quoteToken).join(' ');
}

// ---------- parsing ufw output ----------

export function tokenize(line) {
  const out = [];
  let cur = '';
  let quote = null;
  let started = false;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch; started = true;
    } else if (/\s/.test(ch)) {
      if (started || cur) { out.push(cur); cur = ''; started = false; }
    } else {
      cur += ch; started = true;
    }
  }
  if (started || cur) out.push(cur);
  return out;
}

const KEYWORDS = new Set(['from', 'to', 'port', 'proto', 'app', 'comment', 'on', 'in', 'out']);

// tokens without the leading "ufw"
export function ruleFromTokens(tokens) {
  const r = { tokens: tokens.slice(), action: tokens[0], dir: 'in', iface: '', port: '', proto: 'both', from: 'any', to: 'any', app: '', comment: '' };
  let i = 1;
  if (tokens[i] === 'in' || tokens[i] === 'out') { r.dir = tokens[i]; i++; }
  while (i < tokens.length) {
    const k = tokens[i];
    const v = tokens[i + 1];
    if (k === 'on') { r.iface = v || ''; i += 2; }
    else if (k === 'from') { r.from = v || 'any'; i += 2; }
    else if (k === 'to') { r.to = v || 'any'; i += 2; }
    else if (k === 'port') { r.port = v || ''; i += 2; }
    else if (k === 'proto') { r.proto = v || 'both'; i += 2; }
    else if (k === 'app') { r.app = v || ''; i += 2; }
    else if (k === 'comment') { r.comment = v || ''; i += 2; }
    else if (!KEYWORDS.has(k)) {
      const m = /^([\d,:]+)(?:\/(tcp|udp))?$/.exec(k);
      if (m) { r.port = m[1]; if (m[2]) r.proto = m[2]; }
      else r.app = k;
      i += 1;
    } else i += 1;
  }
  r.remote = r.dir === 'out' ? r.to : r.from;
  return r;
}

export function parseAdded(text) {
  const rules = [];
  for (const raw of (text || '').split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('ufw ')) continue;
    const tokens = tokenize(line).slice(1);
    if (!tokens.length) continue;
    let insertAt = null;
    if (tokens[0] === 'insert') { insertAt = Number(tokens[1]); tokens.splice(0, 2); }
    if (tokens[0] === 'route') continue; // routed rules are out of scope for v1
    if (!ACTIONS.includes(tokens[0])) continue;
    const r = ruleFromTokens(tokens);
    r.insertAt = insertAt;
    rules.push(r);
  }
  return rules;
}

export function parseVerbose(text) {
  const t = text || '';
  const status = /Status:\s*(\w+)/.exec(t);
  const def = /Default:\s*(\w+)\s*\(incoming\),\s*(\w+)\s*\(outgoing\)/.exec(t);
  const log = /Logging:\s*(\w+)(?:\s*\((\w+)\))?/.exec(t);
  return {
    enabled: status ? status[1] === 'active' : false,
    incoming: def ? def[1] : 'deny',
    outgoing: def ? def[2] : 'allow',
    logging: log ? (log[1] === 'off' ? 'off' : (log[2] || 'low')) : 'off'
  };
}

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

export function parseLogLine(line, now = new Date()) {
  const tag = /\[UFW (BLOCK|ALLOW|AUDIT|LIMIT BLOCK)\]/.exec(line);
  if (!tag) return null;
  let at = null;
  const iso = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)?)/.exec(line);
  const classic = /^([A-Z][a-z]{2})\s+(\d{1,2})\s(\d\d):(\d\d):(\d\d)/.exec(line);
  if (iso) at = new Date(iso[1]);
  else if (classic) {
    at = new Date(now.getFullYear(), MONTHS[classic[1]] ?? 0, Number(classic[2]), Number(classic[3]), Number(classic[4]), Number(classic[5]));
    if (at > now) at.setFullYear(at.getFullYear() - 1);
  }
  const f = {};
  for (const m of line.matchAll(/\b(IN|OUT|SRC|DST|PROTO|SPT|DPT)=(\S*)/g)) f[m[1]] = m[2];
  const dir = f.IN && !f.OUT ? 'in' : !f.IN && f.OUT ? 'out' : 'forward';
  const proto = (f.PROTO || '').toLowerCase();
  return {
    at: at ? at.toISOString() : null,
    verdict: tag[1] === 'ALLOW' ? 'allow' : tag[1] === 'AUDIT' ? 'audit' : 'block',
    dir,
    iface: dir === 'out' ? f.OUT : f.IN,
    src: f.SRC || '',
    dst: f.DST || '',
    remote: dir === 'out' ? (f.DST || '') : (f.SRC || ''),
    port: f.DPT || '',
    proto: proto === 'tcp' || proto === 'udp' ? proto : proto || 'other'
  };
}

export function parseLog(text, now = new Date()) {
  const out = [];
  for (const line of (text || '').split('\n')) {
    const e = parseLogLine(line, now);
    if (e && e.verdict !== 'audit' && e.dir !== 'forward') out.push(e);
  }
  return out.reverse(); // newest first
}

export function parseSs(text) {
  const seen = new Map();
  for (const raw of (text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const cols = line.split(/\s+/);
    const [netid, state] = cols;
    if (!(netid === 'tcp' && state === 'LISTEN') && !(netid === 'udp' && state === 'UNCONN')) continue;
    const local = cols[4] || '';
    const idx = local.lastIndexOf(':');
    if (idx < 0) continue;
    let addr = local.slice(0, idx).replace(/^\[|\]$/g, '').replace(/%.*$/, '');
    const port = local.slice(idx + 1);
    if (!/^\d+$/.test(port)) continue;
    const pm = /users:\(\("([^"]+)",pid=(\d+)/.exec(line);
    const proc = pm ? pm[1] : '';
    const local_only = /^(127\.|::1$|localhost)/.test(addr);
    if (addr === '*' || addr === '::' ) addr = addr === '*' ? 'any' : '::';
    const key = netid + ':' + port + ':' + proc + ':' + (local_only ? 'l' : 'p');
    if (seen.has(key)) continue;
    seen.set(key, { proto: netid, port, addr, proc, pid: pm ? Number(pm[2]) : null, localOnly: local_only });
  }
  return [...seen.values()].sort((a, b) => Number(a.port) - Number(b.port));
}

// ---------- matching ----------

function ipToInt(ip) {
  return ip.split('.').reduce((a, x) => (a << 8) + Number(x), 0) >>> 0;
}

export function addressMatches(ip, rule) {
  if (!rule || rule === 'any') return true;
  if (!isIPv4(ip)) return ip === rule;
  const [net, bits] = rule.split('/');
  if (!isIPv4(net)) return false;
  if (bits === undefined) return ip === net;
  const b = Number(bits);
  const mask = b === 0 ? 0 : (~0 << (32 - b)) >>> 0;
  return (ipToInt(ip) & mask) === (ipToInt(net) & mask);
}

export function portMatches(port, rulePort) {
  if (!rulePort) return true;
  const p = Number(port);
  return rulePort.split(',').some((part) => {
    const [a, b] = part.split(':').map(Number);
    return b === undefined ? p === a : p >= a && p <= b;
  });
}

// The first rule (in file order) that matches a log entry, ignoring app-profile rules.
export function findMatchingRule(rules, entry, actions = ['allow', 'limit']) {
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (r.app || r.dir !== entry.dir || !actions.includes(r.action)) continue;
    if (r.proto !== 'both' && r.proto !== entry.proto) continue;
    if (!portMatches(entry.port, r.port)) continue;
    if (!addressMatches(entry.remote, r.remote)) continue;
    return { index: i, rule: r };
  }
  return null;
}
