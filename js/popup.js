import { categoryLabel } from "./categories.js";
import { displayCity } from "./cities.js";
import { stripVideoMentions } from "./strip-video-mentions.js";
import {
  displayField,
  hasLocation,
  hoursText,
  known,
  reservationText,
  safeHttpUrl,
} from "./normalize.js";

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function shownText(text) {
  if (text === "unknown") return "unknown";
  const cleaned = stripVideoMentions(text);
  return cleaned && cleaned.trim() ? cleaned.trim() : "unknown";
}

// A row is dropped only when the whole value is "unknown".
// "unknown (closed…)", "n/a", and "no" still say something, so they stay.
export function isOnlyUnknown(value) {
  return String(value ?? "").trim().toLowerCase() === "unknown";
}

function plainLine(value) {
  if (!known(value)) return "";
  const raw = Array.isArray(value)
    ? value.map((item) => String(item).trim()).filter(Boolean).join(", ")
    : String(value);
  const cleaned = stripVideoMentions(raw);
  const text = typeof cleaned === "string" ? cleaned.trim() : "";
  if (!text || isOnlyUnknown(text)) return "";
  return text;
}

// Full hours, or the whole fallback text. Nothing is cut at ";" or ".".
export function shortSummary(place) {
  const hours = plainLine(hoursText(place));
  if (hours) return `Hours ${hours}`;
  const fallback = [place.description, place.highlights, place.address, place.whatTheyDidOrAte]
    .map((value) => plainLine(value))
    .find(Boolean);
  return fallback || "Hours unknown";
}

// The summary repeats the hours line. Hide it once the Hours row is open.
export function hideSummaryWhenOpen(detailsOpen) {
  return Boolean(detailsOpen);
}

function fact(label, text) {
  const bodyText = shownText(text);
  if (isOnlyUnknown(bodyText)) return "";
  return `<div class="fact"><dt>${label}</dt><dd>${escapeHtml(bodyText)}</dd></div>`;
}

function linkLabel(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const tail = parsed.pathname.replace(/\/$/, "").split("/").filter(Boolean).pop();
    return tail ? `${host}/${tail}` : host;
  } catch {
    return url;
  }
}

function linkFact(label, values) {
  if (!values.length) return "";
  const html = values.map((value) => {
    const url = safeHttpUrl(value);
    if (!url) return escapeHtml(String(value));
    const safe = escapeHtml(url);
    return `<a href="${safe}" title="${safe}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkLabel(url))}</a>`;
  }).join("<br>");
  return `<div class="fact"><dt>${label}</dt><dd>${html}</dd></div>`;
}

function bookingFact(place) {
  if (!known(place.bookingLink)) return "";
  const url = safeHttpUrl(place.bookingLink);
  if (!url) return fact("Booking link", place.bookingLink);
  return linkFact("Booking link", [url]);
}

// Public watch pages linked from the "Places visited" sheet. Not secrets.
const SOURCE_VIDEO_URLS = {
  1: "https://www.youtube.com/watch?v=9tysWu4Hv-c",
  2: "https://www.youtube.com/watch?v=GfGcRi_WPV4",
  3: "https://www.youtube.com/watch?v=2C1dw1NpIj8",
};

function watchPage(href) {
  const safe = safeHttpUrl(href);
  if (!safe) return null;
  try {
    const url = new URL(safe);
    url.searchParams.delete("t");
    return url.toString();
  } catch {
    return safe;
  }
}

function sourceVideoBase(place) {
  const direct = watchPage(place && place.sourceVideoUrl);
  if (direct) return direct;
  const match = String(place && place.sourceVideo || "").match(/\bVideo\s+(\d+)\b/i);
  if (!match) return null;
  return SOURCE_VIDEO_URLS[Number(match[1])] || null;
}

function clockMoments(timestamp) {
  if (!known(timestamp)) return [];
  const moments = [];
  for (const match of String(timestamp).matchAll(/~?(\d{1,3}):([0-5]\d)/g)) {
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    moments.push({
      label: `${minutes}:${match[2]}`,
      totalSeconds: minutes * 60 + seconds,
    });
  }
  return moments;
}

