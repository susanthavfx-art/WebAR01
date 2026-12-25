import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { resolveResourceUrl } from "../lib/local-files";
import { MUSIC_DEFAULTS } from "../lib/scene-music";

// The in-AR background music control. It tries to auto-play as soon as the
// scene is active; when a browser blocks sound without a gesture the button
// stays on screen so the visitor can start the music with one tap.
export default function SceneMusic({ music, active }) {
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const audioRef = useRef(null);
  const src = music?.url ? resolveResourceUrl(music.url) : "";

  useEffect(() => {
    if (!src) return;
    const audio = new Audio(src);
    audio.loop = music.loop !== false;
    audio.volume =
      typeof music.volume === "number" ? music.volume : MUSIC_DEFAULTS.volume;
    audio.preload = "auto";
    audioRef.current = audio;
    return () => {
      audio.pause();
      audio.src = "";
      if (audioRef.current === audio) audioRef.current = null;
    };
  }, [src, music?.loop, music?.volume]);

  const start = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const result = audio.play();
    if (!result?.then) {
      setPlaying(true);
      setBlocked(false);
      return;
    }
    result
      .then(() => {
        setPlaying(true);
        setBlocked(false);
      })
      .catch(() => {
        setPlaying(false);
        setBlocked(true);
      });
  };

  const stop = () => {
    audioRef.current?.pause();
    setPlaying(false);
  };

  useEffect(() => {
    if (!active || music?.autoplay === false) {
      stop();
      return;
    }
    start();
    // Only the scene activation (and the track itself) should restart playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, src, music?.autoplay]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) audioRef.current?.pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (!music || !src) return null;

  return (
    <button
      type="button"
      className={`ar-music ${playing ? "playing" : ""} ${
        blocked ? "blocked" : ""
      }`}
      aria-label={`${playing ? "Pause" : "Play"} background music ${music.name}`}
      aria-pressed={playing}
      title={music.name}
      onClick={() => (playing ? stop() : start())}
    >
      <span className="ar-music-icon">
        {playing ? <Pause size={15} /> : <Play size={15} />}
      </span>
      <span className="ar-music-label">
        {blocked ? "Play music" : playing ? "Music on" : "Play music"}
      </span>
    </button>
  );
}
