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

// Identical coordinates share one marker. Nearby but different points stay apart.
export function locationKey(place) {
  if (!hasLocation(place)) return null;
  return `${place.lat.toFixed(7)},${place.lng.toFixed(7)}`;
}

export function groupByLocation(places) {
  const groups = [];
  const indexByKey = new Map();
  for (const place of places) {
    const key = locationKey(place);
    if (!key) continue;
    let index = indexByKey.get(key);
    if (index === undefined) {
      index = groups.length;
      indexByKey.set(key, index);
      groups.push([]);
    }
    groups[index].push(place);
  }
  return groups;
}

export function sameLocation(places, place) {
  const key = locationKey(place);
  if (!key) return [place];
  return places.filter((item) => locationKey(item) === key);
}

function normalizeHighlights(value) {
  const text = fieldValue(value);
  if (Array.isArray(text)) {
    const items = text.filter((item) => known(item)).map((item) => String(item).trim());
    return items.length ? items : null;
  }
  return nullableString(text);
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function fieldValue(value) {
  if (isRecord(value) && Object.prototype.hasOwnProperty.call(value, "value")) return value.value;
  return value;
}

function originalRecord(raw) {
  return isRecord(raw.original) ? raw.original : null;
}

function sheetValue(raw, original, flatKeys, originalKey) {
  if (original && Object.prototype.hasOwnProperty.call(original, originalKey)) return original[originalKey];
  return pick(raw, flatKeys);
}

function combineNotes(sheet, research) {
  const parts = [];
  if (known(sheet)) parts.push(String(sheet).trim());
  if (known(research)) {
    const text = String(research).trim();
    if (!parts.includes(text)) parts.push(text);
  }
  return parts.length ? parts.join("\n") : null;
}

export function collectSourceUrls(raw) {
  const chunks = [];
  const push = (value) => {
    if (typeof value === "string" && value.trim()) chunks.push(value);
  };
  if (isRecord(raw.coordinates)) push(raw.coordinates.source);
  for (const key of ["address", "hours", "description", "highlights", "reservation", "booking"]) {
    if (isRecord(raw[key])) push(raw[key].source);
  }
  const listed = pick(raw, ["sourceUrls", "source_urls"]);
  if (Array.isArray(listed)) {
    for (const item of listed) push(typeof item === "string" ? item : "");
  }
  const urls = [];
  const seen = new Set();
  for (const chunk of chunks) {
    const matches = chunk.match(/https?:\/\/[^\s;]+/gi) || [];
    for (const match of matches) {
      const url = match.replace(/[),.;]+$/, "");
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
  }
  return urls;
}

export function normalizePlace(raw, index) {
  const original = originalRecord(raw);
  const label = nullableString(sheetValue(raw, original, ["label", "Place"], "Place"));
  const originalType = nullableString(sheetValue(raw, original, ["originalType", "Type"], "Type"));
  const numberValue = sheetValue(raw, original, ["number", "#"], "#");
  const number = numberValue === null || numberValue === undefined || numberValue === ""
    ? null
    : Number(numberValue);
  const coords = isRecord(raw.coordinates) ? raw.coordinates : null;
  let lat = finiteCoord(coords ? coords.lat : pick(raw, ["lat", "latitude"]));
  let lng = finiteCoord(coords ? coords.lng : pick(raw, ["lng", "lon", "longitude"]));
  if (lat === null || lng === null) {
    lat = null;
    lng = null;
  }
  const explicitId = nullableString(pick(raw, ["id"]));
  const id = explicitId || (number !== null && Number.isFinite(number) ? String(number) : `place-${index + 1}`);
  const hoursRecord = isRecord(raw.hours) ? raw.hours : null;
  const reservationNeeded = isRecord(raw.reservation) && Object.prototype.hasOwnProperty.call(raw.reservation, "needed")
    ? raw.reservation.needed
    : pick(raw, ["reservationNeeded", "reservation_needed"]);
  const bookingLink = isRecord(raw.booking) && Object.prototype.hasOwnProperty.call(raw.booking, "link")
    ? raw.booking.link
    : pick(raw, ["bookingLink", "booking_link"]);
  const sheetNotes = original
    ? original["My notes"]
    : pick(raw, ["myNotes", "notes", "My notes"]);
  const researchNotes = original && typeof raw.notes === "string" ? raw.notes : null;
  const sourceVideoRecord = isRecord(raw.source_video) ? raw.source_video : null;
  const loggedTimestamp = nullableString(sheetValue(raw, original, ["videoTimestamp", "Video timestamp"], "Video timestamp"));
  const recordedTimestamp = nullableString(sourceVideoRecord ? sourceVideoRecord.timestamp : null);

  return {
    id,
    label: label || "unknown",
    originalType: originalType || "unknown",
    category: resolveCategory(pick(raw, ["category"]), originalType),
    city: nullableString(sheetValue(raw, original, ["city", "City"], "City")) || "unknown",
    country: nullableString(sheetValue(raw, original, ["country", "Country"], "Country")),
    dayInVideo: nullableString(sheetValue(raw, original, ["dayInVideo", "Day in video"], "Day in video")),
    number: Number.isFinite(number) ? number : null,
    whatTheyDidOrAte: nullableString(sheetValue(raw, original, ["whatTheyDidOrAte", "What they did or ate"], "What they did or ate")),
    videoTimestamp: loggedTimestamp || recordedTimestamp,
    certainty: nullableString(sheetValue(raw, original, ["certainty", "Certainty"], "Certainty")),
    sourceVideo: nullableString(sheetValue(raw, original, ["sourceVideo", "Source video"], "Source video")),
    sourceVideoUrl: nullableString(sourceVideoRecord ? sourceVideoRecord.url : pick(raw, ["sourceVideoUrl", "source_video_url"])),
    alsoInOtherVideo: nullableString(sheetValue(raw, original, ["alsoInOtherVideo", "Also in other video"], "Also in other video")),
    go: nullableString(sheetValue(raw, original, ["go", "Go? (Yes / Maybe / No)"], "Go? (Yes / Maybe / No)")),
    myDay: nullableString(sheetValue(raw, original, ["myDay", "My day"], "My day")),
    myNotes: combineNotes(sheetNotes, researchNotes),
    lat,
    lng,
    address: nullableString(fieldValue(isRecord(raw.address) ? raw.address : pick(raw, ["address"]))),
    hours: nullableString(hoursRecord ? hoursRecord.value : pick(raw, ["hours"])),
    hoursSeasonal: nullableString(hoursRecord ? hoursRecord.seasonal_dates : pick(raw, ["hoursSeasonal", "hours_seasonal"])),
    description: nullableString(fieldValue(isRecord(raw.description) ? raw.description : pick(raw, ["description"]))),
    highlights: normalizeHighlights(isRecord(raw.highlights) ? raw.highlights : pick(raw, ["highlights"])),
    reservationNeeded: nullableString(reservationNeeded),
    bookingLink: nullableString(bookingLink),
    sourceUrls: collectSourceUrls(raw),
    identifiedName: nullableString(pick(raw, ["identified_name", "identifiedName"])),
    identificationConfidence: nullableString(pick(raw, ["identification_confidence", "identificationConfidence"])),
  };
}
