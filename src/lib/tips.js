// Plain-language explanations shown when hovering over an option.
// [title, what it does, when to use it, colour of the advice]
export const TIPS = {
  incoming: {
    deny: ['Block (ufw: deny)', 'Ignore the connection completely. The other device gets no answer, as if nobody is home.', 'Recommended for almost everyone', 'green'],
    reject: ['Refuse (ufw: reject)', 'Say no straight away. The other device quickly learns it cannot connect.', 'OK at home. Shows that this computer exists', 'amber'],
    allow: ['Allow (ufw: allow)', 'Any device can connect to any program on this computer that is listening.', 'Only on a network you fully trust', 'red']
  },
  outgoing: {
    allow: ['Allow (ufw: allow)', 'Your apps can reach the internet freely: browser, updates, chat, games.', 'Recommended. This is the normal setting', 'green'],
    reject: ['Refuse (ufw: reject)', 'Apps are told no unless a rule allows them, so they fail quickly with an error.', 'Locked-down setups only. Needs a rule per app', 'amber'],
    deny: ['Block (ufw: deny)', 'App connections are dropped silently unless a rule allows them. Apps hang until they time out.', 'Strictest. Apps will break until you add rules', 'red']
  },
  action: {
    allow: ['Allow', 'Let matching connections through.', 'To use a service from another device'],
    deny: ['Block (ufw: deny)', 'Drop matching connections silently. The sender gets no reply.', 'Best way to keep strangers out'],
    reject: ['Refuse (ufw: reject)', 'Turn matching connections away and tell the sender no.', 'When you want apps to fail fast instead of waiting'],
    limit: ['Limit', 'Allow, but block an address for a while if it tries 6 or more times in 30 seconds.', 'Great for SSH: stops password guessing', 'green']
  }
};
