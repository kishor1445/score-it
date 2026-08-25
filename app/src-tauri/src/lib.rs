use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::Read;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

// --- WINDOWS-SPECIFIC IMPORTS ---
#[cfg(target_os = "windows")]
use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM, CloseHandle};
#[cfg(target_os = "windows")]
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, SetWindowsHookExW, UnhookWindowsHookEx, HC_ACTION, KBDLLHOOKSTRUCT,
    WH_KEYBOARD_LL, GetMessageW, TranslateMessage, DispatchMessageW, PostThreadMessageW,
    WM_QUIT, MSG, FindWindowW, ShowWindow, SW_HIDE, SW_SHOW,
};
#[cfg(target_os = "windows")]
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    VK_ESCAPE, VK_F4, VK_LWIN, VK_RWIN, VK_TAB,
};
#[cfg(target_os = "windows")]
use windows_sys::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
#[cfg(target_os = "windows")]
use windows_sys::Win32::System::Threading::{GetCurrentThreadId, OpenProcess};

// --- GLOBAL STATE ---

/// Whether lockdown is currently active (used by the hook callback)
static LOCKDOWN_ACTIVE: AtomicBool = AtomicBool::new(false);

/// Ctrl key tracking for the hook callback
#[cfg(target_os = "windows")]
static CTRL_PRESSED: Mutex<bool> = Mutex::new(false);

/// Thread ID of the dedicated hook thread (used to send WM_QUIT to stop it)
#[cfg(target_os = "windows")]
static HOOK_THREAD_ID: Mutex<Option<u32>> = Mutex::new(None);

/// Whether the taskbar was hidden by us (so we know to restore it)
#[cfg(target_os = "windows")]
static TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(false);

/// Whether we set the NoWinKeys registry policy (so we know to clean it up)
#[cfg(target_os = "windows")]
static REGISTRY_POLICY_SET: AtomicBool = AtomicBool::new(false);

/// PIDs of shell overlay processes we've suspended (to resume on cleanup)
#[cfg(target_os = "windows")]
static SUSPENDED_PIDS: Mutex<Vec<u32>> = Mutex::new(Vec::new());

static APP_HANDLE: Mutex<Option<tauri::AppHandle>> = Mutex::new(None);

// ============================================================================
// LAYER 1: LOW-LEVEL KEYBOARD HOOK (Dedicated Thread with Message Pump)
// ============================================================================

#[cfg(target_os = "windows")]
unsafe extern "system" fn keyboard_hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 && LOCKDOWN_ACTIVE.load(Ordering::Relaxed) {
        let kbd_struct = *(lparam as *const KBDLLHOOKSTRUCT);
        let key = kbd_struct.vkCode as u16;

        let is_alt_pressed = (kbd_struct.flags & 0x20) != 0; // LLKHF_ALTDOWN

        let is_keydown = wparam == windows_sys::Win32::UI::WindowsAndMessaging::WM_KEYDOWN as usize
            || wparam == windows_sys::Win32::UI::WindowsAndMessaging::WM_SYSKEYDOWN as usize;

        // Track Ctrl state
        if key == 17 || key == 162 || key == 163 {
            if let Ok(mut ctrl) = CTRL_PRESSED.lock() {
                *ctrl = is_keydown;
            }
        }

        let is_ctrl_pressed = CTRL_PRESSED.lock().map(|c| *c).unwrap_or(false);

        let mut block = false;

        // Block Windows keys (LWin, RWin)
        if key == VK_LWIN as u16 || key == VK_RWIN as u16 {
            block = true;
        }

        // Block Alt+Tab
        if key == VK_TAB as u16 && is_alt_pressed {
            block = true;
        }

        // Block Alt+F4
        if key == VK_F4 as u16 && is_alt_pressed {
            block = true;
        }

        // Block Alt+Escape and Ctrl+Escape (Start menu shortcut)
        if key == VK_ESCAPE as u16 && (is_alt_pressed || is_ctrl_pressed) {
            block = true;
        }

        // Block Ctrl+Shift+Esc (Task Manager)
        if key == VK_ESCAPE as u16 && is_ctrl_pressed {
            block = true;
        }

        // Block Win+D, Win+E, Win+R, Win+S, Win+Q (common Win combos)
        // These are triggered as the Win key itself, which is already blocked above.

        if block {
            // Emit event to frontend for logging
            if let Ok(guard) = APP_HANDLE.lock() {
                if let Some(app) = &*guard {
                    use tauri::Emitter;
                    let _ = app.emit("key-intercepted", serde_json::json!({
                        "key": key,
                        "blocked": true
                    }));
                }
            }
            // Return 1 to consume the key - do NOT call CallNextHookEx
            return 1;
        }
    }
    CallNextHookEx(0, code, wparam, lparam)
}

