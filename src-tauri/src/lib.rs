use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;
use tauri::State;
use uuid::Uuid;

// ─── Data structures ───

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub proxy: Option<String>,
    pub notes: String,
    pub created_at: String,
    pub warm_status: Option<WarmStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarmStatus {
    pub last_warmed: Option<String>,
    pub pages_visited: u32,
    pub intensity: String,
    pub elapsed_seconds: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiStatus {
    pub running: bool,
    pub port: u16,
    pub pid: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub port: u16,
    pub chrome_path: String,
    pub auto_start: bool,
    pub profiles_dir: String,
}

struct AppState {
    profiles: Mutex<HashMap<String, Profile>>,
    api_pid: Mutex<Option<u32>>,
    api_port: Mutex<u16>,
    warm_pids: Mutex<HashMap<String, u32>>,
    settings: Mutex<AppSettings>,
}

// ─── Path helpers ───

fn profiles_dir() -> PathBuf {
    dirs::home_dir().unwrap().join(".stealth-profiles")
}

fn profiles_file() -> PathBuf {
    profiles_dir().join("profiles.json")
}

fn settings_file() -> PathBuf {
    dirs::home_dir().unwrap().join(".stealth-profiles").join("settings.json")
}

fn detect_chrome() -> String {
    let paths = vec![
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
    ];
    for p in paths {
        if std::path::Path::new(p).exists() {
            return p.to_string();
        }
    }
    "google-chrome".to_string()
}

fn chrono_now() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs();
    format!("{}", secs)
}

// ─── Load / Save ───

fn load_profiles() -> HashMap<String, Profile> {
    let file = profiles_file();
    if file.exists() {
        let data = fs::read_to_string(file).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or_default()
    } else {
        HashMap::new()
    }
}

fn save_profiles(profiles: &HashMap<String, Profile>) {
    let dir = profiles_dir();
    fs::create_dir_all(&dir).ok();
    let data = serde_json::to_string_pretty(profiles).unwrap();
    fs::write(profiles_file(), data).ok();
}

fn load_settings() -> AppSettings {
    let file = settings_file();
    if file.exists() {
        let data = fs::read_to_string(file).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or(default_settings())
    } else {
        default_settings()
    }
}

fn save_settings_to_disk(settings: &AppSettings) {
    let dir = profiles_dir();
    fs::create_dir_all(&dir).ok();
    let data = serde_json::to_string_pretty(settings).unwrap();
    fs::write(settings_file(), data).ok();
}

fn default_settings() -> AppSettings {
    AppSettings {
        port: 3721,
        chrome_path: detect_chrome(),
        auto_start: false,
        profiles_dir: profiles_dir().to_str().unwrap_or("~/.stealth-profiles").to_string(),
    }
}

fn find_api_script() -> PathBuf {
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()));

    if let Some(dir) = &exe_dir {
        // macOS .app bundle: Contents/Resources
        let resources = dir.parent().map(|p| p.join("Resources"));
        if let Some(res) = resources {
            let api = res.join("api.js");
            if api.exists() {
                return api;
            }
        }
        // dev mode: target/debug/resources/api.js
        let api = dir.join("resources").join("api.js");
        if api.exists() {
            return api;
        }
        // dev mode: next to binary
        let api = dir.join("api.js");
        if api.exists() {
            return api;
        }
    }

    // Fallback: src-tauri/resources/api.js relative to manifest dir
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let api = manifest.join("resources").join("api.js");
    if api.exists() {
        return api;
    }

    // Last resort
    dirs::home_dir()
        .unwrap()
        .join(".openclaw/workspace/browser-stealth/api.js")
}

// ─── API Server Commands ───

