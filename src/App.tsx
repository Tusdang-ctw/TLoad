import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import { FolderOpen, Download, X } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ProgressPayload {
  id: string;
  percent: number | null;
  speed: string | null;
  eta: string | null;
}

interface DonePayload {
  id: string;
  ok: boolean;
  message: string | null;
}

interface Job {
  id: string;
  url: string;
  percent: number;
  speed: string;
  eta: string;
  status: string;
  done: boolean;
  ok: boolean;
}

function App() {
  const [url, setUrl] = useState("");
  const [folder, setFolder] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string | null>(null);
  const [showDownloader, setShowDownloader] = useState(false);

  useEffect(() => {
    if (!url) {
      setPlatform(null);
      return;
    }
    if (/youtube\.com|youtu\.be/i.test(url)) setPlatform('YouTube');
    else if (/instagram\.com/i.test(url)) setPlatform('Instagram');
    else if (/tiktok\.com/i.test(url)) setPlatform('TikTok');
    else setPlatform(null);
  }, [url]);

  useEffect(() => {
    let unlistenProgress: () => void;
    let unlistenDone: () => void;

    async function setupListeners() {
      unlistenProgress = await listen<ProgressPayload>("download:progress", (event) => {
        setJobs((prev) =>
          prev.map((job) => {
            if (job.id !== event.payload.id || job.done) return job;
            const clamped = event.payload.percent !== null
              ? Math.max(0, Math.min(100, event.payload.percent))
              : job.percent;
            return {
              ...job,
              percent: clamped,
              speed: event.payload.speed || "",
              eta: event.payload.eta ? `ETA ${event.payload.eta}` : "",
              status: event.payload.percent !== null ? `${clamped.toFixed(1)}%` : job.status,
            };
          })
        );
      });

      unlistenDone = await listen<DonePayload>("download:done", (event) => {
        setJobs((prev) =>
          prev.map((job) => {
            if (job.id === event.payload.id) {
              return {
                ...job,
                done: true,
                ok: event.payload.ok,
                percent: event.payload.ok ? 100 : job.percent,
                status: event.payload.ok ? "Done" : (event.payload.message ? "Failed" : "Cancelled"),
                eta: event.payload.ok ? "" : (event.payload.message || ""),
                speed: "",
              };
            }
            return job;
          })
        );
      });
    }

    setupListeners();

    return () => {
      if (unlistenProgress) unlistenProgress();
      if (unlistenDone) unlistenDone();
    };
  }, []);

  const handlePickFolder = async () => {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === "string" && selected) {
        setFolder(selected);
      }
    } catch (e) {
      setError(`Could not open folder picker: ${e}`);
    }
  };

  const handleStartDownload = async () => {
    const trimmedUrl = url.trim();
    if (!trimmedUrl || !folder) return;
    setError(null);

    try {
      const id = await invoke<string>("download_video", { url: trimmedUrl, outputDir: folder });
      setJobs((prev) => [
        { id, url: trimmedUrl, percent: 0, speed: "", eta: "", status: "Starting...", done: false, ok: false },
        ...prev,
      ]);
      setUrl("");
    } catch (e: any) {
      setError(`Failed to start download: ${e}`);
    }
  };

  const handleCancelJob = async (id: string) => {
    setJobs((prev) =>
      prev.map((job) =>
        job.id === id && !job.done ? { ...job, status: "Cancelling..." } : job
      )
    );
    try {
      await invoke("cancel_download", { id });
    } catch (e) {
      setJobs((prev) =>
        prev.map((job) =>
          job.id === id
            ? { ...job, done: true, ok: false, status: "Cancel failed", eta: String(e), speed: "" }
            : job
        )
      );
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-background overflow-hidden text-foreground">
      {/* Background Video */}
      <video
        autoPlay
        loop
        muted
        playsInline
        className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-[0.85]"
        src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260314_131748_f2ca2a28-fed7-44c8-b9a9-bd9acdd5ec31.mp4"
      />

      {/* Navigation */}
      <nav className="relative z-10 flex row justify-between items-center px-8 py-6 max-w-7xl mx-auto">
        <div style={{ fontFamily: "'Instrument Serif', serif" }} className="text-3xl tracking-tight text-foreground">
          TLoad<sup className="text-xs">®</sup>
        </div>
        <div className="hidden md:flex gap-8">
          {["Home", "Downloads", "History", "Settings", "About"].map((link, idx) => (
            <button key={link} className={cn("text-sm transition-colors", idx === 0 ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
              {link}
            </button>
          ))}
        </div>
        <button className="liquid-glass rounded-full px-6 py-2.5 text-sm text-foreground hover:scale-[1.03] transition-transform">
          Connect
        </button>
      </nav>

      {/* Main Content */}
      <main className="relative z-10 flex flex-col items-center justify-center text-center px-6 pt-32 pb-40">
        <h1 
          className="text-5xl sm:text-7xl md:text-8xl leading-[0.95] tracking-[-2.46px] max-w-7xl font-normal animate-fade-rise"
          style={{ fontFamily: "'Instrument Serif', serif" }}
        >
          Where <em className="not-italic text-muted-foreground">media flows</em> through the silence.
        </h1>
        
        <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mt-8 leading-relaxed animate-fade-rise-delay">
          We're designing tools for deep thinkers, bold creators, and quiet rebels. 
          Amid the chaos, we build digital spaces for sharp focus and inspired work.
        </p>

        {!showDownloader ? (
          <button 
            onClick={() => setShowDownloader(true)}
            className="liquid-glass rounded-full px-14 py-5 text-base text-foreground mt-12 hover:scale-[1.03] cursor-pointer animate-fade-rise-delay-2 transition-transform"
          >
            Begin Journey
          </button>
        ) : (
          <div className="w-full max-w-lg mt-16 animate-fade-rise text-left">
            <div className="liquid-glass rounded-2xl p-6 flex flex-col gap-5 border border-white/5 shadow-2xl">
              
              {/* URL Input */}
              <div className="flex flex-col gap-2">
                <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">Video URL</label>
                <div className="relative">
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://youtube.com/..."
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-white/30 transition-colors text-foreground placeholder:text-muted-foreground/50"
                  />
                  {platform && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] uppercase font-bold tracking-wider text-muted-foreground bg-white/5 px-2 py-1 rounded-md">
                      {platform}
                    </span>
                  )}
                </div>
              </div>

              {/* Folder Picker */}
              <div className="flex flex-col gap-2">
                <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">Save Destination</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={folder}
                    readOnly
                    placeholder="Select a folder..."
                    className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none text-foreground placeholder:text-muted-foreground/50 cursor-pointer"
                    onClick={handlePickFolder}
                  />
                  <button 
                    onClick={handlePickFolder}
                    className="flex shrink-0 items-center justify-center p-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 transition-colors"
                  >
                    <FolderOpen size={18} />
                  </button>
                </div>
              </div>

              {error && <p className="text-red-400 text-xs">{error}</p>}

              {/* Download CTA */}
              <button
                disabled={!url.trim() || !folder}
                onClick={handleStartDownload}
                className="liquid-glass mt-2 rounded-xl py-3.5 flex items-center justify-center gap-2 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.01] transition-transform"
              >
                <Download size={16} />
                Download
              </button>
            </div>

            {/* Jobs List */}
            {jobs.length > 0 && (
              <div className="mt-8 flex flex-col gap-3">
                <h3 className="text-xs uppercase tracking-widest text-muted-foreground font-medium px-2">Active Sessions</h3>
                {jobs.map((job) => (
                  <div key={job.id} className="liquid-glass rounded-xl p-4 flex flex-col gap-3 border border-white/5 relative overflow-hidden group">
                    <div className="flex items-center justify-between gap-4 relative z-10">
                      <div className="truncate text-sm flex-1 opacity-90">{job.url}</div>
                      <div className="flex items-center gap-3">
                        <span className={cn(
                          "text-xs font-medium uppercase tracking-wider",
                          job.done ? (job.ok ? "text-green-400" : "text-red-400") : "text-blue-300"
                        )}>
                          {job.status}
                        </span>
                        {!job.done && (
                          <button
                            type="button"
                            aria-label="Cancel download"
                            onClick={() => handleCancelJob(job.id)}
                            className="flex items-center justify-center w-7 h-7 rounded-full text-muted-foreground hover:text-white hover:bg-white/10 transition-colors"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="h-1.5 w-full bg-black/50 rounded-full overflow-hidden relative z-10">
                      <div 
                        className={cn(
                          "h-full transition-all duration-300 ease-out", 
                          job.done ? (job.ok ? "bg-green-500/80" : "bg-red-500/80") : "bg-white"
                        )} 
                        style={{ width: `${job.percent}%` }}
                      />
                    </div>
                    
                    {(!job.done && (job.speed || job.eta)) && (
                      <div className="flex justify-between text-[10px] uppercase tracking-wider text-muted-foreground relative z-10">
                        <span>{job.speed}</span>
                        <span>{job.eta}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
