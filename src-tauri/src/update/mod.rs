//! Keeping Everwall up to date from its GitHub releases, only when the person
//! asks, and going back to the version installed before.
//!
//! Everwall lives in the tray and starts with the session, so it never jumps
//! at anyone: it looks for a new version a little after it starts and then
//! once a day, and when there is one the tray menu says so. The dialog (what
//! the version brings, and "update now", "later" or "skip this version")
//! shows when that entry is clicked or when the window opens. Only "update
//! now" downloads anything, and nothing is unpacked before its signature
//! checks out against the key built into Everwall (`update-key.pub`; the
//! private key never leaves its holder's computer).
//!
//! Updating unpacks the release's package with the system's own `tar`, moves
//! the running program aside (`<name>.old`: Windows lets a running program be
//! renamed, not overwritten), puts the new one in its place and starts it in
//! the tray. The new copy waits for this one to end before it claims the
//! single instance. Before that, Everwall keeps the signed package of the
//! version it is now and a copy of the settings, so General › Updates can go
//! back to it; going back checks the signature the same way and skips the
//! version it leaves until a newer one comes out.
//!
//! Only a copy installed where `install.ps1`, `install.sh` and `get.ps1` put
//! it replaces itself (`%LOCALAPPDATA%\Programs\Everwall`,
//! `~/.local/bin/everwall`): a build run from elsewhere only points at the
//! release page.

mod common;
mod signing;

use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex, OnceLock,
    },
    time::Duration,
};

use semver::Version;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use self::common::{App, DataCheck, State};
use crate::model;

const APP: App = App {
    name: "Everwall",
    repository: "johan-socarras/Everwall",
    context: "everwall-update-v1",
    public_key: include_str!("update-key.pub"),
    package,
};

/// The package of each release that this computer installs, as
/// `package.ps1` and `package.sh` name them.
fn package(version: &Version) -> String {
    if cfg!(windows) {
        format!("Everwall-{version}-windows-x64.zip")
    } else {
        format!("Everwall-{version}-linux-x64.tar.gz")
    }
}

/// The program's name where it is installed.
const EXE: &str = if cfg!(windows) { "Everwall.exe" } else { "everwall" };

/// The files of a package that replace the installed ones: (where it is in
/// the unpacked package, its name where it is installed). The licenses and
/// the Linux installer stay in the package.
fn package_files(version: &Version) -> Vec<(PathBuf, &'static str)> {
    if cfg!(windows) {
        vec![(PathBuf::from("Everwall.exe"), "Everwall.exe"), (PathBuf::from("WebView2Loader.dll"), "WebView2Loader.dll")]
    } else {
        vec![(Path::new(&format!("Everwall-{version}")).join("everwall"), "everwall")]
    }
}

/// The shape of the settings in the data folder. Raise it only when a version
/// changes them so that the one before could no longer read them; adding a
/// field with `#[serde(default)]` does not count (see `common::check_data`).
const DATA_VERSION: u32 = 1;

/// The files at the top of the data folder that are not the person's
/// settings and are left out of the copy made before a change of version.
/// The copy has the `*.json` files; `cache/` and `update/` are folders and
/// are never copied.
const NOT_SETTINGS: &[&str] = &["everwall.log", "everwall.old.log", "order.txt"];

/// The first version that updates itself: one older than this, once gone
/// back to, does not tell of new versions any more.
const FIRST_WITH_UPDATES: &str = "1.0.1";

/// How long after starting the first look waits, so it does not add to the
/// work of logging in.
const FIRST_LOOK_AFTER: Duration = Duration::from_secs(90);

/// One change of version at a time, and none while one is being prepared.
static BUSY: AtomicBool = AtomicBool::new(false);
/// One read-change-write of `update.json` at a time.
static STATE: Mutex<()> = Mutex::new(());
/// What happened to the data when this copy started.
static DATA: OnceLock<DataCheck> = OnceLock::new();
/// The newer version found by the last look, while it is worth offering:
/// what the tray entry and the dialog show.
static PENDING: Mutex<Option<Offer>> = Mutex::new(None);
/// The version the person answered "later" to: opening the window does not
/// ask about it again until the next daily look finds it.
static LATER: Mutex<Option<String>> = Mutex::new(None);

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Everything about updating lives in `update/` of the data folder.
fn local(sub: &str) -> PathBuf {
    model::data_dir().join("update").join(sub)
}

