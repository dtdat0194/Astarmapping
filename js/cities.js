// Camera targets for the city switcher only.
// These are well-known city centers. Never copy them onto a place.
// A place is drawn only when its own lat/lng are present in the place data.

export const CITY_CAMERAS = {
  Vienna: { lat: 48.2082, lng: 16.3738, zoom: 14 },
  Salzburg: { lat: 47.799, lng: 13.0477, zoom: 15 },
  Hallstatt: { lat: 47.5622, lng: 13.6493, zoom: 16 },
  "St. Gilgen": { lat: 47.7667, lng: 13.3667, zoom: 15 },
  Wattens: { lat: 47.2894, lng: 11.5908, zoom: 15 },
};

export const CITY_ORDER = ["Vienna", "Salzburg", "Hallstatt", "St. Gilgen", "Wattens"];

export const DEFAULT_CITY = "Vienna";

export function cityCamera(city) {
  return CITY_CAMERAS[city] || null;
}

export function orderedCities(places) {
  const present = new Set(places.map((place) => place.city || "unknown"));
  const known = CITY_ORDER.filter((city) => present.has(city));
  const extras = [...present]
    .filter((city) => !CITY_ORDER.includes(city))
    .sort((a, b) => a.localeCompare(b));
  return known.concat(extras);
}
