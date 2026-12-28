import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { CLOSED_WINDOWS, LOGO_MAX_SCALE, LOGO_WIDTH, closedPaintLayerFor, closedPhotoFor, fillSide, openingMask } from "../config/closedWindows.js";
import { VEHICLES } from "../config/vehicles.js";

const publicFile = (path) => new URL(`../../public${path}`, import.meta.url);

test("every vehicle with a serving window has its closed picture and paint layer", () => {
  const ids = VEHICLES.map((vehicle) => vehicle.id);
  // The self-service pod has glass doors and nothing to close.
  assert.deepEqual(Object.keys(CLOSED_WINDOWS).sort(), ids.filter((id) => id !== "self_service_pod").sort());
  for (const id of Object.keys(CLOSED_WINDOWS)) {
    assert.ok(existsSync(publicFile(closedPhotoFor(id))), `${id} photo`);
    assert.ok(existsSync(publicFile(closedPaintLayerFor(id))), `${id} paint layer`);
  }
});

test("a logo that fills the side stays on the side, whatever its shape", () => {
  for (const [id, { side: [left, top, right, bottom] }] of Object.entries(CLOSED_WINDOWS)) {
    for (const shape of [0.4, 1, 2, 6]) {
      const { logoX, logoY, logoScale } = fillSide([left, top, right, bottom], shape);
      const width = (logoScale * LOGO_WIDTH * 768) / 100;
      if (logoScale > 0.5) {
        assert.ok(width <= right - left && width / shape <= bottom - top, `${id} at ${shape}`);
      }
      assert.ok(logoScale <= LOGO_MAX_SCALE);
      assert.ok(Math.abs((logoX / 100) * 768 - (left + right) / 2) < 4 && Math.abs((logoY / 100) * 512 - (top + bottom) / 2) < 3);
    }
  }
});

test("the open window hides only itself", () => {
  const { maskImage } = openingMask([[[10, 10], [20, 10], [20, 20]]]);
  assert.match(decodeURIComponent(maskImage), /evenodd" d="M0 0H768V512H0ZM10 10L20 10L20 20Z"/);
});
