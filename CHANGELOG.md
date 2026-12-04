# Changelog

What changes in each version of Everwall. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the versions
follow [Semantic Versioning](https://semver.org/).

## [1.0.1] - Unreleased

### Added

- Updates from inside the app. Everwall looks for a new version a little after
  it starts and once a day, and says so in the tray menu; the window shows what
  the version brings and asks: update now, later, or skip this version. A
  package is installed only if its signature checks out against the key built
  into Everwall. General › Updates can check now, turn the looking off, and go
  back to the version before, with an optional report on GitHub. The settings
  are copied before each change of version.
- An About page in the settings window: the version, the copyright and
  license notice, where to find the source code, and the full texts of the
  GPL and of the third-party licenses. Both texts are built into the program,
  so a copy installed by copying only the program carries them too.

### Changed

- Windows: `Everwall.exe` names its publisher and carries the copyright notice
  in its file properties.
- `--diagnostics` writes the folders of each collection and the start entry as
  plain text.

### Fixed

- Ubuntu: after a restart, every screen but the main one could stay grey until
  GNOME redrew the desktop. Everwall now waits for the GNOME session to settle
  before its first change, and keeps the wallpaper already set when it is its
  own and the screens have not moved.
- Ubuntu: a keyboard shortcut, like any other second launch, also opened the
  settings window. It now does only what was asked.
- Ubuntu: `install.sh` builds first and only then closes the running Everwall,
  so a long or failed build no longer leaves it closed.
- Settings or state that could not be saved, and diagnostics that could not be
  written, now say so in the log instead of failing silently.
- A `settings.json` or `state.json` that cannot be read is kept as
  `.unreadable` before the defaults take its place.
- A collection can no longer be left without a name.
- A build run straight from cargo's target folder is recognised with the
  layout Cargo 1.100 gives that folder, so it does not set itself to start
  with the system.

## [1.0.0] - 2026-11-10

The first release, for Windows 11 and Ubuntu (GNOME).

### Added

- A different wallpaper on each screen, from a collection of folders per
  screen, or a different collection for morning, afternoon and night.
- Placement by shape: full screen when the image fits, a triptych of three
  images when it has the other shape, or the whole image over a blurred copy
  of itself. Every wallpaper is rendered at its screen's exact resolution and
  kept clear of the taskbar.
- Weighted random picks: favourites come up three times as often, and recent
  images or images already on another screen are skipped.
- Accent colour taken from the wallpaper, changed at most every few hours.
- A pause while a game or video is full screen, keyboard shortcuts, hidden
  images, and a button that gives back the wallpapers and accent colour from
  before Everwall.
- A tray icon and a settings window in English or Spanish.

[1.0.1]: https://github.com/johan-socarras/Everwall/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/johan-socarras/Everwall/releases/tag/v1.0.0