/// Spawns a dedicated thread that installs the keyboard hook and runs its own
/// message pump. This is critical: the hook MUST have an active message loop
/// or Windows will silently timeout and stop calling it.
#[cfg(target_os = "windows")]
fn start_hook_thread() -> bool {
    // Check if already running
    if let Ok(guard) = HOOK_THREAD_ID.lock() {
        if guard.is_some() {
            println!("[LOCKDOWN] Hook thread already running.");
            return true;
        }
    }

    let (tx, rx) = std::sync::mpsc::channel::<bool>();

    std::thread::spawn(move || {
        unsafe {
            let thread_id = GetCurrentThreadId();

            // Store the thread ID so we can send WM_QUIT later
            if let Ok(mut guard) = HOOK_THREAD_ID.lock() {
                *guard = Some(thread_id);
            }

            let hinstance = GetModuleHandleW(std::ptr::null());
            let hook = SetWindowsHookExW(
                WH_KEYBOARD_LL,
                Some(keyboard_hook_proc),
                hinstance,
                0,
            );

            if hook == 0 {
                println!("[LOCKDOWN] ERROR: SetWindowsHookExW failed! Error: {}", std::io::Error::last_os_error());
                let _ = tx.send(false);
                if let Ok(mut guard) = HOOK_THREAD_ID.lock() {
                    *guard = None;
                }
                return;
            }

            println!("[LOCKDOWN] Keyboard hook installed on dedicated thread (tid: {})", thread_id);
            let _ = tx.send(true);

            // RUN THE MESSAGE PUMP - this keeps the hook alive!
            // Without this loop, Windows will timeout the hook after ~300ms
            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, 0, 0, 0) > 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }

            // Cleanup when WM_QUIT is received
            UnhookWindowsHookEx(hook);
            println!("[LOCKDOWN] Hook thread exiting, hook uninstalled.");

            if let Ok(mut guard) = HOOK_THREAD_ID.lock() {
                *guard = None;
            }
        }
    });

    rx.recv().unwrap_or(false)
}

/// Stops the hook thread by posting WM_QUIT to its message loop
#[cfg(target_os = "windows")]
fn stop_hook_thread() {
    if let Ok(mut guard) = HOOK_THREAD_ID.lock() {
        if let Some(tid) = *guard {
            unsafe {
                PostThreadMessageW(tid, WM_QUIT, 0, 0);
            }
            println!("[LOCKDOWN] Sent WM_QUIT to hook thread (tid: {})", tid);
            *guard = None;
        }
    }
}

// ============================================================================
// LAYER 2: HIDE THE WINDOWS TASKBAR
// ============================================================================
// Even if a key event somehow leaks through, hiding the taskbar means the
// Start Menu / Windows Search has no UI to render into.

