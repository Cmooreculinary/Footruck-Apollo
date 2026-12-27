import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import PaintedVehicle from "@/components/PaintedVehicle";
import { getPaintById, paintLayerFor } from "../config/paintCatalog";

const SHOWROOM_TRUCKS = [
  { id: 1,  name: "The Copperhead",  chassis: "truck_01", category: "Classic",  style: "BBQ · Rustic", paint: 26 },
  { id: 2,  name: "Midnight Runner", chassis: "truck_02", category: "Urban",    style: "Coffee · Minimal", paint: 29 },
  { id: 3,  name: "The Baja King",   chassis: "truck_03", category: "Festival", style: "Mexican · Bold", paint: 7 },
  { id: 4,  name: "Silver Dollar",   chassis: "truck_05", category: "Premium",  style: "Brunch · Upscale", paint: 27 },
  { id: 5,  name: "The Iron Skillet",chassis: "truck_01", category: "Classic",  style: "Southern · Comfort", paint: 28 },
  { id: 6,  name: "Coast Runner",    chassis: "truck_04", category: "Modern",   style: "Seafood · Fresh", paint: 18 },
  { id: 7,  name: "Ember & Oak",     chassis: "truck_06", category: "Festival", style: "BBQ · Artisan", paint: 3 },
  { id: 8,  name: "The Neon Spoon",  chassis: "truck_02", category: "Urban",    style: "Asian Fusion · Trendy", paint: 22 },
  { id: 9,  name: "Desert Rose",     chassis: "truck_05", category: "Premium",  style: "Southwest · Elevated", paint: 24 },
  { id: 10, name: "The Grid Iron",   chassis: "truck_03", category: "Classic",  style: "Burgers · American", paint: 14 },

  { id: 11, name: "La Llama Roja",   chassis: "truck_01", category: "Festival", style: "Latin · Vibrant", paint: 2 },
  { id: 12, name: "The Gilded Fork", chassis: "truck_05", category: "Premium",  style: "French · Refined", paint: 21 },
  { id: 13, name: "Blue Smoke",      chassis: "truck_03", category: "Classic",  style: "BBQ · Competition", paint: 17 },
  { id: 14, name: "Tokyo Drift",     chassis: "truck_02", category: "Urban",    style: "Japanese · Street", paint: 19 },
  { id: 15, name: "The Piedmont",    chassis: "truck_06", category: "Festival", style: "NC BBQ · Heritage", paint: 9 },
  { id: 16, name: "Crescent City",   chassis: "truck_01", category: "Classic",  style: "Cajun · NOLA", paint: 20 },
  { id: 17, name: "The Forge",       chassis: "truck_04", category: "Modern",   style: "Craft · Industrial", paint: 4 },
  { id: 18, name: "Harvest Moon",    chassis: "truck_06", category: "Festival", style: "Farm-to-Truck · Seasonal", paint: 8 },
  { id: 19, name: "Miami Vice",      chassis: "truck_02", category: "Urban",    style: "Cuban · Coastal", paint: 12 },
  { id: 20, name: "The Smokehouse",  chassis: "truck_03", category: "Classic",  style: "BBQ · Texas", paint: 5 },
  { id: 21, name: "Sakura Street",   chassis: "truck_04", category: "Modern",   style: "Japanese · Clean", paint: 23 },
  { id: 22, name: "The Cardinal",    chassis: "truck_05", category: "Premium",  style: "Steakhouse · Bold", paint: 1 },
  { id: 23, name: "Porch Light",     chassis: "truck_01", category: "Classic",  style: "Southern · Homestyle", paint: 25 },
  { id: 24, name: "The Atlas",       chassis: "truck_03", category: "Modern",   style: "Global · Adventure", paint: 13 },
  { id: 25, name: "Gold Rush",       chassis: "truck_06", category: "Festival", style: "California · Fresh", paint: 6 },
  { id: 26, name: "The Vault",       chassis: "truck_05", category: "Premium",  style: "Speakeasy · Dark", paint: 15 },
  { id: 27, name: "Rio Grande",      chassis: "truck_01", category: "Festival", style: "Tex-Mex · Fiesta", paint: 10 },
  { id: 28, name: "The Workshop",    chassis: "truck_04", category: "Modern",   style: "Craft Beer · Casual", paint: 16 },
  { id: 29, name: "Magnolia",        chassis: "truck_06", category: "Classic",  style: "Southern · Elegant", paint: 30 },
  { id: 30, name: "The Summit",      chassis: "truck_02", category: "Premium",  style: "Mountain · Elevated", paint: 11 },
];

const FILTERS = ["All", "Classic", "Modern", "Premium", "Festival", "Urban"];

const TruckShowroom = () => {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState("All");

  const filtered = SHOWROOM_TRUCKS.filter(
    t => activeFilter === "All" || t.category === activeFilter
  );

  return (
    <div className="min-h-screen bg-transparent text-zinc-100">

      {/* Hero Header */}
      <div
        className="smoke-bar relative overflow-hidden border-b border-white/10"
      >
        <div className="max-w-7xl mx-auto px-6 py-14">
          <Link
            to="/paint-shop"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-white transition-colors mb-8 group"
          >
            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            Back to Paint Shop
          </Link>
          <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-none mb-3">
            Style Ideas
          </h1>
          <p className="text-lg text-zinc-400 max-w-xl">
            30 names and food styles, each with its own truck and color. All free. Pick one to start from, then make it yours in the Paint Shop.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="max-w-7xl mx-auto px-6 pt-8 pb-5">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {FILTERS.map(f => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-all ${
                activeFilter === f
                  ? "bg-[#EC5B13] border-[#EC5B13] text-[#0D0D0D]"
                  : "border-white/10 text-zinc-400 hover:border-white/20 hover:text-white"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <p className="text-xs text-zinc-500">
          Showing <span className="text-zinc-400 font-semibold">{filtered.length}</span> ideas
        </p>
      </div>

      {/* Truck Grid */}
      <div className="max-w-7xl mx-auto px-6 pb-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map(truck => {
            const paint = getPaintById(truck.paint);
            return (
              <div
                key={truck.id}
                className="smoke rounded-2xl overflow-hidden flex flex-col"
              >
                {/* Image area */}
                <div className="relative">
                  <PaintedVehicle
                    photo={`/trucks/${truck.chassis}.webp`}
                    layer={paintLayerFor(truck.chassis)}
                    hex={paint.hex}
                    alt={`${truck.name} in ${paint.name}`}
                    loading="lazy"
                    className="w-full"
                  />
                  <span className="absolute top-3 right-3 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-black/70 text-[#F4793B] border border-[#EC5B13]/40 tracking-wider">
                    {truck.category}
                  </span>
                </div>

                {/* Card body */}
                <div className="p-4 flex flex-col gap-3 flex-1">
                  <div>
                    <h3 className="text-base font-bold leading-tight text-white">{truck.name}</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">{truck.style}</p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-300">
                      <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: paint.hex }} aria-hidden="true" />
                      #{paint.id} {paint.name}
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("/paint-shop", { state: { truckModel: truck.chassis, paintId: truck.paint } })}
                    className="mt-auto min-h-[44px] text-sm font-semibold rounded-xl bg-[#EC5B13] text-[#0D0D0D] hover:bg-[#F2742F] transition-colors"
                  >
                    Start with this truck
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
};

export default TruckShowroom;
