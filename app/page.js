"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check, CircleHelp, CircleOff, Crosshair, Download, Film, Gauge, Image as ImageIcon,
  Mountain, Pause, Play, RotateCcw, ScanLine, ShieldCheck, Upload, X, Zap,
} from "lucide-react";
import { buildRouteHighlights, buildSmoothedMetrics, clock, demo, kilometers, number, readActivity } from "../lib/activity";
import { branding, isSummaryFrame, maxReplayDuration, replayDuration, replayTitle, sourceUrl, story, summaryDuration, titleFont } from "../lib/design";
import { drawReplay, exportReplay, loadMedia, previewVideoFrame } from "../lib/render";

const demoProgress = .43;
const secondsLabel = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const initialBranding = { title: true, slu: true, capek: true };

const templates = [
  { id: "racing", name: "Racing", description: "Dial merah", Icon: Gauge },
  { id: "energy", name: "Energy", description: "Bar lime", Icon: Zap },
  { id: "futuristic", name: "Futuristic", description: "HUD oranye", Icon: ScanLine },
  { id: "cyber", name: "Cyber", description: "HUD toska", Icon: Crosshair },
];

const mediaOptions = [
  { id: "none", label: "Tanpa media", Icon: CircleOff },
  { id: "photo", label: "Foto", Icon: ImageIcon },
  { id: "video", label: "Video", Icon: Film },
];

const metricModes = [
  { id: "smooth", label: "Halus" },
  { id: "detail", label: "Detail" },
];

function Dropzone({ title, hint, accept, onFile, loaded, icon: Icon = Upload, disabled }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`dropzone ${over ? "is-over" : ""}`}
      onDragOver={event => { event.preventDefault(); if (!disabled) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={event => {
        event.preventDefault();
        setOver(false);
        if (!disabled && event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]);
      }}
    >
      <input type="file" accept={accept} disabled={disabled} aria-label={title} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) onFile(file);
      }} />
      <span className="drop-icon">{loaded ? <Check size={17} /> : <Icon size={17} />}</span>
      <span className="drop-copy"><strong>{title}</strong><small>{hint}</small></span>
      <span className="drop-action">{loaded ? "Ganti" : "Pilih file"}</span>
    </label>
  );
}

function SectionTitle({ id, children, hint }) {
  return <div className="section-title"><h2 id={id}>{children}</h2>{hint && <span>{hint}</span>}</div>;
}

function videoTime(video, duration, progress) {
  // Seek to the last visible frame rather than past the end of a short clip.
  return Math.min(duration * progress, Math.max(0, video.duration - .001));
}

function waitForVideoFrame(video, time) {
  return new Promise((resolve, reject) => {
    const stop = previewVideoFrame(video, time, () => {
      clearTimeout(timeout);
      stop();
      resolve();
    });
    const timeout = setTimeout(() => {
      stop();
      reject(new Error("Frame video belum siap. Geser slider sedikit atau coba lagi."));
    }, 4000);
  });
}

function createStoryCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = story.width;
  canvas.height = story.height;
  return canvas;
}

function saveDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export default function Studio() {
  const [activity, setActivity] = useState(null);
  const [fileName, setFileName] = useState("");
  const [mode, setMode] = useState("photo");
  const [assets, setAssets] = useState({});
  const [defaultPhoto, setDefaultPhoto] = useState(null);
  const [images, setImages] = useState({});
  const [template, setTemplate] = useState(templates[0]);
  const [metricMode, setMetricMode] = useState("smooth");
  const [enabled, setEnabled] = useState(initialBranding);
  const [progress, setProgress] = useState(demoProgress);
  const [playing, setPlaying] = useState(false);
  const [reading, setReading] = useState(false);
  const [loadingMedia, setLoadingMedia] = useState(null);
  const [exporting, setExporting] = useState(null);
  const [savingImage, setSavingImage] = useState(false);
  const [fitError, setFitError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const canvas = useRef(null);
  const frameProgress = useRef(demoProgress);
  const mediaUrls = useRef({});

  const demoMode = activity === null;
  const currentActivity = activity ?? demo;
  const activeMedia = assets[mode]?.element ?? (mode === "photo" ? defaultPhoto : null);
  const video = mode === "video" ? activeMedia : null;
  const duration = replayDuration(mode, video?.duration);
  const routeTimeline = useMemo(() => buildRouteHighlights(currentActivity, duration - summaryDuration), [currentActivity, duration]);
  const smoothedMetrics = useMemo(() => metricMode === "smooth"
    ? buildSmoothedMetrics(currentActivity, routeTimeline.motionSeconds) : [], [currentActivity, routeTimeline.motionSeconds, metricMode]);
  const renderOptions = {
    activity: currentActivity, media: activeMedia, logos: images, enabled, demoMode, template: template.id,
    duration, routeTimeline, smoothedMetrics,
  };
  const optionsRef = useRef(renderOptions);
  const recording = exporting !== null;
  const locked = recording || savingImage;
  const displayedProgress = recording ? exporting / 100 : progress;
  const loadPending = reading || !!loadingMedia;
  const missingMedia = mode !== "none" && !activeMedia;

  useEffect(() => {
    let canceled = false;
    document.fonts.load(titleFont, replayTitle).then(() => {
      if (!canceled && canvas.current) drawReplay(canvas.current, optionsRef.current, frameProgress.current);
    }).catch(() => {});
    loadMedia("/lawu-demo.jpg", "photo").then(image => { if (!canceled) setDefaultPhoto(image); }).catch(() => {});
    Promise.all(branding.map(async logo => [logo.id, await loadMedia(logo.url, "photo").catch(() => null)]))
      .then(items => { if (!canceled) setImages(Object.fromEntries(items)); });
    const urls = mediaUrls.current;
    return () => {
      canceled = true;
      Object.values(urls).forEach(URL.revokeObjectURL);
    };
  }, []);

  useEffect(() => {
    optionsRef.current = renderOptions;
    if (!locked) drawReplay(canvas.current, renderOptions, progress);
  });

  useEffect(() => {
    if (!video) return;
    function handleError() {
      setPlaying(false);
      setMediaError("Browser tidak bisa memutar video ini. Coba ekspor ulang sebagai MP4 (H.264).");
    }
    if (video.error) handleError();
    video.addEventListener("error", handleError);
    return () => video.removeEventListener("error", handleError);
  }, [video]);

  useEffect(() => {
    if (!video || playing || locked) return;
    const time = videoTime(video, duration, frameProgress.current);
    return previewVideoFrame(video, time, () => {
      if (canvas.current) drawReplay(canvas.current, optionsRef.current, frameProgress.current);
    });
  }, [video, duration, playing, locked, progress]);

  useEffect(() => {
    if (!playing || !duration) return;
    let first;
    let frame;
    let canceled = false;
    const initial = frameProgress.current;
    function tick(now) {
      first ??= now;
      const next = video
        ? (video.ended ? 1 : Math.min(1, video.currentTime / duration))
        : Math.min(1, initial + (now - first) / (duration * 1000));
      frameProgress.current = next;
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    }
    if (video) {
      video.currentTime = videoTime(video, duration, initial);
      video.play().then(() => {
        if (!canceled) frame = requestAnimationFrame(tick);
      }).catch(() => {
        if (canceled) return;
        setPlaying(false);
        setMediaError("Video tidak bisa diputar. Coba pilih klip lain.");
      });
    } else {
      frame = requestAnimationFrame(tick);
    }
    return () => {
      canceled = true;
      cancelAnimationFrame(frame);
      video?.pause();
    };
  }, [playing, video, duration]);

  function seek(value) {
    frameProgress.current = value;
    setProgress(value);
  }

  async function useFit(file) {
    if (reading || locked) return;
    setPlaying(false);
    setFitError("");
    if (!/\.fit$/i.test(file.name)) return setFitError("Pilih file aktivitas dengan ekstensi .fit.");
    if (file.size > 40 * 1024 * 1024) return setFitError("Ukuran file FIT maksimum 40 MB.");
    setReading(true);
    try {
      const result = await readActivity(file);
      setActivity(result);
      setFileName(file.name);
      setExportMessage("");
      seek(0);
    } catch (error) {
      setFitError(error.message);
    } finally {
      setReading(false);
    }
  }

  async function useMedia(file, type) {
    if (loadingMedia || locked) return;
    setPlaying(false);
    setMediaError("");
    const allowed = type === "photo" ? /\.(jpe?g|png|webp|avif|gif|heic|heif)$/i : /\.(mp4|webm|mov|m4v|ogv)$/i;
    if (!file.type.startsWith(type === "photo" ? "image/" : "video/") && !allowed.test(file.name)) {
      return setMediaError(type === "photo" ? "Pilih file foto, misalnya JPG atau PNG." : "Pilih file video, misalnya MP4 atau WebM.");
    }
    setLoadingMedia(type);
    const url = URL.createObjectURL(file);
    try {
      const element = await loadMedia(url, type);
      if (mediaUrls.current[type]) URL.revokeObjectURL(mediaUrls.current[type]);
      mediaUrls.current[type] = url;
      setAssets(previous => ({ ...previous, [type]: { name: file.name, element } }));
      if (type === "video") seek(0);
      setExportMessage("");
    } catch (error) {
      URL.revokeObjectURL(url);
      setMediaError(error.message);
    } finally {
      setLoadingMedia(null);
    }
  }

  function removeMedia() {
    URL.revokeObjectURL(mediaUrls.current[mode]);
    delete mediaUrls.current[mode];
    setPlaying(false);
    setAssets(previous => ({ ...previous, [mode]: undefined }));
    setMediaError("");
  }

  function exportName() {
    const slug = fileName.replace(/\.fit$/i, "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `${slug || "race"}-${template.id}`;
  }

  async function downloadImage() {
    if (locked || loadPending || missingMedia) return;
    const position = frameProgress.current;
    setPlaying(false);
    video?.pause();
    setSavingImage(true);
    setExportMessage("");
    try {
      await document.fonts.load(titleFont, replayTitle).catch(() => {});
      if (video) await waitForVideoFrame(video, videoTime(video, duration, position));
      const output = createStoryCanvas();
      drawReplay(output, renderOptions, position);
      const blob = await new Promise(resolve => output.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Gambar gagal dibuat. Coba lagi.");
      const frame = isSummaryFrame(duration, position) ? "summary" : `frame-${Math.floor(position * duration)}s`;
      saveDownload(blob, `${exportName()}-${frame}.png`);
      setExportMessage("Gambar PNG selesai dibuat.");
    } catch (error) {
      setExportMessage(error.message || "Gambar gagal diekspor. Coba lagi.");
    } finally {
      setSavingImage(false);
    }
  }

  async function download() {
    if (locked || loadPending || missingMedia) return;
    setPlaying(false);
    setExportMessage("");
    setExporting(0);
    const output = createStoryCanvas();
    try {
      await document.fonts.load(titleFont, replayTitle).catch(() => {});
      // Give the preview effect time to stop its own video playback before recording.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (video) {
        video.currentTime = 0;
        await video.play();
      }
      drawReplay(output, renderOptions, 0);
      const blob = await exportReplay(output, duration, value => {
        drawReplay(output, renderOptions, value);
        drawReplay(canvas.current, renderOptions, value);
      }, value => setExporting(Math.round(value * 100)));
      const extension = blob.type.startsWith("video/mp4") ? "mp4" : "webm";
      saveDownload(blob, `${exportName()}-story.${extension}`);
      setExportMessage(`Replay ${extension.toUpperCase()} selesai dibuat.`);
    } catch (error) {
      setExportMessage(error.message || "Video gagal diekspor. Coba lagi.");
    } finally {
      video?.pause();
      setExporting(null);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="identity"><span className="brand-icon"><Mountain size={21} strokeWidth={2.5} /></span>
            <span>Race Replay<span className="identity-byline"> by Nomadiction</span></span>
          </div>
          <div className="topbar-meta">
            <span className="privacy"><ShieldCheck size={16} aria-hidden="true" /> File tetap di perangkatmu</span>
            <a className="source-link" href={sourceUrl} target="_blank" rel="noreferrer" aria-label="Kode sumber di GitHub">GitHub</a>
          </div>
        </div>
      </header>

      <main className="workspace">
        <div className="intro">
          <h1>Bikin race replay<span>.</span></h1>
          <p>Jadikan rekaman aktivitas FIT sebagai video Instagram Story.</p>
        </div>

        <div className="studio-grid">
          <form className="editor" onSubmit={event => event.preventDefault()}>
            <fieldset disabled={locked}>
              <div className="editor-sections">
                <section className="editor-section" aria-labelledby="activity">
                  <SectionTitle id="activity">Aktivitas FIT</SectionTitle>
                  <Dropzone title={reading ? "Membaca aktivitas…" : fileName || "Pilih file .FIT"}
                    hint={fileName ? `${kilometers.format(activity.meters / 1000)} km · ${clock(activity.seconds)}` : "Rekaman dengan rute GPS · maks. 40 MB"}
                    accept=".fit" onFile={useFit} loaded={!!fileName} disabled={reading} />
                  {fitError && <p className="error" role="alert">{fitError}</p>}
                </section>

                <section className="editor-section" aria-labelledby="background">
                  <SectionTitle id="background" hint="Opsional">Latar replay</SectionTitle>
                  <div className="segmented" aria-label="Jenis latar">
                    {mediaOptions.map(({ id, label, Icon }) => (
                      <button type="button" key={id} aria-pressed={mode === id} disabled={!!loadingMedia} onClick={() => {
                        setMode(id);
                        setPlaying(false);
                        setMediaError("");
                      }}><Icon size={16} aria-hidden="true" /><span>{label}</span></button>
                    ))}
                  </div>
                  {mode !== "none" && (
                    <div className="media-controls">
                      <Dropzone title={loadingMedia ? "Membuka media…" : assets[mode]?.name || (mode === "photo" ? "Tambahkan foto" : "Tambahkan video")}
                        hint={mode === "photo" ? (!assets.photo ? "Foto bawaan SLU · 30 detik" : "JPG, PNG, atau WebP · 30 detik") : `Ikuti durasi klip · maks. ${maxReplayDuration} detik · tanpa audio`}
                        accept={mode === "photo" ? "image/*" : "video/*,.mp4,.webm,.mov"}
                        icon={mode === "photo" ? ImageIcon : Film}
                        onFile={file => useMedia(file, mode)} loaded={!!assets[mode]} disabled={!!loadingMedia} />
                      {assets[mode] && <button type="button" className="icon-button remove-media" onClick={removeMedia} aria-label="Hapus media"><X size={16} /></button>}
                    </div>
                  )}
                  {mediaError && <p className="error" role="alert">{mediaError}</p>}
                </section>

                <section className="editor-section" aria-labelledby="overlay">
                  <SectionTitle id="overlay">Template</SectionTitle>
                  <div className="template-grid" role="group" aria-label="Template replay">
                    {templates.map(option => (
                      <button className={`template-card ${option.id}`} type="button" key={option.id}
                        aria-pressed={template === option} onClick={() => {
                          setTemplate(option);
                          setExportMessage("");
                        }}>
                        <span className="template-icon"><option.Icon size={21} aria-hidden="true" /></span>
                        <span><strong>{option.name}</strong><small>{option.description}</small></span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="editor-section" aria-labelledby="metrics">
                  <div className="section-title metrics-heading">
                    <h2 id="metrics">Tampilan metrik</h2>
                    <details className="metric-help">
                      <summary aria-label="Bantuan tampilan metrik"><CircleHelp size={18} aria-hidden="true" /></summary>
                      <div className="metric-help-content">
                        <p><strong>Halus</strong> merata-ratakan pace, kecepatan, dan detak jantung agar angkanya lebih stabil.</p>
                        <p><strong>Detail</strong> menampilkan metrik sesuai titik rekaman FIT sepanjang rute.</p>
                      </div>
                    </details>
                  </div>
                  <div className="segmented metric-modes" role="group" aria-labelledby="metrics">
                    {metricModes.map(({ id, label }) => (
                      <button type="button" key={id} aria-pressed={metricMode === id} onClick={() => {
                        setMetricMode(id);
                        setExportMessage("");
                      }}>{label}</button>
                    ))}
                  </div>
                </section>

                <section className="editor-section brand-section" aria-labelledby="logos">
                  <SectionTitle id="logos">Judul dan logo</SectionTitle>
                  <div className="brand-grid">
                    {[{ id: "title", name: replayTitle }, ...branding].map(({ id, name }) => <label key={id} className="brand-toggle">
                      <input type="checkbox" checked={enabled[id]}
                        onChange={event => setEnabled({ ...enabled, [id]: event.target.checked })} />
                      {name}
                    </label>)}
                  </div>
                </section>
              </div>
            </fieldset>
          </form>

          <section className="preview-shell" aria-labelledby="preview-heading">
            <div className="preview-heading">
              <div><h2 id="preview-heading">Pratinjau</h2><span className="preview-caption">{demoMode ? "Data contoh" : `${kilometers.format(activity.meters / 1000)} km${activity.climb == null ? "" : ` · +${number.format(activity.climb)} m`}`}</span></div>
              <span className="story-format">Instagram Story · 9:16</span>
            </div>
            <div className="stage">
              <canvas ref={canvas} width={720} height={1280}
                aria-label={isSummaryFrame(duration, displayedProgress)
                  ? `Ringkasan aktivitas. Jarak ${kilometers.format(currentActivity.meters / 1000)} km, durasi ${clock(currentActivity.seconds)}, elevasi naik ${currentActivity.climb == null ? "tidak tersedia" : `${number.format(currentActivity.climb)} m`}.`
                  : `Pratinjau ${template.name} dengan kecepatan, pace, elevasi, dan peta GPS`} />
            </div>
            <div className="preview-footer">
              <div className="playback">
                <button type="button" className="play-button icon-button" disabled={locked || missingMedia}
                  aria-label={playing ? "Jeda" : "Putar"} onClick={() => {
                    if (!playing && progress >= 1) seek(0);
                    setPlaying(!playing);
                  }}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
                <input className="scrubber" aria-label="Posisi video" type="range" min="0" max="1" step=".001"
                  disabled={locked} value={displayedProgress}
                  style={{ "--seek": `${displayedProgress * 100}%` }}
                  onChange={event => { setPlaying(false); seek(Number(event.target.value)); }} />
                <span className="timer">{String(Math.floor(displayedProgress * duration)).padStart(2, "0")} / {duration ? secondsLabel.format(duration) : "—"} dtk</span>
                <button type="button" className="icon-button reset-button" disabled={locked} aria-label="Kembali ke awal"
                  onClick={() => { setPlaying(false); seek(0); }}><RotateCcw size={16} /></button>
              </div>
              <div className="export-actions">
                <button type="button" className="export" onClick={download}
                  disabled={locked || loadPending || missingMedia}>
                  <Download size={18} />{recording ? `Merekam… ${exporting}%` : "Unduh video"}
                </button>
                <button type="button" className="export export-image" onClick={downloadImage}
                  disabled={locked || loadPending || missingMedia}>
                  <ImageIcon size={18} />{savingImage ? "Membuat PNG…" : "Unduh gambar"}
                </button>
              </div>
              <p className="export-message" role="status">{recording ? "Biarkan tab ini terbuka selama ekspor." : exportMessage
                || (missingMedia
                  ? (mode === "photo" ? "Tambahkan foto untuk mengunduh dengan latar foto." : "Tambahkan video untuk mengunduh dengan latar video.")
                  : "Geser slider untuk memilih frame PNG.")}</p>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
