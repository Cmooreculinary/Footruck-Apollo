// One list of equipment for the Equipment Showroom and the Kitchen Builder, so sizes and prices always agree.
// Sizes are inches: w side to side, d front to back, h high, rounded up to the larger common model.
// price is a typical price, rounded; low and high are the store listings it comes from, checked on PRICES_CHECKED.
// Where each number comes from: docs/equipment-sources.md. Change a number only with a new listing.
//
// Ids are saved in people's kitchens and lists: never rename one. `was` holds older ids for the same thing.
// level: "floor" stands on the floor. "counter" sits on a table, stand or fridge. "overhead" hangs from the wall or ceiling.
//        "low" is short enough to slide under a sink or table. "off" is part of the truck but takes no floor space.
//        No level: a hand tool or a whole vehicle, which is not placed in a kitchen.
// surface: counter pieces can sit on it ("all"), or only ones that stay cool ("cool"). open: low pieces fit underneath.
// tall: would block the serving window. hood: makes heat or grease that needs a hood. must: needed almost everywhere;
// where several sizes do the same job they share a text, like "a fresh water tank", and one of them is enough.
export const PRICES_CHECKED = "2026-12-27";
export const PRICE_NOTE = "Typical prices from store listings, checked December 2026. Delivery, tax and installation are extra. Not a quote.";

export const EQUIPMENT_CATEGORIES = [
  { id: "vehicles", name: "Trucks & Trailers", intro: "What everything else goes into. Pick one." },
  { id: "cooking", name: "Cooking", intro: "Griddles, fryers, burners and ovens." },
  { id: "cold", name: "Cold Storage", intro: "Fridges, freezers, prep tables and ice." },
  { id: "prep", name: "Tables & Shelves", intro: "Where you work and where things go." },
  { id: "water", name: "Sinks & Water", intro: "The first thing a health inspector looks at." },
  { id: "air", name: "Hoods & Fire Safety", intro: "Pulls out smoke and heat, and stops a grease fire." },
  { id: "drinks", name: "Drinks", intro: "Coffee, tea, soda and frozen treats." },
  { id: "serving", name: "Window & Serving", intro: "Keeping food hot, taking orders, getting paid." },
  { id: "power", name: "Power & Lights", intro: "Generators, batteries, outlets and lights." },
  { id: "tools", name: "Pans & Tools", intro: "Small things you will want on day one." },
];

// Trade words that show up in store listings, in plain English.
export const GLOSSARY = {
  BTU: "How much heat a gas burner makes. More BTU cooks faster and burns more gas.",
  CFM: "How much air a fan moves each minute.",
  "Type I hood": "A hood made for grease and smoke. Frying and grilling need this kind.",
  GVWR: "The most a truck may weigh with everything and everyone in it.",
  NSF: "A mark that says a product meets food-safety standards. Many inspectors look for it.",
  "Class K": "The kind of fire extinguisher made for cooking oil.",
  GFCI: "An outlet that shuts off fast if it gets wet.",
  "Make-up air": "Fresh air brought in to replace what the hood pulls out.",
};

