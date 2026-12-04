<p align="center">
  <img src="src-tauri/icons/icon.png" width="96" alt="Everwall icon">
</p>

<h1 align="center">Everwall</h1>

<p align="center">
  A different wallpaper on each screen, laid out to suit its shape.<br>
  A tray app for Windows 11 and Ubuntu (GNOME), built with Rust and Tauri.
</p>

<p align="center">
  <a href="https://github.com/johan-socarras/Everwall/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/johan-socarras/Everwall/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/johan-socarras/Everwall/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/johan-socarras/Everwall?color=6d5dfc"></a>
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue"></a>
  <img alt="Runs on Windows 11 and Ubuntu (GNOME)" src="https://img.shields.io/badge/runs%20on-Windows%2011%20%7C%20Ubuntu%20(GNOME)-2bb3ff">
</p>

![Three screens with wallpapers placed by Everwall: a portrait image fills a portrait screen, three portrait images form a triptych on a wide screen, and a square image sits whole over a blurred copy of itself](docs/hero.jpg)

<p align="center"><sub>The sample wallpapers were generated with AI for this page.</sub></p>

Windows can show a slideshow, but it picks images blindly: a portrait photo on
a landscape monitor ends up cropped or letterboxed, and a rotated monitor gets
images that were never meant for it. GNOME cannot even give each screen its
own wallpaper. Everwall takes its wallpapers from collections of folders and
looks at each image and each screen before it decides how to place it.

## Contents

