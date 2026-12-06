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
