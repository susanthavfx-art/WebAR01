import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

async function load() {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  const shapes = await vite.ssrLoadModule("/src/lib/shapes.js");
  const projects = await vite.ssrLoadModule("/src/lib/projects.js");
  return { vite, shapes, projects };
}

test("Christmas Tree shape is registered, tall and festive", async () => {
  const { vite, shapes } = await load();
  try {
    const tree = shapes.SHAPES.find((s) => s.id === "prim:christmas-tree");
    assert.ok(tree, "prim:christmas-tree shape should exist");
    assert.equal(tree.category, "Holiday");
    assert.equal(tree.height, 6, "tree should be ~6 studio units tall");
    assert.ok(
      shapes.SHAPE_CATEGORIES.includes("Holiday"),
      "Holiday category should exist",
    );
    // Building the tree must not throw and must produce geometry.
    const group = shapes.createShape("prim:christmas-tree");
    assert.ok(group.children.length, "tree group should have children");
    let meshes = 0;
    group.traverse((o) => {
      if (o.isMesh) meshes += 1;
    });
    assert.ok(meshes > 10, `tree should have many parts, got ${meshes}`);
  } finally {
    await vite.close();
  }
});

test("Object scale cap is raised so a tree can reach ~6 ft", async () => {
  const { vite, projects } = await load();
  try {
    const id = crypto.randomUUID();
    const base = {
      id,
      assetId: "prim:christmas-tree",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: 6,
    };
    const scene = projects.validateScene({ objects: [base] });
    assert.equal(scene.objects[0].scale, 6, "scale 6 must be accepted");

    const tooBig = projects.validateScene({
      objects: [{ ...base, id: crypto.randomUUID(), scale: 9 }],
    });
    assert.equal(
      tooBig.objects[0].scale,
      6,
      "scale above the cap is clamped to 6",
    );
  } finally {
    await vite.close();
  }
});

test("Scene marker orientation defaults to flat and accepts wall", async () => {
  const { vite, projects } = await load();
  try {
    assert.equal(
      projects.newScene().markerOrientation,
      "flat",
      "new scenes default to flat",
    );
    const flat = projects.validateScene({
      objects: [{ id: "a", assetId: "prim:cube", position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }],
    });
    assert.equal(flat.markerOrientation, "flat", "defaults to flat");

    const wall = projects.validateScene({
      markerOrientation: "wall",
      objects: [{ id: "a", assetId: "prim:cube", position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }],
    });
    assert.equal(
      wall.markerOrientation,
      "wall",
      "wall orientation is preserved",
    );

    const bad = projects.validateScene({
      markerOrientation: "ceiling",
      objects: [{ id: "a", assetId: "prim:cube", position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }],
    });
    assert.equal(
      bad.markerOrientation,
      "flat",
      "unknown orientations fall back to flat",
    );
  } finally {
    await vite.close();
  }
});