fn load() -> State {
    State::load(&local("update.json"))
}

fn change(f: impl FnOnce(&mut State)) -> Result<(), String> {
    let _guard = lock(&STATE);
    let file = local("update.json");
    let mut state = State::load(&file);
    f(&mut state);
    state.save(&file)
}

/// Run once when Everwall starts, before anything reads its settings.
pub fn on_start() {
    let check = common::check_data(&model::data_dir(), &local("backups"), DATA_VERSION);
    match check {
        DataCheck::Restored(_) => model::log("update: the settings of a newer version were put back as they were before it"),
        DataCheck::Unreadable => model::log("update: the settings are from a newer version and there was no copy to put back"),
        DataCheck::Fine => {}
    }
    let _ = DATA.set(check);
    // What an update left behind: the package it unpacked and the program
    // it moved aside, which has ended by now.
    let _ = std::fs::remove_dir_all(local("download"));
    if let Some(dir) = install_dir() {
        if can_install() {
            for (_, name) in package_files(&common::current()) {
                let _ = std::fs::remove_file(dir.join(format!("{name}.old")));
            }
        }
    }
}

/// The folder an installed copy lives in.
fn install_dir() -> Option<PathBuf> {
    if cfg!(windows) {
        dirs::data_local_dir().map(|d| d.join("Programs").join("Everwall"))
    } else {
        dirs::home_dir().map(|h| h.join(".local").join("bin"))
    }
}

/// Whether this copy can replace itself: the one installed for this user.
fn can_install() -> bool {
    let same = |a: &Path, b: &Path| {
        let a = a.canonicalize().unwrap_or_else(|_| a.to_path_buf());
        let b = b.canonicalize().unwrap_or_else(|_| b.to_path_buf());
        if cfg!(windows) {
            a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase()
        } else {
            a == b
        }
    };
    match (std::env::current_exe(), install_dir()) {
        (Ok(exe), Some(dir)) => same(&exe, &dir.join(EXE)),
        _ => false,
    }
}

fn open_url(url: &str) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}

/// The system's own `tar`: on Windows it unpacks zips too.
fn tar() -> PathBuf {
    if cfg!(windows) {
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        Path::new(&root).join("System32").join("tar.exe")
    } else {
        ["/usr/bin/tar", "/bin/tar"].iter().map(PathBuf::from).find(|p| p.is_file()).unwrap_or_else(|| "tar".into())
    }
}

/// Unpacks a checked package into an empty `into`.
fn unpack(archive: &Path, into: &Path) -> Result<(), String> {
    let _ = std::fs::remove_dir_all(into);
    std::fs::create_dir_all(into).map_err(|e| format!("create {}: {e}", into.display()))?;
    let mut command = std::process::Command::new(tar());
    command.arg("-xf").arg(archive).arg("-C").arg(into);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    let out = command.output().map_err(|e| format!("could not start tar: {e}"))?;
    if !out.status.success() {
        return Err(format!("tar could not unpack the package: {}", String::from_utf8_lossy(&out.stderr).trim()));
    }
    Ok(())
}

