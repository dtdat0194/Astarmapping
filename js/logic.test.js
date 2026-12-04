import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CATEGORIES, categoryFor, resolveCategory } from "./categories.js";
import { CITY_CAMERAS, orderedCities } from "./cities.js";
import {
  displayField,
  hasLocation,
  hoursText,
  normalizePlace,
  reservationText,
  safeHttpUrl,
} from "./normalize.js";
import { placeCardHtml } from "./popup.js";
import { decodePolyline, formatDuration, planTravelTimes } from "./routing.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const standin = JSON.parse(readFileSync(join(root, "data/places-visited-standin.json"), "utf8"));

const EXPECTED_CATEGORY = {
  "Activity / tour": "activity",
  Airport: "airport",
  Attraction: "attraction",
  "Attraction / cemetery": "attraction",
  "Bridge / viewpoint": "viewpoint",
  Café: "cafe",
  "Café / food stall": "cafe",
  "Cathedral / square": "cathedral",
  "Christmas market": "christmas-market",
  Event: "event",
  "Food stall": "food-stall",
  "Landmark / architecture": "landmark",
  "Landmark / neighborhood": "landmark",
  "Library / palace": "library",
  Market: "market",
  "Market / food stall": "food-stall",
  Museum: "museum",
  "Museum / attraction": "museum",
  "Museum / palace": "museum",
  Neighborhood: "neighborhood",
  "Neighborhood / square": "square",
  Palace: "palace",
  "Palace / complex": "palace",
  "Park / garden": "park",
  Restaurant: "restaurant",
  Shop: "shop",
  "Shop / village": "shop",
  Square: "square",
  Viewpoint: "viewpoint",
  "Village / viewpoint": "viewpoint",
};

test("every category has a drawn icon", () => {
  for (const id of Object.keys(CATEGORIES)) {
    assert.equal(existsSync(join(root, "assets/icons", `${id}.png`)), true, id);
  }
});

test("stand-in places keep their labels and have no coordinates", () => {
  const places = standin.places.map((raw, index) => normalizePlace(raw, index));
  assert.equal(places.length, 44);
  const counts = {};
  for (const place of places) {
    counts[place.city] = (counts[place.city] || 0) + 1;
    assert.equal(place.lat, null);
    assert.equal(place.lng, null);
    assert.equal(hasLocation(place), false);
    assert.equal(JSON.stringify(place).includes("48.2082"), false);
    assert.equal(place.identifiedName, null);
    assert.equal(place.identificationConfidence, null);
  }
  assert.deepEqual(counts, {
    Vienna: 28,
    Salzburg: 9,
    Hallstatt: 5,
    "St. Gilgen": 1,
    Wattens: 1,
  });
  const unnamed = places.filter((place) => place.label.startsWith("Unnamed"));
  assert.equal(unnamed.length, 13);
  const central = places.find((place) => place.label === "Café Central");
  assert.equal(central.originalType, "Café");
  assert.equal(central.category, "cafe");
  assert.equal(central.label, standin.places[2].Place);
});

test("every sheet Type maps to one category", () => {
  const seen = new Set(standin.places.map((place) => place.Type));
  assert.deepEqual([...seen].sort(), Object.keys(EXPECTED_CATEGORY).sort());
  for (const [type, category] of Object.entries(EXPECTED_CATEGORY)) {
    assert.equal(categoryFor(type), category, type);
  }
  assert.equal(resolveCategory("park", "Museum"), "park");
  assert.equal(resolveCategory("not-a-category", "Museum"), "museum");
  assert.equal(resolveCategory("Christmas market", "Market / food stall"), "christmas-market");
  assert.equal(resolveCategory("food stall", "Shop"), "food-stall");
  assert.equal(resolveCategory("church/cathedral", "Attraction"), "cathedral");
  assert.equal(resolveCategory("activity/tour", "Event"), "activity");
  assert.equal(categoryFor("something new"), "other");
});