export const EQUIPMENT = [
  // Trucks & Trailers
  { id: "ch-1", cat: "vehicles", tier: "low", art: "vehicle", photo: "/trucks/truck_01.webp", name: "Step Van, used and empty", price: 35000, low: 31000, high: 40000, size: "about 14 × 7 ft inside", what: "The classic food truck. You can stand up and walk through it.", tip: "Price is for one with a lot of miles. Have a mechanic look before you pay.", words: "food truck bread truck walk-in" },
  { id: "ch-2", cat: "vehicles", tier: "mid", art: "vehicle", photo: "/trucks/truck_03.webp", name: "Step Van, newer and longer, empty", price: 55000, low: 54995, high: 75000, size: "about 16 × 7 ft inside", what: "More room for a bigger line, and fewer miles on it.", tip: "New ones with a food truck body start around $75,000.", words: "food truck bread truck walk-in" },
  { id: "ch-3", cat: "vehicles", tier: "low", art: "vehicle", photo: "/trucks/truck_04.webp", name: "High-Roof Cargo Van, used and empty", price: 38000, low: 21000, high: 42000, size: "about 10 × 5½ ft inside", what: "Easy to drive and park. Good for coffee or a short menu.", tip: "Two people working inside is tight.", words: "food truck sprinter transit" },
  { id: "ch-4", cat: "vehicles", tier: "low", art: "vehicle", photo: "/trucks/chassis_isuzu_cab_forward.webp", name: "Box Truck, used and empty", price: 25000, low: 18500, high: 39500, size: "about 14 × 7½ ft inside", what: "Lots of space for the money, with straight walls that are easy to build on.", tip: "You will cut your own serving window and door.", words: "food truck moving truck" },
  { id: "ch-7", cat: "vehicles", tier: "low", art: "vehicle", photo: "/trucks/formats/concession_trailer.webp", name: "Concession Trailer, new and empty", price: 27500, low: 25000, high: 45000, size: "8½ × 16 ft", what: "A food trailer with a window, ready for your own equipment.", tip: "You need a truck strong enough to pull it. Used ones start around $6,000.", words: "food trailer cart booth" },
  { id: "ch-8", cat: "vehicles", tier: "mid", art: "vehicle", photo: "/trucks/formats/taqueria_trailer.webp", name: "Concession Trailer, new, with a kitchen", price: 53000, low: 30000, high: 120000, size: "8½ × 16 ft", what: "Comes with sinks, hood and cooking gear already in it.", tip: "Do not add the same gear to your list twice.", words: "food trailer cart booth" },
  { id: "ch-5", cat: "vehicles", tier: "mid", art: "vehicle", photo: "/trucks/truck_05.webp", name: "Aluminum Camper-Style Trailer", price: 40000, low: 22400, high: 74800, size: "about 16 × 7 ft", what: "The shiny round look people take pictures of.", tip: "Curved walls make it harder to fit square equipment.", words: "food trailer" },
  { id: "ch-6", cat: "vehicles", tier: "mid", art: "vehicle", photo: "/trucks/chassis_vintage_vw.webp", name: "Vintage Van, converted", price: 47000, low: 35000, high: 75000, size: "about 10 × 6 ft inside", what: "A crowd-puller for coffee, drinks and events.", tip: "Parts can be hard to find. Budget for repairs.", words: "food truck coffee van" },

  // Cooking
  { id: "griddle_24", was: ["ck-2"], cat: "cooking", tier: "low", art: "griddle", name: '24" Flat-Top Griddle', price: 1200, low: 679, high: 3489, w: 24, d: 30, h: 17, level: "counter", hood: true, needs: ["gas", "hood"], what: "Burgers, eggs, onions, quesadillas. Enough for a short menu.", tip: "Sits on a stand or a chef base.", words: "grill plancha flat top flattop burger comal" },
  { id: "griddle_36", cat: "cooking", tier: "low", art: "griddle", name: '36" Flat-Top Griddle', price: 1250, low: 589, high: 2049, w: 36, d: 32, h: 17, level: "counter", hood: true, needs: ["gas", "hood"], what: "The workhorse of most burger, breakfast and taco trucks.", tip: "Sits on a stand or a chef base.", words: "grill plancha flat top flattop burger comal" },
  { id: "griddle_48", cat: "cooking", tier: "mid", art: "griddle", name: '48" Flat-Top Griddle', price: 1300, low: 1089, high: 1469, w: 48, d: 29, h: 17, level: "counter", hood: true, needs: ["gas", "hood"], what: "Room to cook two things at once in a long line.", tip: "Sits on two 24-inch stands or a long chef base.", words: "grill plancha flat top flattop burger comal" },
  { id: "ck-1", cat: "cooking", tier: "top", art: "griddle", name: '36" Chrome Griddle', price: 2050, low: 2049, high: 8077, w: 36, d: 32, h: 17, level: "counter", hood: true, needs: ["gas", "hood"], what: "Gives off less heat into the truck and wipes clean faster than steel.", tip: "Scrape it gently. Chrome scratches.", words: "grill plancha flat top flattop burger comal" },
  { id: "charbroiler_24", cat: "cooking", tier: "low", art: "charbroiler", name: '24" Charbroiler', price: 650, low: 390, high: 2297, w: 24, d: 31, h: 17, level: "counter", hood: true, needs: ["gas", "hood"], what: "Open flame and grill marks for burgers, chicken and steak.", tip: "Makes a lot of smoke. Tell the hood installer you have one.", words: "grill bbq broiler barbecue" },
  { id: "charbroiler_36", cat: "cooking", tier: "low", art: "charbroiler", name: '36" Charbroiler', price: 900, low: 500, high: 939, w: 36, d: 31, h: 17, level: "counter", hood: true, needs: ["gas", "hood"], what: "Open-flame grilling for a busy line.", tip: "Makes a lot of smoke. Tell the hood installer you have one.", words: "grill bbq broiler barbecue" },
  { id: "ck-4", cat: "cooking", tier: "low", art: "fryer", name: "Countertop Fryer (30 lb)", price: 1100, low: 1079, high: 1139, w: 17, d: 29, h: 30, level: "counter", hood: true, needs: ["gas", "hood"], what: "Fries and wings as a side, not the main thing.", tip: "The pounds are how much oil it holds.", words: "deep fryer fries" },
  { id: "fryer_single", cat: "cooking", tier: "low", art: "fryer", name: "Floor Fryer (40 lb)", price: 1100, low: 819, high: 1412, w: 16, d: 31, h: 48, level: "floor", tall: true, hood: true, needs: ["gas", "hood"], what: "Fries, wings, fish and funnel cake, order after order.", tip: "Leave space between hot oil and an open flame. Fire rules say how much.", words: "deep fryer fries" },
  { id: "fryer_double", was: ["ck-3"], cat: "cooking", tier: "mid", art: "fryer2", name: "Two Floor Fryers (40 lb each)", price: 2200, low: 1638, high: 2824, w: 31, d: 31, h: 48, level: "floor", tall: true, hood: true, needs: ["gas", "hood"], what: "One for fries, one for fish or chicken, so flavors and allergens stay apart.", tip: "Leave space between hot oil and an open flame. Fire rules say how much.", words: "deep fryer fries double" },
  { id: "range_2burner", cat: "cooking", tier: "low", art: "burners2", name: "2-Burner Hot Plate", price: 1000, low: 847, high: 1165, w: 13, d: 33, h: 14, level: "counter", hood: true, needs: ["gas", "hood"], what: "Sauces, soups and boiling water in a small space.", tip: "Sits on a stand or table.", words: "stove range burner" },
  { id: "ck-7", cat: "cooking", tier: "mid", art: "burners4", name: "4-Burner Hot Plate", price: 1200, low: 878, high: 1767, w: 24, d: 33, h: 14, level: "counter", hood: true, needs: ["gas", "hood"], what: "Four pans going at once, without an oven below.", tip: "Sits on a stand or table.", words: "stove range burner" },
  { id: "range_4burner", cat: "cooking", tier: "mid", art: "burners4", name: "4-Burner Range with Oven", price: 1800, low: 1199, high: 4663, w: 24, d: 34, h: 61, level: "floor", tall: true, hood: true, needs: ["gas", "hood"], what: "Burners on top and an oven below, in two feet of wall.", tip: "The height includes the back shelf.", words: "stove burner" },
  { id: "range_6burner", cat: "cooking", tier: "mid", art: "burners6", name: "6-Burner Range with Oven", price: 2000, low: 1299, high: 4663, w: 36, d: 34, h: 61, level: "floor", tall: true, hood: true, needs: ["gas", "hood"], what: "For menus with sauces, pasta or stews.", tip: "The height includes the back shelf.", words: "stove burner" },
  { id: "ck-8", cat: "cooking", tier: "low", art: "wok", name: "Wok Range", price: 550, low: 549, high: 550, w: 18, d: 24, h: 35, level: "floor", hood: true, needs: ["gas", "hood"], what: "Very high heat for stir-fry and fried rice.", tip: "Uses a lot of gas. Size your tanks for it.", words: "stove burner asian stir fry" },
  { id: "convection_half", was: ["ck-6"], cat: "cooking", tier: "low", art: "oven", name: "Half-Size Convection Oven", price: 900, low: 390, high: 1657, w: 24, d: 26, h: 20, level: "counter", hood: true, needs: ["power", "hood"], what: "Bakes and roasts on small trays. Plugs in.", tip: "Some places let you bake without a hood. Ask your inspector.", words: "baking bread cookies" },
  { id: "convection_full", cat: "cooking", tier: "mid", art: "oven", name: "Full-Size Convection Oven", price: 4500, low: 2249, high: 6478, w: 41, d: 42, h: 57, level: "floor", tall: true, hood: true, needs: ["gas", "power", "hood"], what: "Full sheet pans of biscuits, chicken or trays of anything.", tip: "Takes half the width of most trucks. Check the walkway.", words: "baking bread" },
  { id: "pizza_deck", cat: "cooking", tier: "mid", art: "pizza", name: 'Countertop Deck Oven, 36"', price: 3500, low: 2574, high: 8115, w: 37, d: 27, h: 29, level: "counter", hood: true, needs: ["gas", "hood"], what: "Pizza and flatbread on a hot stone deck.", tip: "Heavy. Put it on a stand made for the weight.", words: "pizza oven" },
  { id: "ck-10", cat: "cooking", tier: "top", art: "conveyor", name: "Conveyor Oven", price: 5800, low: 5499, high: 11317, w: 36, d: 33, h: 19, level: "counter", needs: ["240-volt power"], what: "Pizza and subs ride through on a belt and come out the same every time.", tip: "The listed models are ventless. Your area may still want a hood.", words: "pizza oven belt sub" },
  { id: "ck-5", cat: "cooking", tier: "top", art: "microwave", name: "Rapid-Cook Oven", price: 13700, low: 13700, high: 13717, w: 16, d: 30, h: 25, level: "counter", needs: ["240-volt power"], what: "Toasts sandwiches and wings in a minute or two, with no open flame.", tip: "Built to run without a hood. Ask your inspector if they accept that.", words: "turbochef fast oven toaster" },
  { id: "ck-9", cat: "cooking", tier: "top", art: "woodoven", name: 'Wood-Fired Pizza Oven, 48"', price: 7700, low: 7699, high: 7700, w: 48, d: 48, level: "floor", tall: true, hood: true, needs: ["hood"], what: "The real thing: hot, fast, and a show for the line.", tip: "Very heavy, and wood has its own fire rules. Ask the fire inspector before you buy.", words: "pizza oven wood" },
  { id: "ck-11", cat: "cooking", tier: "mid", art: "broiler", name: "Salamander Broiler", price: 2100, low: 2100, high: 2120, w: 24, d: 21, h: 19, level: "counter", hood: true, needs: ["gas", "hood"], what: "Heat from above to melt cheese and brown the top.", tip: "Often hung on the wall above the burners.", words: "broiler melt cheese" },
  { id: "ck-12", cat: "cooking", tier: "low", art: "roller", name: "Hot Dog Roller Grill", price: 250, low: 248, high: 250, w: 23, d: 16, h: 9, level: "counter", needs: ["power"], what: "Keeps hot dogs and sausages turning and ready.", tip: "Slow to heat cold ones. Start it early.", words: "hot dog sausage" },
  { id: "microwave", cat: "cooking", tier: "low", art: "microwave", name: "Commercial Microwave", price: 490, low: 358, high: 626, w: 23, d: 19, h: 14, level: "counter", needs: ["power"], what: "Melts, warms and reheats fast.", tip: "A home microwave is not built for all-day use.", words: "reheat" },

  // Cold Storage
  { id: "undercounter_fridge_1", was: ["rf-2"], cat: "cold", tier: "low", art: "fridge", name: "Under-Counter Fridge, 1 door", price: 1250, low: 1199, high: 2524, w: 28, d: 32, h: 36, level: "floor", surface: "cool", cold: true, needs: ["power"], what: "Keeps one station's food cold, right where you use it.", tip: "The top can hold a microwave or register, not a hot griddle.", words: "refrigerator cooler" },
  { id: "undercounter_fridge_2", was: ["rf-3"], cat: "cold", tier: "mid", art: "fridge2", name: "Under-Counter Fridge, 2 doors", price: 1500, low: 1439, high: 1500, w: 48, d: 30, h: 36, level: "floor", surface: "cool", cold: true, needs: ["power"], what: "A full day of meat and vegetables, with counter space on top.", tip: "The top can hold a microwave or register, not a hot griddle.", words: "refrigerator cooler" },
  { id: "undercounter_freezer", was: ["rf-5"], cat: "cold", tier: "low", art: "freezer", name: "Under-Counter Freezer", price: 1300, low: 1249, high: 1359, w: 27, d: 30, h: 36, level: "floor", surface: "cool", needs: ["power"], what: "Fries, patties and ice cream.", tip: "Holds about 5½ cubic feet.", words: "frozen" },
  { id: "sandwich_prep_48", was: ["rf-1"], cat: "cold", tier: "mid", art: "prep", name: 'Sandwich Prep Table, 48"', price: 1350, low: 1319, high: 4517, w: 48, d: 31, h: 43, level: "floor", cold: true, needs: ["power"], what: "Cold toppings on top, fridge below, cutting board in front.", tip: "Close the lid between rushes so the toppings stay cold.", words: "fridge refrigerator salad topping" },
  { id: "sandwich_prep_60", cat: "cold", tier: "mid", art: "prep", name: 'Sandwich Prep Table, 60"', price: 1690, low: 1689, high: 1699, w: 61, d: 31, h: 43, level: "floor", cold: true, needs: ["power"], what: "More toppings and room for two people to build orders.", tip: "Close the lid between rushes so the toppings stay cold.", words: "fridge refrigerator salad topping" },
  { id: "rf-9", cat: "cold", tier: "mid", art: "prep", name: 'Pizza Prep Table, 60"', price: 3000, low: 2219, high: 6223, w: 61, d: 37, h: 45, level: "floor", cold: true, needs: ["power"], what: "A deeper board for stretching and topping dough.", tip: "Three feet deep. Check the walkway behind you.", words: "fridge refrigerator" },
  { id: "pizza_prep", cat: "cold", tier: "mid", art: "prep", name: 'Pizza Prep Table, 67"', price: 3200, low: 2599, high: 6517, w: 68, d: 37, h: 45, level: "floor", cold: true, needs: ["power"], what: "Two people topping pizzas side by side.", tip: "Three feet deep. Check the walkway behind you.", words: "fridge refrigerator" },
  { id: "rf-4", cat: "cold", tier: "mid", art: "chefbase", name: 'Chef Base, 48"', price: 1520, low: 1519, high: 1520, w: 49, d: 33, h: 26, level: "floor", surface: "all", cold: true, needs: ["power"], what: "Cold drawers below, your griddle on top. Saves the most space in a truck.", tip: "Made to hold hot equipment, unlike a normal fridge.", words: "refrigerator fridge drawers griddle stand" },
  { id: "display_case", cat: "cold", tier: "mid", art: "display", name: 'Refrigerated Display Case, 36"', price: 1600, low: 1519, high: 7175, w: 37, d: 33, h: 43, level: "floor", cold: true, needs: ["power"], what: "Shows off desserts and drinks to the line.", tip: "Works best right at the window.", words: "bakery dessert fridge" },
  { id: "rf-6", cat: "cold", tier: "top", art: "cooler", name: "Glass-Door Drink Fridge", price: 2700, low: 2700, high: 2724, w: 24, d: 32, h: 34, level: "floor", surface: "cool", needs: ["power"], what: "Cold bottles and cans people can see.", tip: "For drinks. Do not count on it for raw meat.", words: "beverage cooler refrigerator" },
  { id: "rf-10", cat: "cold", tier: "low", art: "cooler", name: "Countertop Drink Cooler", price: 750, low: 749, high: 750, w: 25, d: 25, h: 39, level: "counter", needs: ["power"], what: "Cans, bottles and milk without using floor space.", tip: "Over three feet high, so keep it out of the window.", words: "beverage fridge refrigerator milk" },
  { id: "ice_machine", was: ["rf-7"], cat: "cold", tier: "mid", art: "ice", name: "Under-Counter Ice Machine", price: 1500, low: 1149, high: 2772, w: 26, d: 29, h: 39, level: "floor", needs: ["power", "water", "drain"], what: "Makes about 220 lb of ice a day.", tip: "Many trucks buy bagged ice instead and save the space.", words: "ice maker" },
  { id: "ice_bin", cat: "cold", tier: "low", art: "icebin", name: 'Ice Bin, 18"', price: 450, low: 290, high: 1199, w: 18, d: 20, h: 34, level: "floor", needs: ["drain"], what: "Holds bagged ice for drinks.", tip: "The low price is a drop-in bin, which needs a hole cut in your counter." },
  { id: "rf-8", cat: "cold", tier: "top", art: "chiller", name: "Blast Chiller", price: 7600, low: 7594, high: 7600, w: 34, d: 31, h: 38, level: "floor", needs: ["power"], what: "Cools hot food fast, so tomorrow's batch is safe.", tip: "Most trucks do this at the commissary with ice and shallow pans.", words: "cooling" },

  // Tables & Shelves
  { id: "table_24", cat: "prep", tier: "low", art: "table", name: 'Work Table, 24" × 24"', price: 110, low: 107, high: 110, w: 24, d: 24, h: 34, level: "floor", surface: "all", open: true, what: "A small landing spot for a brewer or a register.", words: "counter prep" },
  { id: "table_36", cat: "prep", tier: "low", art: "table", name: 'Work Table, 36" × 24"', price: 120, low: 118, high: 120, w: 36, d: 24, h: 34, level: "floor", surface: "all", open: true, what: "One person's prep space.", words: "counter prep" },
  { id: "table_48", cat: "prep", tier: "low", art: "table", name: 'Work Table, 48" × 24"', price: 150, low: 149, high: 150, w: 48, d: 24, h: 34, level: "floor", surface: "all", open: true, what: "Room to cut, build and plate.", words: "counter prep" },
  { id: "table_72", cat: "prep", tier: "low", art: "table", name: 'Work Table, 72" × 24"', price: 190, low: 188, high: 190, w: 72, d: 24, h: 34, level: "floor", surface: "all", open: true, what: "A full wall of prep space for two people.", words: "counter prep" },
  { id: "stand_24", cat: "prep", tier: "low", art: "stand", name: 'Equipment Stand, 24" wide', price: 175, low: 166, high: 178, w: 24, d: 30, h: 26, level: "floor", surface: "all", what: "Low and strong, so a griddle or fryer on top is at the right height.", tip: "A normal work table puts a griddle too high to use safely.", words: "griddle table" },
  { id: "stand_36", cat: "prep", tier: "low", art: "stand", name: 'Equipment Stand, 36" wide', price: 260, low: 259, high: 353, w: 36, d: 30, h: 26, level: "floor", surface: "all", what: "Low and strong, for a 36-inch griddle or charbroiler.", tip: "A normal work table puts a griddle too high to use safely.", words: "griddle table" },
  { id: "shelf_wall", cat: "prep", tier: "low", art: "shelf", name: 'Wall Shelf, 36"', price: 55, low: 38, high: 56, w: 36, d: 12, level: "overhead", what: "Plates, spices and to-go boxes up off the counter.", tip: "Screw it into the frame, not just the wall panel." },
  { id: "wire_shelf", cat: "prep", tier: "low", art: "shelving", name: 'Wire Shelving, 36"', price: 200, low: 168, high: 266, w: 36, d: 18, h: 74, level: "floor", tall: true, what: "Dry goods, paper and backup supplies.", tip: "Strap it to the wall and add rails. Everything moves when you drive.", words: "storage rack" },
  { id: "sheet_rack", cat: "prep", tier: "low", art: "rack", name: "Sheet Pan Rack (20 pans)", price: 200, low: 112, high: 612, w: 21, d: 26, h: 70, level: "floor", tall: true, what: "Holds twenty full trays in two square feet.", tip: "Lock the wheels and strap it before you drive.", words: "baking tray" },

  // Sinks & Water
  { id: "sink_hand", was: ["pl-2"], cat: "water", tier: "low", art: "sink1", must: true, name: "Hand Sink", price: 90, low: 58, high: 353, w: 17, d: 15, level: "floor", open: true, needs: ["water", "drain"], what: "For washing hands and nothing else.", tip: "Keep it easy to reach from the cooking line, with soap and towels.", words: "wash handwash handwashing hands" },
  { id: "sink_3comp", was: ["pl-1"], cat: "water", tier: "low", art: "sink3", must: true, name: "3-Compartment Sink", price: 650, low: 571, high: 755, w: 60, d: 20, h: 44, level: "floor", open: true, needs: ["water", "drain"], what: "Wash, rinse, sanitize: one bowl for each.", tip: "This one has 10 × 14 inch bowls. Your biggest pan has to fit in a bowl, and some areas ask for larger ones.", words: "dish wash three dishes dishwashing 3 bay" },
  { id: "pl-10", cat: "water", tier: "low", art: "mopsink", name: "Floor Mop Sink", price: 230, low: 230, high: 230, w: 29, d: 29, h: 16, level: "floor", needs: ["water", "drain"], what: "For mop water, so it never goes in a food sink.", tip: "Most owners use the one at their commissary." },
  { id: "water_tank_30", cat: "water", tier: "low", art: "tank", must: "a fresh water tank", name: "Fresh Water Tank, 30 gal", price: 150, low: 150, high: 150, w: 34, d: 18, h: 12, level: "low", tank: "fresh", gallons: 30, what: "Clean water for a small menu.", tip: "Your health department sets the smallest size allowed. Ask before you buy.", words: "clean" },
  { id: "water_tank_fresh", was: ["pl-4"], cat: "water", tier: "low", art: "tank", must: "a fresh water tank", name: "Fresh Water Tank, 50 gal", price: 410, low: 330, high: 600, w: 61, d: 18, h: 12, level: "low", tank: "fresh", gallons: 50, what: "Clean water for a full day of cooking and dishes.", tip: "Full, it weighs over 400 lb. Many builders hang it under the floor.", words: "clean" },
  { id: "pl-5", cat: "water", tier: "mid", art: "tank", must: "a fresh water tank", name: "Fresh Water Tank, 100 gal", price: 300, low: 300, high: 300, w: 81, d: 26, h: 11, level: "low", tank: "fresh", gallons: 100, what: "For long days far from a water fill.", tip: "Full, it weighs over 800 lb. Check what your truck can carry.", words: "clean" },
  { id: "waste_tank_42", cat: "water", tier: "low", art: "tank", must: "a waste water tank", name: "Waste Water Tank, 42 gal", price: 170, low: 123, high: 170, w: 39, d: 18, h: 14, level: "low", tank: "waste", gallons: 42, what: "Catches what goes down the drains. Enough for up to 36 gallons of fresh water.", tip: "At least 15% bigger than your fresh tank in most states, 50% bigger in California. Ask your health department.", words: "gray grey dirty drain holding" },
  { id: "water_tank_gray", was: ["pl-6"], cat: "water", tier: "low", art: "tank", must: "a waste water tank", name: "Waste Water Tank, 50 gal", price: 410, low: 330, high: 600, w: 61, d: 18, h: 12, level: "low", tank: "waste", gallons: 50, what: "Catches what goes down the drains. Enough for up to 43 gallons of fresh water.", tip: "At least 15% bigger than your fresh tank in most states, 50% bigger in California. Ask your health department.", words: "gray grey dirty drain holding" },
  { id: "waste_tank_65", cat: "water", tier: "low", art: "tank", must: "a waste water tank", name: "Waste Water Tank, 65 gal", price: 250, low: 250, high: 250, w: 45, d: 19, h: 18, level: "low", tank: "waste", gallons: 65, what: "Catches what goes down the drains. Enough for a 50-gallon fresh tank in most states.", tip: "At least 15% bigger than your fresh tank in most states, 50% bigger in California. Ask your health department.", words: "gray grey dirty drain holding" },
  { id: "waste_tank_75", cat: "water", tier: "low", art: "tank", must: "a waste water tank", name: "Waste Water Tank, 75 gal", price: 290, low: 290, high: 290, w: 51, d: 20, h: 18, level: "low", tank: "waste", gallons: 75, what: "Catches what goes down the drains. Enough for a 50-gallon fresh tank under California rules.", tip: "At least 15% bigger than your fresh tank in most states, 50% bigger in California. Ask your health department.", words: "gray grey dirty drain holding" },
  { id: "water_heater", was: ["pl-7"], cat: "water", tier: "low", art: "heater", must: true, name: "Water Heater, 6 gal", price: 800, low: 799, high: 800, w: 18, d: 18, h: 18, level: "low", needs: ["gas or power", "water"], what: "Hot water for hands and dishes.", tip: "Inspectors run the tap and check that it gets hot.", words: "hot water" },
  { id: "pl-8", cat: "water", tier: "low", art: "pump", must: true, name: "Water Pump, 12 volt", price: 160, low: 159, high: 160, level: "off", needs: ["power"], what: "Pushes water from the tank to the sinks.", tip: "Carry a spare fuse. No pump, no hand washing, no opening." },
  { id: "pl-9", cat: "water", tier: "mid", art: "filter", name: "Water Filter, 2 stage", price: 290, low: 290, high: 290, level: "off", needs: ["water"], what: "Better-tasting coffee, tea and ice.", tip: "Change the cartridges on a schedule." },
  { id: "pl-3", cat: "water", tier: "mid", art: "faucet", name: "Spray Faucet for the Sink", price: 350, low: 262, high: 552, level: "off", needs: ["water"], what: "Knocks food off pans before washing.", tip: "It empties a small tank fast." },

  // Hoods & Fire Safety
  { id: "fire_ext", cat: "air", tier: "low", art: "extinguisher", must: true, name: "Class K Fire Extinguisher", price: 245, low: 232, high: 254, w: 9, d: 8, h: 20, level: "floor", what: "Made for burning cooking oil. The backup to your hood's fire system.", tip: "Hang it near the way out, not behind the fryer.", words: "safety grease fire" },
  { id: "hood_4ft", cat: "air", tier: "low", art: "hood", name: "Hood, 4 ft × 30 in, with fan", price: 1860, low: 1859, high: 1860, w: 48, d: 30, h: 24, level: "overhead", vent: true, needs: ["power"], what: "Covers one shallow piece of cooking gear.", tip: "Most griddles are deeper than 30 inches. Look at the 40-inch hoods too.", words: "vent exhaust" },
  { id: "hood_4ft_deep", cat: "air", tier: "mid", art: "hood", name: "Hood, 4 ft × 40 in, with fan", price: 2100, low: 2019, high: 2159, w: 48, d: 40, h: 24, level: "overhead", vent: true, needs: ["power"], what: "Covers one griddle or fryer with room to spare in front.", tip: "A hood should reach past the cooking surface on every open side. Six inches is common.", words: "vent exhaust" },
  { id: "hood_6ft", was: ["hv-2"], cat: "air", tier: "mid", art: "hood", name: "Hood, 6 ft × 30 in, with fan", price: 2500, low: 2499, high: 2500, w: 72, d: 30, h: 24, level: "overhead", vent: true, needs: ["power"], what: "Covers a short, shallow line.", tip: "Most griddles are deeper than 30 inches. Look at the 40-inch hoods too.", words: "vent exhaust" },
  { id: "hood_6ft_deep", cat: "air", tier: "mid", art: "hood", name: "Hood, 6 ft × 40 in, with fan", price: 2580, low: 2579, high: 2580, w: 72, d: 40, h: 24, level: "overhead", vent: true, needs: ["power"], what: "Covers a griddle and a fryer side by side.", tip: "A hood should reach past the cooking surface on every open side. Six inches is common.", words: "vent exhaust" },
  { id: "hood_8ft", was: ["hv-1"], cat: "air", tier: "mid", art: "hood", name: "Hood, 8 ft × 30 in, with fan", price: 2820, low: 2819, high: 2820, w: 96, d: 30, h: 24, level: "overhead", vent: true, needs: ["power"], what: "Covers a long, shallow line.", tip: "Most griddles are deeper than 30 inches. Look at the 40-inch hoods too.", words: "vent exhaust" },
  { id: "hood_8ft_deep", cat: "air", tier: "top", art: "hood", name: "Hood, 8 ft × 40 in, with fan", price: 3100, low: 3082, high: 3653, w: 96, d: 40, h: 24, level: "overhead", vent: true, needs: ["power"], what: "Covers a full line: griddle, fryer and burners.", tip: "A hood should reach past the cooking surface on every open side. Six inches is common.", words: "vent exhaust" },
  { id: "hv-3", cat: "air", tier: "top", art: "firesystem", name: "Hood Fire System", price: 4800, low: 3499, high: 5779, level: "off", fireSystem: true, what: "Puts out a grease fire and shuts off the gas by itself.", tip: "If you fry or grill, expect the fire inspector to ask for it. A licensed company has to install and check it.", words: "ansul suppression" },
  { id: "hv-4", cat: "air", tier: "low", art: "fan", name: "Roof Exhaust Fan, 1,500 CFM", price: 1100, low: 989, high: 1309, level: "off", needs: ["power"], what: "Pulls smoke out through the roof.", tip: "The hoods on this list come with a fan. Buy one only to replace it.", words: "vent" },
  { id: "hv-5", cat: "air", tier: "mid", art: "fan", name: "Roof Exhaust Fan, 2,500 CFM", price: 2230, low: 2229, high: 2230, level: "off", needs: ["power"], what: "A stronger fan for a long or smoky line.", tip: "The hoods on this list come with a fan. Buy one only to replace it.", words: "vent" },
  { id: "hv-8", cat: "air", tier: "top", art: "fan", name: "Fresh-Air Fan (make-up air)", price: 2600, low: 2593, high: 12105, level: "off", needs: ["power"], what: "Brings in fresh air to replace what the hood pulls out, so smoke does not drift back.", tip: "Some truck hoods have it built in. The high price is a heated one.", words: "make-up makeup" },
  { id: "hv-6", cat: "air", tier: "mid", art: "ac", name: "Mini-Split A/C", price: 870, low: 759, high: 2059, w: 32, d: 8, h: 12, level: "overhead", needs: ["power"], what: "Keeps the crew from cooking along with the food.", tip: "The other half of the unit hangs outside. Your generator has to carry it too.", words: "air conditioner cooling ac aircon" },
  { id: "hv-7", cat: "air", tier: "low", art: "ac", name: "Evaporative Cooler", price: 390, low: 389, high: 390, level: "off", needs: ["power", "water"], what: "Cools with water and a fan, on little power.", tip: "Works in dry places. In humid places it just adds steam.", words: "swamp fan" },

  // Drinks
  { id: "espresso", cat: "drinks", tier: "top", art: "espresso", name: "Espresso Machine, 2 groups", price: 7600, low: 7600, high: 8990, w: 31, d: 21, h: 20, level: "counter", needs: ["240-volt power", "water", "drain"], what: "Two people's worth of lattes at once.", tip: "You also need a grinder and a water filter.", words: "coffee latte" },
  { id: "coffee_brewer", cat: "drinks", tier: "low", art: "coffee", name: "Coffee Brewer, 3 warmers", price: 580, low: 556, high: 606, w: 23, d: 18, h: 20, level: "counter", needs: ["power"], what: "Drip coffee by the pot. You pour the water in.", tip: "No plumbing needed.", words: "coffee maker drip" },
  { id: "tea_dispenser", cat: "drinks", tier: "low", art: "tea", name: "Iced Tea Dispenser", price: 120, low: 99, high: 137, w: 11, d: 24, h: 21, level: "counter", what: "Holds and pours a few gallons of tea or lemonade." },
  { id: "fountain", cat: "drinks", tier: "top", art: "fountain", name: "Soda Fountain, 6 flavors", price: 4900, low: 3969, high: 7199, w: 22, d: 29, h: 30, level: "counter", needs: ["power", "water", "drain"], what: "Six sodas from syrup, with ice.", tip: "Syrup boxes and the gas tank need their own space. Cans are easier to start with.", words: "pop drinks" },
  { id: "smoothie", cat: "drinks", tier: "mid", art: "blender", name: "Blender Station, 2 blenders", price: 1200, low: 950, high: 1723, w: 18, d: 11, h: 18, level: "counter", needs: ["power"], what: "Smoothies and shakes, one blending while you fill the next.", words: "shake juice bar" },
  { id: "soft_serve", cat: "drinks", tier: "top", art: "softserve", name: "Soft-Serve Machine", price: 8000, low: 4570, high: 13362, w: 18, d: 32, h: 38, level: "counter", needs: ["power"], what: "Cones, cups and sundaes with a high profit.", tip: "Has to be taken apart and cleaned often. Read how before you buy.", words: "ice cream" },

  // Window & Serving
  { id: "steam_table", cat: "serving", tier: "low", art: "steam", name: "Steam Table, 4 wells", price: 800, low: 729, high: 929, w: 58, d: 31, h: 34, level: "floor", needs: ["power", "water"], what: "Keeps rice, beans, meats and sauces hot for serving.", tip: "It keeps food hot. It does not heat cold food safely.", words: "hot food soup bain marie" },
  { id: "hot_cabinet", cat: "serving", tier: "mid", art: "cabinet", name: "Hot Holding Cabinet", price: 1700, low: 1679, high: 3039, w: 26, d: 35, h: 42, level: "floor", needs: ["power"], what: "Holds trays of cooked food at a safe, hot temperature.", tip: "Food must stay at 135°F or hotter.", words: "warmer hot box proofer" },
  { id: "warming_drawer", cat: "serving", tier: "mid", art: "drawer", name: "Warming Drawer", price: 1800, low: 1790, high: 1800, w: 30, d: 27, h: 11, level: "counter", needs: ["power"], what: "Keeps buns and tortillas warm and soft." },
  { id: "heat_lamp", was: ["sv-3"], cat: "serving", tier: "low", art: "lamp", name: 'Heat Lamp, 36"', price: 450, low: 359, high: 656, w: 36, d: 14, h: 3, level: "overhead", needs: ["power"], what: "Keeps plates hot for a minute or two at the pass." },
  { id: "pos_terminal", was: ["sv-4"], cat: "serving", tier: "mid", art: "register", name: "Card Reader and Register", price: 900, low: 149, high: 1738, w: 16, d: 16, level: "counter", needs: ["power"], what: "Takes orders and cards, and tells you what sold.", tip: "The low price is a stand for your own tablet. Ask about the fee on every sale.", words: "pos payment square credit tablet cash register" },
  { id: "sv-5", cat: "serving", tier: "low", art: "cashdrawer", name: "Cash Drawer", price: 210, low: 209, high: 210, level: "off", what: "Holds cash and change under the counter.", words: "money" },
  { id: "sv-8", cat: "serving", tier: "mid", art: "screen", name: 'Customer Screen, 10"', price: 400, low: 400, high: 400, level: "off", needs: ["power"], what: "Shows guests their order and total.", words: "pos display" },
  { id: "ticket_rail", was: ["sv-6"], cat: "serving", tier: "low", art: "rail", name: 'Ticket Rail, 36"', price: 15, low: 10, high: 18, w: 36, d: 4, level: "overhead", what: "Hangs order tickets where the cook can see them.", words: "order" },
  { id: "sv-7", cat: "serving", tier: "low", art: "caddy", name: "Condiment Caddy", price: 95, low: 95, high: 95, w: 10, d: 10, h: 16, level: "counter", what: "Napkins, forks and sauces in one spot at the window.", words: "napkins" },
  { id: "sv-9", cat: "serving", tier: "mid", art: "window", name: 'Serving Window with Awning Door, 60" × 36"', price: 700, low: 367, high: 1205, level: "off", what: "The window itself, with a door that lifts up for shade.", tip: "Needs a hole cut in the wall. Plan the frame first.", words: "service window concession window" },
  { id: "sv-1", cat: "serving", tier: "low", art: "foldshelf", name: "Fold-Down Shelf for the Window", price: 180, low: 74, high: 180, level: "off", what: "A counter outside for guests, folded flat when you drive.", words: "counter" },
  { id: "sv-10", cat: "serving", tier: "mid", art: "awning", name: "Roll-Out Awning, 10 ft", price: 1500, low: 610, high: 2277, level: "off", what: "Shade and rain cover for the line.", tip: "Roll it in when the wind picks up.", words: "shade" },
  { id: "sv-2", cat: "serving", tier: "top", art: "screen", name: 'Outdoor Menu Screen, 32"', price: 1300, low: 1290, high: 1300, level: "off", needs: ["power"], what: "Change the menu and prices from your phone.", tip: "A painted board works too, and never needs power.", words: "display sign menu board tv" },

  // Power & Lights
  { id: "el-1", cat: "power", tier: "low", art: "generator", name: "Gas Generator, 7,500 watts", price: 1050, low: 849, high: 1050, level: "off", what: "Runs fridges, lights and small appliances.", tip: "Keep it outside, well away from the truck and people: its exhaust can kill. It is loud, and some markets have noise limits.", words: "genny genset portable" },
  { id: "el-2", cat: "power", tier: "top", art: "generator", name: "Quiet Diesel Generator, 12,000 watts", price: 15200, low: 15174, high: 15200, level: "off", what: "Built into the truck. Runs a full electric kitchen all day.", tip: "Have a professional install it.", words: "genny genset" },
  { id: "el-8", cat: "power", tier: "mid", art: "battery", name: "Lithium Battery, 12 volt 200 Ah", price: 800, low: 680, high: 940, w: 19, d: 9, h: 10, level: "low", what: "Quiet power for lights, a pump and a card reader.", tip: "Holds about 2,500 watt-hours. That is not enough to cook with." },
  { id: "el-6", cat: "power", tier: "mid", art: "inverter", name: "Inverter and Charger, 3,000 watts", price: 970, low: 949, high: 990, level: "off", what: "Turns battery power into normal outlet power, and charges the battery.", tip: "Mounts on a wall or under a counter." },
  { id: "el-7", cat: "power", tier: "low", art: "inlet", name: "Shore Power Inlet, 50 amp", price: 300, low: 296, high: 300, level: "off", what: "Lets you plug the truck in at your commissary or an event.", tip: "Saves gas and noise. Ask events which plug they have.", words: "plug campground" },
  { id: "el-3", cat: "power", tier: "low", art: "panel", name: "Electrical Panel, 100 amp", price: 200, low: 200, high: 200, level: "off", what: "The breaker box that splits power to everything.", tip: "Have an electrician pick the size and wire it.", words: "breaker" },
  { id: "el-10", cat: "power", tier: "low", art: "outlets", name: "Outlet Strip, 6 outlets", price: 140, low: 131, high: 157, level: "off", what: "Plugs along the counter where you need them.", tip: "Near water, it must be on a GFCI-protected circuit.", words: "plug" },
  { id: "el-4", cat: "power", tier: "low", art: "light", name: "LED Ceiling Light, 2 × 4 ft", price: 180, low: 177, high: 180, level: "off", what: "Bright, even light over the line." },
  { id: "el-5", cat: "power", tier: "low", art: "light", name: "Under-Shelf Light", price: 30, low: 30, high: 30, level: "off", what: "Lights the cutting board, not your shadow." },
  { id: "el-9", cat: "power", tier: "low", art: "floodlight", name: "Outside Flood Lights (2)", price: 200, low: 152, high: 254, level: "off", what: "Lights the line and your sign after dark." },

  // Pans & Tools
  { id: "sw-8", cat: "tools", tier: "low", art: "thermometer", must: true, name: "Thermometers: 2 probes, 2 for fridges", price: 60, low: 26, high: 70, what: "Tells you food is safe: cold at 41°F or less, hot at 135°F or more.", tip: "Inspectors ask to see one." },
  { id: "sw-1", cat: "tools", tier: "low", art: "knives", name: "Knife Set, 18 to 23 pieces", price: 140, low: 106, high: 175, what: "The basic blades for a small kitchen.", words: "knives" },
  { id: "sw-5", cat: "tools", tier: "top", art: "knives", name: "Japanese Knife Set, 7 pieces", price: 450, low: 379, high: 579, what: "Sharper and lighter, for fish and fine cuts.", tip: "They chip if you treat them rough.", words: "knives sushi" },
  { id: "sw-10", cat: "tools", tier: "low", art: "boards", name: "Color-Coded Cutting Boards (6)", price: 165, low: 125, high: 390, what: "One color for raw meat, another for vegetables, so germs do not cross over." },
  { id: "sw-2", cat: "tools", tier: "low", art: "pans", name: "Food Pans, sixth size (24)", price: 65, low: 65, high: 65, what: "Fit your prep table and steam table.", tip: "Lids are extra.", words: "hotel pans" },
  { id: "sw-3", cat: "tools", tier: "mid", art: "rack", name: "Sheet Pans (24) and a Rack", price: 330, low: 330, high: 332, what: "Full-size trays with a rolling rack to hold them.", tip: "The rack needs floor space: add a Sheet Pan Rack in the Kitchen Builder." },
  { id: "sw-7", cat: "tools", tier: "low", art: "castiron", name: "Cast Iron Set, 5 pieces", price: 100, low: 100, high: 100, what: "Two skillets, a Dutch oven with lid, and a griddle." },
  { id: "sw-9", cat: "tools", tier: "low", art: "bowls", name: "Mixing Bowls, set", price: 60, low: 21, high: 116, what: "Stainless bowls that stack inside each other.", words: "salad" },
  { id: "sw-4", cat: "tools", tier: "mid", art: "scale", name: "Portion Scale, waterproof", price: 150, low: 49, high: 258, what: "The same portion every time keeps your cost per plate honest.", words: "weigh" },
  { id: "sw-6", cat: "tools", tier: "low", art: "bottles", name: "Squeeze Bottles (12) and Quart Tubs (24)", price: 65, low: 58, high: 74, what: "Sauces at your fingertips and prep in tubs you can stack.", tip: "Write the date on every tub.", words: "containers sauce" },
];

