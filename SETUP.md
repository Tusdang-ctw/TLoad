# TLoad — Setup

## One-time setup

### 1. Install toolchain

- [Node.js 18+](https://nodejs.org/)
- [Rust + Cargo](https://rustup.rs/) (Windows users also need the MSVC build tools)
- On Linux, install WebKitGTK: see the [Tauri prerequisites docs](https://v2.tauri.app/start/prerequisites/).

### 2. Install project dependencies

```bash
npm install
```

### 3. Drop the `yt-dlp` sidecar binary

The app expects a target-triple-suffixed binary in `src-tauri/binaries/`. See
`src-tauri/binaries/README.md` for the exact filename for your platform.

Windows quickstart (PowerShell, from the repo root):

```powershell
Invoke-WebRequest `
  -Uri https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe `
  -OutFile src-tauri/binaries/yt-dlp-x86_64-pc-windows-msvc.exe
```

## Run in dev mode

```bash
npm run dev
```

First run will compile the Rust side and the Tauri plugins — expect a few minutes.
Subsequent runs are incremental and fast.

## Build a release installer

```bash
npm run build
```

Output lands under `src-tauri/target/release/bundle/`.

## Replace the placeholder icons

The `src-tauri/icons/*.png` files are solid-color placeholders. To use a real icon,
drop a 1024×1024 PNG somewhere and regenerate:

```bash
npx @tauri-apps/cli icon path/to/your-icon.png
```

## Troubleshooting

- **"failed to locate yt-dlp sidecar"** — the binary is missing or misnamed. Run
  `rustc -vV | grep host` to confirm your target triple and rename accordingly.
- **Downloads complete but the file is video-only or audio-only** — that's the
  known `ffmpeg`-not-bundled limitation. v0 uses a pre-merged stream selector to
  work around it; some URLs may still fall through.
- **yt-dlp suddenly fails on a URL that used to work** — the bundled yt-dlp has
  gone stale. Re-download the latest release (same command as step 3).
