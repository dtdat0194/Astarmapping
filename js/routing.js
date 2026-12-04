import { hasLocation } from "./normalize.js";

export const TRAVEL_MODES = [
  { id: "WALK", label: "Walking" },
  { id: "TRANSIT", label: "Public transport" },
  { id: "DRIVE", label: "Car" },
];

export const TRANSIT_UNAVAILABLE = "unavailable (OpenRouteService has no public transport)";

const ORS_DIRECTIONS = "https://api.heigit.org/openrouteservice/v2/directions";

const PROFILES = {
  WALK: "foot-walking",
  DRIVE: "driving-car",
};

export function parseDuration(duration) {
  if (typeof duration === "number" && Number.isFinite(duration) && duration >= 0) return duration;
  if (typeof duration !== "string") return null;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(duration.trim());
  if (!match) return null;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return seconds;
}

export function formatDuration(duration) {
  const seconds = parseDuration(duration);
  if (seconds === null) return "unknown";
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "< 1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "unknown";
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km >= 10 ? km.toFixed(0) : km.toFixed(1)} km`;
}

function routeLine(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  return geometry.coordinates
    .filter((pair) => Array.isArray(pair) && pair.length >= 2)
    .map(([lng, lat]) => [lat, lng]);
}

async function computeRoute(places, mode, apiKey, fetchImpl) {
  const profile = PROFILES[mode];
  const response = await fetchImpl(`${ORS_DIRECTIONS}/${profile}/geojson`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: apiKey,
    },
    body: JSON.stringify({
      coordinates: places.map((place) => [place.lng, place.lat]),
    }),
  });

  if (!response.ok) {
    let detail = "";
    try {
      const text = await response.text();
      if (text && !text.includes(apiKey)) detail = ` ${text.slice(0, 160)}`;
    } catch {
      detail = "";
    }
    throw new Error(`HTTP ${response.status}${detail}`.trim());
  }

  const data = await response.json();
  const feature = data.features && data.features[0];
  const summary = feature && feature.properties && feature.properties.summary;
  if (!summary || !Number.isFinite(summary.duration)) throw new Error("No route returned");
  return {
    duration: summary.duration,
    distanceMeters: summary.distance,
    line: routeLine(feature.geometry),
  };
}

export async function planTravelTimes(places, apiKey, fetchImpl = fetch) {
  const key = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!key) return { status: "missing-key", times: [] };
  if (!Array.isArray(places) || places.length < 2) return { status: "need-two", times: [] };
  if (places.some((place) => !hasLocation(place))) return { status: "missing-location", times: [] };

  const times = [];
  for (const mode of ["WALK", "DRIVE"]) {
    try {
      const result = await computeRoute(places, mode, key, fetchImpl);
      times.push({ mode, ok: true, ...result });
    } catch (error) {
      times.push({
        mode,
        ok: false,
        error: error instanceof Error ? error.message : "Request failed",
      });
    }
  }
  return { status: "ok", times };
}
