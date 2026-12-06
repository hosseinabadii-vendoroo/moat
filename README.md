# Moat

A friendly desktop app for the **ufw** firewall on Ubuntu. Moat lets you see what your firewall is doing and change it without typing terminal commands. Each change still shows the exact `ufw` command it runs, so you can learn from it.

Version **0.4.0** (see [CHANGELOG.md](CHANGELOG.md)).

## Install

Download the latest `.deb` from the repo's **Releases** page, or build it yourself. Ubuntu asks for your password to install:

```bash
npm install
npm run deb
sudo apt install ./release/moat_0.4.0_amd64.deb
```

Moat then shows up in your app menu. You can also start it by typing `moat` in a terminal. It asks for your password once when it opens, so it can read and change the firewall.

To remove it:

```bash
sudo apt remove moat
```

Your saved history and settings stay in `~/.config/Moat/`.

## Run from the project folder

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
- **Restore** (and Undo, and Import) changes only the rules that differ, with the firewall on the whole time, so it never lets through more than the old or the new setup would.
- **Open connections are cleared** after any change that blocks more while the firewall is on (turning it on, a stricter default, a block rule, removing an allow rule, an edit, Restore). ufw keeps letting through connections it already knows about, so without this, anything opened while the firewall was off would keep working, for example around a VPN kill switch. The helper does this directly through the kernel (the same as `sudo conntrack -F`), so no extra package is needed.

## Tests

```bash
npm test
```

This runs the parsing and rule-building tests (Node) and the helper's safety checks (Python).

## Versioning

Moat follows [semantic versioning](https://semver.org). To release:

1. Bump `version` in `package.json`, add a section to `CHANGELOG.md`, and commit.
2. Run `npm run release`.

That checks everything is committed and has a CHANGELOG section, runs the tests, **builds the `.deb` on your computer into `release/`**, then tags the version and pushes it. Nothing is downloaded.

Pushing the tag also makes GitHub Actions (`.github/workflows/build-deb.yml`) build its own copy and publish a GitHub Release, with the CHANGELOG section as the notes. Pushes to `main` and pull requests only run the tests. For a test package on GitHub without releasing, use **Run workflow** on the Actions tab.

## How the package is put together

`packaging/build-deb.sh` builds `release/moat_<version>_amd64.deb` from the Electron runtime in `node_modules`. Nothing is downloaded.

| Installed file | What it is |
|---|---|
| `/usr/lib/moat/moat` | The app (Electron, renamed) |
| `/usr/lib/moat/moat-helper` | The root helper, owned by root. Moat refuses to run it as root if anyone else could have changed it |
| `/usr/share/polkit-1/actions/app.moat.helper.policy` | Lets `pkexec` run only that helper, with the message "Moat needs your password to view and change the firewall" |
| `/usr/share/applications/moat.desktop` and `/usr/share/icons/hicolor/*/apps/moat.*` | App menu entry and icon |
| `/usr/bin/moat` | Shortcut to start it from a terminal |

## Known limits

- When you run it from the project folder (`npm start`), the helper still runs from this folder, and Ubuntu's password prompt says it wants to run `/usr/bin/python3`. The installed package doesn't have this problem.
- Routed (forwarding) rules are not shown or changed.
- Reordering rules by dragging is not built yet.
