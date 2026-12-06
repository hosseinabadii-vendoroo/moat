# Changelog

All notable changes to Moat are listed here. Moat uses [semantic versioning](https://semver.org): MAJOR.MINOR.PATCH.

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
