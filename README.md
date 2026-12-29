# Moat

A friendly desktop app for **ufw**, the firewall built into Ubuntu. See what your firewall is doing and change it with buttons and plain words, without learning terminal commands.

<img src="docs/screenshots/overview.png" width="560" alt="Moat's Overview screen: firewall on, incoming connections blocked, outgoing allowed">

- **See what was blocked**, and from where.
- **Open a port** for one device or one network, instead of for everyone.
- **Check which programs are listening** and whether other devices can reach them.
- **Block outgoing traffic**, for example so nothing leaves your computer when your VPN drops.
- **Undo any change.** Moat saves your rules before each one.

**On this page:** [Install](#install) · [First steps](#first-steps) · [Add a rule](#add-a-rule) · [Sample rules](#sample-rules) · [Block outgoing traffic](#block-outgoing-traffic-vpn-kill-switch) · [Undo a change](#undo-a-change) · [How it works](#how-it-works) · [If something stops working](#if-something-stops-working) · [Known limits](#known-limits)

## Install

You need Ubuntu on a 64-bit Intel or AMD computer. So far Moat has only been tested on Ubuntu 26.04.

1. Download the `.deb` file from the [latest release](../../releases/latest).
2. Open a terminal in the folder you saved it to and run:

   ```bash
   sudo apt install ./moat_*_amd64.deb
   ```

3. Open **Moat** from your app menu. Ubuntu asks for your password once each time Moat starts.

**To update**, delete the old download, get the newer `.deb` and run the same command.

**To remove it**, run `sudo apt remove moat`. Your firewall and its rules stay as they are.

## First steps

These settings suit most people. They're all on the **Overview** screen.

1. Under **Incoming connections**, choose **Block**.
2. Under **Outgoing connections**, choose **Allow**.
3. Turn on the **Firewall** switch.

You can browse as usual, and other devices can't connect to yours. Add a rule only when something needs to get in.

> [!WARNING]
> Do you connect to this computer over SSH? [Add a rule](#add-a-rule) for port 22 **before** you turn the firewall on, or you'll lock yourself out.

## Add a rule

Say you want to open a website you're building on your phone. It runs on port 3000, and your phone's address is `192.168.1.24`.

1. Open **Rules** and pick the **Incoming** tab.
2. Press **Add rule** and fill in the form. The box at the bottom tells you in plain words what the rule will do.
3. Press **Add rule** to save it.

<img src="docs/screenshots/add-incoming-rule.png" width="320" alt="The Add an incoming rule form: Allow, from 192.168.1.24, port 3000, TCP">

The new rule shows up in the list. Use the pencil to edit it and the bin to delete it.

<img src="docs/screenshots/rules-incoming.png" width="560" alt="The Rules screen with two incoming rules">

### Don't know the port?

Open **Listening apps**. It shows every program waiting for connections. Under **Blocked**, press **Allow access…** and Moat fills in the port for you. Add an IP address if only one device should get in.

<img src="docs/screenshots/listening-apps.png" width="560" alt="The Listening apps screen, showing blocked programs with an Allow access button">

## Sample rules

Press **Add rule** and fill in the form like this. The addresses are examples, so use your own.

**On the Incoming tab**

| You want to | Action | From IP address | Port | Protocol |
|---|---|---|---|---|
| Use SSH from your home network only | Allow | `192.168.1.0/24` | `22` | TCP |
| Use SSH from anywhere, slowing down password guessing | Limit | *leave empty* | `22` | TCP |
| Open a dev server to your phone | Allow | `192.168.1.24` | `3000` | TCP |
| Run a public website | Allow | *leave empty* | `80,443` | TCP |
| Use KDE Connect with your phone | Allow | `192.168.1.0/24` | `1714:1764` | Add it twice: once TCP, once UDP |

**On the Outgoing tab**

| You want to | Action | To IP address | Port | Protocol |
|---|---|---|---|---|
| Stop this computer sending email directly | Block | *leave empty* | `25` | TCP |

`192.168.1.24` means one device. `192.168.1.0/24` means every device on that home network.

## Block outgoing traffic (VPN kill switch)

Most people should leave outgoing on **Allow**. Block it when you want your computer to reach the internet **only through your VPN**. Everything is then stopped except what you list.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'background': '#ffffff'}, 'flowchart': {'curve': 'basis'}}}%%
flowchart LR
  Apps["Your apps"] --> FW{"Firewall<br/><small>outgoing: Block</small>"}
  FW -->|"allowed"| VPN["VPN tunnel<br/><small>tun0</small>"]
  FW -->|"allowed"| LAN["Home network<br/><small>router, printer</small>"]
  FW -->|"blocked"| Net["Internet over<br/>plain wifi"]

  linkStyle 0 stroke:#60a5fa,stroke-width:2px
  linkStyle 1 stroke:#34d399,stroke-width:3px
  linkStyle 2 stroke:#34d399,stroke-width:2px
  linkStyle 3 stroke:#fbbf24,stroke-width:2px,stroke-dasharray:5

  style Apps fill:#bfdbfe,stroke:#60a5fa,color:#1e3a5f
  style FW fill:#ddd6fe,stroke:#a78bfa,color:#3b1f7a
  style VPN fill:#a7f3d0,stroke:#34d399,color:#064e3b
  style LAN fill:#a7f3d0,stroke:#34d399,color:#064e3b
  style Net fill:#fde68a,stroke:#fbbf24,color:#78350f
