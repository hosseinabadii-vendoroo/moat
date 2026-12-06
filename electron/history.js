// Saved copies of the firewall settings, taken before every change.
import fs from 'node:fs';

const MAX_ENTRIES = 200;

export class History {
  constructor(file) {
    this.file = file;
    this.entries = [];
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(data.entries)) this.entries = data.entries;
    } catch {
      this.entries = [];
    }
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, entries: this.entries }, null, 2));
    fs.renameSync(tmp, this.file);
  }

  // before: { enabled, incoming, outgoing, rules: [[token, ...], ...] }
  add({ what, cmd, before }) {
    const id = (this.entries[0]?.id || 0) + 1;
    const entry = { id, at: new Date().toISOString(), what, cmd, before };
    this.entries.unshift(entry);
    this.entries = this.entries.slice(0, MAX_ENTRIES);
    this.save();
    return entry;
  }

  get(id) {
    return this.entries.find((e) => e.id === id) || null;
  }

  list() {
    return this.entries;
  }
}