function youtubeAnchor(href, label) {
  const safe = escapeHtml(href);
  return `<a href="${safe}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

function videoPlaces(place, sharedPlaces) {
  const list = Array.isArray(sharedPlaces) && sharedPlaces.length ? sharedPlaces : [place];
  return list.slice().sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

function sourceVideoFact(place, sharedPlaces) {
  const seen = new Set();
  const lines = [];
  for (const item of videoPlaces(place, sharedPlaces)) {
    const base = sourceVideoBase(item);
    if (!base) continue;
    const moments = clockMoments(item.videoTimestamp);
    const join = base.includes("?") ? "&" : "?";
    const entries = moments.length
      ? moments.map((moment) => ({
        href: `${base}${join}t=${moment.totalSeconds}s`,
        label: moment.label,
      }))
      : [{ href: base, label: "" }];
    for (const entry of entries) {
      const key = `${entry.href}|${entry.label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(entry.label
        ? `${youtubeAnchor(entry.href, "YouTube")} · ${youtubeAnchor(entry.href, entry.label)}`
        : youtubeAnchor(entry.href, "YouTube"));
    }
  }
  if (!lines.length) return "";
  return `<div class="fact"><dt>Source video</dt><dd>${lines.join("<br>")}</dd></div>`;
}

function notApplicable(value) {
  return !known(value) || /^n\/a\b/i.test(String(value).trim());
}

function identityFact(place) {
  const unnamed = /^unnamed\b/i.test(place.label);
  if (!unnamed && notApplicable(place.identifiedName)) return "";
  const name = notApplicable(place.identifiedName) ? "unknown" : String(place.identifiedName).trim();
  const confidence = notApplicable(place.identificationConfidence)
    ? "unknown"
    : String(place.identificationConfidence).trim();
  return fact("Identified name", `${name} · ${confidence}`);
}

export function placeCardHtml(place, options = {}) {
  const where = [displayCity(place), place.country].filter(Boolean).map((part) => escapeHtml(part)).join(", ");
  const bits = [];
  if (place.dayInVideo) bits.push(escapeHtml(place.dayInVideo));
  if (place.certainty) bits.push(escapeHtml(place.certainty));

  const banner = options.listBanner
    ? `<p class="list-popup-note">No place has coordinates yet, so there are no map markers. This is the marker popup, opened from the place list.</p>`
    : "";

  const identity = identityFact(place);
  const hideCredits = Boolean(options.hideCredits);
  const booking = hideCredits && /youtube\.com|youtu\.be/i.test(String(place.bookingLink || ""))
    ? ""
    : bookingFact(place);

  const didText = place.whatTheyDidOrAte ? shownText(place.whatTheyDidOrAte) : "";
  const did = didText && didText !== "unknown"
    ? `<p class="did"><span>What they did</span> ${escapeHtml(didText)}</p>`
    : "";

  return `<article class="popup-card" data-label="${escapeHtml(place.label)}">
    ${banner}
    <header class="popup-head">
      <img src="assets/icons/${escapeHtml(place.category)}.png" width="48" height="48" alt="">
      <div>
        <h3>${escapeHtml(place.label)}</h3>
        <p class="type-line">${escapeHtml(place.originalType)} · ${escapeHtml(categoryLabel(place.category))}</p>
        <p class="type-line">${where}</p>
      </div>
    </header>
    ${hasLocation(place) ? "" : `<p class="loc-flag">location unknown</p>`}
    <dl class="facts">
      ${fact("Description", displayField(place.description))}
      ${fact("Highlights", displayField(place.highlights))}
      ${sourceVideoFact(place, options.sharedPlaces)}
      ${fact("Hours", hoursText(place))}
      ${fact("Notes", displayField(place.myNotes))}
      ${fact("Reservation needed", reservationText(place.reservationNeeded))}
      ${booking}
      ${fact("Address", displayField(place.address))}
      ${hideCredits ? "" : linkFact("Sources", place.sourceUrls)}
      ${identity}
    </dl>
    ${did}
    ${!hideCredits && bits.length ? `<p class="meta-line">${bits.join(" · ")}</p>` : ""}
  </article>`;
}
