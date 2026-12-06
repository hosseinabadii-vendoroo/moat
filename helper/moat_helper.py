#!/usr/bin/python3 -I
"""Moat privileged helper.

Started once per app session through pkexec, so the user types their password
once. It reads one JSON request per line on stdin and writes one JSON reply per
line on stdout. It only runs a fixed list of ufw/ss commands, never a shell,
and checks every argument before passing it on. It can also clear the kernel's
list of open connections (see flush_connections).

Run with --demo to simulate ufw with sample data (no root, nothing changes).
"""
import errno
import json
import os
import re
import socket
import struct
import subprocess
import sys
from typing import Any, Optional, Union

Spec = list[str]
Result = Union[str, dict[str, str]]

UFW = '/usr/sbin/ufw'
SS = '/usr/bin/ss'
ACTIONS = {'allow', 'deny', 'reject', 'limit'}
POLICIES = {'allow', 'deny', 'reject'}
LOG_LEVELS = {'off', 'low', 'medium', 'high'}
SAFE_TOKEN = re.compile(r'^[A-Za-z0-9._:/,@%+=][A-Za-z0-9._:/,@%+=-]{0,63}$')  # never starts with '-'
SAFE_COMMENT = re.compile(r'^[^\x00-\x1f\'"\\]{0,120}$')
APP_NAME = re.compile(r'^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,40}$')
KEYWORDS = {'in', 'out', 'on', 'from', 'to', 'port', 'proto', 'app', 'comment'}
# Netlink message that clears the connection-tracking table, the same as
# `conntrack -F`, built here so Moat doesn't need the conntrack package.
NETLINK_NETFILTER = 12
CT_DELETE = (1 << 8) | 2  # NFNL_SUBSYS_CTNETLINK, IPCTNL_MSG_CT_DELETE
NLM_F_REQUEST, NLM_F_ACK = 0x1, 0x4
NLMSG_ERROR = 2
ENV = {'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LANG': 'C', 'LC_ALL': 'C'}


class BadRequest(Exception):
    pass


def validate_spec(tokens: Any) -> Spec:
    """A rule spec is ufw's own words after `ufw`, e.g. ['allow', '22/tcp']."""
    if not isinstance(tokens, list) or not 1 <= len(tokens) <= 20:
        raise BadRequest('rule must be a list of 1-20 words')
    if not all(isinstance(t, str) for t in tokens):
        raise BadRequest('rule words must be text')
    if tokens[0] not in ACTIONS:
        raise BadRequest('rule must start with allow, deny, reject or limit')
    i = 1
    while i < len(tokens):
        t = tokens[i]
        if t == 'comment':
            if i + 1 >= len(tokens) or not SAFE_COMMENT.match(tokens[i + 1]):
                raise BadRequest('bad comment')
            i += 2
            continue
        if t == 'app':
            if i + 1 >= len(tokens) or not APP_NAME.match(tokens[i + 1]):
                raise BadRequest('bad app name')
            i += 2
            continue
        if t not in KEYWORDS and not SAFE_TOKEN.match(t) and not APP_NAME.match(t):
            raise BadRequest('bad word in rule: %r' % t)
        i += 1
    return tokens


def without_comment(tokens: Spec) -> Spec:
    if 'comment' in tokens:
        k = tokens.index('comment')
        return tokens[:k] + tokens[k + 2:]
    return tokens


def flush_connections() -> str:
    """Forget every open connection the kernel is tracking.

    ufw lets through packets of connections it already knows about. Without
    this, connections opened while the firewall was off (or a rule was looser)
    keep working after it is turned back on, which defeats a VPN kill switch.
    Allowed connections pick up again on their next packet; blocked ones stop.
    """
    with socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, NETLINK_NETFILTER) as s:
        s.settimeout(5)
        for seq, family in enumerate((socket.AF_INET, socket.AF_INET6), 1):
            header = struct.pack('=IHHII', 20, CT_DELETE, NLM_F_REQUEST | NLM_F_ACK, seq, 0)
            s.send(header + struct.pack('=BBH', family, 0, 0))
            reply = s.recv(4096)
            kind = struct.unpack_from('=H', reply, 4)[0]
            if kind != NLMSG_ERROR:
                raise RuntimeError('unexpected reply while clearing connections')
            err = -struct.unpack_from('=i', reply, 16)[0]
            if err and err != errno.ENOENT:  # ENOENT: nothing tracked yet
                raise RuntimeError('could not clear connections: ' + os.strerror(err))
    return 'ok'