#[tauri::command]
fn start_api_server(state: State<AppState>) -> Result<ApiStatus, String> {
    let mut pid_lock = state.api_pid.lock().unwrap();
    if pid_lock.is_some() {
        let port = *state.api_port.lock().unwrap();
        return Ok(ApiStatus {
            running: true,
            port,
            pid: *pid_lock,
        });
    }

    let port = *state.api_port.lock().unwrap();
    let api_script = find_api_script();

    if !api_script.exists() {
        return Err(format!("api.js not found at: {}", api_script.display()));
    }

    let child = Command::new("node")
        .arg(api_script.to_str().unwrap())
        .env("PORT", port.to_string())
        .spawn()
        .map_err(|e| format!("Failed to start API server: {}", e))?;

    let pid = child.id();
    std::mem::forget(child);
    *pid_lock = Some(pid);

    Ok(ApiStatus {
        running: true,
        port,
        pid: Some(pid),
    })
}

#[tauri::command]
fn stop_api_server(state: State<AppState>) -> Result<ApiStatus, String> {
    let mut pid_lock = state.api_pid.lock().unwrap();
    if let Some(pid) = *pid_lock {
        #[cfg(unix)]
        unsafe {
            libc::kill(pid as i32, libc::SIGTERM);
        }
        *pid_lock = None;
    }
    let port = *state.api_port.lock().unwrap();
    Ok(ApiStatus {
        running: false,
        port,
        pid: None,
    })
}

#[tauri::command]
fn get_api_status(state: State<AppState>) -> ApiStatus {
    let pid_lock = state.api_pid.lock().unwrap();
    let port = *state.api_port.lock().unwrap();

    // Check if process is still alive
    if let Some(pid) = *pid_lock {
        #[cfg(unix)]
        {
            let alive = unsafe { libc::kill(pid as i32, 0) } == 0;
            if !alive {
                drop(pid_lock);
                let mut pid_mut = state.api_pid.lock().unwrap();
                *pid_mut = None;
                return ApiStatus {
                    running: false,
                    port,
                    pid: None,
                };
            }
        }
        return ApiStatus {
            running: true,
            port,
            pid: Some(pid),
        };
    }

    ApiStatus {
        running: false,
        port,
        pid: None,
    }
}

// ─── Profile Commands ───

#[tauri::command]
fn get_profiles(state: State<AppState>) -> Vec<Profile> {
    let profiles = state.profiles.lock().unwrap();
    let mut list: Vec<Profile> = profiles.values().cloned().collect();
    list.sort_by(|a, b| a.created_at.cmp(&b.created_at));

    // Enrich with warm status from disk
    for p in &mut list {
        let warm_file = profiles_dir().join(&p.id).join("warm-status.json");
        if warm_file.exists() {
            if let Ok(data) = fs::read_to_string(&warm_file) {
                p.warm_status = serde_json::from_str(&data).ok();
            }
        }
    }
    list
}

#[tauri::command]
fn create_profile(
    name: String,
    proxy: Option<String>,
    notes: String,
    state: State<AppState>,
) -> Result<Profile, String> {
    let id = Uuid::new_v4().to_string()[..8].to_string();
    let profile_dir = profiles_dir().join(&id);
    fs::create_dir_all(&profile_dir).map_err(|e| e.to_string())?;

    let profile = Profile {
        id: id.clone(),
        name,
        proxy,
        notes,
        created_at: chrono_now(),
        warm_status: None,
    };

    let mut profiles = state.profiles.lock().unwrap();
    profiles.insert(id, profile.clone());
    save_profiles(&profiles);
    Ok(profile)
}

#[tauri::command]
fn delete_profile(id: String, state: State<AppState>) -> Result<(), String> {
    let mut profiles = state.profiles.lock().unwrap();
    profiles.remove(&id).ok_or("Profile not found")?;
    save_profiles(&profiles);
    let profile_dir = profiles_dir().join(&id);
    fs::remove_dir_all(profile_dir).ok();
    Ok(())
}

// ─── Warm Commands ───

