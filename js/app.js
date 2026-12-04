import { cityCamera, DEFAULT_CITY, displayCity, orderedCities } from "./cities.js";
import { groupByLocation, hasLocation, normalizePlace, sameLocation } from "./normalize.js";
import { escapeHtml, hideSummaryWhenOpen, placeCardHtml, shortSummary } from "./popup.js";
import {
  formatDistance,
  formatDuration,
  planTravelTimes,
  TRANSIT_UNAVAILABLE,
  TRAVEL_MODES,
} from "./routing.js";

const state = {
  places: [],
  source: "stand-in",
  city: DEFAULT_CITY,
  selectedIds: [],
  openId: null,
  routeOpen: false,
  moreOpen: false,
  apiKey: "",
  map: null,
  markers: null,
  routeLine: null,
  timesStatus: "missing-key",
  times: [],
  activeMode: "WALK",
};

let requestToken = 0;
let ignoreMapClick = false;

function $(selector) {
  return document.querySelector(selector);
}

async function loadApiKey() {
  try {
    const response = await fetch("config.local.json", { cache: "no-store" });
    if (!response.ok) return "";
    const data = await response.json();
    return typeof data.OPENROUTESERVICE_API_KEY === "string" ? data.OPENROUTESERVICE_API_KEY.trim() : "";
  } catch {
    return "";
  }
}

async function fetchPlaceFile(url) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || !Array.isArray(data.places) || data.places.length === 0) return null;
    return data.places;
  } catch {
    return null;
  }
}

async function loadPlaces() {
  const enriched = await fetchPlaceFile("data/places-enriched.json");
  if (enriched) {
    const video3 = await fetchPlaceFile("data/video3-enriched.json");
    const raw = video3 ? enriched.concat(video3) : enriched;
    return {
      source: "enriched",
      places: raw.map((item, index) => normalizePlace(item, index)),
    };
  }

  const standin = await fetch("data/places-visited-standin.json", { cache: "no-store" });
  if (!standin.ok) throw new Error(`Could not load stand-in places (HTTP ${standin.status}).`);
  const data = await standin.json();
  if (!data || !Array.isArray(data.places)) throw new Error("Stand-in file has no places array.");
  return {
    source: "stand-in",
    places: data.places.map((raw, index) => normalizePlace(raw, index)),
  };
}

function placesInCity() {
  return state.places
    .filter((place) => displayCity(place) === state.city)
    .slice()
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

function selectedPlaces() {
  return state.selectedIds
    .map((id) => state.places.find((place) => place.id === id))
    .filter(Boolean);
}

function anyCoordinates() {
  return state.places.some((place) => hasLocation(place));
}

function createMap() {
  const Leaflet = window.L;
  if (!Leaflet) throw new Error("Leaflet did not load.");
  const camera = cityCamera(state.city) || cityCamera(DEFAULT_CITY);
  state.map = Leaflet.map("map", { zoomControl: false });
  if (camera) state.map.setView([camera.lat, camera.lng], camera.zoom);
  Leaflet.control.zoom({ position: "topleft" }).addTo(state.map);

  const osm = Leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  const carto = Leaflet.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    maxZoom: 20,
    subdomains: "abcd",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
  });
  osm.addTo(state.map);
  let tileErrors = 0;
  osm.on("tileerror", () => {
    tileErrors += 1;
    if (tileErrors === 4 && state.map.hasLayer(osm)) {
      state.map.removeLayer(osm);
      carto.addTo(state.map);
      console.info("OpenStreetMap tiles failed to load. Switched to CARTO voyager, which uses OpenStreetMap data.");
    }
  });
  state.markers = Leaflet.layerGroup().addTo(state.map);
  state.map.on("click", () => {
    if (ignoreMapClick) {
      ignoreMapClick = false;
      return;
    }
    if (state.openId) closePopup();
  });
  state.map.on("move", positionCard);
}

function moveCamera() {
  const camera = cityCamera(state.city);
  if (!camera || !state.map) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) state.map.setView([camera.lat, camera.lng], camera.zoom);
  else state.map.flyTo([camera.lat, camera.lng], camera.zoom, { duration: 0.8 });
}