```

> [!WARNING]
> Follow the steps in order. If you block outgoing traffic before adding the rules, you lose your internet connection and the VPN can't connect either.

### Step 1: Allow the VPN tunnel

This is the one step that needs a terminal, because Moat's form can't create this kind of rule yet. Connect your VPN, then find the name of its connection:

```bash
ip -br addr
```

It's usually `tun0` or `wg0`. Use that name here:

```bash
sudo ufw allow out on tun0 comment 'Everything through the VPN'
```

Close Moat and open it again to see the new rule.

### Step 2: Allow your VPN server

Your computer has to reach the server to connect in the first place. In Moat, go to **Rules → Outgoing → Add rule** and fill in the server's address, port and protocol.

You'll find them in your VPN's settings file: the `remote` and `proto` lines for OpenVPN, or the `Endpoint` line for WireGuard, which always uses UDP. The address has to be numbers, not a name. Add one rule for each server you use.

<img src="docs/screenshots/add-vpn-server.png" width="320" alt="The Add an outgoing rule form: Allow, to 198.51.100.40, port 1194, UDP">

### Step 3: Allow your home network

This keeps your router, printer and other devices at home working. Press **Add rule** again, leave **Port** empty and choose **Both**.

To find your network, open Ubuntu's **Settings → Wi-Fi** and press the gear next to your network. If your IPv4 address is `192.168.1.20`, your network is usually `192.168.1.0/24`.

<img src="docs/screenshots/add-home-network.png" width="320" alt="The Add an outgoing rule form: Allow, to 192.168.1.0/24, any port, both protocols">

You should now have at least these three rules under **Outgoing**:

<img src="docs/screenshots/rules-outgoing.png" width="560" alt="The three outgoing rules: the VPN tunnel, the VPN server and the home network">

### Step 4: Block everything else

In **Overview**, set **Outgoing connections** to **Block**, and make sure the **Firewall** switch is on.

<img src="docs/screenshots/outgoing-block.png" width="320" alt="Default behaviour with incoming and outgoing both set to Block">

### Step 5: Test it

1. With the VPN connected, open [ipinfo.io](https://ipinfo.io) in your browser. It should show your VPN's address and country.
2. Disconnect the VPN and reload the page. It should not load. If it does, something is getting around the VPN.

### Good to know

- **VPN apps that switch servers** (ExpressVPN, NordVPN and similar) don't suit fixed server rules. Use the app's own kill switch.
- **If your VPN's server address changes**, the VPN stops connecting until you edit its rule.
- **Website names can still leak.** While the VPN is down, your computer can still ask your router to look up names. The sites won't load, but your internet provider may see their names.
- **On another wifi network**, such as a café, your home network rule won't match. Local devices and the wifi login page may not work.
- **Repeated blocks to port 80 every 5 minutes** are usually Ubuntu checking whether your wifi is online. They're harmless. You can turn this off in Ubuntu's Settings, under Privacy → Connectivity Checking.
- **If you use Docker**, also allow outgoing traffic to `172.16.0.0/12`, so your computer can reach its containers. The containers themselves are not covered: Docker adds its own firewall rules, so they may still reach the internet without the VPN.

## Undo a change

Moat saves a copy of your rules before every change. Press **Undo** in Overview to take back the last one, or open **History** and press **Restore to before this** to go back further.

<img src="docs/screenshots/history.png" width="560" alt="The History screen with a Restore to before this button next to each change">

**Export rules** saves your rules to a file, and **Import rules** loads them again, for example on another computer.

## How it works

Moat doesn't replace ufw. It runs ufw for you, so your rules keep working even if you remove Moat. To see the command behind each change, tick **Show terminal commands** in the sidebar.

For each new connection, the firewall reads your rules from top to bottom:

- **The first rule that matches wins.**
- **If no rule matches, the default decides.** That's the Block, Refuse or Allow setting in Overview.
- **Replies come back by themselves.** If your computer opens a connection, you don't need an incoming rule for the answer.

When a change blocks more, Moat also cuts off connections that are already open. Otherwise ufw would let them carry on.

**About your password:** only a small helper runs with administrator rights. It accepts a fixed list of firewall actions and checks every rule first. The window itself can't touch your system.

## If something stops working

| Problem | What to do |
|---|---|
| No internet after blocking outgoing | In **Overview**, set **Outgoing connections** back to **Allow** |
| A change broke something | Press **Undo** in **Overview**, or go further back in **History** |
| An app can't be reached from another device | Find it in **Listening apps** and press **Allow access…** |
| A download or call freezes after a change | Refresh or reconnect. Moat cuts open connections when a change blocks more |
| You want to rule out the firewall | Turn the **Firewall** switch off for a moment, then back on |

## Known limits

- **New rules go to the bottom of the list**, and rules can't be reordered yet. A new Block rule has no effect if an Allow rule above it already matches.
- **Rules for a named connection**, such as `tun0`, can be seen and deleted in Moat but not created or edited.
- **Docker** adds its own firewall rules, so ports opened by a container can be reachable even when Moat shows incoming as blocked.
- **Forwarding rules** (`ufw route`) are not shown or changed.