#[tauri::command]
fn warm_profile(id: String, intensity: String, state: State<AppState>) -> Result<(), String> {
    // Check profile exists
    {
        let profiles = state.profiles.lock().unwrap();
        if !profiles.contains_key(&id) {
            return Err("Profile not found".to_string());
        }
    }

    // Check not already warming
    {
        let warm_pids = state.warm_pids.lock().unwrap();
        if warm_pids.contains_key(&id) {
            return Err("Profile is already being warmed".to_string());
        }
    }

    let warmer_script = find_api_script()
        .parent()
        .unwrap()
        .join("warmer.js")
        .to_path_buf();

    if !warmer_script.exists() {
        return Err(format!(
            "warmer.js not found at: {}",
            warmer_script.display()
        ));
    }

    let settings = state.settings.lock().unwrap().clone();

    let child = Command::new("node")
        .arg(warmer_script.to_str().unwrap())
        .arg(&id)
        .arg(&intensity)
        .env("CHROME_PATH", &settings.chrome_path)
        .spawn()
        .map_err(|e| format!("Failed to start warmer: {}", e))?;

    let pid = child.id();
    std::mem::forget(child);

    let mut warm_pids = state.warm_pids.lock().unwrap();
    warm_pids.insert(id, pid);

    Ok(())
}

#[tauri::command]
fn get_warm_status(id: String, state: State<AppState>) -> Result<serde_json::Value, String> {
    let warm_file = profiles_dir().join(&id).join("warm-status.json");

    let mut warming = false;
    {
        let mut warm_pids = state.warm_pids.lock().unwrap();
        if let Some(&pid) = warm_pids.get(&id) {
            #[cfg(unix)]
            {
                let alive = unsafe { libc::kill(pid as i32, 0) } == 0;
                if alive {
                    warming = true;
                } else {
                    warm_pids.remove(&id);
                }
            }
            #[cfg(not(unix))]
            {
                warm_pids.remove(&id);
            }
        }
    }

    let status = if warm_file.exists() {
        let data = fs::read_to_string(&warm_file).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or(serde_json::json!({}))
    } else {
        serde_json::json!({})
    };

    Ok(serde_json::json!({
        "warming": warming,
        "status": status,
    }))
}

// ─── Setup / Dependency Check Commands ───

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyStatus {
    pub node: bool,
    pub node_version: String,
    pub chrome: bool,
    pub chrome_path: String,
    pub npm_packages: bool,
    pub all_ok: bool,
}

#[tauri::command]
fn check_dependencies(app: tauri::AppHandle) -> DependencyStatus {
    // Check Node.js
    let (node, node_version) = match Command::new("node").arg("--version").output() {
        Ok(out) => {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            (out.status.success(), ver)
        }
        Err(_) => (false, "not found".to_string()),
    };

    // Check Chrome
    let chrome_path = detect_chrome();
    let chrome = std::path::Path::new(&chrome_path).exists()
        || Command::new(&chrome_path).arg("--version").output().is_ok();

    // Check npm packages in resources dir
    let npm_packages = {
        // Check in resources dir (bundled app) or workspace fallback
        let exe_dir = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|d| d.to_path_buf()));
        let mut found = false;
        if let Some(dir) = exe_dir {
            // macOS bundle: Contents/Resources
            let res = dir.parent().map(|p| p.join("Resources").join("resources"));
            if let Some(r) = res {
                found = r.join("node_modules").join("playwright").exists()
                    || r.join("node_modules").join("turndown").exists();
            }
            if !found {
                // dev mode: resources/ next to binary
                let dev_res = dir.join("resources");
                found = dev_res.join("node_modules").join("playwright").exists()
                    || dev_res.join("node_modules").join("turndown").exists();
            }
        }
        // Also check workspace fallback
        if !found {
            let ws = dirs::home_dir()
                .unwrap()
                .join(".openclaw/workspace/browser-stealth/node_modules");
            found = ws.join("playwright").exists();
        }
        found
    };

    let all_ok = node && chrome && npm_packages;

    DependencyStatus {
        node,
        node_version,
        chrome,
        chrome_path,
        npm_packages,
        all_ok,
    }
}

