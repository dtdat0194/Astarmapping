import { hasLocation } from "./normalize.js";

export const TRAVEL_MODES = [
  { id: "WALK", label: "Walking" },
  { id: "TRANSIT", label: "Public transport" },
  { id: "DRIVE", label: "Car" },
];

const ROUTES_ENDPOINT = "https://routes.googleapis.com/directions/v2:computeRoutes";
const FIELD_MASK = "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline";

export function parseDuration(duration) {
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

function readChunk(encoded, index) {
  let shift = 0;
  let result = 0;
  let byte = 0;
  do {
    if (index >= encoded.length) throw new Error("Broken polyline");
    byte = encoded.charCodeAt(index) - 63;
    index += 1;
    result |= (byte & 0x1f) << shift;
    shift += 5;
  } while (byte >= 0x20);
  const delta = result & 1 ? ~(result >> 1) : result >> 1;
  return { delta, index };
}

export function decodePolyline(encoded) {
  const coordinates = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    const latPart = readChunk(encoded, index);
    index = latPart.index;
    lat += latPart.delta;
    const lngPart = readChunk(encoded, index);
    index = lngPart.index;
    lng += lngPart.delta;
    coordinates.push([lat / 1e5, lng / 1e5]);
  }
  return coordinates;
}

function waypoint(place) {
  return {
    location: {
      latLng: {
        latitude: place.lat,
        longitude: place.lng,
      },
    },
  };
}

function departureTime() {
  const when = new Date();
  when.setUTCDate(when.getUTCDate() + 1);
  when.setUTCHours(9, 0, 0, 0);
  return when.toISOString();
}

async function computeRoute(places, mode, apiKey, fetchImpl) {
  const body = {
    origin: waypoint(places[0]),
    destination: waypoint(places[places.length - 1]),
    travelMode: mode,
    polylineQuality: "OVERVIEW",
    languageCode: "en",
  };
  const middle = places.slice(1, -1);
  if (middle.length) body.intermediates = middle.map(waypoint);
  if (mode === "DRIVE") body.routingPreference = "TRAFFIC_UNAWARE";
  if (mode === "TRANSIT") body.departureTime = departureTime();

  const response = await fetchImpl(ROUTES_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify(body),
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
  const route = data.routes && data.routes[0];
  if (!route || !route.duration) throw new Error("No route returned");
  return {
    duration: route.duration,
    distanceMeters: route.distanceMeters,
    polyline: route.polyline ? route.polyline.encodedPolyline : null,
  };
}

// Transit requests cannot take intermediate stops, so each leg is a real call.
// Durations are added and labeled as a sum. Nothing is estimated locally.
async function computeTransit(places, apiKey, fetchImpl) {
  let seconds = 0;
  let meters = 0;
  const polylines = [];
  for (let index = 0; index < places.length - 1; index += 1) {
    const leg = await computeRoute([places[index], places[index + 1]], "TRANSIT", apiKey, fetchImpl);
    const legSeconds = parseDuration(leg.duration);
    if (legSeconds === null) throw new Error("Transit leg missing a duration");
    seconds += legSeconds;
    if (Number.isFinite(leg.distanceMeters)) meters += leg.distanceMeters;
    if (leg.polyline) polylines.push(leg.polyline);
  }
  return {
    duration: `${seconds}s`,
    distanceMeters: meters,
    polyline: polylines[0] || null,
    polylines,
    note: "Sum of each leg. Transit routing does not accept intermediate stops in one request.",
  };
}

export async function planTravelTimes(places, apiKey, fetchImpl = fetch) {
  const key = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!key) return { status: "missing-key", times: [] };
  if (!Array.isArray(places) || places.length < 2) return { status: "need-two", times: [] };
  if (places.some((place) => !hasLocation(place))) return { status: "missing-location", times: [] };

  const times = [];
  for (const mode of TRAVEL_MODES) {
    try {
      const result = mode.id === "TRANSIT"
        ? await computeTransit(places, key, fetchImpl)
        : await computeRoute(places, mode.id, key, fetchImpl);
      times.push({ mode: mode.id, ok: true, ...result });
    } catch (error) {
      times.push({
        mode: mode.id,
        ok: false,
        error: error instanceof Error ? error.message : "Request failed",
      });
    }
  }
  return { status: "ok", times };
}