function syncMarkers() {
  if (!state.markers) return;
  const Leaflet = window.L;
  state.markers.clearLayers();
  for (const group of groupByLocation(placesInCity())) {
    const place = group[0];
    const selected = group.some((item) => item.id === state.openId);
    const label = group.map((item) => item.label).join(" · ");
    const icon = Leaflet.divIcon({
      className: `journal-pin${selected ? " is-selected" : ""}`,
      html: `<img src="assets/pin.svg" alt="">`,
      iconSize: selected ? [30, 40] : [24, 32],
      iconAnchor: selected ? [15, 38] : [12, 30],
    });
    const marker = Leaflet.marker([place.lat, place.lng], { icon, title: label, alt: label });
    marker.on("click", (event) => {
      ignoreMapClick = true;
      if (event.originalEvent) event.originalEvent.stopPropagation();
      const open = group.find((item) => item.id === state.openId);
      openPlace((open || place).id);
    });
    marker.addTo(state.markers);
  }
}

function renderCities() {
  const cities = orderedCities(state.places);
  $("#city-switcher").innerHTML = cities.map((city) => {
    const pressed = city === state.city ? "true" : "false";
    return `<button type="button" class="city-button" data-city="${escapeHtml(city)}" aria-pressed="${pressed}">${escapeHtml(city)}</button>`;
  }).join("");
  document.body.dataset.city = state.city;
}

function renderSource() {
  const chip = $("#data-source");
  const located = state.places.filter((place) => hasLocation(place)).length;
  document.body.dataset.pins = String(located);
  document.body.dataset.placeCount = String(state.places.length);
  if (state.source === "enriched") {
    chip.textContent = `Enriched file · ${located} pins`;
    return;
  }
  chip.textContent = "Stand-in list. No enriched file yet.";
}

function renderList() {
  const list = $("#place-list");
  const scroll = list.scrollTop;
  const places = placesInCity();
  const located = places.filter((place) => hasLocation(place)).length;
  $("#places-count").textContent = `${places.length} places · ${located} on the map · ${places.length - located} location unknown`;
  if (!places.length) {
    list.innerHTML = `<li class="route-empty">No places for this city.</li>`;
    return;
  }
  list.innerHTML = places.map((place) => {
    const selectedIndex = state.selectedIds.indexOf(place.id);
    const selected = selectedIndex >= 0;
    const open = state.openId === place.id;
    const bits = [];
    if (place.number != null) bits.push(`#${place.number}`);
    if (place.dayInVideo) bits.push(place.dayInVideo);
    bits.push(place.originalType);
    return `<li class="place${selected ? " is-selected" : ""}${open ? " is-open" : ""}">
      <button type="button" class="place-open" data-open="${escapeHtml(place.id)}">
        <img class="pin-mini" src="assets/pin.svg" alt="">
        <span class="place-copy">
          <span class="place-name">${escapeHtml(place.label)}</span>
          <span class="place-meta">${escapeHtml(bits.join(" · "))}</span>
          ${hasLocation(place) ? `<span class="loc-known">on the map</span>` : `<span class="loc-unknown">location unknown</span>`}
        </span>
        ${selected ? `<span class="order-badge">${selectedIndex + 1}</span>` : ""}
      </button>
      <label class="add-check">
        <input type="checkbox" data-add="${escapeHtml(place.id)}" ${selected ? "checked" : ""}>
        <span>${selected ? "Added" : "Add"}</span>
      </label>
    </li>`;
  }).join("");
  list.scrollTop = scroll;
}

function applyMore() {
  const wrap = $("#detail-wrap");
  const button = $("#more-toggle");
  const short = $("#popup-short");
  wrap.hidden = !state.moreOpen;
  if (short) short.hidden = hideSummaryWhenOpen(state.moreOpen);
  button.textContent = state.moreOpen ? "Less" : "More";
  button.setAttribute("aria-expanded", state.moreOpen ? "true" : "false");
  if (!state.moreOpen) wrap.style.maxHeight = "";
}

function updateThumb() {
  const detail = $("#detail");
  const track = $("#scroll-track");
  const thumb = $("#scroll-thumb");
  if (!detail || !track || !thumb) return;
  const overflow = detail.scrollHeight - detail.clientHeight;
  if (!state.moreOpen || overflow <= 2) {
    track.hidden = true;
    return;
  }
  track.hidden = false;
  const trackHeight = track.clientHeight || detail.clientHeight;
  const thumbHeight = Math.max(28, trackHeight * (detail.clientHeight / detail.scrollHeight));
  const maxTop = Math.max(0, trackHeight - thumbHeight);
  const top = (detail.scrollTop / overflow) * maxTop;
  thumb.style.height = `${thumbHeight}px`;
  thumb.style.top = `${top}px`;
}