#[cfg(target_os = "windows")]
fn hide_taskbar() {
    unsafe {
        // Main taskbar
        let class_name: Vec<u16> = "Shell_TrayWnd\0".encode_utf16().collect();
        let hwnd = FindWindowW(class_name.as_ptr(), std::ptr::null());
        if hwnd != 0 {
            ShowWindow(hwnd, SW_HIDE);
            println!("[LOCKDOWN] Taskbar (Shell_TrayWnd) hidden.");
        }

        // Secondary taskbar (multi-monitor)
        let class_name2: Vec<u16> = "Shell_SecondaryTrayWnd\0".encode_utf16().collect();
        let hwnd2 = FindWindowW(class_name2.as_ptr(), std::ptr::null());
        if hwnd2 != 0 {
            ShowWindow(hwnd2, SW_HIDE);
            println!("[LOCKDOWN] Secondary taskbar hidden.");
        }

        // Also hide the Start button overlay (Windows 10/11)
        let start_class: Vec<u16> = "Button\0".encode_utf16().collect();
        let start_text: Vec<u16> = "Start\0".encode_utf16().collect();
        let hwnd_start = FindWindowW(start_class.as_ptr(), start_text.as_ptr());
        if hwnd_start != 0 {
            ShowWindow(hwnd_start, SW_HIDE);
            println!("[LOCKDOWN] Start button hidden.");
        }

        TASKBAR_HIDDEN.store(true, Ordering::Relaxed);
    }
}

#[cfg(target_os = "windows")]
fn show_taskbar() {
    if !TASKBAR_HIDDEN.load(Ordering::Relaxed) {
        return;
    }
    unsafe {
        let class_name: Vec<u16> = "Shell_TrayWnd\0".encode_utf16().collect();
        let hwnd = FindWindowW(class_name.as_ptr(), std::ptr::null());
        if hwnd != 0 {
            ShowWindow(hwnd, SW_SHOW);
            println!("[LOCKDOWN] Taskbar restored.");
        }

        let class_name2: Vec<u16> = "Shell_SecondaryTrayWnd\0".encode_utf16().collect();
        let hwnd2 = FindWindowW(class_name2.as_ptr(), std::ptr::null());
        if hwnd2 != 0 {
            ShowWindow(hwnd2, SW_SHOW);
        }

        let start_class: Vec<u16> = "Button\0".encode_utf16().collect();
        let start_text: Vec<u16> = "Start\0".encode_utf16().collect();
        let hwnd_start = FindWindowW(start_class.as_ptr(), start_text.as_ptr());
        if hwnd_start != 0 {
            ShowWindow(hwnd_start, SW_SHOW);
        }

        TASKBAR_HIDDEN.store(false, Ordering::Relaxed);
    }
}

// ============================================================================
// LAYER 3: REGISTRY POLICY - NoWinKeys
// ============================================================================
// Sets HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer\NoWinKeys=1
// This is a Windows policy that disables Win key shortcuts at the OS level.
// Takes effect immediately for new processes/shell actions.

#[cfg(target_os = "windows")]
fn set_nowinkeys_policy(enable: bool) {
    use windows_sys::Win32::System::Registry::{
        RegOpenKeyExW, RegCreateKeyW, RegSetValueExW, RegDeleteValueW, RegCloseKey,
        HKEY_CURRENT_USER, KEY_WRITE, REG_DWORD,
    };

    unsafe {
        let subkey: Vec<u16> = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer\0"
            .encode_utf16().collect();
        let value_name: Vec<u16> = "NoWinKeys\0".encode_utf16().collect();

        let mut hkey = 0isize;

        // Try to open existing key first, then create if needed
        let result = RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_WRITE,
            &mut hkey,
        );

        if result != 0 {
            // Key doesn't exist, create it
            let create_result = RegCreateKeyW(
                HKEY_CURRENT_USER,
                subkey.as_ptr(),
                &mut hkey,
            );
            if create_result != 0 {
                println!("[LOCKDOWN] Failed to create registry key. Error code: {}", create_result);
                return;
            }
            // Need to re-open with write access
            RegCloseKey(hkey);
            let reopen = RegOpenKeyExW(
                HKEY_CURRENT_USER,
                subkey.as_ptr(),
                0,
                KEY_WRITE,
                &mut hkey,
            );
            if reopen != 0 {
                println!("[LOCKDOWN] Failed to reopen registry key with write access. Error: {}", reopen);
                return;
            }
        }

        if enable {
            let data: u32 = 1;
            let res = RegSetValueExW(
                hkey,
                value_name.as_ptr(),
                0,
                REG_DWORD,
                &data as *const u32 as *const u8,
                4,
            );
            if res == 0 {
                println!("[LOCKDOWN] NoWinKeys registry policy SET (value=1).");
                REGISTRY_POLICY_SET.store(true, Ordering::Relaxed);
            } else {
                println!("[LOCKDOWN] Failed to set NoWinKeys. Error: {}", res);
            }
        } else {
            let res = RegDeleteValueW(hkey, value_name.as_ptr());
            if res == 0 {
                println!("[LOCKDOWN] NoWinKeys registry policy REMOVED.");
            } else {
                println!("[LOCKDOWN] NoWinKeys removal returned: {} (may not exist)", res);
            }
            REGISTRY_POLICY_SET.store(false, Ordering::Relaxed);
        }

        RegCloseKey(hkey);
    }
}