/// Puts the files of an unpacked package in place of the installed ones in
/// `dir`. Each one there is moved aside to `<name>.old` first; if any step
/// fails, what was moved is put back.
fn replace(unpacked: &Path, files: &[(PathBuf, &str)], dir: &Path) -> Result<(), String> {
    for (from, _) in files {
        if !unpacked.join(from).is_file() {
            return Err(format!("the package has no {}", from.display()));
        }
    }
    let mut done: Vec<(PathBuf, Option<PathBuf>)> = Vec::new();
    let mut step = || -> Result<(), String> {
        for (from, name) in files {
            let target = dir.join(name);
            let old = dir.join(format!("{name}.old"));
            let _ = std::fs::remove_file(&old);
            let moved = if target.exists() {
                std::fs::rename(&target, &old).map_err(|e| format!("move {} aside: {e}", target.display()))?;
                Some(old)
            } else {
                None
            };
            done.push((target.clone(), moved));
            std::fs::copy(unpacked.join(from), &target).map_err(|e| format!("write {}: {e}", target.display()))?;
        }
        Ok(())
    };
    let result = step();
    if result.is_err() {
        for (target, moved) in done.into_iter().rev() {
            let _ = std::fs::remove_file(&target);
            if let Some(old) = moved {
                let _ = std::fs::rename(old, &target);
            }
        }
    }
    result
}

/// Unpacks a checked package of `version`, puts it in place of this copy and
/// starts it in the tray, then ends this one. The new copy waits for this
/// one to end (`--after`) before it claims the single instance.
fn put_in_place(app: &AppHandle, version: &Version, archive: &Path) -> Result<(), String> {
    let dir = install_dir().ok_or("there is no folder to install in")?;
    let unpacked = local("download/unpacked");
    unpack(archive, &unpacked)?;
    replace(&unpacked, &package_files(version), &dir)?;
    std::process::Command::new(dir.join(EXE))
        .args(["--tray", "--after", &std::process::id().to_string()])
        .spawn()
        .map_err(|e| format!("could not start version {version}: {e}"))?;
    app.exit(0);
    Ok(())
}

/// Clears BUSY when a change of version stops before the app ends.
struct Busy;

impl Busy {
    fn take() -> Result<Self, String> {
        BUSY.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .map(|_| Busy)
            .map_err(|_| "Everwall is already changing its version".to_string())
    }
}

impl Drop for Busy {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::SeqCst);
    }
}

fn parse(version: &str) -> Result<Version, String> {
    Version::parse(version.trim_start_matches('v')).map_err(|_| format!("{version} is not a version"))
}

// ------------------------------------------------------------------ looking

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Offer {
    version: String,
    current: String,
    notes: common::Notes,
    /// Whether "Update now" installs it here; if not, it opens the page.
    can_install: bool,
}

/// Asks GitHub for the newest release, and keeps it as the pending offer
/// when it is worth offering. `manual` shows a skipped version too.
async fn look(manual: bool) -> Result<Option<Offer>, String> {
    let found = common::latest(&APP).await;
    let _ = change(|s| s.checked_now());
    let Some(release) = found? else { return Ok(None) };
    let current = common::current();
    let skipped = if manual { None } else { load().skipped() };
    if !common::worth_offering(&release.version, &current, skipped.as_ref()) {
        return Ok(None);
    }
    let offer = Offer {
        version: release.version.to_string(),
        current: current.to_string(),
        notes: release.notes,
        can_install: can_install() && release.package.is_some(),
    };
    *lock(&PENDING) = Some(offer.clone());
    Ok(Some(offer))
}

/// What the tray shows, after the pending offer changed.
fn show_in_tray(app: &AppHandle) {
    let version = lock(&PENDING).as_ref().map(|o| o.version.clone());
    crate::set_update_entry(app, version);
}

/// Forgets the pending offer if it is `version` or older.
fn drop_pending(app: &AppHandle, version: Option<&Version>) {
    {
        let mut pending = lock(&PENDING);
        let older = pending.as_ref().and_then(|o| Version::parse(&o.version).ok()).is_some_and(|v| version.is_none_or(|s| v <= *s));
        if older {
            *pending = None;
        }
    }
    show_in_tray(app);
}

/// Looks a little after Everwall starts and then once a day, while looking
/// is on. A version found shows in the tray menu; an open window asks the
/// person (the `update` event), a closed one does not open for it.
pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(FIRST_LOOK_AFTER);
        let mut first = true;
        loop {
            let state = load();
            if state.check && (first || state.due()) {
                match tauri::async_runtime::block_on(look(false)) {
                    Ok(Some(_)) => {
                        // the daily look asks again about a version put off
                        *lock(&LATER) = None;
                        show_in_tray(&app);
                        let _ = app.emit("update", ());
                    }
                    Ok(None) => {}
                    Err(e) => model::log(&format!("update: could not look for a new version: {e}")),
                }
            }
            first = false;
            std::thread::sleep(Duration::from_secs(60 * 60));
        }
    });
}