function fitExpandedDetail() {
  const popup = $("#place-popup");
  const wrap = $("#detail-wrap");
  if (!wrap) return;
  // The card's max-height and the flex column keep the detail region inside
  // the card. A pixel max-height on the scroller can overshoot that and clip
  // the last rows, so the scroller just fills whatever space is left.
  wrap.style.maxHeight = "";
  if (!popup || popup.hidden || !state.moreOpen) return;
  updateThumb();
}

function positionCard() {
  const popup = $("#place-popup");
  const place = state.places.find((item) => item.id === state.openId);
  if (!popup || popup.hidden || !place || !state.map) return;
  const mapEl = $("#map");
  const margin = 12;
  const width = popup.offsetWidth;
  const height = popup.offsetHeight;
  let left = 24;
  let top = 24;
  if (hasLocation(place)) {
    const point = state.map.latLngToContainerPoint([place.lat, place.lng]);
    left = point.x + 18;
    top = point.y - 24;
    if (left + width > mapEl.clientWidth - margin) left = point.x - width - 18;
  } else {
    left = Math.max(margin, mapEl.clientWidth - width - 24);
  }
  if (top + height > mapEl.clientHeight - margin) top = mapEl.clientHeight - height - margin;
  if (top < margin) top = margin;
  if (left < margin) left = margin;
  popup.style.left = `${left}px`;
  popup.style.top = `${top}px`;
}

let popupMotion = 0;
let popupHideTimer = 0;
let popupHideListener = null;

function motionReduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function cancelPopupHide(popup) {
  window.clearTimeout(popupHideTimer);
  popupHideTimer = 0;
  if (popupHideListener) {
    popup.removeEventListener("transitionend", popupHideListener);
    popupHideListener = null;
  }
}

function finishPopupHide(popup) {
  if (state.openId) return;
  popup.hidden = true;
  popup.classList.remove("is-open");
  popup.dataset.placeId = "";
  const root = $("#detail");
  if (root) root.innerHTML = "";
  state.moreOpen = false;
  applyMore();
}

function revealPopup(popup) {
  const motion = ++popupMotion;
  cancelPopupHide(popup);
  const reduced = motionReduced();
  const opening = popup.hidden || !popup.classList.contains("is-open");
  popup.hidden = false;
  if (opening && !reduced) popup.classList.remove("is-open");
  fitExpandedDetail();
  positionCard();
  if (!opening || reduced) {
    popup.classList.add("is-open");
    return;
  }
  // `hidden` is display:none, so the fade cannot start until the card is shown.
  // Leave it transparent for one frame beside the pin, then fade and rise.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (motion !== popupMotion || !state.openId) return;
      popup.classList.add("is-open");
    });
  });
}

function concealPopup(popup) {
  if (!popup || popup.hidden) return;
  const motion = ++popupMotion;
  cancelPopupHide(popup);
  popup.classList.remove("is-open");
  if (motionReduced()) {
    finishPopupHide(popup);
    return;
  }
  const onEnd = (event) => {
    if (event.target !== popup || event.propertyName !== "opacity") return;
    if (motion !== popupMotion) return;
    cancelPopupHide(popup);
    finishPopupHide(popup);
  };
  popupHideListener = onEnd;
  popup.addEventListener("transitionend", onEnd);
  popupHideTimer = window.setTimeout(() => {
    if (motion !== popupMotion) return;
    cancelPopupHide(popup);
    finishPopupHide(popup);
  }, 280);
}

function renderDetail() {
  const popup = $("#place-popup");
  const root = $("#detail");
  const place = state.places.find((item) => item.id === state.openId);
  if (!place) {
    concealPopup(popup);
    return;
  }
  const samePlace = popup.dataset.placeId === place.id && root.childElementCount > 0;
  popup.dataset.placeId = place.id;
  $("#popup-title").textContent = place.label;
  $("#popup-short").textContent = shortSummary(place);
  if (!samePlace) {
    state.moreOpen = false;
    root.innerHTML = placeCardHtml(place, {
      listBanner: false,
      hideCredits: true,
      sharedPlaces: sameLocation(state.places, place),
    });
    root.scrollTop = 0;
  }
  applyMore();
  revealPopup(popup);
}

function renderMapNote() {
  const note = $("#map-note");
  const lines = [];
  if (!cityCamera(state.city)) {
    lines.push("No camera center is configured for this city, so the map stays where it is.");
  }
  const places = placesInCity();
  if (places.length && places.every((place) => !hasLocation(place))) {
    lines.push("No pins for this city. Places without a location stay in the list.");
  }
  note.textContent = lines.join(" ");
  note.hidden = lines.length === 0;
}