// ============================================================================
// LAYER 4: SUSPEND WINDOWS 11 SHELL OVERLAY PROCESSES (NtSuspendProcess)
// ============================================================================
// On Windows 11, the Start Menu and Search are handled by separate processes:
//   - SearchHost.exe (Windows 11 Search panel with Bing integration)
//   - StartMenuExperienceHost.exe (Windows 11 Start Menu)
//   - SearchApp.exe (older Windows 11 builds)
//   - SearchUI.exe (Windows 10 Search)
// These processes run independently from explorer.exe/taskbar. Even if we
// hide the taskbar and block the Win key via hooks, these processes receive
// shell notifications at a lower level and will still pop up.
//
// CRITICAL INSIGHT: If we KILL these processes, Windows Shell detects they
// died and immediately RELAUNCHES them when the Win key is pressed, causing
// a visible flash. Instead, we SUSPEND them using NtSuspendProcess:
//   - The process still "exists" in the OS → shell won't relaunch it
//   - The process can't execute code or render UI → zero flash
//   - We resume them cleanly when the exam ends

/// Windows 11/10 shell overlay processes to suspend during lockdown
const SHELL_OVERLAY_TARGETS: &[&str] = &[
    "searchhost.exe",
    "startmenuexperiencehost.exe",
    "searchapp.exe",
    "searchui.exe",
];

/// Function pointer type for NtSuspendProcess / NtResumeProcess
#[cfg(target_os = "windows")]
type NtProcessFn = unsafe extern "system" fn(isize) -> i32;

/// Dynamically load NtSuspendProcess or NtResumeProcess from ntdll.dll
#[cfg(target_os = "windows")]
fn load_nt_process_fn(fn_name: &[u8]) -> Option<NtProcessFn> {
    unsafe {
        let ntdll_name: Vec<u16> = "ntdll.dll\0".encode_utf16().collect();
        let module = GetModuleHandleW(ntdll_name.as_ptr());
        if module == 0 {
            println!("[LOCKDOWN] Failed to get ntdll.dll handle");
            return None;
        }
        let proc = GetProcAddress(module, fn_name.as_ptr());
        proc.map(|f| std::mem::transmute::<_, NtProcessFn>(f))
    }
}

