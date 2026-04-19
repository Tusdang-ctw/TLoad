use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

static DOWNLOAD_COUNTER: AtomicU64 = AtomicU64::new(1);

fn next_id() -> String {
    format!("dl-{}", DOWNLOAD_COUNTER.fetch_add(1, Ordering::SeqCst))
}

#[derive(Default, Clone)]
struct Downloads {
    children: Arc<Mutex<HashMap<String, CommandChild>>>,
    cancelled: Arc<Mutex<HashSet<String>>>,
}

impl Downloads {
    fn insert(&self, id: String, child: CommandChild) {
        self.children.lock().unwrap().insert(id, child);
    }

    /// Record that `id` was cancelled by the user and return its child (if still running).
    fn take_for_cancel(&self, id: &str) -> Option<CommandChild> {
        self.cancelled.lock().unwrap().insert(id.to_string());
        self.children.lock().unwrap().remove(id)
    }

    /// True if this id was cancelled by the user. Clears the flag.
    fn consume_cancelled(&self, id: &str) -> bool {
        self.cancelled.lock().unwrap().remove(id)
    }

    fn forget(&self, id: &str) {
        self.children.lock().unwrap().remove(id);
    }
}

#[derive(Clone, Serialize)]
struct ProgressPayload<'a> {
    id: &'a str,
    percent: Option<f32>,
    speed: Option<String>,
    eta: Option<String>,
}

#[derive(Clone, Serialize)]
struct DonePayload<'a> {
    id: &'a str,
    ok: bool,
    message: Option<String>,
}

/// Parse a yt-dlp progress line produced by our template:
///   PROG|  12.3%| 1.23MiB/s|  00:42
/// Whitespace is trimmed; any field may be "NA".
fn parse_progress(line: &str) -> Option<(Option<f32>, Option<String>, Option<String>)> {
    let rest = line.strip_prefix("PROG|")?;
    let parts: Vec<&str> = rest.split('|').map(str::trim).collect();
    if parts.is_empty() {
        return None;
    }

    let percent = parts
        .first()
        .and_then(|s| s.trim_end_matches('%').trim().parse::<f32>().ok());
    let speed = parts.get(1).map(|s| s.to_string()).filter(|s| s != "NA");
    let eta = parts.get(2).map(|s| s.to_string()).filter(|s| s != "NA");

    Some((percent, speed, eta))
}

#[tauri::command]
async fn download_video(
    app: AppHandle,
    downloads: State<'_, Downloads>,
    url: String,
    output_dir: String,
) -> Result<String, String> {
    if url.trim().is_empty() {
        return Err("URL is empty".into());
    }
    if output_dir.trim().is_empty() {
        return Err("Output folder is empty".into());
    }

    let id = next_id();
    let output_template = format!("{}/%(title)s.%(ext)s", output_dir.trim_end_matches(['/', '\\']));

    let sidecar = app
        .shell()
        .sidecar("yt-dlp")
        .map_err(|e| format!("failed to locate yt-dlp sidecar: {e}"))?
        .args([
            "--newline",
            "--no-colors",
            "--no-playlist",
            "--progress-template",
            "download:PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
            "-f",
            "best[ext=mp4]/best",
            "-o",
            &output_template,
            &url,
        ]);

    let (mut rx, child) = sidecar
        .spawn()
        .map_err(|e| format!("failed to spawn yt-dlp: {e}"))?;

    let downloads: Downloads = downloads.inner().clone();
    downloads.insert(id.clone(), child);

    let app_handle = app.clone();
    let task_id = id.clone();
    tauri::async_runtime::spawn(async move {
        let mut last_stderr_line: Option<String> = None;

        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => {
                    let line = String::from_utf8_lossy(&bytes);
                    for l in line.lines() {
                        if let Some((percent, speed, eta)) = parse_progress(l) {
                            let _ = app_handle.emit(
                                "download:progress",
                                ProgressPayload {
                                    id: &task_id,
                                    percent,
                                    speed,
                                    eta,
                                },
                            );
                        }
                    }
                }
                CommandEvent::Stderr(bytes) => {
                    let line = String::from_utf8_lossy(&bytes).to_string();
                    if !line.trim().is_empty() {
                        last_stderr_line = Some(line);
                    }
                }
                CommandEvent::Terminated(payload) => {
                    let was_cancelled = downloads.consume_cancelled(&task_id);
                    let ok = !was_cancelled && matches!(payload.code, Some(0));
                    let message = if ok || was_cancelled {
                        None
                    } else {
                        Some(
                            last_stderr_line
                                .clone()
                                .unwrap_or_else(|| format!("yt-dlp exited with code {:?}", payload.code)),
                        )
                    };
                    let _ = app_handle.emit(
                        "download:done",
                        DonePayload {
                            id: &task_id,
                            ok,
                            message,
                        },
                    );
                    break;
                }
                CommandEvent::Error(err) => {
                    let was_cancelled = downloads.consume_cancelled(&task_id);
                    let _ = app_handle.emit(
                        "download:done",
                        DonePayload {
                            id: &task_id,
                            ok: false,
                            message: if was_cancelled { None } else { Some(err) },
                        },
                    );
                    break;
                }
                _ => {}
            }
        }

        downloads.forget(&task_id);
    });

    Ok(id)
}

#[tauri::command]
fn cancel_download(downloads: State<'_, Downloads>, id: String) -> Result<(), String> {
    if let Some(child) = downloads.take_for_cancel(&id) {
        child.kill().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(Downloads::default())
        .invoke_handler(tauri::generate_handler![download_video, cancel_download])
        .run(tauri::generate_context!())
        .expect("error while running TLoad");
}
