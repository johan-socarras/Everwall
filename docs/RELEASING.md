# Releasing Everwall

Everwall looks for new versions on this repository's releases and installs
one only when the person asks (the tray menu says "Update available", and
the window offers it; General › Updates can also go back). It installs a
package only if its signature checks out against the public key built into
the app (`src-tauri/src/update/update-key.pub`), and the signature binds the
package to its version. So every release needs, next to each package, a
`.sig` made with the private key, which never leaves the maintainer's
computer. A release without them is still offered, with a link to its page,
but it cannot be installed from the app, and nobody can go back to it from a
newer version.

## Once

- The private key is `%USERPROFILE%\Everwall-keys\everwall-update.key` (or
  `EVERWALL_SIGN_KEY`). Keep a copy somewhere safe and offline. Losing it
  means the installed copies can no longer update themselves: they would need
  a new version installed by hand, with a new key.
- The signing tool is its own crate, so it never ships in a package:

  ```powershell
  cargo build --release --manifest-path update-sign/Cargo.toml
  ```

  `everwall-sign` lands in `$env:CARGO_TARGET_DIR\release` (or
  `update-sign/target/release`). `package.ps1` and `package.sh` run it
  themselves when the key is on the computer.
- The label the rollback reports ask for: `gh label create rollback
  --description "Someone went back to an older version"`.

## Every release

1. **Version.** Raise it in `src-tauri/tauri.conf.json` and
   `src-tauri/Cargo.toml`, and date its entry in `CHANGELOG.md`.
2. **Data.** If this version changes the saved settings so that the version
   before it could no longer read them (renamed or removed fields; adding a
   field with `#[serde(default)]` is fine), raise `DATA_VERSION` in
   `src-tauri/src/update/mod.rs`. Going back from it will then put the
   settings back as they were before the update, and say so.
3. **Build and pack** with `pwsh -File package.ps1` on Windows and
   `./package.sh` on Linux. With the key there, each writes the package's
   `.sig` next to it. A package built where the key is not gets signed on the
   computer that has it, with the name it was built with:

   ```powershell
   everwall-sign sign Everwall-1.2.1-linux-x64.tar.gz
   everwall-sign verify Everwall-1.2.1-windows-x64.zip Everwall-1.2.1-linux-x64.tar.gz
   ```

   `sign` reads the version from the file name and refuses a key that is not
   the one built into the app. Sign the exact files you upload: a file rebuilt
   after signing no longer matches.
4. **Publish** the four files under the tag `v<version>`, with the version's
   section of `CHANGELOG.md` as the notes:

   ```powershell
   gh release create v1.2.1 --title "Everwall 1.2.1" --notes-file notes-1.2.1.md `
     Everwall-1.2.1-windows-x64.zip Everwall-1.2.1-windows-x64.zip.sig `
     Everwall-1.2.1-linux-x64.tar.gz Everwall-1.2.1-linux-x64.tar.gz.sig
   ```

   Not a draft and not a prerelease: the app ignores both.
5. **Check** on a computer with the version before: General › Updates ›
   Check now shows the dialog with the notes, and Update now replaces Everwall
   and brings it back to the tray. Then General › Updates › Go back returns to
   the version before.

Never delete a release or its `.sig` files: going back downloads the older
package from its release when it was not kept on the computer.

## Release notes the dialog can read

The dialog shows the first lines of the notes, before any heading, and then
three sections, found by their headings. `CHANGELOG.md` already uses them:

```markdown
### Fixed
- A wallpaper no longer stays black after the computer wakes up.

### Changed
- The tray menu is shorter.

### Added
- Everwall tells you about new versions and can go back to the one before.
```

- Headings: `Fixed`, `Changed` and `Added` (any level). Also read:
  `Security` with Fixed; `Removed` and `Deprecated` with Changed; `New` with
  Added. Any other section, such as Install, stays on the release page.
- One item per `- ` line, written for the person using Everwall: what they
  will notice. A long item can go on over the next line.
- Plain text, in English. Links keep only their text; bold and code marks are
  dropped; code blocks, images and tables are not shown.
- At most 40 items per section and 400 characters per item.
