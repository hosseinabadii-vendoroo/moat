// Talks to helper/moat_helper.py over stdin/stdout, one JSON message per line.
import { spawn } from 'node:child_process';
import readline from 'node:readline';

export class HelperClient {
  constructor({ helperPath, demoStatePath }) {
    this.helperPath = helperPath;
    this.demoStatePath = demoStatePath; // set = demo mode, no root
    this.proc = null;
    this.pending = new Map();
    this.nextId = 1;
    this.ready = null;
  }

  get demo() {
    return Boolean(this.demoStatePath);
  }

  start() {
    if (this.ready) return this.ready;
    const args = this.demo
      ? ['python3', ['-I', this.helperPath, '--demo', this.demoStatePath]]
      : ['pkexec', ['/usr/bin/python3', '-I', this.helperPath]];
    this.proc = spawn(args[0], args[1], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stderr = '';
    this.proc.stderr.on('data', (d) => { stderr += d.toString(); });

    this.ready = new Promise((resolve, reject) => {
      const rl = readline.createInterface({ input: this.proc.stdout });
      rl.on('line', (line) => {
        let msg;
        try { msg = JSON.parse(line); } catch { return; }
        if (msg.id === 0) {
          if (msg.ok) resolve(true);
          else reject(new Error(msg.error || 'Helper failed to start'));
          return;
        }
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error || 'Command failed'));
      });
      this.proc.on('error', (e) => reject(e));
      this.proc.on('exit', (code) => {
        const err = new Error(code === 126 || code === 127
          ? 'Password prompt was closed or the password was not accepted.'
          : (stderr.trim() || `Helper stopped (exit code ${code}).`));
        err.code = code;
        reject(err);
        for (const p of this.pending.values()) p.reject(err);
        this.pending.clear();
        this.proc = null;
        this.ready = null;
      });
    });
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  }

  async request(cmd, args = {}) {
    await this.start();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdin.write(JSON.stringify({ id, cmd, args }) + '\n');
    });
  }

  stop() {
    if (this.proc) {
      this.proc.stdin.end();
      this.proc = null;
      this.ready = null;
    }
  }
}
