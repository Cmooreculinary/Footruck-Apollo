export const APP_IMAGES = {
  paintShop: {
    colorCatalog: {
      src: "/trucks/catalog/paint-catalog-30.webp",
      alt: "Six food truck chassis shown in the same 30 numbered paint colors",
      dataImg: "paint-shop-color-catalog",
      width: 1635,
      height: 962,
    },
  },
};

export const PAINT_CATALOG = [
  { id: 1, name: "Signal Red", hex: "#C92F25" },
  { id: 2, name: "Fire Orange", hex: "#EC5B13" },
  { id: 3, name: "Burnt Orange", hex: "#D86620" },
  { id: 4, name: "Amber", hex: "#DD8A20" },
  { id: 5, name: "Goldenrod", hex: "#DDAA25" },
  { id: 6, name: "Galley Gold", hex: "#D9B64B" },
  { id: 7, name: "Citrus Green", hex: "#98B641" },
  { id: 8, name: "Field Green", hex: "#648A2F" },
  { id: 9, name: "Olive Press", hex: "#6E8B31" },
  { id: 10, name: "Avocado", hex: "#8CA843" },
  { id: 11, name: "Sage", hex: "#80A55A" },
  { id: 12, name: "Service Teal", hex: "#3FA79A" },
  { id: 13, name: "Ice Blue", hex: "#73A8D0" },
  { id: 14, name: "Cobalt", hex: "#315D9D" },
  { id: 15, name: "Deep Navy", hex: "#24466F" },
  { id: 16, name: "Workshop Blue", hex: "#2D648F" },
  { id: 17, name: "Steel Blue", hex: "#6795B8" },
  { id: 18, name: "Harbor Blue", hex: "#2D8BAF" },
  { id: 19, name: "Royal Purple", hex: "#5B338A" },
  { id: 20, name: "Plum", hex: "#58366E" },
  { id: 21, name: "Lavender", hex: "#8A5BA8" },
  { id: 22, name: "Hot Pink", hex: "#CE4E86" },
  { id: 23, name: "Rose", hex: "#D66B83" },
  { id: 24, name: "Salmon", hex: "#D17B6E" },
  { id: 25, name: "Apron Cream", hex: "#C9B092" },
  { id: 26, name: "Foundry Bronze", hex: "#795333" },
  { id: 27, name: "Brushed Silver", hex: "#A8A8A4" },
  { id: 28, name: "Graphite", hex: "#686B69" },
  { id: 29, name: "Obsidian", hex: "#16191B" },
  { id: 30, name: "Service White", hex: "#E8E7E1" },
];

export const PAINT_CATALOG_PANELS = {
  truck_01: { x: 7, y: 8, width: 526, height: 461 },
  truck_02: { x: 553, y: 8, width: 528, height: 461 },
  truck_03: { x: 1101, y: 8, width: 527, height: 461 },
  truck_04: { x: 7, y: 490, width: 526, height: 462 },
  truck_05: { x: 553, y: 490, width: 528, height: 462 },
  truck_06: { x: 1101, y: 490, width: 527, height: 462 },
};

export const getPaintById = (paintId) =>
  PAINT_CATALOG.find((paint) => paint.id === Number(paintId)) || PAINT_CATALOG[1];

export const getPaintIdByHex = (hex) => {
  if (!hex) return 2;
  const normalized = hex.toUpperCase();
  return PAINT_CATALOG.find((paint) => paint.hex === normalized)?.id || 2;
};

// Only the six original chassis have pre-rendered color panels. Callers must
// check this before showing a panel so a different vehicle is never displayed
// in place of the one the user selected.
export const hasPaintCatalogPanel = (truckModel) =>
  Object.prototype.hasOwnProperty.call(PAINT_CATALOG_PANELS, truckModel);

export const getPaintCatalogPanel = (truckModel) =>
  PAINT_CATALOG_PANELS[truckModel] || PAINT_CATALOG_PANELS.truck_01;

