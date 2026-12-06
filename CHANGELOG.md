# Changelog

All notable changes to Moat are listed here. Moat uses [semantic versioning](https://semver.org): MAJOR.MINOR.PATCH.

## [0.4.1] - 2026-12-06

### Fixed
- **Turning the firewall back on now cuts off connections it should block.** ufw keeps letting through connections it already knows about, so anything opened while the firewall was off (or a rule was looser) kept working until you reconnected wifi. That let traffic leak around a VPN kill switch. Now, whenever a change blocks more (turning the firewall on, a stricter default, a new block rule, removing an allow rule, an edit, Undo, Restore or Import) and the firewall is on, Moat clears the open connections. Connections your rules allow carry on after a brief pause; the rest stop. The change's command shows this as `sudo conntrack -F`.

## [0.4.0] - 2026-12-06

### Added
- **About** screen: what Moat is, what you can use it for, how it keeps you safe, the versions it's built with (Electron, Chromium, Node.js, React, Vite, Python, ufw), and details about this computer. "Copy version details" puts them on the clipboard for bug reports.

### Changed
- **Listening apps** is split into tabs: Reachable, Blocked, and Only this computer, each with a count.

## [0.3.2] - 2026-12-06

First release built and published by GitHub Actions. The app works the same as 0.3.1.

### Changed
- Each version tag now builds the `.deb` on GitHub and attaches it to a GitHub Release, with these notes.
- The package build downloads Electron's runtime when it's missing, so it works on a fresh checkout.
- Tests use example addresses only.

## [0.3.1] - 2026-12-06

### Fixed
- **Undo, Restore and Import no longer switch the firewall off.** They used `ufw reset`, which turned the firewall off for a second or two, so traffic could leave without the VPN. Now Moat changes only the rules that differ, with the firewall on the whole time:
  - rules at the top that are already the same stay untouched;
  - while rules change, a default of "allow" becomes "deny" for those few seconds;
  - old rules that let traffic through are removed before old rules that block;
  - new rules are added top to bottom.
  At every moment the firewall lets through no more than the old or the new setup would. A VPN connection may pause for a few seconds if its rules are being rebuilt.

### Security
- The root helper can no longer reset the firewall; that command is gone.

## [0.3.0] - 2026-12-06

### Added
- **Edit** button on each rule. It opens the rule form filled in; Save puts the changed rule in the same place in the list and removes the old one, as one change with one Undo.
- The order is chosen to keep a VPN kill switch safe: for Allow rules the old one is removed first, so the moment in between only blocks more; for Block, Refuse and Limit rules the new one goes in first.
- Rules the form can't fully show (for example "allow out on tun0", which names a network interface) can't be edited; the button explains why.

## [0.2.1] - 2026-12-06

### Fixed
- "Blocked today" on Overview stopped at 300, because only the newest 300 log entries were counted. It now counts across up to 5,000 log lines, and shows a "+" if there are even more.

## [0.2.0] - 2026-12-06

### Added
- Installable `.deb` package (`npm run deb`) with an app menu entry, an icon and a `moat` terminal command.
- Its own password prompt: "Moat needs your password to view and change the firewall", through a polkit rule that allows only Moat's helper.

### Changed
- When installed, the root helper lives in `/usr/lib/moat`, owned by root. Moat checks this before asking for your password.
- The sidebar stays in place while long screens scroll.
- Long commands in messages wrap between words instead of mid-word.

## [0.1.0] - 2026-12-06

First working version.

### Added
- **Overview:** firewall on/off switch, default behaviour for incoming and outgoing traffic (with plain-language tooltips), recently blocked connections, and recent changes with Undo.
- **Rules:** incoming and outgoing tabs, search, delete, and an Add rule form with just an IP address and a port, plus a plain-words summary.
- **Activity:** blocked and allowed connections from the ufw log, with Allow this / Block this buttons, the rule that let a connection in, and a warning before blocking SSH.
- **Listening apps:** programs waiting for connections and whether other devices can reach them.
- **History:** a saved copy of your rules before every change, restore to any point, and export / import of rules.
- Daylight, Midnight and Auto (follow Ubuntu) themes.
- The terminal command behind every change, which can be hidden.
- Demo mode with sample data that never touches the real firewall.