function routeCopy(status, selected) {
  if (status === "missing-key") {
    const lines = [
      "Walking and car travel times are not available yet because the OpenRouteService key is missing. Public transport is unavailable.",
    ];
    if (selected.length && selected.some((place) => !hasLocation(place))) {
      lines.push("These selected places have no coordinates yet, so a route line is not drawn.");
    }
    return lines.join(" ");
  }
  if (status === "need-two") return "Add at least two places with locations to request walking and car times. Public transport is unavailable.";
  if (status === "missing-location") {
    return "Walking and car travel times are not available because a selected place has no location. Public transport is unavailable.";
  }
  if (status === "loading") return "Asking OpenRouteService for walking and car times. Public transport is unavailable.";
  if (status === "ok") return "Walking and car travel times from OpenRouteService, in the order you selected. Public transport is unavailable.";
  return "";
}

function clearRouteLine() {
  if (state.routeLine && state.map) {
    state.map.removeLayer(state.routeLine);
    state.routeLine = null;
  }
}

function drawActiveRoute() {
  clearRouteLine();
  if (state.timesStatus !== "ok" || !state.map) return;
  const chosen = state.times.find((item) => item.mode === state.activeMode && item.ok && item.line && item.line.length)
    || state.times.find((item) => item.ok && item.line && item.line.length);
  if (!chosen) return;
  state.routeLine = window.L.polyline(chosen.line, {
    color: "#2f62d6",
    weight: 5,
    opacity: 0.9,
  }).addTo(state.map);
}

function travelNote(text) {
  // Keep this phrase on one line so the box breaks before it, not inside it.
  return escapeHtml(text).replaceAll("public transport", "public&nbsp;transport");
}

function renderRoute() {
  const selected = selectedPlaces();
  const list = $("#route-list");
  const panel = $("#route-panel");
  panel.dataset.travelStatus = state.timesStatus;
  panel.dataset.routeCount = String(selected.length);
  panel.hidden = !state.routeOpen;
  $("#clear-route").disabled = selected.length === 0;
  if (!selected.length) {
    list.innerHTML = `<li class="route-empty">Select places with Add. They stay in the order you add them.</li>`;
  } else {
    list.innerHTML = selected.map((place, index) => `<li>
      <span class="order-badge">${index + 1}</span>
      <span class="route-name">
        <strong title="${escapeHtml(place.label)}">${escapeHtml(place.label)}</strong>
        <em>${escapeHtml(displayCity(place))}${hasLocation(place) ? "" : " · location unknown"}</em>
      </span>
      <button type="button" data-remove="${escapeHtml(place.id)}">Remove</button>
    </li>`).join("");
  }

  $("#route-message").textContent = routeCopy(state.timesStatus, selected);
  $("#travel-times").innerHTML = TRAVEL_MODES.map((mode) => {
    if (mode.id === "TRANSIT") {
      return `<div class="time-card is-off">
        <h3>${escapeHtml(mode.label)}</h3>
        <p>${travelNote(TRANSIT_UNAVAILABLE)}</p>
      </div>`;
    }
    const card = state.times.find((item) => item.mode === mode.id);
    let body = "not available yet";
    let extra = "";
    let className = "is-off";
    if (state.timesStatus === "loading") {
      body = "loading";
      className = "is-wait";
    } else if (state.timesStatus === "ok" && card && card.ok) {
      body = `${formatDuration(card.duration)} · ${formatDistance(card.distanceMeters)}`;
      className = state.activeMode === mode.id ? "is-on is-active" : "is-on";
      if (card.note) extra = `<small>${escapeHtml(card.note)}</small>`;
    } else if (state.timesStatus === "ok" && card && !card.ok) {
      body = `could not load (${card.error})`;
      className = "is-bad";
    }
    const tag = state.timesStatus === "ok" && card && card.ok ? "button" : "div";
    const modeAttr = tag === "button" ? ` type="button" data-mode="${mode.id}"` : "";
    return `<${tag} class="time-card ${className}"${modeAttr}>
      <h3>${escapeHtml(mode.label)}</h3>
      <p>${escapeHtml(body)}</p>
      ${extra}
    </${tag}>`;
  }).join("");
}

function renderAll() {
  renderSource();
  renderCities();
  renderList();
  renderDetail();
  renderMapNote();
  syncMarkers();
  renderRoute();
}

function setCity(city) {
  if (city === state.city) return;
  state.city = city;
  const open = state.places.find((place) => place.id === state.openId);
  if (open && displayCity(open) !== city) state.openId = null;
  renderCities();
  renderList();
  renderDetail();
  renderMapNote();
  syncMarkers();
  moveCamera();
}

