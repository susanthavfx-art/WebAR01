import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

const ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

test("background music survives scene validation with safe references", async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { validateMusic, musicIsReady } = await vite.ssrLoadModule(
      "/src/lib/scene-music.js",
    );
    const { validateScene } = await vite.ssrLoadModule("/src/lib/projects.js");
    const audio = {
      url: `local:${ID}`,
      name: "theme.mp3",
      mime: "audio/mpeg",
      size: 1024,
      duration: 42.4,
    };

    const music = validateMusic(audio);
    assert.equal(music.url, audio.url);
    assert.equal(music.name, "theme.mp3");
    assert.equal(music.volume, 0.55);
    assert.equal(music.loop, true);
    assert.equal(music.autoplay, true);
    assert.equal(musicIsReady(music), true);

    assert.equal(validateMusic({ ...audio, volume: 9 }).volume, 1);
    const switched = validateMusic({ ...audio, loop: false, autoplay: false });
    assert.equal(switched.loop, false);
    assert.equal(switched.autoplay, false);

    assert.equal(validateMusic(null), null);
    assert.equal(validateMusic({ ...audio, mime: "video/mp4" }), null);
    assert.equal(validateMusic({ ...audio, url: "javascript:alert(1)" }), null);
    assert.equal(musicIsReady(null), false);

    assert.equal(validateScene({ objects: [], music }).music.url, audio.url);
    assert.equal(validateScene({ objects: [], music }).music.autoplay, true);
    const published = `published/${ID}/files/${ID}.mp3`;
    assert.equal(
      validateScene({ objects: [], music: { ...audio, url: published } }).music
        .url,
      published,
    );
    assert.equal(
      validateScene({ objects: [], music: { ...audio, mime: "video/mp4" } })
        .music,
      null,
    );
  } finally {
    await vite.close();
  }
});
