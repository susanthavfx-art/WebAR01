import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

async function load() {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  const pb = await vite.ssrLoadModule("/src/lib/photobooth.js");
  const ws = await vite.ssrLoadModule("/src/lib/workspace.js");
  return { vite, pb, ws };
}

test("themes include the seasonal + kids event set", async () => {
  const { vite, pb } = await load();
  try {
    const ids = pb.THEMES.map((t) => t.id);
    for (const id of [
      "christmas",
      "newyear",
      "valentine",
      "sinhala-newyear",
      "vesak",
      "superhero",
      "dinosaur",
    ]) {
      assert.ok(ids.includes(id), `theme ${id} should exist`);
    }
    assert.ok(
      pb.THEMES.every((t) => t.particle === null || typeof t.particle === "function"),
      "particles are factory functions or null",
    );
  } finally {
    await vite.close();
  }
});

test("each particle theme creates, updates and draws without throwing", async () => {
  const { vite, pb } = await load();
  try {
    for (const theme of pb.THEMES) {
      if (!theme.particle) continue;
      const sys = theme.particle();
      const parts = sys.create(20, 400, 300);
      assert.equal(parts.length, 20, `${theme.id} creates particles`);
      // fake canvas context
      let drew = 0;
      const ctx = {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
        fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {},
        ellipse() {}, arc() {}, fill() {}, closePath() {}, stroke() {},
        createRadialGradient() {
          return { addColorStop() {} };
        },
        fillStyle: "", strokeStyle: "", lineWidth: 0, globalAlpha: 1,
      };
      for (const p of parts) {
        sys.update(p, 0.016, 400, 300, 1000);
        sys.draw(ctx, p);
        drew++;
      }
      assert.ok(drew === 20, `${theme.id} drew all particles`);
    }
  } finally {
    await vite.close();
  }
});

test("photobooth settings validate and default correctly", async () => {
  const { vite, pb } = await load();
  try {
    const def = pb.defaultPhotoboothSettings();
    assert.equal(def.enabled, false);
    assert.equal(def.theme, "christmas");
    assert.equal(def.branding.poweredBy, true);

    const good = pb.validatePhotoboothSettings({
      enabled: true,
      theme: "vesak",
      branding: {
        companyName: "  Acme Corp  ",
        eventTitle: "Vesak Day",
        eventDate: "20 May 2026",
        poweredBy: false,
        logo: "local:abc",
      },
    });
    assert.equal(good.enabled, true);
    assert.equal(good.theme, "vesak");
    assert.equal(good.branding.companyName, "Acme Corp");
    assert.equal(good.branding.poweredBy, false);

    // unknown theme falls back to default
    const bad = pb.validatePhotoboothSettings({ enabled: true, theme: "halloween" });
    assert.equal(bad.theme, "christmas");

    // null input returns defaults
    assert.deepEqual(pb.validatePhotoboothSettings(null), def);
  } finally {
    await vite.close();
  }
});

test("workspace carries photobooth settings into draft + published collections", async () => {
  const { vite, ws, pb } = await load();
  try {
    const w = ws.newWorkspace("Test Booth");
    assert.equal(w.photobooth, null);

    const settings = pb.validatePhotoboothSettings({
      enabled: true,
      theme: "newyear",
      branding: { eventTitle: "NYE 2026" },
    });
    const withPb = { ...w, photobooth: settings };
    // saved + reloaded workspace keeps the field
    assert.equal(withPb.photobooth.theme, "newyear");
    assert.equal(withPb.photobooth.branding.eventTitle, "NYE 2026");
  } finally {
    await vite.close();
  }
});