/// The tray entry was clicked: the dialog shows even for a version put off.
pub fn asked_from_tray() {
    *lock(&LATER) = None;
}

// ---------------------------------------------------------------- commands

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    current: String,
    can_install: bool,
    check: bool,
    /// What happened to the settings when this version started: "restored"
    /// or "unreadable", or nothing.
    data: Option<&'static str>,
}

/// What General › Updates shows.
#[tauri::command]
pub fn update_status() -> Status {
    Status {
        current: common::current().to_string(),
        can_install: can_install(),
        check: load().check,
        data: match DATA.get() {
            Some(DataCheck::Restored(_)) => Some("restored"),
            Some(DataCheck::Unreadable) => Some("unreadable"),
            _ => None,
        },
    }
}

/// The version to offer, if any. `reason` is "window" (the window opened, or
/// the tray entry was clicked: the version already found, unless it was put
/// off; no new look unless a day has gone by) or "manual" (the person asked:
/// it looks now, even when looking is off, and shows a skipped version again).
#[tauri::command]
pub async fn check_for_update(app: AppHandle, reason: String) -> Result<Option<Offer>, String> {
    let manual = reason == "manual";
    let state = load();
    if !manual && !state.check {
        return Ok(None);
    }
    let pending = lock(&PENDING).clone();
    let offer = if manual {
        look(true).await?
    } else if pending.is_some() {
        pending
    } else if state.due() {
        match look(false).await {
            Ok(found) => found,
            Err(e) => {
                model::log(&format!("update: could not look for a new version: {e}"));
                None
            }
        }
    } else {
        None
    };
    show_in_tray(&app);
    let put_off = lock(&LATER).clone();
    Ok(offer.filter(|o| manual || put_off.as_deref() != Some(o.version.as_str())))
}

/// "Later": the window does not ask again about this version until the next
/// daily look; the tray entry stays.
#[tauri::command]
pub fn later_update(version: String) {
    *lock(&LATER) = Some(version);
}

/// "Skip this version": it is not offered again until a newer one comes out.
#[tauri::command]
pub fn skip_update(app: AppHandle, version: String) -> Result<(), String> {
    let version = parse(&version)?;
    change(|s| s.skip(&version))?;
    drop_pending(&app, Some(&version));
    Ok(())
}

/// The "Look for new versions" setting.
#[tauri::command]
pub fn set_update_check(app: AppHandle, on: bool) -> Result<(), String> {
    change(|s| s.check = on)?;
    if !on {
        drop_pending(&app, None);
    }
    Ok(())
}

/// Downloads a release's package, checked, to `update/download/`.
async fn fetch(version: &Version) -> Result<PathBuf, String> {
    let release = common::of_version(&APP, version).await?;
    let (name, bytes, _) = common::download(&APP, &release).await?;
    common::write_package(&local("download"), &name, &bytes)
}

