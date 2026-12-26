// Where upgrades sit on each vehicle photo, in percent of the picture.
// Order: left side, right side, roof, ground, stripe height, then the serving window's left, right and top.
const place = (left, right, roof, ground, stripe, windowLeft, windowRight, windowTop) => ({
  left, right, roof, ground, stripe, windowLeft, windowRight, windowTop,
});

export const VEHICLE_FIT = {
  truck_01: place(9, 91, 22, 80, 60, 19, 49, 28),
  truck_02: place(3, 92, 23, 82, 60, 45, 79, 30),
  truck_03: place(5, 93, 21, 81, 59, 44, 78, 28),
  truck_04: place(3, 93, 16, 82, 57, 49, 85, 22),
  truck_05: place(14, 91, 16, 85, 63, 50, 84, 25),
  truck_06: place(20, 75, 18, 85, 62, 20, 76, 27),
  concession_trailer: place(11, 80, 24, 78, 62, 33, 64, 31),
  euro_street_trailer: place(25, 84, 22, 78, 61, 48, 82, 28),
  taqueria_trailer: place(23, 78, 22, 78, 61, 25, 63, 28),
  kei_kitchen_car: place(18, 74, 21, 80, 61, 53, 75, 28),
  electric_kitchen_van: place(12, 86, 26, 82, 59, 54, 75, 37),
  three_wheel_micro_truck: place(18, 73, 25, 78, 57, 49, 73, 31),
  food_trike: place(17, 74, 22, 78, 57, 51, 75, 27),
  food_cart: place(34, 70, 21, 79, 62, 20, 81, 28),
  solar_ecargo_cart: place(41, 71, 21, 79, 60, 32, 80, 29),
  open_kiosk: place(23, 78, 22, 80, 68, 23, 78, 34),
  prefab_kiosk_pod: place(21, 73, 24, 79, 63, 42, 75, 33),
  event_pod: place(16, 82, 20, 77, 66, 44, 80, 31),
  self_service_pod: place(26, 74, 20, 79, 69, 40, 63, 32),
  container_20ft: place(14, 82, 22, 79, 64, 40, 82, 32),
  container_40ft: place(10, 84, 26, 76, 62, 30, 86, 35),
};
