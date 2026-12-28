// The simulated capital and truck upgrades, the same as the server's (backend/server.py TRUCK_UPGRADES).
// A test keeps the two in step. This is pretend money: nothing here is ever charged.
export const STARTING_CAPITAL = 10_000;

// "used" says whether a design, in the shape the server stores, includes the upgrade.
export const TRUCK_UPGRADES = [
  { id: "lettering", name: "Truck lettering", cost: 2_000, used: (design) => Boolean(design.lettering_font) },
  { id: "logo", name: "Logo placement", cost: 2_000, used: (design) => Boolean(design.logo_url) },
  { id: "stripe", name: "Racing stripe", cost: 1_500, used: (design) => Boolean(design.accessories?.includes("racing_stripe")) },
  { id: "awning", name: "Awning", cost: 2_500, used: (design) => Boolean(design.awning) },
  { id: "underglow", name: "LED underglow", cost: 2_500, used: (design) => Boolean(design.accessories?.includes("led_underglow")) },
  { id: "sign", name: "Roof sign", cost: 3_500, used: (design) => Boolean(design.accessories?.includes("roof_signage")) },
  { id: "wrap", name: "Pattern wrap", cost: 6_000, used: (design) => ![null, undefined, "", "none"].includes(design.wrap_id) },
];