// The picture is painted a little differently for each truck, so each truck has its own
// swatches, measured from the picture, and its own name where the shared name would be wrong.
const PANEL_SWATCHES = {
  truck_01: [
    "#B13328", "#932A23", "#A4472E", "#C45F11", "#D09215", "#D5A540", "#9BB242", "#658334", "#608034", "#95AE30",
    "#86AF5D", "#39A88B", "#6696C4", "#39598E", "#1E3857", "#1A4873", "#7C9ABF", "#0D6DAF", "#7052A1", "#60496A",
    "#A867A8", "#D6718A", "#D07263", "#B19173", "#B9A288", "#553C2D", "#9B9A99", "#707070", "#27231F", "#C6C0BA",
  ],
  truck_02: [
    "#B53B30", "#BE4727", "#C25C16", "#C55D0D", "#D7A437", "#DBAF4B", "#9DB743", "#92A73C", "#909D3C", "#9EA63E",
    "#8CBC5F", "#60B57D", "#779DC2", "#4C6DA1", "#1E5B8C", "#276491", "#3A91B3", "#3480A7", "#73539C", "#644C6D",
    "#A265AD", "#D66684", "#D17F9C", "#DC8B97", "#BEA58B", "#744C23", "#949392", "#717171", "#22211F", "#D0CAC5",
  ],
  truck_03: [
    "#AA2821", "#B9390F", "#C95C09", "#CF7718", "#D7931F", "#DEAD4B", "#7D9F28", "#6D8D0F", "#76951D", "#93AB4F",
    "#6EA75B", "#8FB468", "#6E89AF", "#305186", "#294B7E", "#276291", "#2F83A0", "#609EBD", "#513C7F", "#4D396F",
    "#67468B", "#D77A8B", "#D07387", "#DC9193", "#B9A288", "#62452F", "#8D8C8B", "#828180", "#1C1E1E", "#E2DEDA",
  ],
  truck_04: [
    "#BF382A", "#BF4B1C", "#C95C0E", "#D26B0F", "#DCA419", "#DBAA43", "#91AD41", "#7F942C", "#87992D", "#8E9537",
    "#8BA634", "#45A07C", "#7897B4", "#46596D", "#36546C", "#295A80", "#7695B6", "#558BB1", "#6F5298", "#5C496A",
    "#8A5CA4", "#D76A82", "#D86A7C", "#BB876F", "#B0987C", "#5F4430", "#969596", "#717171", "#2C2A26", "#CFC9C3",
  ],
  truck_05: [
    "#B83320", "#BE3A1E", "#CB610D", "#CD6F14", "#DEA63A", "#DBA83E", "#8AA440", "#87A526", "#84A223", "#8AA631",
    "#93B35A", "#50AB85", "#5B86B0", "#336EA3", "#2F6599", "#336D9F", "#408CB1", "#468BAF", "#6B5289", "#6B508B",
    "#9C62A0", "#D46F88", "#D57D88", "#D8878A", "#B49A7E", "#7E5832", "#8C8A88", "#6D6C6C", "#171918", "#CEC8C2",
  ],
  truck_06: [
    "#C2311D", "#C44808", "#D56705", "#DD8510", "#E2AF3D", "#D7B563", "#89AD27", "#759611", "#85A716", "#88A61A",
    "#ABBC54", "#82BE69", "#668BA9", "#1C5C90", "#29658A", "#1D7A9C", "#3B88AA", "#6C9BBB", "#6A478A", "#543B7B",
    "#6F4A93", "#D0697A", "#D2707C", "#D67D84", "#B19678", "#6B4B2D", "#9B9188", "#7F7A75", "#342E27", "#C7BDB3",
  ],
};
const PANEL_NAMES = {
  truck_01: { 2: "Brick Red", 3: "Rust", 18: "Bright Blue", 23: "Coral", 24: "Tan" },
  truck_02: { 2: "Red Orange", 8: "Moss Green", 12: "Mint Green", 15: "Ocean Blue", 24: "Soft Pink" },
  truck_03: { 2: "Red Orange", 12: "Soft Green", 15: "Royal Blue", 17: "Lagoon Blue", 18: "Sky Blue", 21: "Violet", 24: "Soft Pink" },
  truck_04: { 2: "Red Orange", 11: "Moss Green", 14: "Slate Blue", 18: "Sky Blue" },
  truck_05: { 2: "Red Orange", 8: "Lime Green", 9: "Grass Green", 15: "Ocean Blue", 17: "Lagoon Blue", 24: "Soft Pink" },
  truck_06: { 2: "Red Orange", 11: "Lime Green", 12: "Mint Green", 15: "Ocean Blue", 16: "Lagoon Blue", 18: "Sky Blue", 21: "Violet", 24: "Soft Pink" },
};

/** The paint as it looks on one truck. `hex` stays the shared value that saved designs use. */
export const getPaintForTruck = (paintId, truckModel) => {
  const paint = getPaintById(paintId);
  return {
    ...paint,
    name: PANEL_NAMES[truckModel]?.[paint.id] || paint.name,
    swatch: PANEL_SWATCHES[truckModel]?.[paint.id - 1] || paint.hex,
  };
};
