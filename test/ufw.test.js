import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpec, specToCommand, tokenize, parseAdded, parseVerbose, parseLogLine, parseLog, parseSs,
  validateForm, isValidPort, isValidAddress, addressMatches, portMatches, findMatchingRule, tightens
} from '../src/lib/ufw.js';

test('builds simple and address rules', () => {
  assert.deepEqual(buildSpec({ action: 'allow', dir: 'in', ip: '', port: '22', proto: 'tcp', comment: '' }), ['allow', '22/tcp']);
  assert.deepEqual(buildSpec({ action: 'deny', dir: 'out', ip: '', port: '25', proto: 'tcp', comment: '' }), ['deny', 'out', '25/tcp']);
  assert.deepEqual(buildSpec({ action: 'allow', dir: 'in', ip: '192.168.1.0/24', port: '3000', proto: 'tcp', comment: 'dev' }),
    ['allow', 'from', '192.168.1.0/24', 'to', 'any', 'port', '3000', 'proto', 'tcp', 'comment', 'dev']);
  assert.deepEqual(buildSpec({ action: 'deny', dir: 'out', ip: '203.0.113.9', port: '443', proto: 'both', comment: '' }),
    ['deny', 'out', 'to', '203.0.113.9', 'port', '443']);
  assert.deepEqual(buildSpec({ action: 'deny', dir: 'in', ip: '203.0.113.9', port: '', proto: 'tcp', comment: '' }),
    ['deny', 'from', '203.0.113.9', 'to', 'any']);
});

test('commands quote notes with spaces', () => {
  assert.equal(specToCommand(['allow', '22/tcp', 'comment', 'SSH from home']), "sudo ufw allow 22/tcp comment 'SSH from home'");
});

test('validates form input', () => {
  assert.deepEqual(validateForm({ action: 'allow', dir: 'in', ip: '', port: '22', proto: 'tcp', comment: '' }), {});
  assert.ok(validateForm({ action: 'allow', dir: 'in', ip: '', port: '', proto: 'tcp', comment: '' }).port);
  assert.ok(validateForm({ action: 'allow', dir: 'in', ip: '', port: '80,443', proto: 'both', comment: '' }).proto);
  assert.ok(validateForm({ action: 'allow', dir: 'in', ip: '300.1.1.1', port: '22', proto: 'tcp', comment: '' }).ip);
  assert.ok(validateForm({ action: 'allow', dir: 'in', ip: '', port: '22', proto: 'tcp', comment: "it's" }).comment);
  assert.ok(isValidPort('6000:6010') && !isValidPort('70000') && !isValidPort('10:5') && !isValidPort('22; rm'));
  assert.ok(isValidAddress('10.0.0.0/8') && isValidAddress('fe80::1') && !isValidAddress('10.0.0.0/40') && !isValidAddress('host.com'));
});

test('tokenizes quoted words', () => {
  assert.deepEqual(tokenize("ufw allow 22/tcp comment 'SSH from home'"), ['ufw', 'allow', '22/tcp', 'comment', 'SSH from home']);
  assert.deepEqual(tokenize("ufw allow 'Nginx Full'"), ['ufw', 'allow', 'Nginx Full']);
});