test("nested enriched file pins 42 places and leaves two unknown", () => {
  const data = JSON.parse(readFileSync(join(root, "data/places-enriched.json"), "utf8"));
  const places = data.places.map((raw, index) => normalizePlace(raw, index));
  assert.equal(places.length, 44);
  const located = places.filter((place) => hasLocation(place));
  assert.equal(located.length, 42);
  const unpinned = places.filter((place) => !hasLocation(place));
  assert.deepEqual(unpinned.map((place) => [place.number, place.label]), [
    [26, "Unnamed lakeside restaurant"],
    [27, "Unnamed souvenir market, city center"],
  ]);
  for (const place of places) {
    assert.ok(CATEGORIES[place.category], `${place.number} ${place.category}`);
    assert.equal(place.label, data.places[place.number - 1].original.Place);
    for (const camera of Object.values(CITY_CAMERAS)) {
      assert.ok(!(place.lat === camera.lat && place.lng === camera.lng), place.label);
    }
  }

  const stall = places.find((place) => place.number === 2);
  assert.equal(stall.category, "christmas-market");
  assert.equal(stall.originalType, "Market / food stall");
  assert.equal(stall.city, "Vienna");
  assert.match(stall.hours, /10:00/);
  assert.match(stall.hoursSeasonal, /14 Nov/);
  assert.match(stall.identifiedName, /Altwiener/);
  assert.equal(stall.identificationConfidence, "high");
  const stallHtml = placeCardHtml(stall, { listBanner: false });
  assert.match(stallHtml, /<h3>Unnamed market stall in the city center<\/h3>/);
  assert.match(stallHtml, /Altwiener/);
  assert.match(stallHtml, /high/);

  const belvedere = places.find((place) => place.number === 6);
  assert.match(belvedere.description, /Baroque palace/);
  assert.match(belvedere.highlights, /The Kiss/);
  assert.match(belvedere.hours, /9:00/);
  assert.equal(belvedere.reservationNeeded, "recommended");
  assert.equal(safeHttpUrl(belvedere.bookingLink), "https://www.belvedere.at/en/tickets");
  assert.ok(belvedere.sourceUrls.some((url) => url.includes("belvedere.at")));
  const belvedereHtml = placeCardHtml(belvedere, { listBanner: false });
  assert.match(belvedereHtml, /<h3>Belvedere Palace and Museum/);
  assert.match(belvedereHtml, /Klimt/);
  assert.match(belvedereHtml, /belvedere\.at\/en\/tickets/);
  assert.doesNotMatch(belvedereHtml, /n\/a \(named in input\)/);

  const unverified = places.find((place) => place.number === 27);
  const unverifiedHtml = placeCardHtml(unverified, { listBanner: false });
  assert.match(unverifiedHtml, /<h3>Unnamed souvenir market, city center<\/h3>/);
  assert.match(unverifiedHtml, /unverified/);
  assert.match(unverifiedHtml, /· low/);
  assert.doesNotMatch(unverifiedHtml, /<h3>[^<]*unverified/);
  assert.match(unverifiedHtml, /location unknown/);
});

test("missing enriched fields stay unknown and partial coordinates are dropped", () => {
  const place = normalizePlace({
    label: "Example place",
    originalType: "Café",
    city: "Vienna",
    lat: 48.2,
  }, 0);
  assert.equal(place.lat, null);
  assert.equal(place.lng, null);
  assert.equal(hoursText(place), "unknown");
  assert.equal(displayField(place.description), "unknown");
  assert.equal(displayField(place.highlights), "unknown");
  assert.equal(displayField(place.myNotes), "unknown");
  assert.equal(reservationText(place.reservationNeeded), "unknown");
  assert.equal(safeHttpUrl(place.bookingLink), null);

  const full = normalizePlace({
    label: "Example place",
    originalType: "Museum",
    city: "Vienna",
    country: "Austria",
    lat: 48.21,
    lng: 16.37,
    hours: "09:00-18:00",
    hoursSeasonal: "closed Tuesdays",
    description: "A real description",
    highlights: ["One", "Two"],
    myNotes: "Go early",
    reservationNeeded: "Recommended",
    bookingLink: "https://example.com/book",
    sourceUrls: ["https://example.com/source"],
    identifiedName: null,
  }, 0);
  assert.equal(hasLocation(full), true);
  assert.equal(hoursText(full), "09:00-18:00 · Seasonal: closed Tuesdays");
  assert.equal(displayField(full.highlights), "One, Two");
  assert.equal(reservationText(full.reservationNeeded), "recommended");
  assert.equal(safeHttpUrl(full.bookingLink), "https://example.com/book");
});

