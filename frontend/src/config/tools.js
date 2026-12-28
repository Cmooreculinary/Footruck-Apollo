import { Calculator, ChefHat, ClipboardList, Compass, Hammer, Banknote, BarChart2, BookMarked, Landmark, Lightbulb, MessagesSquare, Paintbrush, Rocket, School, Store, Timer, UserCircle, Utensils } from "lucide-react";

// One name per tool. The home screen, section screens, page titles, tab titles and links all read it from here.
export const SECTIONS = [
  { id: "build", path: "/build", label: "Build", title: "Build your truck", intro: "Pick the truck and its color, then fit the kitchen inside.", icon: Hammer },
  { id: "menu", path: "/menu", label: "Menu", title: "Plan your menu", intro: "Who you feed, what you cook, and what each plate costs.", icon: Utensils },
  { id: "money", path: "/money", label: "Money", title: "Check your money", intro: "See what you must sell and what your crew will cost.", icon: Calculator },
  { id: "launch", path: "/launch", label: "Launch", title: "Get ready to open", intro: "Permits, crew, and everything to do before opening day.", icon: Rocket },
];

export const TOOLS = [
  { path: "/paint-shop", name: "Paint Shop", section: "build", icon: Paintbrush, desc: "Pick your truck, color, and lettering" },
  { path: "/truck-showroom", name: "Style Ideas", section: "build", icon: Lightbulb, desc: "Ready-made names and colors to start from" },
  { path: "/kitchen-builder", name: "Kitchen Builder", section: "build", icon: ChefHat, desc: "Place equipment to scale and see that it fits" },
  { path: "/kitchen-outfitter", name: "Equipment Showroom", section: "build", icon: Store, desc: "Browse kitchen gear and add up rough prices" },
  { path: "/target-customer", name: "Your Customers", section: "menu", icon: UserCircle, desc: "Pick who you will serve" },
  { path: "/signature-dish", name: "Signature Dish", section: "menu", icon: Utensils, desc: "The one plate people will come back for" },
  { path: "/recipe-builder", name: "Recipe Builder", section: "menu", icon: BookMarked, desc: "Write a recipe and see what a serving costs" },
  { path: "/scaling-prep", name: "Scaling Calculator", section: "menu", icon: ClipboardList, desc: "Turn a recipe into the amounts for a busy day" },
  { path: "/chef-panel", name: "Chef Panel", section: "menu", icon: MessagesSquare, desc: "Made-up chefs, written by AI, review your menu" },
  { path: "/break-even", name: "Break-Even", section: "money", icon: BarChart2, desc: "How many plates cover your monthly costs" },
  { path: "/payroll", name: "Payroll", section: "money", icon: Banknote, desc: "Crew hours and what a week of pay costs" },
  { path: "/startup-budget", name: "Real Budget & Business Plan", section: "money", icon: Landmark, desc: "Your own numbers, and a plan for a lender" },
  { path: "/launch-checklist", name: "Launch Checklist", section: "launch", icon: Rocket, desc: "What to do before opening day, with a countdown" },
  { path: "/paper-trail", name: "Permits", section: "launch", icon: Compass, desc: "Your permits, inspections, and due dates" },
  { path: "/crew-quarters", name: "Crew Training", section: "launch", icon: School, desc: "What to teach your crew, and your documents" },
  { path: "/day-one", name: "Day One Practice", section: "launch", icon: Timer, desc: "Practice rush-hour decisions" },
];

export const toolByPath = (path) => TOOLS.find((tool) => tool.path === path);

/** The section of a tool or of a section screen. */
export const sectionByPath = (path) => {
  const id = toolByPath(path)?.section;
  return SECTIONS.find((section) => section.path === path || section.id === id);
};