test('parses ufw show added', () => {
  const rules = parseAdded(`Added user rules (see 'ufw status' for running firewall):
ufw allow 22/tcp
ufw allow from 192.168.1.0/24 to any port 3000 proto tcp comment 'Dev server'
ufw deny out 25/tcp
ufw allow out to 203.0.113.5 port 443 proto tcp
ufw limit 22/tcp
ufw allow OpenSSH
ufw allow in on wlo1 to any port 8080
ufw route allow in on eth0
ufw allow 80,443/tcp`);
  assert.equal(rules.length, 8);
  assert.deepEqual([rules[0].action, rules[0].dir, rules[0].port, rules[0].proto, rules[0].remote], ['allow', 'in', '22', 'tcp', 'any']);
  assert.deepEqual([rules[1].remote, rules[1].port, rules[1].comment], ['192.168.1.0/24', '3000', 'Dev server']);
  assert.deepEqual([rules[2].dir, rules[2].port], ['out', '25']);
  assert.deepEqual([rules[3].dir, rules[3].remote, rules[3].port], ['out', '203.0.113.5', '443']);
  assert.equal(rules[5].app, 'OpenSSH');
  assert.equal(rules[6].iface, 'wlo1');
  assert.equal(rules[7].port, '80,443');
  assert.deepEqual(rules[1].tokens, ['allow', 'from', '192.168.1.0/24', 'to', 'any', 'port', '3000', 'proto', 'tcp', 'comment', 'Dev server']);
  assert.deepEqual(parseAdded("Added user rules (see 'ufw status' for running firewall):\n(None)"), []);
});

test('parses ufw status verbose', () => {
  assert.deepEqual(parseVerbose('Status: active\nLogging: on (low)\nDefault: deny (incoming), allow (outgoing), disabled (routed)\n'),
    { enabled: true, incoming: 'deny', outgoing: 'allow', logging: 'low' });
  assert.deepEqual(parseVerbose('Status: inactive\n'), { enabled: false, incoming: 'deny', outgoing: 'allow', logging: 'off' });
});

test('parses log lines in both timestamp formats', () => {
  const now = new Date(2026, 11, 6, 18, 0, 0);
  const a = parseLogLine('Dec  6 17:56:00 host kernel: [UFW BLOCK] IN= OUT=wlo1 SRC=192.168.1.20 DST=198.51.100.62 LEN=60 PROTO=TCP SPT=59862 DPT=80 WINDOW=64240', now);
  assert.deepEqual([a.verdict, a.dir, a.remote, a.port, a.proto, a.iface], ['block', 'out', '198.51.100.62', '80', 'tcp', 'wlo1']);
  assert.equal(new Date(a.at).getHours(), 17);
  const b = parseLogLine('2026-12-06T14:02:11.123456+00:00 host kernel: [UFW ALLOW] IN=wlo1 OUT= MAC=aa SRC=192.168.1.24 DST=192.168.1.20 PROTO=UDP SPT=5 DPT=53', now);
  assert.deepEqual([b.verdict, b.dir, b.remote, b.port, b.proto], ['allow', 'in', '192.168.1.24', '53', 'udp']);
  assert.equal(parseLogLine('Dec  6 17:56:00 host kernel: something else', now), null);
  const list = parseLog('Dec  6 10:00:00 h kernel: [UFW BLOCK] IN=a OUT= SRC=1.1.1.1 DPT=1 PROTO=TCP\nDec  6 11:00:00 h kernel: [UFW AUDIT] IN=a OUT= SRC=1.1.1.1 DPT=1 PROTO=TCP\nDec  6 12:00:00 h kernel: [UFW BLOCK] IN=a OUT= SRC=2.2.2.2 DPT=2 PROTO=TCP', now);
  assert.deepEqual(list.map((l) => l.remote), ['2.2.2.2', '1.1.1.1']);
});

test('parses ss output', () => {
  const ports = parseSs(`tcp LISTEN 0 128 0.0.0.0:22 0.0.0.0:* users:(("sshd",pid=901,fd=3))
tcp LISTEN 0 128 [::]:22 [::]:* users:(("sshd",pid=901,fd=4))
tcp LISTEN 0 151 127.0.0.1:3306 0.0.0.0:* users:(("mysqld",pid=1100,fd=23))
udp UNCONN 0 0 127.0.0.53%lo:53 0.0.0.0:* users:(("systemd-resolve",pid=600,fd=13))
tcp ESTAB 0 0 10.0.0.2:5000 10.0.0.3:443`);
  assert.equal(ports.length, 3);
  assert.deepEqual([ports[0].port, ports[0].proc, ports[0].localOnly], ['22', 'sshd', false]);
  assert.ok(ports.find((p) => p.port === '3306').localOnly);
  assert.ok(ports.find((p) => p.port === '53').localOnly);
});