test("popup shows every requested field, including unknown", () => {
  const raw = standin.places.find((place) => place.Place === "Café Central");
  const place = normalizePlace(raw, 0);
  const html = placeCardHtml(place, { listBanner: true });
  assert.match(html, /Café Central/);
  assert.match(html, /No place has coordinates yet/);
  assert.match(html, /location unknown/);
  for (const label of ["Description", "Highlights", "Hours", "Notes", "Reservation needed", "Booking link"]) {
    assert.match(html, new RegExp(`<dt>${label}</dt><dd class="unknown">unknown</dd>`));
  }
  assert.match(html, /Only stood outside/);
  assert.doesNotMatch(html, /48\.2082/);
  assert.equal(html.includes(String(CITY_CAMERAS.Vienna.lat)), false);

  const booked = normalizePlace({
    label: "Named <cafe>",
    originalType: "Café",
    city: "Vienna",
    bookingLink: "https://example.com/book",
    hours: "08:00-12:00",
  }, 0);
  const bookedHtml = placeCardHtml(booked, { listBanner: false });
  assert.match(bookedHtml, /Named &lt;cafe&gt;/);
  assert.match(bookedHtml, /href="https:\/\/example.com\/book"/);
  assert.match(bookedHtml, /08:00-12:00/);
  assert.doesNotMatch(bookedHtml, /No place has coordinates yet/);
});

test("city switcher order follows the data, with new cities after the known list", () => {
  const places = standin.places.map((raw, index) => normalizePlace(raw, index));
  assert.deepEqual(orderedCities(places), ["Vienna", "Salzburg", "Hallstatt", "St. Gilgen", "Wattens"]);
  assert.deepEqual(orderedCities([
    { city: "Graz" },
    { city: "Vienna" },
    { city: "Linz" },
    { city: "Hallstatt" },
  ]), ["Vienna", "Hallstatt", "Graz", "Linz"]);
});

test("polyline decode matches the standard example", () => {
  const points = decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
  assert.equal(points.length, 3);
  assert.ok(Math.abs(points[0][0] - 38.5) < 0.001);
  assert.ok(Math.abs(points[0][1] + 120.2) < 0.001);
  assert.ok(Math.abs(points[2][0] - 43.252) < 0.001);
  assert.ok(Math.abs(points[2][1] + 126.453) < 0.001);
  assert.equal(formatDuration("600s"), "10 min");
  assert.equal(formatDuration(null), "unknown");
});

test("travel times stay off without a key and do not call the network", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    throw new Error("should not be called");
  };
  const places = [
    { lat: 48.21, lng: 16.37 },
    { lat: 48.2, lng: 16.36 },
  ];
  const missing = await planTravelTimes(places, "", fetchImpl);
  assert.equal(missing.status, "missing-key");
  assert.equal(calls, 0);
  const blank = await planTravelTimes(places, "   ", fetchImpl);
  assert.equal(blank.status, "missing-key");
  const unlocated = await planTravelTimes(
    [{ lat: 48.21, lng: 16.37 }, { lat: null, lng: null }],
    "test-key",
    fetchImpl,
  );
  assert.equal(unlocated.status, "missing-location");
  assert.equal(calls, 0);
});

test("a key turns on Routes API calls for walking, transit, and driving", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          routes: [{
            duration: "600s",
            distanceMeters: 1200,
            polyline: { encodedPolyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@" },
          }],
        };
      },
      async text() {
        return "";
      },
    };
  };
  const places = [
    { lat: 48.21, lng: 16.37 },
    { lat: 48.2, lng: 16.36 },
    { lat: 48.19, lng: 16.35 },
  ];
  const result = await planTravelTimes(places, "test-key", fetchImpl);
  assert.equal(result.status, "ok");
  assert.deepEqual(result.times.map((item) => item.mode), ["WALK", "TRANSIT", "DRIVE"]);
  assert.equal(result.times.every((item) => item.ok), true);
  assert.equal(calls.length, 4);
  assert.equal(calls[0].body.travelMode, "WALK");
  assert.equal(calls[0].body.routingPreference, undefined);
  assert.equal(calls[0].body.intermediates.length, 1);
  assert.equal(calls[0].options.headers["X-Goog-Api-Key"], "test-key");
  assert.equal(calls[1].body.travelMode, "TRANSIT");
  assert.equal(calls[2].body.travelMode, "TRANSIT");
  assert.equal(calls[1].body.intermediates, undefined);
  assert.match(calls[1].body.departureTime, /^\d{4}-\d{2}-\d{2}T09:00:00\.000Z$/);
  assert.equal(calls[3].body.travelMode, "DRIVE");
  assert.equal(calls[3].body.routingPreference, "TRAFFIC_UNAWARE");
  assert.equal(JSON.stringify(calls).includes("AIza"), false);
});