[Download](#download) · [How it places an image](#how-it-places-an-image) ·
[Features](#features) · [How it is built](#how-it-is-built) ·
[Build from source](#build-from-source) · [Privacy](#privacy) ·
[Checking it without changing the wallpaper](#checking-it-without-changing-the-wallpaper) ·
[Contributors](#contributors) · [License](#license)

## Download

Windows 11, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/johan-socarras/Everwall/main/get.ps1 | iex
```

Ubuntu (GNOME), in a terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/johan-socarras/Everwall/main/get.sh | bash
```

Both download the package of the
[latest release](https://github.com/johan-socarras/Everwall/releases/latest),
check it against the SHA-256 GitHub publishes for it, install Everwall for
the current user and start it. Running them again updates Everwall. On Ubuntu
it also installs with apt the libraries listed below if any is missing, asking
for your password through sudo. Read the scripts first if you like:
[`get.ps1`](get.ps1), [`get.sh`](get.sh). To install by hand, follow the
steps below.

### Windows 11

The one-line install puts Everwall in `%LOCALAPPDATA%\Programs\Everwall` and
adds it to the Start menu. By hand:

1. Download `Everwall-<version>-windows-x64.zip`.
2. Unzip it into a folder of your own, for example
   `%LOCALAPPDATA%\Programs\Everwall`, and keep `Everwall.exe` and
   `WebView2Loader.dll` together.
3. Run `Everwall.exe`. The executable is not code-signed, so the first time
   Windows may show "Windows protected your PC": choose **More info → Run
   anyway**.

On first run Everwall makes one collection with everything under
`Pictures\Wallpapers` (or `Pictures` if that folder does not exist) and one
per subfolder, and starts in Spanish or English following the Windows
language. Both can be changed in the settings window.

It starts with Windows from wherever it is. If you move the folder, run it once
from the new place.

**To uninstall:** in General, use "Restore my previous wallpapers" to get your
old wallpapers and accent colour back, turn off "Start with Windows", quit from
the tray menu, and delete the app folder and `%LOCALAPPDATA%\Everwall`.

### Ubuntu (GNOME)

Made for GNOME on Wayland or X11. The release package is built and tested on
Ubuntu 26.04 (GNOME 50); on an older Ubuntu, build it from source. The accent
colour needs GNOME 47 or later. It needs WebKitGTK 4.1, the AppIndicator
support Ubuntu ships for tray icons, and `zenity` for the folder picker:

```sh
sudo apt install libwebkit2gtk-4.1-0 libayatana-appindicator3-1 zenity
```

The one-line install does the steps below for you. By hand:

1. Download `Everwall-<version>-linux-x64.tar.gz` and unpack it.
2. In the unpacked folder, run `./install.sh`. It copies `everwall` to
   `~/.local/bin`, adds it to the app grid and starts it.

On first run Everwall makes one collection with everything under
`~/Pictures/Wallpapers` (or `~/Pictures`) and one per subfolder, and starts in
Spanish or English following the session language. It starts when you log in
(an entry in `~/.config/autostart`) and adds its keyboard shortcuts to
Settings › Keyboard › Custom Shortcuts.

**To uninstall:** run `./install.sh --uninstall` in the unpacked folder, or
`curl -fsSL https://raw.githubusercontent.com/johan-socarras/Everwall/main/get.sh | bash -s -- --uninstall`.
It puts back the wallpaper
and accent colour you had before Everwall, removes its shortcuts, the autostart
entry and the program, and leaves your settings in `~/.local/share/Everwall`.

## How it places an image

- **Full screen** when the image already has the screen's shape and cropping
  it loses less than 30 %.
- **Triptych** when it has the other shape: three images from the same folder
  side by side (portraits on a landscape screen) or stacked (landscapes on a
  portrait screen).
- **Whole, over a blurred copy** of itself, when neither fits.

Every wallpaper is rendered at the exact resolution of its screen, keeping the
panels inside the work area so the taskbar never covers them. Windows receives
it with "Fill", so it is never stretched or cropped again. GNOME takes a single
picture for all the screens, so on Ubuntu Everwall joins them into one picture
the size of the whole desktop and sets it as "spanned": each screen shows its
own part.

## Features

- A collection (a group of folders) per screen, or a different one for
  morning, afternoon and night.
- Weighted random picks: favourites come up three times as often, and recent
  images or images already on another screen are skipped.
- Accent colour taken from the wallpaper, changed at most every few hours
  (each change makes Windows repaint every window). GNOME has nine accent
  colours, so there it picks the closest one.
- Pauses while a game or video is full screen. GNOME does not tell apps about
  full screen, so on Ubuntu this option waits while something asks to keep the
  screen on instead. Some apps ask all the time, so there it starts off.
- Starts with the system and lives in the tray; the settings window only exists
  while it is open.
- Favourites, hidden images and a "restore my previous wallpapers" button that
  also gives back the original accent colour.
- Keyboard shortcuts: → next, ← previous, ↑ favourite, ↓ hide. On Windows they
  are Ctrl + Alt + Shift + arrow, on the screen under the mouse. On Ubuntu they
  are Super + Ctrl + Alt + arrow (GNOME already uses the other ones), on the
  main screen: Wayland does not tell apps where the mouse is.
- Updates from inside the app, only when you choose: the tray menu says when
  there is a new version, and the package is installed only if its signature
  checks out. General › Updates can go back to the version before.
- Interface in English or Spanish.

![Everwall's settings window, with sample data: three screens, and the triptych on the main one](docs/screenshot.png)

## How it is built

- `src-tauri/`: Rust with Tauri 2. One code base: what each system does
  differently lives in a `win.rs` and a `linux.rs` under `screens/`,
  `system/` and `accent/`, with the same functions.
  - `engine.rs`: a single thread makes every change.
  - `render.rs`: composes each wallpaper at its screen's size.
  - `screens.rs`: monitors, their work areas and their orientation, and
    setting the wallpaper: the Windows per-monitor wallpaper API
    (`IDesktopWallpaper`), or Mutter's display configuration over D-Bus and
    GNOME's background settings.
  - `library.rs`: scans the folders and caches image sizes.
  - `accent.rs`: picks the dominant colour and writes the accent colour.
  - `system.rs`: local time, language, starting with the system, one instance
    only, the shortcuts, the folder picker.
- `ui/`: the settings window, in plain HTML, CSS and JavaScript with no
  libraries. Opened in an ordinary browser it shows sample data.
- `install.ps1` and `package.ps1`: install from source on Windows, or build
  the release zip. `install.sh` and `package.sh` do the same on Linux.
  `get.ps1` and `get.sh`: the one-line install from the latest release.
- `tools/make-icon.ps1`: draws the icon. `tools/third-party-licenses.py`
  writes `THIRD-PARTY-LICENSES.txt` from `Cargo.lock`, the Rust toolchain
  and the texts in `tools/licenses/` that come with no crate.

A second launch does not start another copy: it hands its order to the one
already running.

`cargo test` in `src-tauri/` runs the unit tests: when an image fills the
screen and when it goes over a blurred copy, the exact size of every layout,
the times of day, the history behind "Previous" and what deleting a
collection does to the screens that used it. CI runs them, with clippy and a
release build, on Ubuntu and Windows for every push.

## Build from source

### Windows

Requires:

- Rust with the GNU toolchain as the default:
  `rustup default stable-x86_64-pc-windows-gnu`.
- MinGW-w64 with its `bin` folder on the `PATH`, because Rust's GNU toolchain
  does not include `windres`, which builds the icon and the manifest into the
  executable. [WinLibs](https://winlibs.com) works:
  `winget install BrechtSanders.WinLibs.POSIX.MSVCRT`.
- PowerShell 7 (`winget install Microsoft.PowerShell`): the scripts use it,
  and Windows 11 only includes Windows PowerShell 5.1.
- WebView2, which ships with Windows 11.

```powershell
pwsh -File install.ps1
```

It builds with `cargo build --release`, copies `Everwall.exe` and
`WebView2Loader.dll` to `%LOCALAPPDATA%\Programs\Everwall`, adds a Start menu
shortcut and starts it. `pwsh -File package.ps1` builds the release zip
instead.

### Ubuntu

Requires Rust and the libraries Tauri builds against:

```sh
sudo apt install build-essential libwebkit2gtk-4.1-dev libgtk-3-dev \
  libayatana-appindicator3-dev librsvg2-dev libssl-dev zenity
./install.sh
```

It builds with `cargo build --release`, installs and starts it as above.
`./package.sh` builds the release tar.gz instead.

## Privacy

Everwall sends nothing about you or your wallpapers anywhere. Its one network
connection is to GitHub, to look for a new version: a little after it starts
and then once a day, it asks this repository's releases for the latest one,
which GitHub sees as a request from your IP address with `everwall/<version>`
as its user agent. Nothing is downloaded unless you choose "Update now" or "Go
back", and then only the release's package and its signature, which are
checked before anything is installed. Turn it off in General › Updates ("Look
for new versions"); "Check now" still works.

Going back can open a report in your browser: GitHub's form for a new issue,
filled in with what you wrote, the two versions and the name of your system
(for example, Windows 11). Everwall holds no GitHub account or token; nothing
is sent unless you press Submit there yourself.

The settings window runs in Microsoft's WebView2 on Windows and in WebKitGTK on
Ubuntu, both kept updated by the system. Settings, state, the image index, a
log and the rendered wallpapers stay on your PC, in `%LOCALAPPDATA%\Everwall`
or `~/.local/share/Everwall`; before each change of version Everwall copies its
settings to the `update` folder there (the last two copies), with the package of
the version it leaves. On Ubuntu it also talks to your own session over D-Bus:
GNOME's display configuration, its "keep the screen on" requests and the file
manager.

## Checking it without changing the wallpaper

```powershell
.\Everwall.exe --diagnostics out.txt   # screens, collections, time of day
.\Everwall.exe --samples folder        # every layout rendered for every screen
```

Run them in the app's folder. On Ubuntu the same options go to `everwall`.

## Contributors

- [**johan-socarras**](https://github.com/johan-socarras): idea, design,
  testing and direction.
- **Claude** (Anthropic): the AI that wrote the code.

## License

Copyright (C) 2026 Johan Socarras.

Everwall is free software under the [GNU General Public License v3.0](LICENSE):
you may use, study, share and modify it, and any version you distribute must
keep this license and come with its source code.

The libraries Everwall is built with, and Microsoft's WebView2 loader in the
Windows package, keep their own licenses: see
[THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt), which both release
packages include. The settings window shows both texts under About: they are
built into the program, so an installed copy carries them too.