/// "Update now": downloads the version and checks it, keeps the package of
/// the version installed now and a copy of the settings, puts the new
/// program in place and starts it.
#[tauri::command]
pub async fn install_update(app: AppHandle, version: String) -> Result<(), String> {
    if !can_install() {
        return Err("this copy of Everwall cannot replace itself".into());
    }
    let _busy = Busy::take()?;
    let target = parse(&version)?;
    let current = common::current();
    if target <= current {
        return Err(format!("{target} is not newer than {current}"));
    }
    // What the window passed is only a version: the release is asked again.
    let archive = fetch(&target).await?;

    // The way back. Not having it does not stop the update: going back will
    // then download it from its release.
    let previous = local("previous");
    if common::kept(&APP, &previous, &current).is_none() {
        let kept = match common::of_version(&APP, &current).await {
            Ok(r) => match common::download(&APP, &r).await {
                Ok((n, b, s)) => common::keep_previous(&previous, &n, &b, &s),
                Err(e) => Err(e),
            },
            Err(e) => Err(e),
        };
        if let Err(e) = kept {
            model::log(&format!("update: could not keep the package of {current}: {e}"));
        }
    }
    common::back_up(&model::data_dir(), &local("backups"), NOT_SETTINGS, DATA_VERSION, &target)?;
    change(|s| s.previous = Some(current.to_string()))?;
    model::log(&format!("update: installing {target} over {current}"));
    put_in_place(&app, &target, &archive)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RollbackTarget {
    version: String,
    /// The current version, the one that would be left and skipped.
    current: String,
    can_install: bool,
    /// Whether that version still looks for updates.
    has_updates: bool,
}

/// Where "Go back" leads: the version installed before the last update or,
/// when that is not known, the newest older release with a signed package.
#[tauri::command]
pub async fn rollback_target() -> Result<Option<RollbackTarget>, String> {
    let current = common::current();
    let version = match load().previous().filter(|p| *p < current) {
        Some(p) => p,
        None => match common::newest_before(&APP, &current).await? {
            Some(r) => r.version,
            None => return Ok(None),
        },
    };
    Ok(Some(RollbackTarget {
        has_updates: version >= Version::parse(FIRST_WITH_UPDATES).expect("a version"),
        version: version.to_string(),
        current: current.to_string(),
        can_install: can_install(),
    }))
}

/// Opens GitHub's form for a new issue in the browser, filled in with the
/// report of going back to `to`. The person reads it and sends it. Used by a
/// copy that cannot replace itself; elsewhere `roll_back` opens it.
#[tauri::command]
pub fn report_rollback(to: String, what_failed: String) -> Result<(), String> {
    let to = parse(&to)?;
    open_url(&common::report_url(&APP, &common::current(), &to, &what_failed, &common::os_description()));
    Ok(())
}

/// "Go back": installs the version `to`, from the kept package or from its
/// release, checked the same as an update, after a copy of the settings; the
/// version left is skipped until a newer one comes out. With `report`, the
/// report form opens once the package has been checked, so a step back that
/// fails before that never reaches GitHub.
#[tauri::command]
pub async fn roll_back(app: AppHandle, to: String, report: Option<String>) -> Result<(), String> {
    if !can_install() {
        return Err("this copy of Everwall cannot replace itself".into());
    }
    let _busy = Busy::take()?;
    let target = parse(&to)?;
    let current = common::current();
    if target >= current {
        return Err(format!("{target} is not older than {current}"));
    }
    let archive = match common::kept(&APP, &local("previous"), &target) {
        Some(path) => path,
        None => fetch(&target).await?,
    };
    common::back_up(&model::data_dir(), &local("backups"), NOT_SETTINGS, DATA_VERSION, &target)?;
    change(|s| {
        s.skip(&current);
        s.previous = None;
    })?;
    model::log(&format!("update: going back from {current} to {target}"));
    if let Some(what_failed) = report {
        open_url(&common::report_url(&APP, &current, &target, &what_failed, &common::os_description()));
    }
    put_in_place(&app, &target, &archive)
}

/// Opens the page of one release. The address is built here from a version,
/// so no page in the window can make Everwall open anything else.
#[tauri::command]
pub fn open_release_page(version: String) -> Result<(), String> {
    let version = parse(&version)?;
    open_url(&format!("https://github.com/{}/releases/tag/v{version}", APP.repository));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_built_in_key_is_a_key() {
        let public: [u8; 32] = hex::decode(APP.public_key.trim()).unwrap().try_into().unwrap();
        ed25519_dalek::VerifyingKey::from_bytes(&public).unwrap();
    }

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("everwall-update-{name}-{}-{}", std::process::id(), common::now()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_package_is_unpacked_and_replaces_the_program_keeping_the_old_one_aside() {
        let root = temp("replace");
        let (built, unpacked, installed) = (root.join("built"), root.join("unpacked"), root.join("installed"));
        let version = Version::parse("1.2.1").unwrap();
        let files = package_files(&version);
        // A package laid out like the real one, packed by the system's tar.
        let inner = if cfg!(windows) { built.clone() } else { built.join("Everwall-1.2.1") };
        std::fs::create_dir_all(&inner).unwrap();
        for (_, name) in &files {
            std::fs::write(inner.join(name), format!("new {name}")).unwrap();
        }
        std::fs::write(inner.join("LICENSE"), "license").unwrap();
        let archive = root.join(package(&version));
        let mut pack = std::process::Command::new(tar());
        if cfg!(windows) {
            pack.args(["-a", "-cf"]).arg(&archive).arg("-C").arg(&built).args(["Everwall.exe", "WebView2Loader.dll", "LICENSE"]);
        } else {
            pack.arg("-czf").arg(&archive).arg("-C").arg(&built).arg("Everwall-1.2.1");
        }
        assert!(pack.status().unwrap().success());

        std::fs::create_dir_all(&installed).unwrap();
        for (_, name) in &files {
            std::fs::write(installed.join(name), format!("old {name}")).unwrap();
        }
        unpack(&archive, &unpacked).unwrap();
        replace(&unpacked, &files, &installed).unwrap();
        for (_, name) in &files {
            assert_eq!(std::fs::read_to_string(installed.join(name)).unwrap(), format!("new {name}"));
            assert_eq!(std::fs::read_to_string(installed.join(format!("{name}.old"))).unwrap(), format!("old {name}"));
        }
        assert!(!installed.join("LICENSE").exists(), "only the program is replaced");

        // A package without the program changes nothing.
        let empty = root.join("empty");
        std::fs::create_dir_all(&empty).unwrap();
        assert!(replace(&empty, &files, &installed).is_err());
        assert_eq!(std::fs::read_to_string(installed.join(EXE)).unwrap(), format!("new {EXE}"));
        // Nor does one tar cannot read.
        std::fs::write(root.join("broken"), b"not a package").unwrap();
        assert!(unpack(&root.join("broken"), &root.join("nothing")).is_err());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_failed_replacement_puts_back_what_it_moved() {
        let root = temp("undo");
        let (unpacked, installed) = (root.join("unpacked"), root.join("installed"));
        std::fs::create_dir_all(&unpacked).unwrap();
        std::fs::create_dir_all(&installed).unwrap();
        std::fs::write(unpacked.join("a"), "new a").unwrap();
        std::fs::write(installed.join("a"), "old a").unwrap();
        // A full folder where "b" would be moved aside: moving it fails.
        std::fs::write(unpacked.join("b"), "new b").unwrap();
        std::fs::write(installed.join("b"), "old b").unwrap();
        std::fs::create_dir_all(installed.join("b.old").join("in the way")).unwrap();
        let files = [(PathBuf::from("a"), "a"), (PathBuf::from("b"), "b")];
        assert!(replace(&unpacked, &files, &installed).is_err());
        assert_eq!(std::fs::read_to_string(installed.join("a")).unwrap(), "old a");
        assert_eq!(std::fs::read_to_string(installed.join("b")).unwrap(), "old b");
        assert!(!installed.join("a.old").exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn the_settings_copy_leaves_out_the_log() {
        let root = temp("backup");
        let (data, backups) = (root.join("data"), root.join("backups"));
        std::fs::create_dir_all(data.join("cache")).unwrap();
        for f in ["settings.json", "state.json", "index.json", "everwall.log", "order.txt"] {
            std::fs::write(data.join(f), f).unwrap();
        }
        std::fs::write(data.join("cache").join("0.jpg"), "image").unwrap();
        let copy = common::back_up(&data, &backups, NOT_SETTINGS, DATA_VERSION, &Version::parse("1.2.1").unwrap()).unwrap();
        let mut names: Vec<String> =
            std::fs::read_dir(&copy).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        names.sort();
        assert_eq!(names, ["data-version", "index.json", "settings.json", "state.json"]);
        let _ = std::fs::remove_dir_all(&root);
    }
}
