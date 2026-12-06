# Moat

A friendly desktop app for the **ufw** firewall on Ubuntu. Moat lets you see what your firewall is doing and change it without typing terminal commands. Each change still shows the exact `ufw` command it runs, so you can learn from it.

Version **0.1.0** (see [CHANGELOG.md](CHANGELOG.md)).

## Run it

You need Node.js 22 or newer, Python 3, and ufw.

```bash
npm install
```

Try it with sample data first. This never touches your real firewall:

```bash
npm run start:demo
```

Use it on your real firewall. Ubuntu asks for your password once when Moat starts:

```bash
npm start
```

While working on the code, `npm run dev` (or `npm run dev:demo`) reloads the window as you edit.

## How it works

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'background': '#ffffff'}, 'flowchart': {'curve': 'basis'}}}%%
flowchart LR
  UI["React window<br/><small>src/</small>"] -->|"preload bridge"| Main["Electron main<br/><small>history + IPC</small>"]
  Main -->|"JSON lines"| Helper["moat_helper.py<br/><small>root, via pkexec</small>"]
  Helper --> Sys[("ufw · ss · ufw.log")]

  linkStyle 0 stroke:#60a5fa,stroke-width:2px
  linkStyle 1 stroke:#a78bfa,stroke-width:3px
  linkStyle 2 stroke:#34d399,stroke-width:2px

  style UI fill:#bfdbfe,stroke:#60a5fa,color:#1e3a5f
  style Main fill:#ddd6fe,stroke:#a78bfa,color:#3b1f7a
  style Helper fill:#fde68a,stroke:#fbbf24,color:#78350f
  style Sys fill:#a7f3d0,stroke:#34d399,color:#064e3b
```

- **The window** (`src/`) has no direct system access. It can only call the small set of functions in `electron/preload.cjs`.
- **The main process** (`electron/main.js`) takes a snapshot of your rules before every change (`history.json` in `~/.config/Moat/`), then asks the helper to make the change.
- **The helper** (`helper/moat_helper.py`) is the only part that runs as root. It starts once through `pkexec`, accepts a fixed list of commands, checks every word of a rule, and runs ufw directly, never through a shell.
- **Rules are read** from `ufw show added`, so they're shown in the same words you'd type. Rules are deleted by their wording, not by number, so the IPv4 and IPv6 copies of a rule go together.
- **Restore** resets ufw, then re-applies the saved defaults, rules and on/off state.

## Tests

```bash
npm test
```

This runs the parsing and rule-building tests (Node) and the helper's safety checks (Python).

## Versioning

Moat follows [semantic versioning](https://semver.org). Bump `version` in `package.json`, add a section to `CHANGELOG.md`, and tag the release (`git tag v0.1.0`).

## Known limits in 0.1.0

- During development, the helper runs from this folder, and Ubuntu's password prompt says it wants to run `/usr/bin/python3`. A packaged release should install the helper to a root-owned location with its own polkit policy. Until then, only run Moat from a folder that only you can write to.
- Routed (forwarding) rules are not shown or changed.
- Reordering rules by dragging is not built yet.