class RealUfw:
    def run(self, args: list[str], check: bool = True) -> str:
        p = subprocess.run(args, capture_output=True, text=True, env=ENV, timeout=60)
        if check and p.returncode != 0:
            raise RuntimeError((p.stderr or p.stdout).strip() or 'command failed')
        return p.stdout

    def ufw(self, *args: str, check: bool = True) -> str:
        return self.run([UFW, *args], check=check)

    def status(self) -> dict[str, str]:
        return {'verbose': self.ufw('status', 'verbose'), 'added': self.ufw('show', 'added')}

    def version(self) -> dict[str, str]:
        first = self.ufw('version', check=False).strip().splitlines()
        return {'ufw': first[0] if first else 'unknown', 'python': sys.version.split()[0]}

    def set_enabled(self, on: bool) -> str:
        return self.ufw('--force', 'enable') if on else self.ufw('disable')

    def set_default(self, direction: str, policy: str) -> str:
        return self.ufw('default', policy, direction)

    def set_logging(self, level: str) -> str:
        return self.ufw('logging', level)

    def add_rule(self, spec: Spec, insert: Optional[int] = None) -> str:
        if insert:
            return self.ufw('insert', str(insert), *spec)
        return self.ufw(*spec)

    def delete_rule(self, spec: Spec) -> str:
        try:
            return self.ufw('--force', 'delete', *without_comment(spec))
        except RuntimeError:
            return self.ufw('--force', 'delete', *spec)

    def logs(self, lines: int) -> str:
        path = '/var/log/ufw.log'
        if os.path.exists(path):
            return self.run(['/usr/bin/tail', '-n', str(lines), path])
        return self.run(['/usr/bin/journalctl', '-k', '-g', 'UFW ', '-n', str(lines), '--no-pager', '-o', 'short-iso'], check=False)

    def listening(self) -> str:
        return self.run([SS, '-tulpnH'])

    def flush_connections(self) -> str:
        return flush_connections()


class DemoUfw:
    """Simulated ufw, kept in a JSON file so it survives app restarts."""

    def __init__(self, path: str) -> None:
        self.path: str = path
        self.state: dict[str, Any]
        if not os.path.exists(path):
            self.state = {
                'enabled': True, 'incoming': 'deny', 'outgoing': 'allow', 'logging': 'low',
                'rules': [
                    ['allow', 'from', '192.168.1.0/24', 'to', 'any', 'port', '22', 'proto', 'tcp', 'comment', 'SSH from home network'],
                    ['allow', '80,443/tcp', 'comment', 'Nginx'],
                    ['allow', 'from', '192.168.1.0/24', 'to', 'any', 'port', '3000', 'proto', 'tcp', 'comment', 'Dev server for phone testing'],
                    ['deny', '3306/tcp', 'comment', 'Keep database private'],
                    ['allow', '1714:1764/tcp', 'comment', 'Phone sync'],
                    ['deny', 'out', '25/tcp', 'comment', 'No outgoing mail'],
                ],
            }
            self.save()
        else:
            with open(path) as f:
                self.state = json.load(f)

    def save(self) -> None:
        with open(self.path, 'w') as f:
            json.dump(self.state, f)

    @staticmethod
    def line(spec: Spec) -> str:
        out = []
        for t in spec:
            out.append(t if SAFE_TOKEN.match(t) else "'" + t + "'")
        return 'ufw ' + ' '.join(out)

    def version(self) -> dict[str, str]:
        return {'ufw': 'ufw 0.36.2 (demo)', 'python': sys.version.split()[0]}

    def status(self) -> dict[str, str]:
        s = self.state
        verbose = 'Status: %s\nLogging: %s\nDefault: %s (incoming), %s (outgoing), disabled (routed)\n' % (
            'active' if s['enabled'] else 'inactive',
            'off' if s['logging'] == 'off' else 'on (%s)' % s['logging'], s['incoming'], s['outgoing'])
        added = "Added user rules (see 'ufw status' for running firewall):\n"
        added += '\n'.join(self.line(r) for r in s['rules']) if s['rules'] else '(None)'
        return {'verbose': verbose, 'added': added + '\n'}

    def set_enabled(self, on: bool) -> str:
        self.state['enabled'] = bool(on); self.save(); return 'ok'

    def set_default(self, direction: str, policy: str) -> str:
        self.state[direction] = policy; self.save(); return 'ok'

    def set_logging(self, level: str) -> str:
        self.state['logging'] = level; self.save(); return 'ok'

    def add_rule(self, spec: Spec, insert: Optional[int] = None) -> str:
        if insert:
            self.state['rules'].insert(int(insert) - 1, spec)
        else:
            self.state['rules'].append(spec)
        self.save(); return 'ok'

    def delete_rule(self, spec: Spec) -> str:
        target = without_comment(spec)
        for i, r in enumerate(self.state['rules']):
            if without_comment(r) == target:
                del self.state['rules'][i]
                self.save(); return 'ok'
        raise RuntimeError('Could not delete non-existent rule')

    def flush_connections(self) -> str:
        return 'ok'

    def logs(self, lines: int) -> str:
        return '\n'.join([
            'Dec  6 13:44:19 demo kernel: [UFW BLOCK] IN=wlp2s0 OUT= MAC= SRC=192.168.1.40 DST=192.168.1.20 PROTO=UDP SPT=57621 DPT=57621',
            'Dec  6 13:48:44 demo kernel: [UFW BLOCK] IN= OUT=wlp2s0 SRC=192.168.1.20 DST=203.0.113.25 PROTO=TCP SPT=40112 DPT=25',
            'Dec  6 13:52:10 demo kernel: [UFW BLOCK] IN=wlp2s0 OUT= MAC= SRC=192.168.1.1 DST=192.168.1.255 PROTO=UDP SPT=137 DPT=137',
            'Dec  6 13:55:27 demo kernel: [UFW ALLOW] IN=wlp2s0 OUT= MAC= SRC=192.168.1.24 DST=192.168.1.20 PROTO=TCP SPT=51544 DPT=3000',
            'Dec  6 13:57:03 demo kernel: [UFW BLOCK] IN=wlp2s0 OUT= MAC= SRC=192.168.1.31 DST=192.168.1.20 PROTO=TCP SPT=41822 DPT=22000',
            'Dec  6 13:59:40 demo kernel: [UFW BLOCK] IN=wlp2s0 OUT= MAC= SRC=198.51.100.12 DST=192.168.1.20 PROTO=TCP SPT=52011 DPT=3306',
            'Dec  6 14:01:58 demo kernel: [UFW ALLOW] IN=wlp2s0 OUT= MAC= SRC=192.168.1.24 DST=192.168.1.20 PROTO=TCP SPT=50122 DPT=22',
            'Dec  6 14:02:11 demo kernel: [UFW BLOCK] IN=wlp2s0 OUT= MAC= SRC=203.0.113.45 DST=192.168.1.20 PROTO=TCP SPT=60311 DPT=23',
        ]) + '\n'

    def listening(self) -> str:
        return '\n'.join([
            'tcp LISTEN 0 128 0.0.0.0:22 0.0.0.0:* users:(("sshd",pid=901,fd=3))',
            'tcp LISTEN 0 511 0.0.0.0:80 0.0.0.0:* users:(("nginx",pid=1200,fd=6))',
            'tcp LISTEN 0 511 0.0.0.0:3000 0.0.0.0:* users:(("node",pid=4411,fd=21))',
            'tcp LISTEN 0 4096 0.0.0.0:22000 0.0.0.0:* users:(("syncthing",pid=2210,fd=12))',
            'tcp LISTEN 0 151 127.0.0.1:3306 0.0.0.0:* users:(("mysqld",pid=1100,fd=23))',
            'tcp LISTEN 0 4096 127.0.0.1:631 0.0.0.0:* users:(("cupsd",pid=880,fd=7))',
        ]) + '\n'


