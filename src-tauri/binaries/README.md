# yt-dlp sidecar binaries

Tauri's sidecar mechanism expects the binary filename to include the target triple.
Drop the platform-appropriate binary into this folder before running `npm run dev`.

| Platform | Expected filename |
|---|---|
| Windows x64 | `yt-dlp-x86_64-pc-windows-msvc.exe` |
| macOS Intel | `yt-dlp-x86_64-apple-darwin` |
| macOS Apple Silicon | `yt-dlp-aarch64-apple-darwin` |
| Linux x64 | `yt-dlp-x86_64-unknown-linux-gnu` |

Get the latest release from: https://github.com/yt-dlp/yt-dlp/releases/latest

Quick setup for Windows:

```powershell
Invoke-WebRequest `
  -Uri https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe `
  -OutFile yt-dlp-x86_64-pc-windows-msvc.exe
```

Make Unix binaries executable after download:

```bash
chmod +x yt-dlp-x86_64-apple-darwin
```

If you don't know your host target triple, run `rustc -vV | grep host`.