/// Suspend all running shell overlay processes. Returns names of processes suspended.
/// Skips PIDs already in our SUSPENDED_PIDS list to avoid double-suspension.
#[cfg(target_os = "windows")]
fn suspend_shell_overlays() -> Vec<String> {
    let nt_suspend = match load_nt_process_fn(b"NtSuspendProcess\0") {
        Some(f) => f,
        None => {
            println!("[LOCKDOWN] NtSuspendProcess unavailable, falling back to taskkill");
            return kill_shell_overlays_fallback();
        }
    };

    let mut sys = sysinfo::System::new_all();
    sys.refresh_all();

    let mut suspended_names = Vec::new();
    let mut pids_guard = SUSPENDED_PIDS.lock().unwrap();

    for (pid, process) in sys.processes() {
        let name = process.name().to_lowercase();
        let pid_u32 = pid.as_u32();

        // Skip if already suspended by us
        if pids_guard.contains(&pid_u32) { continue; }

        let matched_target = SHELL_OVERLAY_TARGETS.iter().find(|t| name == **t);

        if let Some(target) = matched_target {
            unsafe {
                // PROCESS_SUSPEND_RESUME = 0x0800
                let handle = OpenProcess(0x0800, 0, pid_u32);
                if handle != 0 {
                    let status = nt_suspend(handle);
                    if status >= 0 { // NTSTATUS >= 0 means success
                        pids_guard.push(pid_u32);
                        suspended_names.push(target.to_string());
                        println!("[LOCKDOWN] Suspended {} (PID: {})", target, pid_u32);
                    } else {
                        println!("[LOCKDOWN] NtSuspendProcess failed for {} (PID: {}, status: 0x{:X})", target, pid_u32, status);
                    }
                    CloseHandle(handle);
                }
            }
        }
    }

    suspended_names
}

/// Resume all previously suspended shell overlay processes
#[cfg(target_os = "windows")]
fn resume_shell_overlays() {
    let nt_resume = match load_nt_process_fn(b"NtResumeProcess\0") {
        Some(f) => f,
        None => {
            println!("[LOCKDOWN] NtResumeProcess unavailable, processes will restart on their own");
            return;
        }
    };

    let pids: Vec<u32> = SUSPENDED_PIDS.lock().unwrap().drain(..).collect();
    for pid in &pids {
        unsafe {
            let handle = OpenProcess(0x0800, 0, *pid);
            if handle != 0 {
                let status = nt_resume(handle);
                if status >= 0 {
                    println!("[LOCKDOWN] Resumed process (PID: {})", pid);
                }
                CloseHandle(handle);
            }
        }
    }
    println!("[LOCKDOWN] Resumed {} shell overlay processes", pids.len());
}

/// Fallback: kill processes if NtSuspendProcess is unavailable
#[cfg(target_os = "windows")]
fn kill_shell_overlays_fallback() -> Vec<String> {
    let mut killed = Vec::new();
    for target in SHELL_OVERLAY_TARGETS {
        let result = std::process::Command::new("taskkill")
            .args(["/F", "/IM", target])
            .creation_flags(0x08000000) // CREATE_NO_WINDOW
            .output();
        if let Ok(output) = result {
            let stdout = String::from_utf8_lossy(&output.stdout);
            if output.status.success() || stdout.contains("SUCCESS") {
                killed.push(target.to_string());
                println!("[LOCKDOWN] Killed (fallback): {}", target);
            }
        }
    }
    killed
}

/// Watchdog thread: periodically checks for NEW instances of shell overlays
/// that Windows may have spawned and suspends them too.
#[cfg(target_os = "windows")]
fn start_shell_watchdog() {
    std::thread::spawn(|| {
        println!("[LOCKDOWN] Shell overlay watchdog started.");
        while LOCKDOWN_ACTIVE.load(Ordering::Relaxed) {
            std::thread::sleep(std::time::Duration::from_millis(1500));
            if !LOCKDOWN_ACTIVE.load(Ordering::Relaxed) {
                break;
            }
            // Suspend any newly spawned instances
            let newly = suspend_shell_overlays();
            if !newly.is_empty() {
                println!("[LOCKDOWN WATCHDOG] Suspended new instances: {:?}", newly);
            }
        }
        println!("[LOCKDOWN] Shell overlay watchdog stopped.");
    });
}

// ============================================================================
// TAURI COMMANDS
// ============================================================================