function openPlace(id) {
  if (state.openId !== id) state.moreOpen = false;
  state.openId = id;
  renderList();
  renderDetail();
  syncMarkers();
}

function closePopup() {
  state.openId = null;
  renderList();
  renderDetail();
}

function setRouteOpen(open) {
  state.routeOpen = open;
  const toggle = $("#route-toggle");
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  $("#route-panel").hidden = !open;
}

function toggleSelected(id, on) {
  const has = state.selectedIds.includes(id);
  if (on && !has) state.selectedIds.push(id);
  if (!on && has) state.selectedIds = state.selectedIds.filter((item) => item !== id);
  renderList();
  refreshTravelTimes();
}

function refreshTravelTimes() {
  const token = requestToken + 1;
  requestToken = token;
  const selected = selectedPlaces();
  clearRouteLine();
  if (!state.apiKey) {
    state.timesStatus = "missing-key";
    state.times = [];
    renderRoute();
    return;
  }
  if (selected.length < 2) {
    state.timesStatus = "need-two";
    state.times = [];
    renderRoute();
    return;
  }
  if (selected.some((place) => !hasLocation(place))) {
    state.timesStatus = "missing-location";
    state.times = [];
    renderRoute();
    return;
  }
  state.timesStatus = "loading";
  state.times = [];
  renderRoute();
  planTravelTimes(selected, state.apiKey).then((result) => {
    if (token !== requestToken) return;
    state.timesStatus = result.status;
    state.times = result.times;
    renderRoute();
    drawActiveRoute();
  }).catch((error) => {
    if (token !== requestToken) return;
    state.timesStatus = "ok";
    state.times = TRAVEL_MODES.map((mode) => ({
      mode: mode.id,
      ok: false,
      error: error instanceof Error ? error.message : "Request failed",
    }));
    renderRoute();
  });
}

function bindUi() {
  $("#city-switcher").addEventListener("click", (event) => {
    const button = event.target.closest("[data-city]");
    if (!button) return;
    setCity(button.dataset.city);
  });
  $("#place-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-open]");
    if (!button) return;
    openPlace(button.dataset.open);
  });
  $("#place-list").addEventListener("change", (event) => {
    const box = event.target.closest("input[data-add]");
    if (!box) return;
    toggleSelected(box.dataset.add, box.checked);
  });
  $("#route-panel").addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]");
    if (remove) {
      toggleSelected(remove.dataset.remove, false);
      return;
    }
    const mode = event.target.closest("[data-mode]");
    if (!mode) return;
    state.activeMode = mode.dataset.mode;
    drawActiveRoute();
    renderRoute();
  });
  $("#clear-route").addEventListener("click", () => {
    state.selectedIds = [];
    renderList();
    renderDetail();
    refreshTravelTimes();
  });
  $("#route-toggle").addEventListener("click", () => {
    setRouteOpen(!state.routeOpen);
  });
  $("#close-route").addEventListener("click", () => {
    setRouteOpen(false);
  });
  $("#close-popup").addEventListener("click", () => {
    closePopup();
  });
  $("#detail").addEventListener("scroll", updateThumb);
  $("#more-toggle").addEventListener("click", () => {
    state.moreOpen = !state.moreOpen;
    applyMore();
    requestAnimationFrame(() => {
      fitExpandedDetail();
      positionCard();
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.openId) closePopup();
    else if (state.routeOpen) setRouteOpen(false);
  });
  window.addEventListener("resize", () => {
    if (state.map) state.map.invalidateSize();
    fitExpandedDetail();
    positionCard();
  });
}

function showFatal(error) {
  const message = error instanceof Error ? error.message : String(error);
  $("#place-list").innerHTML = `<li class="route-empty">${escapeHtml(message)}</li>`;
  $("#detail").textContent = message;
}

async function init() {
  bindUi();
  try {
    state.apiKey = await loadApiKey();
    const loaded = await loadPlaces();
    state.places = loaded.places;
    state.source = loaded.source;
    const cities = orderedCities(state.places);
    if (cities.includes(DEFAULT_CITY)) state.city = DEFAULT_CITY;
    else if (cities[0]) state.city = cities[0];
    createMap();
    renderAll();
    refreshTravelTimes();
    requestAnimationFrame(() => state.map.invalidateSize());
    console.info(
      `Trip map loaded ${state.places.length} places from ${state.source}. OpenRouteService key ${state.apiKey ? "present" : "missing"}.`,
    );
  } catch (error) {
    console.error(error);
    showFatal(error);
  }
}

init();
