import test from "node:test";
import assert from "node:assert/strict";

import {
  clampPlacement,
  findFirstAvailablePosition,
  getEquipmentDimensions,
  placementCollides,
  rectanglesOverlap,
} from "./kitchenGeometry.mjs";

const griddle = { id: "griddle", w: 36, d: 24 };
const fryer = { id: "fryer", w: 12, d: 18 };
const equipmentById = { griddle, fryer };
const interior = { width: 84, depth: 48 };

test("quarter-turn rotations swap equipment dimensions", () => {
  assert.deepEqual(getEquipmentDimensions(griddle, 0), { width: 36, depth: 24 });
  assert.deepEqual(getEquipmentDimensions(griddle, 90), { width: 24, depth: 36 });
  assert.deepEqual(getEquipmentDimensions(griddle, 270), { width: 24, depth: 36 });
});

test("edge-touching rectangles do not overlap", () => {
  assert.equal(
    rectanglesOverlap(
      { x: 0, y: 0, width: 36, depth: 24 },
      { x: 36, y: 0, width: 12, depth: 18 },
    ),
    false,
  );
});

test("true intersections are detected", () => {
  assert.equal(
    rectanglesOverlap(
      { x: 0, y: 0, width: 36, depth: 24 },
      { x: 30, y: 6, width: 12, depth: 18 },
    ),
    true,
  );
});

test("placements snap to grid and remain inside the truck", () => {
  assert.deepEqual(
    clampPlacement({
      x: 83,
      y: 47,
      equipment: griddle,
      interior,
      gridSize: 6,
    }),
    { x: 48, y: 24, width: 36, depth: 24 },
  );
});

test("collision checks honor existing item rotation", () => {
  const placedEquipment = [{
    id: "placed-griddle",
    equipmentId: "griddle",
    x: 0,
    y: 0,
    rotation: 90,
  }];
  assert.equal(
    placementCollides({
      candidate: { x: 20, y: 30, width: 12, depth: 18 },
      placedEquipment,
      equipmentById,
    }),
    true,
  );
});

test("quick placement finds the first open grid position", () => {
  const placedEquipment = [{
    id: "placed-griddle",
    equipmentId: "griddle",
    x: 0,
    y: 0,
    rotation: 0,
  }];
  assert.deepEqual(
    findFirstAvailablePosition({
      equipment: fryer,
      placedEquipment,
      equipmentById,
      interior,
      gridSize: 6,
    }),
    { x: 36, y: 0, rotation: 0 },
  );
});

test("oversized equipment cannot be clamped or auto-placed", () => {
  const oversized = { id: "oversized", w: 120, d: 60 };
  assert.equal(clampPlacement({ x: 0, y: 0, equipment: oversized, interior }), null);
  assert.equal(
    findFirstAvailablePosition({
      equipment: oversized,
      placedEquipment: [],
      equipmentById,
      interior,
    }),
    null,
  );
});

test("a hood can hang over the griddle and is checked for coverage", async () => {
  const { findUncoveredHeat } = await import("./kitchenGeometry.mjs");
  const byId = {
    griddle_36: { id: "griddle_36", w: 36, d: 24, needsHood: true },
    hood_4ft: { id: "hood_4ft", w: 48, d: 30, overhead: true },
    hood_6ft: { id: "hood_6ft", w: 72, d: 30, overhead: true },
  };
  const griddle = { id: "g", equipmentId: "griddle_36", x: 0, y: 0, rotation: 0 };
  const interior = { width: 168, depth: 84 };

  assert.deepEqual(
    findFirstAvailablePosition({ equipment: byId.hood_4ft, placedEquipment: [griddle], equipmentById: byId, interior }),
    { x: 0, y: 0, rotation: 0 },
  );
  assert.equal(placementCollides({
    candidate: { x: 0, y: 0, width: 72, depth: 30 },
    candidateEquipment: byId.hood_6ft,
    placedEquipment: [{ id: "h", equipmentId: "hood_4ft", x: 0, y: 0 }],
    equipmentById: byId,
  }), true);

  const check = (hoodX) => findUncoveredHeat({
    placedEquipment: [griddle, { id: "h", equipmentId: "hood_4ft", x: hoodX, y: 0, rotation: 0 }],
    equipmentById: byId,
  }).length;
  assert.equal(check(0), 0);
  assert.equal(check(96), 1, "a hood at the other end of the truck does not count");
});
