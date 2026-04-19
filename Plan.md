# TLoad — Video Downloader Desktop App

A cross-platform desktop app to download videos from YouTube, Instagram, and TikTok.
Wraps `yt-dlp` in a Tauri v2 shell so non-technical users never see a terminal.

---

## Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Shell | **Tauri v2** | ~5 MB bundle, system WebView, cross-platform |
| Frontend | **HTML + CSS + Vanilla JS** | One screen; no framework needed. `withGlobalTauri: true` exposes `window.__TAURI__` so no bundler is required |
| Backend | **Rust** | Spawns yt-dlp as a sidecar, parses progress, emits events |
| Downloader | **yt-dlp** | Supports all three target platforms out of the box |
| Plugins | `tauri-plugin-shell`, `tauri-plugin-dialog` | Sidecar spawn + native folder picker |

---

## Architecture

```
┌─────────────────────────────────────┐
│            Tauri App                │
│                                     │
│  ┌─────────────┐  ┌──────────────┐  │
│  │  WebView    │  │  Rust Core   │  │
│  │  (UI)       │  │  (Backend)   │  │
│  │             │  │              │  │
│  │ - URL input │◄─►- Commands    │  │
│  │ - Progress  │  │- Sidecar     │  │
│  │ - Cancel    │  │  mgmt        │  │
│  │ - History   │  │- Event bus   │  │
│  └─────────────┘  └──────┬───────┘  │
└─────────────────────────┼───────────┘
                          │ sidecar
                   ┌──────▼───────┐
                   │    yt-dlp    │
                   └──────────────┘
```

---

## App Structure

```
TLoad/
├── src-tauri/
│   ├── src/
│   │   ├── main.rs              # entrypoint
│   │   └── lib.rs               # commands, sidecar, events
│   ├── binaries/                # yt-dlp sidecars (target-triple suffixed)
│   │   └── yt-dlp-x86_64-pc-windows-msvc.exe
│   ├── capabilities/
│   │   └── default.json         # v2 permissions
│   ├── icons/                   # app icons
│   ├── build.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── package.json
├── SETUP.md
└── Plan.md
```

---

## Core Features (v0)

1. **Paste a URL** — auto-detect YouTube / Instagram / TikTok
2. **Pick output folder** — native dialog
3. **Download** — queued inline; one progress row per job
4. **Cancel** — kills the underlying yt-dlp child
5. **Session history** — ephemeral list (no DB)

---

## Explicitly Not Building (v0)

- No user accounts / DB / persistent history
- No format or quality selector (uses a single mp4-best selector)
- No auto-update
- No ffmpeg bundling (see limitation below)

---

## Download Flow

1. Frontend calls `invoke('download_video', { url, outputDir })`
2. Rust generates a `download_id`, spawns yt-dlp sidecar with:
   ```
   yt-dlp --newline --no-colors \
          --progress-template "download:PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s" \
          -f "best[ext=mp4]/best" \
          -o "<outputDir>/%(title)s.%(ext)s" \
          <url>
   ```
3. A background task reads stdout line-by-line:
   - Lines starting with `PROG|` → parse → emit `download:progress` event
   - Other stdout/stderr → optional debug logging
4. On process exit → emit `download:done` (ok or error) and drop the child handle
5. `invoke('cancel_download', { id })` removes the child from state and kills it

---

## Frontend ↔ Backend Communication

| Direction | Mechanism | Name | Payload |
|---|---|---|---|
| Frontend → Rust | `invoke` | `download_video` | `{ url, outputDir }` → returns `id` |
| Frontend → Rust | `invoke` | `cancel_download` | `{ id }` |
| Rust → Frontend | event | `download:progress` | `{ id, percent, speed, eta }` |
| Rust → Frontend | event | `download:done` | `{ id, ok, message }` |

Single event channels dispatched by `id` on the frontend — simpler than per-id event names.

---

## Bundling yt-dlp (sidecar pattern)

- Declare in `tauri.conf.json`:
  ```json
  "bundle": { "externalBin": ["binaries/yt-dlp"] }
  ```
- Tauri expects files named with the Rust target triple:
  - `binaries/yt-dlp-x86_64-pc-windows-msvc.exe`
  - `binaries/yt-dlp-x86_64-apple-darwin`
  - `binaries/yt-dlp-aarch64-apple-darwin`
  - `binaries/yt-dlp-x86_64-unknown-linux-gnu`
- Rust spawns via `app.shell().sidecar("yt-dlp")` — Tauri resolves the right path per target. No hand-rolled OS detection.

See `SETUP.md` for how to fetch the binaries.

---

## Known Limitations (documented for users)

- **YouTube quality cap without ffmpeg.** yt-dlp needs ffmpeg to merge separate video/audio streams into best-quality mp4. v0 uses `-f "best[ext=mp4]/best"` which picks a single pre-merged stream — typically ≤720p on YouTube. Adding `binaries/ffmpeg` later lifts this cap.
- **Instagram / TikTok private or login-gated content won't download.** Would need cookie import; out of scope for v0.
- **yt-dlp goes stale.** Platforms change their HTML frequently; the bundled binary will break on some URLs within weeks. Users should be prepared to update the app (or we ship an updater later).

---

## Prerequisites to Develop

- Node.js 18+ (for Tauri CLI via npm)
- Rust + Cargo (`rustup`)
- `npm install` (pulls the Tauri CLI locally, pinned to v2)

---

## Platforms

| OS | Status |
|---|---|
| Windows | Primary target |
| macOS | Supported via sidecar |
| Linux | Supported via sidecar |

---

## Milestones (revised order)

1. **Scaffold** — project config, Rust entrypoint, empty UI
2. **Event plumbing** — fake progress emitter in Rust, progress bar in UI, verify events flow. Debug one thing at a time.
3. **yt-dlp sidecar** — replace fake emitter with real yt-dlp spawn + progress parsing
4. **Cancellation** — child handle map + `cancel_download` command
5. **Folder picker + session history** — dialog plugin, history list in UI
6. **Package + smoke test** — drop real yt-dlp binaries, build installer, test on Windows (and optionally macOS/Linux)
