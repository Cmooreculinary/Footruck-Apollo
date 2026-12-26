import { ClipboardList, MapPin, Timer } from "lucide-react";

// Made-up characters, each inspired by a cooking style and era. Never use a real chef's name, face or story.
// The outlook the AI plays for each seat is in backend/chef_panel.py.
export const PERSONAS = {
  food_cost: {
    name: "Loretta Binns", seat: "Food cost", Icon: ClipboardList, tone: "bg-amber-500/15 text-amber-300",
    style: "1960s American lunch counter", outlook: "Waste nothing, and know what every plate costs.",
  },
  line_speed: {
    name: "Marcel Auvray", seat: "Line speed", Icon: Timer, tone: "bg-sky-500/15 text-sky-300",
    style: "Classic French kitchen, 1970s", outlook: "Every cook has a station, and prep is done before the first order.",
  },
  menu_fit: {
    name: "Dane Holloway", seat: "Menu fit", Icon: MapPin, tone: "bg-emerald-500/15 text-emerald-300",
    style: "American regional cooking, late 1980s", outlook: "A short, local menu with one dish people remember.",
  },
};
