// Every vehicle people can pick, in the order it is shown. The ids are saved in designs and kitchens: never rename one.
export const VEHICLES = [
  { id: "truck_01", name: "Classic Step Van", category: "Trucks & Vans", photo: "/trucks/truck_01.webp", description: "Street food, BBQ, comfort food" },
  { id: "truck_02", name: "Modern Step Van", category: "Trucks & Vans", photo: "/trucks/truck_02.webp", description: "Coffee, juice, health food, desserts" },
  { id: "truck_03", name: "Large Box Truck", category: "Trucks & Vans", photo: "/trucks/truck_03.webp", description: "High-volume, catering, events" },
  { id: "truck_04", name: "Compact Truck", category: "Trucks & Vans", photo: "/trucks/truck_04.webp", description: "Urban tight spaces, lunch rush" },
  { id: "truck_05", name: "Retro Trailer", category: "Trailers", photo: "/trucks/truck_05.webp", description: "Premium, wine, artisan, brunch" },
  { id: "truck_06", name: "Open-Air Trailer", category: "Trailers", photo: "/trucks/truck_06.webp", description: "Farmers markets, festivals" },
  { id: "concession_trailer", name: "Concession Trailer", category: "Trailers", photo: "/trucks/formats/concession_trailer.webp", description: "Fairs, events, towable full kitchen" },
  { id: "euro_street_trailer", name: "Street-Food Trailer", category: "Trailers", photo: "/trucks/formats/euro_street_trailer.webp", description: "Markets, crepes, coffee, festivals" },
  { id: "taqueria_trailer", name: "Taqueria Trailer", category: "Trailers", photo: "/trucks/formats/taqueria_trailer.webp", description: "Tacos, grills, street corners" },
  { id: "kei_kitchen_car", name: "Kei Kitchen Car", category: "Trucks & Vans", photo: "/trucks/formats/kei_kitchen_car.webp", description: "Compact menus, narrow streets" },
  { id: "electric_kitchen_van", name: "Electric Kitchen Van", category: "Trucks & Vans", photo: "/trucks/formats/electric_kitchen_van.webp", description: "Quiet city service, short menus" },
  { id: "three_wheel_micro_truck", name: "Three-Wheel Micro Truck", category: "Carts & Trikes", photo: "/trucks/formats/three_wheel_micro_truck.webp", description: "Espresso, gelato, small events" },
  { id: "food_trike", name: "Food Trike", category: "Carts & Trikes", photo: "/trucks/formats/food_trike.webp", description: "Street food, markets, tight streets" },
  { id: "food_cart", name: "Mobile Food Cart", category: "Carts & Trikes", photo: "/trucks/formats/food_cart.webp", description: "Street food, snacks, sidewalks" },
  { id: "solar_ecargo_cart", name: "Solar E-Cargo Cart", category: "Carts & Trikes", photo: "/trucks/formats/solar_ecargo_cart.webp", description: "Coffee, snacks, pedestrian areas" },
  { id: "open_kiosk", name: "Open Kiosk", category: "Kiosks & Pods", photo: "/trucks/formats/open_kiosk.webp", description: "Home-style meals, counter service" },
  { id: "prefab_kiosk_pod", name: "Prefab Kiosk Pod", category: "Kiosks & Pods", photo: "/trucks/formats/prefab_kiosk_pod.webp", description: "Fixed spots, food parks, walk-up" },
  { id: "event_pod", name: "Event Pod", category: "Kiosks & Pods", photo: "/trucks/formats/event_pod.webp", description: "Hot climates, premium events" },
  { id: "self_service_pod", name: "Self-Service Pod", category: "Kiosks & Pods", photo: "/trucks/formats/self_service_pod.webp", description: "Grab-and-go, campuses, offices" },
  { id: "container_20ft", name: "20ft Container Kitchen", category: "Containers", photo: "/trucks/formats/container_20ft.webp", description: "Food parks, semi-permanent sites" },
  { id: "container_40ft", name: "40ft Container Hub", category: "Containers", photo: "/trucks/formats/container_40ft.webp", description: "Multi-window, high-volume sites" },
];

// Named under the headline on the home page. Each one can be picked: it is in a name above.
export const OTHER_KINDS = ["Food cart", "Kiosk", "Food trailer", "Concession trailer", "Food trike", "Event pod", "Container kitchen"];

export const vehicleById = Object.fromEntries(VEHICLES.map((vehicle) => [vehicle.id, vehicle]));
