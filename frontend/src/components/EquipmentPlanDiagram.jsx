import React from "react";

const FIRE = "#EC5B13";
const STEEL = "#CBD5E1";
const DIM = "#94A3B8";
const WATER = "#38BDF8";
const INK = "#111827";

const box = (x, y, width, height, stroke = STEEL, fill = INK) => (
  <rect x={x} y={y} width={width} height={height} rx="6" fill={fill} stroke={stroke} strokeWidth="4" />
);
const rows = (ys, x1 = 18, x2 = 82) => ys.map((y) => <path key={y} d={`M${x1} ${y} H${x2}`} stroke={DIM} strokeWidth="3" />);
const rings = (columns) => Array.from({ length: columns * 2 }, (_, i) => (
  <circle key={i} cx={(100 / columns) * ((i % columns) + 0.5)} cy={i < columns ? 30 : 70} r="11" fill="none" stroke={FIRE} strokeWidth="5" />
));
const bowls = (count) => Array.from({ length: count }, (_, i) => (
  <rect key={i} x={14 + (72 / count) * i + 2} y="30" width={72 / count - 4} height="46" rx="7" fill="#0D0D0D" stroke={WATER} strokeWidth="4" />
));

// One top-down drawing for each `art` name on the equipment list.
const DRAWINGS = {
  griddle: <>{box(10, 16, 80, 68)}{rows([30, 43, 56, 69])}<rect x="10" y="78" width="80" height="8" fill={FIRE} /></>,
  charbroiler: <>{box(10, 16, 80, 68)}{[22, 34, 46, 58, 70, 80].map((x) => <path key={x} d={`M${x} 24 V76`} stroke={FIRE} strokeWidth="4" />)}</>,
  burners2: <>{box(8, 8, 84, 84)}<circle cx="50" cy="30" r="14" fill="none" stroke={FIRE} strokeWidth="5" /><circle cx="50" cy="70" r="14" fill="none" stroke={FIRE} strokeWidth="5" /></>,
  burners4: <>{box(8, 8, 84, 84)}{rings(2)}</>,
  burners6: <>{box(5, 8, 90, 84)}{rings(3)}</>,
  fryer: <>{box(16, 12, 68, 76)}<rect x="28" y="26" width="44" height="46" fill="none" stroke={FIRE} strokeWidth="4" /></>,
  fryer2: <>{box(8, 12, 40, 76)}{box(52, 12, 40, 76)}{[16, 60].map((x) => <rect key={x} x={x} y="28" width="24" height="42" fill="none" stroke={FIRE} strokeWidth="4" />)}</>,
  oven: <>{box(12, 12, 76, 76)}<rect x="22" y="24" width="56" height="44" rx="4" fill="#0D0D0D" stroke={FIRE} strokeWidth="4" />{rows([38, 52], 27, 73)}</>,
  sink1: <>{box(10, 14, 80, 72)}{bowls(1)}</>,
  sink3: <>{box(6, 18, 88, 68)}{bowls(3)}</>,
  tank: <>{box(8, 20, 84, 60, WATER)}{rows([50], 20, 80)}</>,
  heater: <>{box(20, 14, 60, 72, WATER)}<circle cx="50" cy="50" r="12" fill={FIRE} /></>,
  hood: <><path d="M6 82 L18 18 H82 L94 82 Z" fill="none" stroke={STEEL} strokeWidth="4" />{[30, 46, 62, 76].map((x) => <path key={x} d={`M${x} 30 L${x - 6} 70`} stroke={FIRE} strokeWidth="4" />)}</>,
  table: <>{box(8, 18, 84, 64)}{rows([40, 60])}</>,
  shelving: <>{box(8, 18, 84, 64)}{rows([34, 50, 66])}</>,
  extinguisher: <><circle cx="50" cy="56" r="28" fill="#7F1D1D" stroke="#FCA5A5" strokeWidth="5" /><path d="M50 30 V14 H68" fill="none" stroke={STEEL} strokeWidth="7" /></>,
  drinks: <>{box(14, 14, 72, 72)}<circle cx="36" cy="40" r="10" fill={FIRE} /><circle cx="64" cy="40" r="10" fill={FIRE} />{rows([68], 26, 74)}</>,
  cold: <>{box(10, 14, 80, 72, WATER)}<path d="M50 16 V84" stroke={DIM} strokeWidth="3" /><circle cx="74" cy="64" r="6" fill={WATER} /></>,
  prep: <>{box(8, 14, 84, 72, WATER)}{[16, 30, 44, 58, 72].map((x) => <rect key={x} x={x} y="22" width="10" height="22" fill={WATER} />)}{rows([58])}</>,
  hot: <>{box(10, 20, 80, 60)}{[28, 50, 72].map((x) => <circle key={x} cx={x} cy="50" r="9" fill={FIRE} />)}</>,
  round: <><circle cx="50" cy="50" r="42" fill={INK} stroke={STEEL} strokeWidth="4" /><circle cx="50" cy="50" r="24" fill="none" stroke={DIM} strokeWidth="4" /><circle cx="50" cy="50" r="7" fill={FIRE} /></>,
  other: <>{box(12, 16, 76, 68)}<circle cx="50" cy="50" r="16" fill={FIRE} opacity="0.6" /></>,
};
const ALIKE = {
  wok: "burners2", potburner: "burners2", pizza: "oven", conveyor: "oven", woodoven: "oven", broiler: "oven", microwave: "oven", mopsink: "sink1",
  stand: "table", shelf: "shelving", rail: "shelving", rack: "shelving", espresso: "drinks", coffee: "drinks", tea: "drinks",
  fountain: "drinks", blender: "drinks", softserve: "drinks", fridge: "cold", fridge2: "cold", freezer: "cold",
  cooler: "cold", ice: "cold", icebin: "cold", chiller: "cold", display: "cold", chefbase: "cold", steam: "hot",
  cabinet: "hot", drawer: "hot", lamp: "hot", roller: "hot", reachin: "cold", slush: "drinks", panini: "oven", waffle: "oven",
  ricecooker: "round", gyro: "round", mixer: "round", processor: "round", trashcan: "table",
};

/** A small picture of a piece seen from above. `bare` leaves out the backing, for use on the floor plan. */
const EquipmentPlanDiagram = ({ equipment, className = "", bare = false }) => (
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={className} aria-hidden="true" focusable="false">
    {!bare && <rect width="100" height="100" rx="8" fill="#1E1E1E" />}
    {DRAWINGS[ALIKE[equipment.art] || equipment.art] || DRAWINGS.other}
  </svg>
);

export default EquipmentPlanDiagram;