def handle(backend: Union[RealUfw, DemoUfw], req: dict[str, Any]) -> Result:
    cmd = req.get('cmd')
    a = req.get('args') or {}
    if cmd == 'ping':
        return 'pong'
    if cmd == 'status':
        return backend.status()
    if cmd == 'version':
        return backend.version()
    if cmd == 'set_enabled':
        return backend.set_enabled(bool(a.get('on')))
    if cmd == 'set_default':
        if a.get('direction') not in ('incoming', 'outgoing') or a.get('policy') not in POLICIES:
            raise BadRequest('bad default policy')
        return backend.set_default(a['direction'], a['policy'])
    if cmd == 'set_logging':
        if a.get('level') not in LOG_LEVELS:
            raise BadRequest('bad logging level')
        return backend.set_logging(a['level'])
    if cmd == 'add_rule':
        insert = a.get('insert')
        if insert is not None and (not isinstance(insert, int) or not 1 <= insert <= 9999):
            raise BadRequest('bad insert position')
        return backend.add_rule(validate_spec(a.get('spec')), insert)
    if cmd == 'delete_rule':
        return backend.delete_rule(validate_spec(a.get('spec')))
    if cmd == 'logs':
        n = a.get('lines', 400)
        if not isinstance(n, int) or not 1 <= n <= 5000:
            raise BadRequest('bad line count')
        return backend.logs(n)
    if cmd == 'listening':
        return backend.listening()
    if cmd == 'flush_connections':
        return backend.flush_connections()
    raise BadRequest('unknown command')


def main() -> None:
    if '--demo' in sys.argv:
        path = sys.argv[sys.argv.index('--demo') + 1]
        backend: Union[RealUfw, DemoUfw] = DemoUfw(path)
    else:
        if os.geteuid() != 0:
            print(json.dumps({'id': 0, 'ok': False, 'error': 'helper must run as root'}), flush=True)
            sys.exit(1)
        backend = RealUfw()
    print(json.dumps({'id': 0, 'ok': True, 'result': 'ready'}), flush=True)
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        rid = None
        try:
            req = json.loads(raw)
            rid = req.get('id')
            result = handle(backend, req)
            reply = {'id': rid, 'ok': True, 'result': result}
        except (BadRequest, RuntimeError, ValueError, OSError, subprocess.TimeoutExpired) as e:
            reply = {'id': rid, 'ok': False, 'error': str(e)}
        print(json.dumps(reply), flush=True)


if __name__ == '__main__':
    main()
