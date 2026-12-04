import { categoryLabel } from "./categories.js";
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

function fact(label, text) {
  const bodyText = shownText(text);
  const unknown = bodyText === "unknown";
  const body = unknown ? "unknown" : escapeHtml(bodyText);
  return `<div class="fact"><dt>${label}</dt><dd${unknown ? ' class="unknown"' : ""}>${body}</dd></div>`;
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
  if (!values.length) return fact(label, "unknown");
  const html = values.map((value) => {
    const url = safeHttpUrl(value);
    if (!url) return escapeHtml(String(value));
    const safe = escapeHtml(url);
    return `<a href="${safe}" title="${safe}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkLabel(url))}</a>`;
  }).join("<br>");
  return `<div class="fact"><dt>${label}</dt><dd>${html}</dd></div>`;
}

function bookingFact(place) {
  if (!known(place.bookingLink)) return fact("Booking link", "unknown");
  const url = safeHttpUrl(place.bookingLink);
  if (!url) return fact("Booking link", place.bookingLink);
  return linkFact("Booking link", [url]);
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
  const where = [place.city, place.country].filter(Boolean).map((part) => escapeHtml(part)).join(", ");
  const bits = [];
  if (place.dayInVideo) bits.push(escapeHtml(place.dayInVideo));
  if (place.videoTimestamp) bits.push(escapeHtml(place.videoTimestamp));
  if (place.certainty) bits.push(escapeHtml(place.certainty));
  if (place.sourceVideo) bits.push(escapeHtml(place.sourceVideo));
  if (place.alsoInOtherVideo) bits.push(escapeHtml(place.alsoInOtherVideo));

  const banner = options.listBanner
    ? `<p class="list-popup-note">No place has coordinates yet, so there are no map markers. This is the marker popup, opened from the place list.</p>`
    : "";

  const identity = identityFact(place);
  const hideCredits = Boolean(options.hideCredits);
  const booking = hideCredits && /youtube\.com|youtu\.be/i.test(String(place.bookingLink || ""))
    ? fact("Booking link", "unknown")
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
