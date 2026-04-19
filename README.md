# TLoad

A cross-platform desktop app for downloading videos from **YouTube**, **Instagram**, and **TikTok**. Built as a thin Tauri v2 shell around `yt-dlp` so non-technical users never see a terminal.

## Features

- Paste a URL, pick a folder, hit Download
- Platform auto-detection (YouTube / Instagram / TikTok)
- Live progress, speed, and ETA
- Per-job cancellation that actually works — kills the underlying `yt-dlp` process
- Session history of recent downloads
- Tiny bundle (~5 MB) thanks to Tauri using the system WebView

## Tech Stack

| Layer | Choice |
|---|---|
| Shell | Tauri v2 (Rust) |
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS |
| Downloader | [yt-dlp](https://github.com/yt-dlp/yt-dlp) spawned as a Tauri sidecar |
| Plugins | `tauri-plugin-shell`, `tauri-plugin-dialog` |

## Running Locally

See [SETUP.md](./SETUP.md) for the full walkthrough. In short:

```bash
# 1. Install Node 18+ and Rust (rustup)
# 2. Install dependencies
npm install

# 3. Drop the yt-dlp binary into src-tauri/binaries/
#    (filename must include your target triple — see SETUP.md)

# 4. Run the desktop app
npm run tauri dev
```

To build an installer:

```bash
npm run tauri build
```

## Architecture

```
┌─────────────────────────────────────┐
│            Tauri App                │
│                                     │
│  ┌─────────────┐  ┌──────────────┐  │
│  │  WebView    │  │  Rust Core   │  │
│  │  React UI   │◄─►  Commands +  │  │
│  │             │  │  Event bus   │  │
│  └─────────────┘  └──────┬───────┘  │
└─────────────────────────┼───────────┘
                          │ sidecar
                   ┌──────▼───────┐
                   │    yt-dlp    │
                   └──────────────┘
```

The Rust side exposes two commands via `invoke`:

- `download_video(url, outputDir)` → returns a download id, spawns yt-dlp as a sidecar, streams progress back as `download:progress` events
- `cancel_download(id)` → kills the underlying process and emits a `download:done` event with a cancelled status

## Known Limitations

- **YouTube quality is capped** (~720p) until `ffmpeg` is also bundled as a sidecar. The current format selector picks a single pre-merged stream to avoid the ffmpeg dependency.
- **Private/login-gated content won't download.** Would need cookie import; out of scope for v0.
- **yt-dlp rots quickly.** Platforms change their page structure often; the bundled binary may break on some URLs after a few weeks. Re-download the latest release from [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp/releases) when that happens.

## Project Layout

```
TLoad/
├── src/                  # React frontend (Vite)
├── src-tauri/
│   ├── src/              # Rust backend — commands, sidecar mgmt, events
│   ├── binaries/         # yt-dlp sidecar (target-triple suffixed)
│   ├── capabilities/     # Tauri v2 permissions
│   ├── icons/
│   └── tauri.conf.json
├── Plan.md               # Architecture notes & milestones
└── SETUP.md              # Dev environment setup
```
