import React, { useRef, useState } from "react";
import { LoaderCircle, Music2, Upload, X } from "lucide-react";
import { formatDuration } from "../lib/lesson-cards";
import { resolveResourceUrl, saveLocalFile } from "../lib/local-files";
import { MUSIC_DEFAULTS, MUSIC_LIMIT } from "../lib/scene-music";

const sizeText = (bytes) =>
  bytes > 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function measureDuration(blob) {
  return new Promise((resolve) => {
    const element = document.createElement("audio");
    const url = URL.createObjectURL(blob);
    const done = (value) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      element.removeAttribute("src");
      resolve(Number.isFinite(value) && value > 0 ? value : undefined);
    };
    const timer = setTimeout(() => done(undefined), 4000);
    element.preload = "metadata";
    element.onloadedmetadata = () => done(element.duration);
    element.onerror = () => done(undefined);
    element.src = url;
  });
}

// Background music lives inside the Lesson tab, one track per scene. Uploads
// stay on this device until Publish bundles them with the AR package.
export default function MusicPanel({ music, onChange, notify }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  const src = music?.url ? resolveResourceUrl(music.url) : "";

  async function upload(file) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      const duration = await measureDuration(file);
      const saved = await saveLocalFile(file, "audio");
      onChange({
        url: saved.ref,
        name: saved.name,
        mime: saved.type,
        size: saved.size,
        ...(duration ? { duration } : {}),
        ...MUSIC_DEFAULTS,
      });
      notify("Background music added to this scene.");
    } catch (e) {
      setError(e.message || "Could not save the music file.");
    } finally {
      setBusy(false);
    }
  }

  const patch = (values) => onChange({ ...(music || {}), ...values });
  const volume =
    typeof music?.volume === "number" ? music.volume : MUSIC_DEFAULTS.volume;

  return (
    <div className="music-panel">
      <p className="panel-description">
        Add one background track for this scene. It plays automatically when the
        marker is found in AR, and visitors can pause it with the music button.
      </p>

      {music && src ? (
        <>
          <div className="music-track">
            <span className="music-track-icon">
              <Music2 size={17} />
            </span>
            <span className="music-track-meta">
              <strong>{music.name}</strong>
              <small>
                {[
                  formatDuration(music.duration),
                  music.size ? sizeText(music.size) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <button
              type="button"
              className="music-track-remove"
              aria-label="Remove background music"
              title="Remove background music"
              onClick={() => onChange(null)}
            >
              <X size={14} />
            </button>
          </div>

          <audio
            className="music-preview"
            controls
            preload="metadata"
            src={src}
            aria-label="Background music preview"
          />

          <div className="music-options">
            <label className="music-switch">
              <input
                type="checkbox"
                checked={music.autoplay !== false}
                onChange={(e) => patch({ autoplay: e.target.checked })}
              />
              <span>
                <strong>Auto-play in AR</strong>
                <small>Starts as soon as this marker is found.</small>
              </span>
            </label>
            <label className="music-switch">
              <input
                type="checkbox"
                checked={music.loop !== false}
                onChange={(e) => patch({ loop: e.target.checked })}
              />
              <span>
                <strong>Loop the track</strong>
                <small>Repeat until the marker is lost.</small>
              </span>
            </label>
          </div>

          <div className="music-volume">
            <label className="field-label" htmlFor="music-volume">
              AR VOLUME
            </label>
            <input
              id="music-volume"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              aria-label="Background music volume"
              onChange={(e) => patch({ volume: Number(e.target.value) })}
            />
            <span>{Math.round(volume * 100)}%</span>
          </div>

          <button
            type="button"
            className="button secondary full"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <Upload size={15} />
            )}
            {busy ? "Saving music…" : "Replace track"}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="button primary full music-upload"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <Upload size={15} />
            )}
            {busy ? "Saving music…" : "Upload background music"}
          </button>
          <p className="music-empty-note">
            <Music2 size={15} />
            <span>
              MP3, M4A, WAV, OGG or WebM up to {MUSIC_LIMIT / 1024 / 1024} MB.
              One track per scene; it is included in your Publish bundle.
            </span>
          </p>
        </>
      )}

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      <input
        ref={input}
        type="file"
        hidden
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.oga,.webm,.aac"
        aria-label="Choose background music"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          upload(file);
        }}
      />
    </div>
  );
}
