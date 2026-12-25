import { validateMedia } from "./lesson-cards";

// Background music belongs to one scene. It is stored with the scene (like
// Lesson boxes), bundled into the Publish package, and played in the AR viewer
// when that scene's marker is found.
export const MUSIC_LIMIT = 20 * 1024 * 1024;
export const MUSIC_DEFAULTS = { loop: true, volume: 0.55, autoplay: true };

export function validateMusic(input) {
  if (!input || typeof input !== "object") return null;
  const name =
    typeof input.name === "string" && input.name.trim()
      ? input.name.trim()
      : "Background music";
  const media = validateMedia({ ...input, name }, "audio");
  if (!media) return null;
  const volume =
    typeof input.volume === "number" && Number.isFinite(input.volume)
      ? Math.max(0, Math.min(1, input.volume))
      : MUSIC_DEFAULTS.volume;
  return {
    ...media,
    loop: input.loop !== false,
    volume: Math.round(volume * 100) / 100,
    autoplay: input.autoplay !== false,
  };
}

export const musicIsReady = (music) => !!validateMusic(music)?.url;
