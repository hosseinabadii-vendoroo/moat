"""Tests for the root helper's argument checks and demo backend."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'helper'))

import moat_helper as h  # noqa: E402


class ValidateSpecTest(unittest.TestCase):
    def test_accepts_normal_rules(self) -> None:
        for spec in (
            ['allow', '22/tcp'],
            ['deny', 'out', '25/tcp', 'comment', 'No outgoing mail'],
            ['allow', 'from', '192.168.1.0/24', 'to', 'any', 'port', '3000', 'proto', 'tcp'],
            ['limit', 'OpenSSH'],
            ['allow', 'Nginx Full'],
        ):
            self.assertEqual(h.validate_spec(spec), spec)

    def test_rejects_unsafe_input(self) -> None:
        for spec in (
            [],
            ['reset'],
            ['allow', '22; rm -rf /'],
            ['allow', '22', 'comment', "it's"],
            ['allow', '22', 'comment', 'a\nb'],
            ['allow', '--force'],
            'allow 22',
            ['allow'] * 21,
        ):
            with self.assertRaises(h.BadRequest, msg=repr(spec)):
                h.validate_spec(spec)

    def test_handle_rejects_bad_commands(self) -> None:
        backend = h.DemoUfw(os.path.join(tempfile.mkdtemp(), 's.json'))
        for req in (
            {'cmd': 'shell', 'args': {}},
            {'cmd': 'set_default', 'args': {'direction': 'routed', 'policy': 'deny'}},
            {'cmd': 'set_default', 'args': {'direction': 'incoming', 'policy': 'drop'}},
            {'cmd': 'add_rule', 'args': {'spec': ['allow', '22'], 'insert': 0}},
            {'cmd': 'logs', 'args': {'lines': 'all'}},
        ):
            with self.assertRaises(h.BadRequest, msg=repr(req)):
                h.handle(backend, req)


class FlushConnectionsTest(unittest.TestCase):
    def test_demo_flush_is_a_no_op(self) -> None:
        with tempfile.TemporaryDirectory() as d:
            backend = h.DemoUfw(os.path.join(d, 'state.json'))
            self.assertEqual(h.handle(backend, {'cmd': 'flush_connections'}), 'ok')

    def test_flush_message_layout(self) -> None:
        # nlmsghdr (16 bytes) + nfgenmsg (4 bytes), type ctnetlink/delete.
        self.assertEqual(h.CT_DELETE, 0x0102)
        self.assertEqual(len(__import__('struct').pack('=IHHII', 20, h.CT_DELETE, 5, 1, 0)), 16)


class DemoProcessTest(unittest.TestCase):
    def test_round_trip_over_stdio(self) -> None:
        state = os.path.join(tempfile.mkdtemp(), 'state.json')
        p = subprocess.Popen([sys.executable, '-I', os.path.join(HERE, '..', 'helper', 'moat_helper.py'), '--demo', state],
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        assert p.stdin and p.stdout

        def ask(req: dict) -> dict:
            p.stdin.write(json.dumps(req) + '\n')
            p.stdin.flush()
            return json.loads(p.stdout.readline())

        try:
            self.assertEqual(json.loads(p.stdout.readline())['result'], 'ready')
            self.assertIn('ufw', ask({'id': 9, 'cmd': 'version'})['result']['ufw'])
            added = ask({'id': 1, 'cmd': 'status'})['result']['added']
            self.assertIn("ufw allow 80,443/tcp comment Nginx", added)
            self.assertTrue(ask({'id': 2, 'cmd': 'add_rule', 'args': {'spec': ['deny', 'from', '203.0.113.9', 'to', 'any'], 'insert': 1}})['ok'])
            first = ask({'id': 3, 'cmd': 'status'})['result']['added'].splitlines()[1]
            self.assertEqual(first, 'ufw deny from 203.0.113.9 to any')
            self.assertTrue(ask({'id': 4, 'cmd': 'delete_rule', 'args': {'spec': ['deny', 'from', '203.0.113.9', 'to', 'any']}})['ok'])
            bad = ask({'id': 5, 'cmd': 'add_rule', 'args': {'spec': ['allow', '$(reboot)']}})
            self.assertFalse(bad['ok'])
            # Moat never resets the firewall (that switches it off), so the helper can't.
            self.assertFalse(ask({'id': 6, 'cmd': 'reset_and_apply', 'args': {'enabled': True, 'incoming': 'deny', 'outgoing': 'allow', 'rules': []}})['ok'])
            self.assertTrue(ask({'id': 7, 'cmd': 'set_default', 'args': {'direction': 'incoming', 'policy': 'reject'}})['ok'])
            self.assertIn('reject (incoming)', ask({'id': 8, 'cmd': 'status'})['result']['verbose'])
        finally:
            p.stdin.close()
            p.wait(timeout=5)


if __name__ == '__main__':
    unittest.main()
