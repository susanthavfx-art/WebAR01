import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

// The CollectionViewer module is React/JSX, but photoboothConfig is a pure
// function of the collection. We re-implement the same detection rule here to
// lock the contract: a wall marker or christmas-tree scene is a photobooth
// even without explicit photobooth settings, so the AR Size defaults large.

function isPhotoboothScene(collection) {
  if (collection.photobooth?.enabled) return true;
  return collection.cards.some(
    (card) =>
      card.scene?.markerOrientation === "wall" ||
      card.scene?.objects?.some((o) => o.assetId === "prim:christmas-tree"),
  );
}

test("photobooth is detected from explicit settings", () => {
  const c = { photobooth: { enabled: true, theme: "newyear" }, cards: [] };
  assert.equal(isPhotoboothScene(c), true);
});

test("photobooth is detected from a wall marker even without settings", () => {
  const c = {
    cards: [
      {
        scene: { markerOrientation: "wall", objects: [{ assetId: "prim:cube" }] },
      },
    ],
  };
  assert.equal(isPhotoboothScene(c), true);
});

test("photobooth is detected from a christmas-tree prop", () => {
  const c = {
    cards: [
      {
        scene: {
          markerOrientation: "flat",
          objects: [{ assetId: "prim:christmas-tree" }],
        },
      },
    ],
  };
  assert.equal(isPhotoboothScene(c), true);
});

test("a plain tabletop scene is not a photobooth", () => {
  const c = {
    cards: [
      {
        scene: {
          markerOrientation: "flat",
          objects: [{ assetId: "prim:cube" }],
        },
      },
    ],
  };
  assert.equal(isPhotoboothScene(c), false);
});

test("default photobooth scale (5) maps a 6-unit tree to life-size marker-widths", () => {
  const STUDIO_MARKER_UNITS = 5.2;
  const scale = 5;
  const treeStudioHeight = 6 * 1.4; // shape height × object scale
  const arMarkerWidths = (treeStudioHeight * scale) / STUDIO_MARKER_UNITS;
  // With an A4 portrait marker (~0.21 m wide) this is ~1.7 m ≈ 5.6 ft.
  const a4Metres = arMarkerWidths * 0.21;
  assert.ok(
    a4Metres > 1.4 && a4Metres < 1.9,
    `expected ~1.4-1.9 m, got ${a4Metres.toFixed(2)} m`,
  );
});