test('matches addresses, ports and rules', () => {
  assert.ok(addressMatches('192.168.1.24', '192.168.1.0/24'));
  assert.ok(!addressMatches('192.168.2.24', '192.168.1.0/24'));
  assert.ok(addressMatches('8.8.8.8', 'any'));
  assert.ok(portMatches('1720', '1714:1764') && portMatches('443', '80,443') && !portMatches('81', '80,443'));
  const rules = parseAdded("ufw deny 3306/tcp\nufw allow from 192.168.1.0/24 to any port 22 proto tcp comment 'SSH home'");
  const m = findMatchingRule(rules, { dir: 'in', port: '22', proto: 'tcp', remote: '192.168.1.24' });
  assert.equal(m.rule.comment, 'SSH home');
  assert.equal(findMatchingRule(rules, { dir: 'in', port: '22', proto: 'tcp', remote: '10.0.0.1' }), null);
});

test('edit form round-trips only rules it can show', async () => {
  const { formFromRule } = await import('../src/lib/ufw.js');
  const rules = parseAdded(`ufw allow out on tun0
ufw allow out to 203.0.113.10 port 1194 proto udp
ufw allow out to 192.168.50.0/24
ufw allow from 192.168.1.0/24 to any port 22 proto tcp comment 'SSH home'
ufw allow 22/tcp
ufw allow OpenSSH
ufw allow in on wlo1 to any port 8080`);
  assert.equal(formFromRule(rules[0]), null);
  assert.deepEqual(formFromRule(rules[1]), { action: 'allow', dir: 'out', ip: '203.0.113.10', port: '1194', proto: 'udp', comment: '' });
  assert.deepEqual(formFromRule(rules[2]), { action: 'allow', dir: 'out', ip: '192.168.50.0/24', port: '', proto: 'both', comment: '' });
  assert.equal(formFromRule(rules[3]).comment, 'SSH home');
  assert.ok(formFromRule(rules[4]));
  assert.equal(formFromRule(rules[5]), null);
  assert.equal(formFromRule(rules[6]), null);
});

test('insert positions count IPv4 rules first', async () => {
  const { insertPosition, isV6Only } = await import('../src/lib/ufw.js');
  const specs = [['allow', '22/tcp'], ['allow', 'from', 'fe80::1', 'to', 'any'], ['deny', 'out', 'to', '10.0.0.0/8'], ['allow', '6000:6010/tcp']];
  assert.ok(isV6Only(specs[1]) && !isV6Only(specs[3]));
  assert.deepEqual(specs.map((_, i) => insertPosition(specs, i)), [1, null, 2, 3]);
});

test('edit plan keeps the spot and picks a safe order', async () => {
  const { replacePlan, stepCommand } = await import('../src/lib/ufw.js');
  const specs = [
    ['allow', 'out', 'on', 'tun0'],
    ['allow', 'out', 'to', '203.0.113.10', 'port', '1194', 'proto', 'udp'],
    ['deny', '3306/tcp'],
    ['allow', 'out', 'to', '198.51.100.20', 'port', '1194', 'proto', 'udp']
  ];
  // New VPN server address: allow rule, so remove first, then insert at 2.
  const vpn = replacePlan(specs, specs[1], ['allow', 'out', 'to', '203.0.113.11', 'port', '1194', 'proto', 'udp']);
  assert.deepEqual(vpn.map(stepCommand), [
    'sudo ufw delete allow out to 203.0.113.10 port 1194 proto udp',
    'sudo ufw insert 2 allow out to 203.0.113.11 port 1194 proto udp'
  ]);
  // Block rule: add the new one first so nothing slips through.
  assert.deepEqual(replacePlan(specs, specs[2], ['deny', '5432/tcp']).map((s) => s.op), ['add', 'delete']);
  assert.equal(replacePlan(specs, specs[2], ['deny', '5432/tcp'])[0].insert, 3);
  // Last rule: nothing after it, so append.
  assert.equal(replacePlan(specs, specs[3], ['allow', 'out', 'to', '198.51.100.21', 'port', '1194', 'proto', 'udp'])[1].insert, undefined);
  // Rule no longer there.
  assert.equal(replacePlan(specs, ['allow', '1/tcp'], ['allow', '2/tcp']), null);
});

