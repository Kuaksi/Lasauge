/** Rideable vehicles for the town (cosmetic: they only change how you look and how fast you get around town). */
export interface VehicleDef {
  id: string;
  name: string;
  icon: string;
  /** town speed multiplier while riding */
  speed: number;
  lore: string;
}

export const VEHICLES: Record<string, VehicleDef> = {
  caponera: {
    id: "caponera",
    name: "Caponera Nicaragüense",
    icon: "🛺",
    speed: 1.7,
    lore: "Red, loud and full of flecos. Room for one driver and the whole barrio. (Nicaragua)",
  },
};

export const isVehicle = (id: unknown): id is string => typeof id === "string" && id in VEHICLES;

/** sprite layers (64×64, same frame as the hero): back is drawn behind the hero, front over it */
export const vehicleSprite = (id: string, view: "side" | "front" | "back", layer: "back" | "front") => `/sprites/town/${id}-${view}-${layer}.png`;

/** town chat */
export const TOWN_CHAT = { maxLength: 140, history: 30, bubbleMs: 6000 } as const;
/** how often the town reports your position, and how long until a quiet hero leaves the town */
export const TOWN_LIVE = { pulseMs: 1500, goneMs: 12_000 } as const;
