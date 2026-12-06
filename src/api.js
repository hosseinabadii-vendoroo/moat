// Thin wrapper around the functions the preload script exposes.
async function call(name, ...args) {
  if (!window.moat) throw new Error('Moat must be opened as the desktop app.');
  const res = await window.moat[name](...args);
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

export const api = {
  info: () => call('info'),
  about: () => call('about'),
  connect: () => call('connect'),
  state: () => call('state'),
  logs: () => call('logs'),
  listening: () => call('listening'),
  change: (change) => call('change', change),
  history: () => call('history'),
  restore: (id) => call('restore', id),
  exportRules: () => call('exportRules'),
  importRules: () => call('importRules')
};