test('restore never switches the firewall off or opens extra holes', async () => {
  const { restorePlan, stepCommand } = await import('../src/lib/ufw.js');
  const vpn = ['allow', 'out', 'on', 'tun0'];
  const srvA = ['allow', 'out', 'to', '203.0.113.10', 'port', '1194', 'proto', 'udp'];
  const srvB = ['allow', 'out', 'to', '203.0.113.11', 'port', '1194', 'proto', 'udp'];
  const lan = ['allow', 'out', 'to', '192.168.50.0/24'];
  const cur = { enabled: true, incoming: 'deny', outgoing: 'deny', rules: [vpn, srvB, lan] };
  const target = { enabled: true, incoming: 'deny', outgoing: 'deny', rules: [vpn, srvA, lan] };
  // Undo a VPN-server edit: the tun0 rule stays, the rest is rebuilt in order.
  assert.deepEqual(restorePlan(cur, target).map(stepCommand), [
    'sudo ufw delete allow out to 203.0.113.11 port 1194 proto udp',
    'sudo ufw delete allow out to 192.168.50.0/24',
    'sudo ufw allow out to 203.0.113.10 port 1194 proto udp',
    'sudo ufw allow out to 192.168.50.0/24'
  ]);
  const plan2 = restorePlan(
    { enabled: true, incoming: 'deny', outgoing: 'allow', rules: [['deny', 'from', '1.2.3.4', 'to', 'any'], ['allow', '22/tcp']] },
    { enabled: true, incoming: 'deny', outgoing: 'allow', rules: [] });
  // Default "allow" goes to "deny" while rules change; allows go before blocks.
  assert.deepEqual(plan2.map(stepCommand), [
    'sudo ufw default deny outgoing',
    'sudo ufw delete allow 22/tcp',
    'sudo ufw delete deny from 1.2.3.4 to any',
    'sudo ufw default allow outgoing'
  ]);
  assert.ok(!plan2.some((s) => s.op === 'enable'));
  // Same rules, only a default changed: no rule churn.
  assert.deepEqual(restorePlan({ ...cur, outgoing: 'allow' }, cur).map(stepCommand), ['sudo ufw default deny outgoing']);
});

test('clears open connections only after changes that block more', () => {
  assert.equal(tightens({ kind: 'setEnabled', on: true }), true);
  assert.equal(tightens({ kind: 'setEnabled', on: false }), false);
  assert.equal(tightens({ kind: 'setDefault', direction: 'outgoing', policy: 'deny' }), true);
  assert.equal(tightens({ kind: 'setDefault', direction: 'outgoing', policy: 'allow' }), false);
  assert.equal(tightens({ kind: 'addRule', spec: ['deny', 'out', '25/tcp'] }), true);
  assert.equal(tightens({ kind: 'addRule', spec: ['allow', '22/tcp'] }), false);
  assert.equal(tightens({ kind: 'deleteRule', spec: ['allow', 'out', 'on', 'tun0'] }), true);
  assert.equal(tightens({ kind: 'deleteRule', spec: ['deny', 'out', '25/tcp'] }), false);
  assert.equal(tightens({ kind: 'replaceRule' }), true);
  assert.equal(tightens({ kind: 'restore' }), true);
  assert.equal(tightens({ kind: 'setLogging', level: 'low' }), false);
});
