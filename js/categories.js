// Normalized categories for marker icons. The original Type text is kept separately.

export const CATEGORIES = {
  museum: "Museum",
  restaurant: "Restaurant",
  cafe: "Cafe",
  "christmas-market": "Christmas market",
  shop: "Shop",
  park: "Park",
  viewpoint: "Viewpoint",
  neighborhood: "Neighborhood",
  "food-stall": "Food stall",
  market: "Market",
  airport: "Airport",
  square: "Square",
  bridge: "Bridge",
  palace: "Palace",
  library: "Library",
  cathedral: "Cathedral",
  landmark: "Landmark",
  event: "Event",
  activity: "Activity",
  attraction: "Attraction",
  "train-station": "Train station",
  "cable-car": "Cable car",
  hotel: "Hotel",
  other: "Other",
};

// First match wins. Compound sheet values such as "Museum / palace" land on one icon.
const RULES = [
  ["christmas-market", /christmas\s*market/i],
  ["train-station", /train\s*station/i],
  ["cable-car", /cable\s*car|funicular/i],
  ["hotel", /\bhotel\b|\blodging\b/i],
  ["airport", /airport/i],
  ["cathedral", /cathedral/i],
  ["library", /library/i],
  ["museum", /museum/i],
  ["palace", /palace/i],
  ["park", /park|garden/i],
  ["viewpoint", /viewpoint/i],
  ["bridge", /bridge/i],
  ["cafe", /caf[eé]/i],
  ["food-stall", /food\s*stall|\bstall\b/i],
  ["restaurant", /restaurant/i],
  ["market", /market/i],
  ["shop", /shop/i],
  ["square", /square/i],
  ["landmark", /landmark|architecture/i],
  ["neighborhood", /neighborhood|village/i],
  ["event", /\bevent\b/i],
  ["activity", /activity|\btour\b/i],
  ["attraction", /attraction|cemetery/i],
];

export function categoryFor(originalType) {
  const text = originalType == null ? "" : String(originalType);
  for (const [category, pattern] of RULES) {
    if (pattern.test(text)) return category;
  }
  return "other";
}

// Enriched categories use spaces and slashes. Icon files use hyphenated ids.
const CATEGORY_ALIASES = {
  "christmas market": "christmas-market",
  "food stall": "food-stall",
  "church/cathedral": "cathedral",
  "church-cathedral": "cathedral",
  "activity/tour": "activity",
  "activity-tour": "activity",
};

export function resolveCategory(rawCategory, originalType) {
  if (typeof rawCategory === "string") {
    const text = rawCategory.trim().toLowerCase();
    const alias = CATEGORY_ALIASES[text];
    if (alias && Object.prototype.hasOwnProperty.call(CATEGORIES, alias)) return alias;
    const slug = text.replace(/[/\s]+/g, "-");
    if (Object.prototype.hasOwnProperty.call(CATEGORIES, slug)) return slug;
    if (Object.prototype.hasOwnProperty.call(CATEGORIES, text)) return text;
  }
  return categoryFor(originalType);
}

export function categoryLabel(category) {
  return CATEGORIES[category] || CATEGORIES.other;
}