const byAnyId = new Map(EQUIPMENT.flatMap((item) => [item.id, ...(item.was || [])].map((id) => [id, item])));

/** The piece with this id, also when it was saved under an older id. Undefined when there is none. */
export const equipmentById = (id) => byAnyId.get(id);

/** Pieces the Kitchen Builder can put in a truck. */
export const PLACEABLE = EQUIPMENT.filter((item) => item.level);

/** "24 × 30 × 17 in", or what is known. */
export const sizeText = ({ w, d, h, size }) => (w ? `${[w, d, h].filter(Boolean).join(" × ")} in` : size || "");

/** What is needed almost everywhere and not among these ids: one piece to suggest for each. */
export const missingMusts = (ids) => {
  const job = (item) => (item.must === true ? item.id : item.must);
  const covered = new Set(ids.map(equipmentById).filter((item) => item?.must).map(job));
  return EQUIPMENT.filter((item) => item.must && !covered.has(job(item)) && covered.add(job(item)));
};

const plain = (text) => text.toLowerCase().replace(/["”″']/g, "").replace(/[-/(),.:]/g, " ");

// How many letters are added, dropped, changed or swapped with a neighbor between two words.
const lettersOff = (a, b) => {
  const rows = [Array.from({ length: b.length + 1 }, (_, index) => index)];
  for (let i = 1; i <= a.length; i += 1) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j += 1) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? rows[i - 2][j - 2] + 1 : Infinity;
      rows[i].push(Math.min(rows[i][j - 1] + 1, rows[i - 1][j] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), swapped));
    }
  }
  return rows[a.length][b.length];
};

/**
 * Finds pieces by everyday words. Every word typed must start a word in the name, the search words
 * or the description; the closest matches come first. When nothing matches, near misspellings do.
 */
export const searchEquipment = (text, items = EQUIPMENT) => {
  const wanted = plain(text).split(/\s+/).filter(Boolean).map((word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word));
  if (!wanted.length) return items;
  const category = Object.fromEntries(EQUIPMENT_CATEGORIES.map(({ id, name }) => [id, name]));
  const fields = items.map((item) => [item.name, item.words || "", `${item.what} ${category[item.cat]} ${(item.needs || []).join(" ")}`]
    .map((field) => plain(field).split(/\s+/)));
  const find = (same) => items
    .map((item, index) => ({ item, place: Math.max(...wanted.map((word) => {
      const at = fields[index].findIndex((field) => field.some((other) => same(word, other)));
      return at < 0 ? Infinity : at;
    })) }))
    .filter(({ place }) => place < Infinity)
    .sort((a, b) => a.place - b.place)
    .map(({ item }) => item);
  const exact = find((word, other) => other.startsWith(word));
  return exact.length ? exact : find((word, other) => word.length > 4 && lettersOff(word, other) <= (word.length > 7 ? 2 : 1));
};