#[tauri::command]
fn get_device_fingerprint() -> Value {
    let mac = mac_address::get_mac_address()
        .ok()
        .flatten()
        .map(|m| m.to_string())
        .unwrap_or_else(|| "00:00:00:00:00:00".to_string());

    let mut sys = sysinfo::System::new_all();
    sys.refresh_all();

    let os_name = sysinfo::System::name().unwrap_or_else(|| "Unknown OS".to_string());
    let os_version = sysinfo::System::os_version().unwrap_or_else(|| "".to_string());
    let cpu_brand = if !sys.cpus().is_empty() {
        sys.cpus()[0].brand().to_string()
    } else {
        "Unknown CPU".to_string()
    };
    let ram_bytes = sys.total_memory();
    let ram_gb = (ram_bytes as f64) / (1024.0 * 1024.0 * 1024.0);
    let hostname = sysinfo::System::host_name().unwrap_or_else(|| "localhost".to_string());

    serde_json::json!({
        "mac_address": mac,
        "system_info": {
            "os": format!("{} {}", os_name, os_version).trim(),
            "cpu": cpu_brand,
            "ram_gb": (ram_gb * 100.0).round() / 100.0,
            "hostname": hostname
        }
    })
}

#[tauri::command]
fn get_app_integrity_hash() -> String {
    if let Ok(exe_path) = std::env::current_exe() {
        if let Ok(mut file) = File::open(exe_path) {
            let mut hasher = Sha256::new();
            let mut buffer = [0; 4096];
            while let Ok(count) = file.read(&mut buffer) {
                if count == 0 {
                    break;
                }
                hasher.update(&buffer[..count]);
            }
            let result = hasher.finalize();
            return format!("{:x}", result);
        }
    }
    "error_calculating_hash".to_string()
}

#[tauri::command]
fn scan_prohibited_processes() -> Vec<String> {
    let mut sys = sysinfo::System::new_all();
    sys.refresh_all();

    let blacklisted = vec![
        "obs64.exe", "obs.exe", "discord.exe", "teamviewer.exe",
        "anydesk.exe", "snagit.exe", "zoom.exe", "teams.exe"
    ];

    let mut detected = Vec::new();
    for (_pid, process) in sys.processes() {
        let name = process.name().to_lowercase();
        for app in &blacklisted {
            if name == *app || name.contains(app) {
                detected.push(process.name().to_string());
            }
        }
    }

    detected.dedup();
    detected
}

/// Enable ALL lockdown layers at once
#[tauri::command]
fn enable_proctoring_hooks(app: tauri::AppHandle) -> String {
    if let Ok(mut guard) = APP_HANDLE.lock() {
        *guard = Some(app.clone());
    }

    let mut report = Vec::new();

    // LAYER 1: Activate the lockdown flag
    LOCKDOWN_ACTIVE.store(true, Ordering::Relaxed);
    report.push("✅ Lockdown flag activated".to_string());

    // LAYER 2: Start dedicated hook thread with message pump
    #[cfg(target_os = "windows")]
    {
        let hook_ok = start_hook_thread();
        if hook_ok {
            report.push("✅ Keyboard hook installed on dedicated message-pump thread".to_string());
        } else {
            report.push("❌ Keyboard hook installation FAILED".to_string());
        }
    }

    // LAYER 3: Hide the taskbar
    #[cfg(target_os = "windows")]
    {
        hide_taskbar();
        report.push("✅ Windows taskbar hidden (Shell_TrayWnd)".to_string());
    }

    // LAYER 4: Set NoWinKeys registry policy
    #[cfg(target_os = "windows")]
    {
        set_nowinkeys_policy(true);
        report.push("✅ NoWinKeys registry policy enabled".to_string());
    }

    // LAYER 5: Suspend Windows 11 Search/Start Menu overlay processes
    #[cfg(target_os = "windows")]
    {
        let frozen = suspend_shell_overlays();
        if frozen.is_empty() {
            report.push("✅ No shell overlays found to suspend".to_string());
        } else {
            report.push(format!("✅ Suspended shell overlays: {}", frozen.join(", ")));
        }
        // Start watchdog to catch any new instances Windows spawns
        start_shell_watchdog();
        report.push("✅ Shell overlay watchdog started (1.5s interval)".to_string());
    }

    let summary = report.join(" | ");
    println!("[LOCKDOWN ENABLED] {}", summary);
    summary
}

