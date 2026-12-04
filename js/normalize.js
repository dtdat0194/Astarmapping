import { resolveCategory } from "./categories.js";

export function known(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string" && value.trim() === "") return false;
  if (Array.isArray(value) && value.length === 0) return false;
  return true;
}

export function finiteCoord(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(number)) return null;
  return number;
}

function pick(raw, keys) {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(raw, key)) return raw[key];
  }
  return null;
}

function nullableString(value) {
  if (!known(value)) return null;
  return String(value).trim();
}

export function displayField(value) {
  if (!known(value)) return "unknown";
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).join(", ");
  return String(value).trim();
}

export function hoursText(place) {
  const parts = [];
  if (known(place.hours)) parts.push(String(place.hours).trim());
  if (known(place.hoursSeasonal)) parts.push(`Seasonal: ${String(place.hoursSeasonal).trim()}`);
  if (!parts.length) return "unknown";
  return parts.join(" · ");
}

export function reservationText(value) {
  if (!known(value)) return "unknown";
  const text = String(value).trim();
  const lower = text.toLowerCase();
  if (lower === "yes" || lower === "no" || lower === "recommended") return lower;
  return text;
}

export function safeHttpUrl(value) {
  if (!known(value)) return null;
  try {
    const url = new URL(String(value).trim());
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return null;
  }
  return null;
}

export function hasLocation(place) {
  return Number.isFinite(place.lat) && Number.isFinite(place.lng);
}

function normalizeHighlights(value) {
  if (Array.isArray(value)) {
    const items = value.filter((item) => known(item)).map((item) => String(item).trim());
    return items.length ? items : null;
  }
  return nullableString(value);
}

export function normalizePlace(raw, index) {
  const label = nullableString(pick(raw, ["label", "Place"]));
  const originalType = nullableString(pick(raw, ["originalType", "Type"]));
  const numberValue = pick(raw, ["number", "#"]);
  const number = numberValue === null || numberValue === undefined || numberValue === ""
    ? null
    : Number(numberValue);
  let lat = finiteCoord(pick(raw, ["lat", "latitude"]));
  let lng = finiteCoord(pick(raw, ["lng", "lon", "longitude"]));
  if (lat === null || lng === null) {
    lat = null;
    lng = null;
  }
  const explicitId = nullableString(pick(raw, ["id"]));
  const id = explicitId || (number !== null && Number.isFinite(number) ? String(number) : `place-${index + 1}`);
  const sourceUrls = pick(raw, ["sourceUrls", "source_urls"]);

  return {
    id,
    label: label || "unknown",
    originalType: originalType || "unknown",
    category: resolveCategory(pick(raw, ["category"]), originalType),
    city: nullableString(pick(raw, ["city", "City"])) || "unknown",
    country: nullableString(pick(raw, ["country", "Country"])),
    dayInVideo: nullableString(pick(raw, ["dayInVideo", "Day in video"])),
    number: Number.isFinite(number) ? number : null,
    whatTheyDidOrAte: nullableString(pick(raw, ["whatTheyDidOrAte", "What they did or ate"])),
    videoTimestamp: nullableString(pick(raw, ["videoTimestamp", "Video timestamp"])),
    certainty: nullableString(pick(raw, ["certainty", "Certainty"])),
    sourceVideo: nullableString(pick(raw, ["sourceVideo", "Source video"])),
    alsoInOtherVideo: nullableString(pick(raw, ["alsoInOtherVideo", "Also in other video"])),
    go: nullableString(pick(raw, ["go", "Go? (Yes / Maybe / No)"])),
    myDay: nullableString(pick(raw, ["myDay", "My day"])),
    myNotes: nullableString(pick(raw, ["myNotes", "notes", "My notes"])),
    lat,
    lng,
    address: nullableString(pick(raw, ["address"])),
    hours: nullableString(pick(raw, ["hours"])),
    hoursSeasonal: nullableString(pick(raw, ["hoursSeasonal", "hours_seasonal"])),
    description: nullableString(pick(raw, ["description"])),
    highlights: normalizeHighlights(pick(raw, ["highlights"])),
    reservationNeeded: nullableString(pick(raw, ["reservationNeeded", "reservation_needed"])),
    bookingLink: nullableString(pick(raw, ["bookingLink", "booking_link"])),
    sourceUrls: Array.isArray(sourceUrls) ? sourceUrls.filter((item) => known(item)).map((item) => String(item)) : [],
    identifiedName: nullableString(pick(raw, ["identifiedName", "identified_name"])),
    identificationConfidence: nullableString(pick(raw, ["identificationConfidence", "identification_confidence"])),
  };
}
