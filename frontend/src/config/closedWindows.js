// The "window closed" picture of each vehicle, made by scripts/closed_windows.py.
// All positions are in the 768 by 512 picture.
//   side:     the flat side a logo can fill, as left, top, right, bottom
//   openings: what is not there while the window is open, so nothing can be painted on it
//   shutters: an open cart or kiosk that shuts with roll-down shutters instead of a hatch
const PICTURE = { width: 768, height: 512 };
const view = (side, openings, shutters = false) => ({ side, openings, shutters });

export const CLOSED_WINDOWS = {
  truck_01: view([75, 132, 472, 315], [[[152, 148], [364, 148], [364, 278], [152, 278]], [[375, 165], [459, 165], [459, 278], [375, 278]]]),
  truck_02: view([322, 145, 665, 330], [[[350, 153], [598, 158], [598, 282], [350, 282]]]),
  truck_03: view([318, 125, 702, 315], [[[344, 146], [581, 150], [581, 273], [344, 275]]]),
  truck_04: view([346, 98, 674, 315], [[[376, 114], [645, 114], [645, 261], [376, 261]]]),
  truck_05: view([318, 112, 622, 345], [[[384, 136], [606, 140], [606, 268], [384, 266]]]),
  truck_06: view([250, 122, 562, 340], [[[246, 104], [562, 131], [566, 334], [242, 334]], [[156, 119], [239, 107], [239, 274], [152, 274]]], true),
  concession_trailer: view([95, 140, 525, 316], [[[261, 164], [484, 158], [484, 282], [261, 284]]]),
  euro_street_trailer: view([350, 132, 622, 312], [[[376, 146], [612, 160], [612, 267], [382, 270]]]),
  taqueria_trailer: view([186, 132, 524, 316], [[[222, 154], [477, 140], [477, 284], [222, 286]]]),
  kei_kitchen_car: view([392, 132, 562, 306], [[[406, 139], [557, 151], [557, 271], [406, 273]]]),
  electric_kitchen_van: view([388, 152, 640, 318], [[[412, 185], [576, 196], [576, 265], [412, 265]]]),
  three_wheel_micro_truck: view([380, 152, 550, 312], [[[385, 158], [543, 166], [543, 306], [385, 312]]]),
  food_trike: view([384, 124, 562, 312], [[[398, 134], [556, 146], [556, 251], [398, 251]]]),
  food_cart: view([338, 172, 524, 350], [[[337, 168], [523, 176], [523, 277], [337, 279]], [[270, 174], [326, 168], [326, 277], [268, 277]]], true),
  solar_ecargo_cart: view([388, 160, 536, 335], [[[387, 154], [535, 157], [535, 259], [387, 259]], [[322, 162], [377, 154], [377, 258], [320, 258]]], true),
  open_kiosk: view([312, 184, 588, 384], [[[312, 172], [586, 186], [586, 301], [312, 303]], [[188, 194], [296, 176], [296, 303], [186, 303]]], true),
  prefab_kiosk_pod: view([290, 152, 558, 365], [[[322, 167], [530, 181], [530, 290], [322, 292]]]),
  event_pod: view([270, 140, 614, 350], [[[341, 156], [561, 170], [561, 288], [341, 291]]]),
  container_20ft: view([274, 152, 618, 345], [[[302, 158], [582, 178], [582, 290], [302, 294]]]),
  container_40ft: view([208, 178, 640, 335], [[[226, 174], [386, 185], [386, 284], [226, 288]], [[402, 187], [520, 195], [520, 281], [402, 284]], [[534, 196], [626, 202], [626, 278], [534, 280]]]),
};

export const closedPhotoFor = (vehicleId) => `/trucks/closed/${vehicleId}.webp`;
export const closedPaintLayerFor = (vehicleId) => `/trucks/closed/paint/${vehicleId}.webp`;

/** Hides whatever sits where the open window is. Taps still reach it. */
export const openingMask = (openings) => {
  const holes = openings.map((points) => `M${points.map((point) => point.join(" ")).join("L")}Z`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PICTURE.width} ${PICTURE.height}" preserveAspectRatio="none"><path fill-rule="evenodd" d="M0 0H${PICTURE.width}V${PICTURE.height}H0Z${holes}"/></svg>`;
  const image = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  return { maskImage: image, maskSize: "100% 100%", WebkitMaskImage: image, WebkitMaskSize: "100% 100%" };
};

// A logo at size 1 is this share of the picture's width.
export const LOGO_WIDTH = 18;
export const LOGO_MAX_SCALE = 5;

/** The place and size that make a logo, given its width divided by its height, fill the side. */
export const fillSide = ([left, top, right, bottom], shape) => {
  const width = Math.min(right - left, (bottom - top) * shape) * 0.96;
  return {
    logoX: Math.round(((left + right) / 2 / PICTURE.width) * 100),
    logoY: Math.round(((top + bottom) / 2 / PICTURE.height) * 100),
    logoScale: Math.min(LOGO_MAX_SCALE, Math.max(0.5, Math.floor((width / PICTURE.width / (LOGO_WIDTH / 100)) * 10) / 10)),
    logoRotation: 0,
  };
};