#[tauri::command]
fn install_npm_packages(app: tauri::AppHandle) -> Result<String, String> {
    // Find resources dir
    let resources_dir = {
        let exe_dir = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|d| d.to_path_buf()))
            .ok_or("Cannot find exe dir")?;

        // macOS bundle
        let bundle_res = exe_dir
            .parent()
            .map(|p| p.join("Resources").join("resources"));
        if let Some(r) = bundle_res {
            if r.join("package.json").exists() {
                r
            } else {
                exe_dir.join("resources")
            }
        } else {
            exe_dir.join("resources")
        }
    };

    if !resources_dir.join("package.json").exists() {
        return Err(format!(
            "package.json not found in: {}",
            resources_dir.display()
        ));
    }

    let output = Command::new("npm")
        .args(["install", "--prefix", resources_dir.to_str().unwrap()])
        .current_dir(&resources_dir)
        .output()
        .map_err(|e| format!("npm install failed: {}", e))?;

    if output.status.success() {
        Ok("npm packages installed successfully".to_string())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

// ─── Settings Commands ───

#[tauri::command]
fn get_settings(state: State<AppState>) -> AppSettings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
fn save_settings(
    port: u16,
    chrome_path: String,
    auto_start: bool,
    profiles_dir_path: String,
    state: State<AppState>,
) -> Result<AppSettings, String> {
    let new_settings = AppSettings {
        port,
        chrome_path,
        auto_start,
        profiles_dir: profiles_dir_path,
    };
    let mut settings = state.settings.lock().unwrap();
    *settings = new_settings.clone();
    save_settings_to_disk(&new_settings);

    let mut api_port = state.api_port.lock().unwrap();
    *api_port = port;

    Ok(new_settings)
}

// ─── Background Service (launchd on macOS) ───

fn launchd_plist_path() -> PathBuf {
    dirs::home_dir()
        .unwrap()
        .join("Library/LaunchAgents/com.stealth-browser.api.plist")
}

fn find_node_path() -> String {
    // Try common locations
    for path in &["/usr/local/bin/node", "/opt/homebrew/bin/node", "/usr/bin/node"] {
        if std::path::Path::new(path).exists() {
            return path.to_string();
        }
    }
    // Fallback: which node
    if let Ok(out) = Command::new("which").arg("node").output() {
        let p = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if !p.is_empty() { return p; }
    }
    "node".to_string()
}

#[tauri::command]
fn install_background_service(state: State<AppState>) -> Result<String, String> {
    let api_script = find_api_script();
    if !api_script.exists() {
        return Err(format!("api.js not found at: {}", api_script.display()));
    }

    let port = *state.api_port.lock().unwrap();
    let node_path = find_node_path();
    let log_dir = dirs::home_dir().unwrap().join(".stealth-browser/logs");
    fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;

    let plist = format!(r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.stealth-browser.api</string>
    <key>ProgramArguments</key>
    <array>
        <string>{node_path}</string>
        <string>{api_script}</string>
    </array>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PORT</key>
        <string>{port}</string>
    </dict>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>{log_dir}/api.log</string>
    <key>StandardErrorPath</key>
    <string>{log_dir}/api-error.log</string>
    <key>WorkingDirectory</key>
    <string>{work_dir}</string>
</dict>
</plist>"#,
        node_path = node_path,
        api_script = api_script.display(),
        port = port,
        log_dir = log_dir.display(),
        work_dir = api_script.parent().unwrap().display(),
    );

    let plist_path = launchd_plist_path();
    fs::create_dir_all(plist_path.parent().unwrap()).map_err(|e| e.to_string())?;
    fs::write(&plist_path, plist).map_err(|e| format!("Failed to write plist: {}", e))?;

    // Load the service
    let out = Command::new("launchctl")
        .args(["load", "-w", plist_path.to_str().unwrap()])
        .output()
        .map_err(|e| format!("launchctl load failed: {}", e))?;

    if out.status.success() {
        Ok("Background service installed and started. Will auto-start on login.".to_string())
    } else {
        let err = String::from_utf8_lossy(&out.stderr).to_string();
        // If already loaded, unload then reload
        let _ = Command::new("launchctl")
            .args(["unload", plist_path.to_str().unwrap()])
            .output();
        let out2 = Command::new("launchctl")
            .args(["load", "-w", plist_path.to_str().unwrap()])
            .output()
            .map_err(|e| e.to_string())?;
        if out2.status.success() {
            Ok("Background service reinstalled and started.".to_string())
        } else {
            Err(format!("launchctl error: {}", err))
        }
    }
}

#[tauri::command]
fn uninstall_background_service() -> Result<String, String> {
    let plist_path = launchd_plist_path();
    if !plist_path.exists() {
        return Ok("Service not installed.".to_string());
    }

    let _ = Command::new("launchctl")
        .args(["unload", "-w", plist_path.to_str().unwrap()])
        .output();

    fs::remove_file(&plist_path).map_err(|e| format!("Failed to remove plist: {}", e))?;
    Ok("Background service removed. Will no longer auto-start.".to_string())
}

#[tauri::command]
fn check_background_service() -> serde_json::Value {
    let plist_path = launchd_plist_path();
    let installed = plist_path.exists();

    // Check if running via launchctl list
    let running = if installed {
        Command::new("launchctl")
            .args(["list", "com.stealth-browser.api"])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    } else {
        false
    };

    // Get log path
    let log_path = dirs::home_dir()
        .unwrap()
        .join(".stealth-browser/logs/api.log");
    let log_exists = log_path.exists();

    serde_json::json!({
        "installed": installed,
        "running": running,
        "plist_path": plist_path.to_str(),
        "log_path": log_path.to_str(),
        "log_exists": log_exists,
    })
}

// ─── Skill Commands ───

#[tauri::command]
fn install_skill_to_openclaw() -> Result<String, String> {
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .ok_or("Cannot find exe dir")?;

    let skill_paths = vec![
        // macOS bundle: Contents/Resources/resources/
        exe_dir
            .parent()
            .map(|p| p.join("Resources").join("resources").join("stealth-browser.skill")),
        // dev mode
        Some(exe_dir.join("resources").join("stealth-browser.skill")),
        // workspace fallback
        Some(
            dirs::home_dir()
                .unwrap()
                .join(".openclaw/workspace/stealth-browser/skill/stealth-browser.skill"),
        ),
        Some(
            PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("resources")
                .join("stealth-browser.skill"),
        ),
    ];

    let skill_src = skill_paths
        .into_iter()
        .filter_map(|p| p)
        .find(|p| p.exists())
        .ok_or("stealth-browser.skill not found. Make sure app is properly installed.")?;

    let openclaw_skills = dirs::home_dir()
        .ok_or("Cannot find home dir")?
        .join(".openclaw")
        .join("skills");

    fs::create_dir_all(&openclaw_skills).map_err(|e| e.to_string())?;

    let skill_dest = openclaw_skills.join("stealth-browser.skill");
    fs::copy(&skill_src, &skill_dest).map_err(|e| format!("Failed to copy skill: {}", e))?;

    Ok(format!("Skill installed to: {}", skill_dest.display()))
}

#[tauri::command]
fn check_skill_installed() -> bool {
    dirs::home_dir()
        .map(|h| {
            h.join(".openclaw")
                .join("skills")
                .join("stealth-browser.skill")
                .exists()
        })
        .unwrap_or(false)
}

// ─── App Entry ───

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let profiles = load_profiles();
    let settings = load_settings();
    let port = settings.port;

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            profiles: Mutex::new(profiles),
            api_pid: Mutex::new(None),
            api_port: Mutex::new(port),
            warm_pids: Mutex::new(HashMap::new()),
            settings: Mutex::new(settings),
        })
        .invoke_handler(tauri::generate_handler![
            start_api_server,
            stop_api_server,
            get_api_status,
            get_profiles,
            create_profile,
            delete_profile,
            warm_profile,
            get_warm_status,
            get_settings,
            save_settings,
            check_dependencies,
            install_npm_packages,
            get_app_version,
            install_skill_to_openclaw,
            check_skill_installed,
            install_background_service,
            uninstall_background_service,
            check_background_service,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