/// Disable ALL lockdown layers and restore system state
#[tauri::command]
fn disable_proctoring_hooks() -> String {
    let mut report = Vec::new();

    // Deactivate lockdown flag first
    LOCKDOWN_ACTIVE.store(false, Ordering::Relaxed);
    report.push("✅ Lockdown flag deactivated".to_string());

    // Stop the hook thread
    #[cfg(target_os = "windows")]
    {
        stop_hook_thread();
        report.push("✅ Hook thread stopped".to_string());
    }

    // Restore taskbar
    #[cfg(target_os = "windows")]
    {
        show_taskbar();
        report.push("✅ Taskbar restored".to_string());
    }

    // Remove registry policy
    #[cfg(target_os = "windows")]
    {
        set_nowinkeys_policy(false);
        report.push("✅ NoWinKeys registry policy removed".to_string());
    }

    // Resume suspended shell overlay processes
    #[cfg(target_os = "windows")]
    {
        resume_shell_overlays();
        report.push("✅ Shell overlays resumed".to_string());
    }

    // Shell overlay watchdog auto-stops when LOCKDOWN_ACTIVE becomes false.
    report.push("✅ Shell overlay watchdog stopped (auto)".to_string());

    let summary = report.join(" | ");
    println!("[LOCKDOWN DISABLED] {}", summary);
    summary
}

#[tauri::command]
fn get_hook_diagnostic_status() -> String {
    let lockdown = LOCKDOWN_ACTIVE.load(Ordering::Relaxed);

    #[cfg(target_os = "windows")]
    {
        let hook_running = HOOK_THREAD_ID.lock().map(|g| g.is_some()).unwrap_or(false);
        let taskbar_hidden = TASKBAR_HIDDEN.load(Ordering::Relaxed);
        let registry_set = REGISTRY_POLICY_SET.load(Ordering::Relaxed);

        format!(
            "Lockdown: {} | Hook Thread: {} | Taskbar Hidden: {} | NoWinKeys Policy: {}",
            if lockdown { "ACTIVE" } else { "INACTIVE" },
            if hook_running { "RUNNING" } else { "STOPPED" },
            if taskbar_hidden { "YES" } else { "NO" },
            if registry_set { "SET" } else { "NOT SET" },
        )
    }

    #[cfg(not(target_os = "windows"))]
    {
        format!("Lockdown: {} (Non-Windows OS, hooks not supported)", if lockdown { "ACTIVE" } else { "INACTIVE" })
    }
}

// --- RUN ENTRYPOINT ---
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .on_window_event(|_window, event| {
            match event {
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    if LOCKDOWN_ACTIVE.load(Ordering::Relaxed) {
                        api.prevent_close();
                        println!("[LOCKDOWN] Intercepted CloseRequested event during exam. Close request BLOCKED.");
                    }
                }
                tauri::WindowEvent::Destroyed => {
                    // Auto cleanup ALL lockdown layers when Tauri window shuts down
                    LOCKDOWN_ACTIVE.store(false, Ordering::Relaxed);

                    #[cfg(target_os = "windows")]
                    {
                        stop_hook_thread();
                        show_taskbar();
                        set_nowinkeys_policy(false);
                        resume_shell_overlays();
                        // Watchdog auto-stops since LOCKDOWN_ACTIVE is false
                    }
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_device_fingerprint,
            get_app_integrity_hash,
            scan_prohibited_processes,
            enable_proctoring_hooks,
            disable_proctoring_hooks,
            get_hook_diagnostic_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
