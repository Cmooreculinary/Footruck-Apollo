// Inside size of every vehicle in the Paint Shop, in inches: width runs from front to back, depth from side to side.
// These are starting sizes to plan with. Two trucks of the same kind differ, so the screen asks owners to measure theirs.
// Checked against: step vans 14 to 18 ft long and about 7 ft wide (webstaurantstore.com/article/487), 20 ft box truck 19'6" x 7'8" (uhaul.com),
// Sprinter 170 173.6" x 70.4" (carexpert.co.nz), Transit and ProMaster cargo vans about 9'6" to 10' x 5'10" to 6'3" (uhaul.com, Ram brochure),
// 8.5 x 16 ft concession trailer (sleequipment.com), 20 and 40 ft containers 19'3" and 39'4" x 7'7.7" (dhl.com),
// kei truck beds about 78" x 55" (just4x4s.com.au), Cambro kiosk cart 85" x 33.5" (katom.com), city cart limit 8 x 4 ft (minneapolismn.gov).
// inside: false means the cook stands beside it, so there is no door, aisle or serving window to keep clear.
export const VEHICLE_SIZES = {
  truck_01: { width: 168, depth: 84, inside: true },
  truck_02: { width: 173, depth: 70, inside: true },
  truck_03: { width: 234, depth: 92, inside: true },
  truck_04: { width: 120, depth: 70, inside: true },
  truck_05: { width: 144, depth: 78, inside: true },
  truck_06: { width: 168, depth: 90, inside: true },
  concession_trailer: { width: 192, depth: 96, inside: true },
  euro_street_trailer: { width: 144, depth: 78, inside: true },
  taqueria_trailer: { width: 168, depth: 84, inside: true },
  kei_kitchen_car: { width: 78, depth: 55, inside: true },
  electric_kitchen_van: { width: 120, depth: 66, inside: true },
  three_wheel_micro_truck: { width: 72, depth: 54, inside: false },
  food_trike: { width: 48, depth: 32, inside: false },
  food_cart: { width: 84, depth: 34, inside: false },
  solar_ecargo_cart: { width: 60, depth: 36, inside: false },
  open_kiosk: { width: 120, depth: 96, inside: true },
  prefab_kiosk_pod: { width: 120, depth: 84, inside: true },
  event_pod: { width: 144, depth: 84, inside: true },
  self_service_pod: { width: 96, depth: 84, inside: true },
  container_20ft: { width: 231, depth: 91, inside: true },
  container_40ft: { width: 472, depth: 91, inside: true },
};

export const DEFAULT_VEHICLE = "truck_01";

// Kitchens saved before the builder knew the Paint Shop's vehicles. They keep the size they were drawn at.
export const OLD_KITCHEN_SIZES = {
  step_van_classic: { vehicle: "truck_01", width: 168, depth: 84 },
  step_van_modern: { vehicle: "truck_01", width: 192, depth: 84 },
  cargo_van: { vehicle: "truck_04", width: 120, depth: 66 },
  trailer: { vehicle: "concession_trailer", width: 192, depth: 84 },
  flatbed: { vehicle: "truck_06", width: 168, depth: 90 },
  vintage: { vehicle: "truck_05", width: 120, depth: 72 },
};
