<p align="center">
  <img src="public/logo.svg" width="140" alt="NovaScreen logo">
</p>

<h1 align="center">NovaScreen 星耀視界</h1>

<p align="center">
  A slideshow system for announcement screens on your local network: edit in a browser at the office, click "Publish", and the screen updates automatically. It keeps playing even when the network is down.
</p>

<p align="center">
  <a href="README.md">繁體中文</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <b>English</b> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

---

## Contents

- [Features](#features)
- [How it works](#how-it-works) (including the two deployment options)
- [System requirements](#system-requirements)
- [Installation & startup (step by step)](#installation--startup-step-by-step)
- [Daily use](#daily-use)
- [Advanced settings](#advanced-settings)
- [Multiple screens](#multiple-screens)
- [Backup, updates & moving](#backup-updates--moving)
- [Troubleshooting](#troubleshooting)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Project structure](#project-structure)
- [License](#license)

## Features

| Category | What you get |
|---|---|
| Content | Images (PNG / JPG / GIF / WebP), videos (MP4 / WebM / MOV, moves to the next slide when finished), PDF, presentations (PPT / PPTX / Keynote / ODP, one slide per page), web pages, images fetched from a URL |
| Text ad | A slide-style designer: text boxes, images, icons (Font Awesome) and color blocks; drag to place and resize freely, set the size and color of individual characters, with undo |
| Split screen | Put 2–3 posters on one page: side by side, stacked, one large plus several small, or a grid; drag the dividers to resize, and save it as a "layout" to reuse |
| On-screen info | Clock (choose time zone and format), date (including the ROC (Minguo) calendar year), weather, fixed text, and a ticker (top / bottom / left / right, with your logo separating messages) |
| Playback | Per-slide display time, drag-to-reorder, 9 transitions, slow pan-and-zoom on images, shuffle, custom slideshow size (for LEDs with unusual resolutions) |
| Filler | When there are too few announcements, custom solid-color pages are inserted to fill the gaps; with no content at all, a color-bar test pattern is shown |
| Offline | The screen stores the media locally, so it keeps playing through network outages, host shutdowns and page reloads |
| Publishing | Edits are saved automatically as a draft; the screen only updates when you click "Publish to screen". The top bar shows whether each screen is up to date |
| Security | Username and password sign-in, mandatory password change on first sign-in, restrict which computer IPs can manage the system, 6-digit screen pairing, screen lock (the player reopens automatically if closed) |
| Interface | Responsive (phone / tablet / desktop), light / dark / follow system, 5 color themes, 5 languages, installable as an app |

No packages to install. All you need is Node.js.

## How it works

NovaScreen has two roles:

| Role | What it is | What it does |
|---|---|---|
| **Host computer** | A Windows / Mac computer (left on all the time) | Runs Node.js and NovaScreen, stores media, accounts and settings, and serves the URLs |
| **Screen** | Your display (a smart display, a TV box, or a monitor connected to a computer) | Opens the "playback URL" in a browser in full screen; content is cached on the screen itself, so it keeps playing offline |

Administrators open the "console URL" in a browser on any computer or phone to edit and publish. **Nothing needs to be installed.** Everything just needs to be on the **same local network**; no internet connection is required.

```
              ┌──────────── Same local network ────────────┐
 Host computer (Windows / Mac)                           Screen
 Runs NovaScreen  ── Playback URL http://HOST_IP:8080/ ──▶  Full-screen browser playback
 Media stored in data/                                   (content cached on the screen)
        ▲
        │ Console URL http://HOST_IP:8080/admin
 Administrator (browser on any computer / phone)
```

### Two deployment options

| | Option A: the screen has only a built-in browser | Option B: the screen is connected to a computer |
|---|---|---|
| Best for | Smart displays, TV boxes, Android media players | A screen connected via HDMI to a Windows / Mac computer |
| Host | A separate Windows / Mac computer that **stays on all the time** | The computer the screen is connected to |
| What the screen needs | Open the playback URL in the browser, set it to full screen / kiosk mode, and open it automatically at startup | Nothing extra: the startup file plays it full screen in Chrome automatically |
| Screen lock | Handled by the screen's own kiosk mode | Supported (the window reopens automatically if closed) |
| Advantages | No extra computer needed | Most reliable, no dependence on other computers; no files are left on office computers |

> The "**Guide**" tab in the console also contains these instructions, and shows this host's actual playback URL and console URL (with one-click copy).

> **Addresses update automatically:** if the host switches networks or gets a new IP, the addresses in the console and the Guide tab update on their own. For the screen, use the **computer-name address** (e.g. `http://my-computer.local:8080/`) so it keeps working when the IP changes.

> **The player needs no login, but it must be paired once:** a new screen shows a 6-digit code when it opens the playback URL and only starts playing after you enter that code in the console, so you always know exactly which device it is. Usernames and passwords are only for the console.

## System requirements

| Item | Requirement |
|---|---|
| Host computer | Windows 10 / 11, macOS or Linux (a computer that stays on; for Option B, the computer connected to the screen) |
| Screen | A smart display / TV box with a browser (Option A), or a monitor connected to the host computer (Option B) |
| Software | [Node.js](https://nodejs.org) 18 or later (LTS recommended), Google Chrome (or Microsoft Edge) |
| Optional | [LibreOffice](https://www.libreoffice.org) (only needed to upload PPT / PPTX presentations directly) |
| Office computers | Any modern browser (Chrome, Edge, Safari, Firefox); phones and tablets work too |
| Network | Both computers on the same local network (same router / same Wi-Fi) |

## Installation & startup (step by step)

### Step 1: Install Node.js (on the host computer)

1. Go to <https://nodejs.org>, download the **LTS** version and install it (just keep clicking "Next").
2. Check that it worked: open "Command Prompt" (Windows) or "Terminal" (Mac) and type:

   ```bash
   node -v
   ```

   If you see a version number of `v18` or later, you're all set.

### Step 2: Download NovaScreen (on the host computer)

Pick either method:

- **With Git:**

  ```bash
  git clone https://github.com/Yucheng0208/NovaScreen.git
  ```

- **Without Git:** On the GitHub page, click the green **Code → Download ZIP** button, then extract it to a permanent location (for example `C:\NovaScreen` or your "Documents" folder).

> All your media will be stored in `data/` inside this folder, so put it somewhere it won't get deleted by accident.

### Step 3 (optional): Install LibreOffice

Only needed if you want to upload PPT / PPTX / Keynote presentations directly. Download and install it from <https://www.libreoffice.org>; NovaScreen will find it automatically.
No LibreOffice? No problem: "Save as / Export to PDF" from your presentation app and upload the PDF instead. The result is the same.

### Step 4: Start it

- **Windows:** Double-click `start-windows.bat`.
  - The first time, a "Windows Firewall" prompt may appear. Check "**Private networks**" and click "Allow access" so office computers can connect.
- **Mac:** Double-click `start-mac.command`.
  - If you see a message that it "can't be opened" the first time, right-click the file → "Open" → then click "Open" again.
- **Linux / manual:** Run `npm start` (or `node server.js`) in the folder, then open `http://localhost:8080/` in a browser.

Once started, it will:
1. Open a server window (**please don't close it**) that shows the screen's URLs, for example:

   ```
   大屏播放： http://192.168.1.50:8080/
   後台管理： http://192.168.1.50:8080/admin
   ```

   The server window prints these labels in Chinese: `大屏播放` is the playback URL and `後台管理` is the console URL.

2. Automatically open the playback page full screen in Chrome (with Option B, this is what the screen shows). Right after startup it first shows a **color-bar test pattern**; it also shows this when there is no content yet.

### Step 5: Open the playback URL on the screen

- **Option A (the screen has only a browser):** In the screen's browser, enter the playback URL (for example `http://192.168.1.50:8080/`), set it to full screen or kiosk mode, and set it to open this URL automatically at startup.
- **Option B (the screen is connected to the host computer):** The startup file has already opened it full screen in Chrome. Nothing else to set up.

### Step 6: Open the console from an office computer

In a browser on an office computer, enter the console URL shown in the server window, for example `http://192.168.1.50:8080/admin`.

> Can't find the IP? On Windows, type `ipconfig` in Command Prompt and look for "IPv4 Address"; on Mac, go to "System Settings → Network".

### Step 7: Sign in for the first time and change the password

1. Enter the username **`admin`** and the default password **`a12345678`**.
2. After signing in you'll see "**First sign-in: set a new password**". Set your own new password (at least 6 characters, and it can't be the default password).
3. Once it's changed, you'll be taken to the console.

> **Every account must change its password on first sign-in**, including colleague accounts you add later.

> **Pair the screen:** after signing in, open the "**Pair screens**" tab, enter the **6 digits** shown on the screen and give it a name (e.g. "Lobby"). It starts playing within a few seconds. In Option B, the host's own player window needs no pairing.

### Step 8: Add content

In the "Slides" tab:

| What you want to do | How |
|---|---|
| Upload posters / videos / PDFs / presentations | Click "Upload files", or simply **drag** files in, or **paste with Ctrl+V (⌘V)** |
| Put 2–3 items on one page | Select "Combine into one page (split)" before uploading, or click "Split screen" |
| Text ad | Click "Text ad" to open the designer, arrange your design, then click "Add to slideshow" |
| Show a web page | Click "Web page" and paste the URL |
| Fetch an image from a URL | Paste the image URL into the URL bar at the bottom and click "Add from URL" |

In the list you can: hold the ⋮⋮ handle in the top-left corner of a card to **drag and reorder**, set each slide's **display time**, and uncheck "Play" to hide a slide temporarily.

### Step 9: Publish to the screen

Your edits are first saved automatically as a **draft**, and the screen doesn't change. When everything looks good, click "**Publish to screen**" in the top-right corner, and the screen updates within about 5 seconds.
The top bar shows each screen's status (up to date / updating / offline).

### Step 10: Start automatically at boot

- **Windows**
  1. Press `Win + R`, type `shell:startup` and press Enter.
  2. In the Startup folder that opens, create a **shortcut** to `start-windows.bat`.
  3. Also recommended: set Windows to sign in automatically, and turn off sleep and display turn-off in "Power Options".
- **Mac**
  1. Go to "System Settings → General → Login Items", click "+" and add `start-mac.command`.
  2. In "System Settings → Lock Screen / Displays", set the display to turn off "Never".

Done! From now on, NovaScreen starts automatically whenever the host computer boots, and the screen starts playing as soon as it opens the playback URL.

## Daily use

### Text ad designer

- Click an element to move it; drag a corner to resize (images keep their aspect ratio; hold Shift to resize freely).
- **Double-click a text box to start typing**; select part of the text and change the font size, color or bold to affect only those characters.
- Toolbar: text box, image, icon, color block, background color, alignment, layer order, opacity, rotation, duplicate, delete, undo / redo.

### Split screen and layouts

- Split modes: auto (side by side in landscape, stacked in portrait), side by side, stacked, one large plus several small, grid.
- **Drag the white divider lines** in the preview to resize; click "Reset to equal" to start over.
- When you're happy with it, click "**Save as layout**" so you can apply it directly next time you add multiple items (rename or delete layouts in the "My layouts" tab).

### On-screen info (overlaid on the slideshow)

In the "On-screen info" tab you can add: a clock (time zone, 12 / 24-hour, seconds), a date (several formats, ROC (Minguo) calendar year), weather (search by city; requires internet), fixed text, and a **ticker**.
Ticker: one message per line, you can upload a logo as a separator, adjust size / speed / text color / background color, and place it at the top, bottom, left or right; you can also turn off the ticker for individual slides.

### Playback settings and filler pages

- "Playback & size": seconds per slide, transition effects (fade, slide, zoom, wipe, blur, flip, rise, random), slow image pan, shuffle, test pattern duration at startup, screen display language, and **slideshow size** (full screen or custom pixel width / height / position).
- "Filler pages": when there are fewer announcements than the "minimum pages", solid pages in a custom color are spread evenly between them to fill the gaps.

### Pairing screens

- A new screen shows a 6-digit code when it opens the playback URL; enter it under "Pair screens" in the console and name the screen. Codes change every 5 minutes and work only once.
- Pairing is remembered across host restarts and IP changes. You need to pair again after clearing the screen's browser data, when using private browsing, or when switching to a different playback URL (e.g. from the IP to the computer name).
- "Waiting to pair" lists the IPs of waiting devices but never their codes: you must be able to see the screen to pair it. If a device is marked "Different subnet", make sure it is yours first.
- After you **unpair** a screen, it stops playing, clears its local content and shows a new code (an offline screen does this once it reconnects to the host).
- A browser that is signed in to the console can open the playback URL as a preview without pairing.
- **When updating from an older version:** every existing screen except the host's own player window will show a code and must be paired once.

### Android TV app

- **Works on:** Android TVs and TV boxes (Android 6 or later, with Android System WebView 105 or later; the app tells you if it is too old). Not for Samsung (Tizen), LG (webOS) or Apple TV.
- **Install:** open `http://HOST_IP:8080/tv` in the TV's browser, or download it on a phone / computer and install from USB. Allow "unknown sources" if asked.
- **Use:** the app finds the host automatically (you can also type its IP); then pair with the 6-digit code as usual. If the host's IP changes, the app finds it again without re-pairing. If the host is off, the TV can still restart and play stored content.
- **Open at startup:** Android 10 or later needs the "Display over other apps" permission. If the TV has no such settings page, run `adb shell appops set tw.novascreen.tv SYSTEM_ALERT_WINDOW allow` from a computer.
- **Remote:** left / right changes slides; Back opens a menu (reload, change host, exit).
- **Build it yourself:** open `android/` in Android Studio, or run `gradle assembleRelease` there (needs your own signing key; see `android/app/build.gradle`).

### Casting (WiFi / AirPlay)

- **Share a computer screen:** in the console's "Cast" tab, choose a screen → "Share computer screen". Browsers require HTTPS for this, so follow the on-screen link to `https://HOST_IP:8443/admin` and sign in again. The first time, get past the certificate warning with "Advanced → Proceed" (the host signs its own certificate, for local use only).
- **Cast a photo / video:** works from computers, phones and tablets. Pick a file and it appears on the screen; press "Stop casting" to resume the slideshow. Phone browsers cannot share the whole screen.
- **AirPlay:** received by the computer connected to the screen (Option B or a `SYNC_FROM` player). On a Mac, use the built-in AirPlay Receiver. On Windows / Linux, install [UxPlay](https://github.com/FDH2/UxPlay), then turn on the switch in the "Cast" tab; the first connection asks for the 4-digit PIN shown there. For browser-only screens (Option A), use the device's own AirPlay.
- Each screen shows one WiFi cast at a time; a new one replaces the old one. The computer and screen must be able to reach each other on the LAN ("client isolation" on guest WiFi blocks this). Bluetooth does not have the bandwidth for video and is not supported.

### Screen lock (Option B)

- **Locked** by default: if the screen's playback window is closed, it reopens automatically within 2 seconds.
- To close the screen: in the top-right corner of the console, click "Screen locked" → unlock. After that, closing the window (Alt+F4) won't reopen it.
- Lock protection only works when started with `start-windows.bat` / `start-mac.command`; for Option A, use the screen's own kiosk / lock feature.

### Account management

Under "Playback & size → Account & security" (or click your account name in the top-right corner):

- **Change your own password**.
- **Add a colleague account**: just enter a username. The password is always the default password, and they set their own on first sign-in.
- **A colleague forgot their password**: click the ↺ "Reset to default password" button next to the account.
- **Delete an account**: click the trash can icon (you can't delete yourself).

### Appearance and language

- Moon / sun button in the top-right corner: follow system / light / dark, plus 5 color themes (Nova Purple, Ocean Blue, Emerald Green, Sunset Orange, Rose Pink). This only affects your own browser.
- Language: switch between 繁中 / 简中 / English / 日本語 / 한국어 in the console header.
- You can "install the console as an app": use the install icon on the right side of the Chrome / Edge address bar.

## Advanced settings

Edit the settings section at the top of `start-windows.bat` or `start-mac.command`:

| Setting | Description | Default |
|---|---|---|
| `PORT` | The port used in the URLs | `8080` |
| `HTTPS_PORT` | HTTPS port used for sharing a computer screen; `0` = off | `8443` |
| `DEFAULT_PASSWORD` | Default password for new accounts (including the admin account created automatically on first run) | `a12345678` |
| `ADMIN_IPS` | Only allow these computers into the console, comma-separated, e.g. `192.168.1.20,192.168.1.21` | (no restriction) |
| `ADMIN_PASSWORD` | Use a fixed password instead (username admin; the password can't be changed in the web page). Usually left empty | (empty) |
| `SYNC_FROM` | Player mode: sync content from the host; see "Multiple screens" | (empty) |

When starting manually you can also use environment variables, for example: `PORT=9000 ADMIN_IPS=192.168.1.20 node server.js`. There are also `DATA_DIR` (where data is stored) and `ADMIN_USER` (the default username).

> **Security note:** If the host computer has a **public IP** (not just on your company's internal network), people on the internet may also be able to reach the console. Be sure to change the default password and set `ADMIN_IPS` to allow only office computers.

## Multiple screens

1. Choose one computer as the **host** and install it by following the steps above.
2. If other screens are each connected to their own computer (Option B), install NovaScreen on those computers too, and set this in the startup file:

   ```
   set SYNC_FROM=http://HOST_IP:8080        (Windows)
   export SYNC_FROM="http://HOST_IP:8080"   (Mac)
   ```

3. For Option A screens, just open the host's playback URL and pair them in the host's console.
4. These "players" check the host every 10 seconds, download the published files to their own disk and play them from there; the lock state follows the host as well. All content is always managed in the host's console.
5. The first time a "player" connects, its screen and server window also show a 6-digit code; enter it under "Pair screens" in the **host's** console. Update player computers to the same version.

## Backup, updates & moving

- **Backup:** Just copy the entire `data/` folder (`db.json` is the published content, `draft.json` the draft, `uploads/` the media, `auth.json` the accounts, `screens.json` the paired screens).
- **Update the app:** Run `git pull` (or download the new ZIP and overwrite the files, **keeping `data/`**), then restart.
- **Move to another computer:** Copy the entire folder (including `data/`) over, and that's it.

## Troubleshooting

<details>
<summary>The console URL won't open on an office computer</summary>

- Make sure both computers are on the same network and the server window on the host computer hasn't been closed.
- Windows Firewall: go to "Control Panel → Windows Defender Firewall → Allow an app or feature through Windows Defender Firewall" and make sure Node.js is checked for "Private".
- If you've set `ADMIN_IPS`, make sure the office computer's IP is on the list.
</details>

<details>
<summary>Forgot your password</summary>

- Ask another administrator to click ↺ in "Account & security" to reset it to the default password.
- If everyone has forgotten: stop the server, delete `data/auth.json` and restart. The `admin` account with the default password will be created again (other content is not affected).
</details>

<details>
<summary>Presentation (PPT) upload fails</summary>

The host computer needs LibreOffice installed; or export the presentation to PDF first and upload that.
</details>

<details>
<summary>Videos have no sound</summary>

Browsers only allow muted videos to autoplay, so videos on the screen are always muted.
</details>

<details>
<summary>Weather or web pages don't show up</summary>

Both of these require the screen to have internet access; when offline they are automatically hidden / skipped. Some websites (Google, Facebook, etc.) don't allow being embedded, so the web page slide will be blank.
</details>

<details>
<summary>PDF conversion fails</summary>

Converting PDFs to images requires loading a conversion component (pdf.js) from the internet the first time. If the console computer has no internet access at all, put `pdf.min.js` and `pdf.worker.min.js` from pdf.js 3.11.174 into `public/vendor/` to use it offline.
</details>

## Keyboard shortcuts

| Where | Key | Action |
|---|---|---|
| Screen | `F` | Full screen |
| Screen | `←` / `→` | Previous / next slide |
| Designer | Double-click / `Enter` | Start editing text |
| Designer | `Delete` | Delete the selected element |
| Designer | `Ctrl+D` | Duplicate |
| Designer | `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| Designer | Arrow keys (+ `Shift`) | Nudge position (larger steps) |

## Project structure

```
NovaScreen/
├── server.js              Server (built-in Node.js modules, zero dependencies)
├── casting.js / airplay.js / cert.js  Server modules: casting, AirPlay, HTTPS certificate
├── start-windows.bat      Windows startup file (with lock watchdog)
├── start-mac.command      macOS startup file (with lock watchdog)
├── android/              TV app source (the built APK is in public/)
├── public/
│   ├── display.html       Screen player
│   ├── admin.html         Publishing console (includes the Guide)
│   ├── designer.js        Text ad designer
│   ├── render.js / .css   Rendering code shared by the screen and previews
│   ├── i18n.js            Translations
│   ├── cast.js / cast-admin.js  Casting on the screen / in the console
│   ├── sw.js              Offline cache
│   ├── logo.svg           Logo (logo.png is used instead if present)
│   └── manifest.webmanifest
└── data/                  Created at runtime: media, accounts, drafts (in .gitignore)
```

## License

This project is licensed under the [GNU General Public License v3.0](LICENSE).
