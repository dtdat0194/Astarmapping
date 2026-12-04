import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CATEGORIES, categoryFor, resolveCategory } from "./categories.js";
import { CITY_CAMERAS, displayCity, orderedCities } from "./cities.js";
import {
  displayField,
  groupByLocation,
  hasLocation,
  hoursText,
  locationKey,
  normalizePlace,
  reservationText,
  safeHttpUrl,
  sameLocation,
} from "./normalize.js";
import { escapeHtml, hideSummaryWhenOpen, isOnlyUnknown, placeCardHtml, shortSummary } from "./popup.js";
import { stripVideoMentions } from "./strip-video-mentions.js";
import { formatDuration, planTravelTimes } from "./routing.js";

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
  const hiddenCredits = placeCardHtml(belvedere, { hideCredits: true });
  assert.doesNotMatch(hiddenCredits, /<dt>Sources<\/dt>/);
  assert.doesNotMatch(hiddenCredits, /Chloe Nguyen|Quang Vinh/);
  assert.match(hiddenCredits, /<dt>Source video<\/dt>/);
  assert.match(hiddenCredits, /watch\?v=9tysWu4Hv-c&amp;t=368s/);
  assert.doesNotMatch(hiddenCredits, /GfGcRi_WPV4|tiktok/i);
  assert.match(hiddenCredits, /What they did/);
  assert.match(hiddenCredits, /belvedere\.at\/en\/tickets/);
  assert.doesNotMatch(hiddenCredits, /seen in both videos/);
  assert.match(hiddenCredits, /Klimt(?:'|&#39;)s The Kiss;/);

  const unverified = places.find((place) => place.number === 27);
  const unverifiedHtml = placeCardHtml(unverified, { listBanner: false });
  assert.match(unverifiedHtml, /<h3>Unnamed souvenir market, city center<\/h3>/);
  assert.match(unverifiedHtml, /unverified/);
  assert.match(unverifiedHtml, /· low/);
  assert.doesNotMatch(unverifiedHtml, /<h3>[^<]*unverified/);
  assert.match(unverifiedHtml, /location unknown/);
});

test("source video line links each recorded timestamp and hides vlogger names", () => {
  const data = JSON.parse(readFileSync(join(root, "data/places-enriched.json"), "utf8"));
  const places = data.places.map((raw, index) => normalizePlace(raw, index));

  const stephen = places.find((place) => place.number === 43);
  const stephenHtml = placeCardHtml(stephen, { hideCredits: true });
  assert.match(stephenHtml, /<dt>Source video<\/dt>/);
  assert.match(
    stephenHtml,
    /href="https:\/\/www\.youtube\.com\/watch\?v=GfGcRi_WPV4&amp;t=2670s"/,
  );
  assert.match(stephenHtml, />YouTube<\/a> · <a [^>]*>44:30<\/a>/);
  assert.doesNotMatch(stephenHtml, /Quang Vinh|Chloe Nguyen|tiktok/i);
  assert.doesNotMatch(stephenHtml, /Video 1|Video 2/);
  assert.doesNotMatch(stephenHtml, /9tysWu4Hv-c/);

  const central = places.find((place) => place.number === 3);
  const centralHtml = placeCardHtml(central, { hideCredits: true });
  assert.match(centralHtml, /href="https:\/\/www\.youtube\.com\/watch\?v=9tysWu4Hv-c&amp;t=209s"/);
  assert.match(centralHtml, />YouTube<\/a> · <a [^>]*>3:29<\/a>/);
  assert.doesNotMatch(centralHtml, /Chloe Nguyen|Quang Vinh|tiktok/i);
  assert.doesNotMatch(centralHtml, /GfGcRi_WPV4/);

  const salzburg = places.find((place) => place.number === 20);
  const salzburgHtml = placeCardHtml(salzburg, { hideCredits: true });
  assert.match(salzburgHtml, /href="https:\/\/www\.youtube\.com\/watch\?v=GfGcRi_WPV4&amp;t=392s"/);
  assert.match(salzburgHtml, /href="https:\/\/www\.youtube\.com\/watch\?v=GfGcRi_WPV4&amp;t=1122s"/);
  assert.match(salzburgHtml, />6:32<\/a>/);
  assert.match(salzburgHtml, />18:42<\/a>/);
  assert.doesNotMatch(salzburgHtml, /also ~18:42|Quang Vinh|Chloe Nguyen|tiktok/i);
  assert.doesNotMatch(salzburgHtml, /9tysWu4Hv-c/);

  const untimed = normalizePlace({
    label: "Untimed stop",
    originalType: "Café",
    city: "Vienna",
    sourceVideo: "Video 1: Vienna Vlog (Chloe Nguyen)",
    videoTimestamp: null,
    alsoInOtherVideo: "Yes — also visited in Video 2 (Quang Vinh).",
  }, 0);
  const untimedHtml = placeCardHtml(untimed, { hideCredits: true });
  assert.match(untimedHtml, /href="https:\/\/www\.youtube\.com\/watch\?v=9tysWu4Hv-c"/);
  assert.doesNotMatch(untimedHtml, /[?&](?:amp;)?t=/);
  assert.doesNotMatch(untimedHtml, /Chloe Nguyen|Quang Vinh|Video 2|tiktok/i);

  const plain = normalizePlace({
    label: "No video",
    originalType: "Café",
    city: "Vienna",
  }, 0);
  assert.doesNotMatch(placeCardHtml(plain, { hideCredits: true }), /Source video|youtube/i);
});

test("displayed text drops video and vlogger phrases and keeps the place fact", () => {
  const cases = [
    ["Klimt's The Kiss (seen in both videos)", "Klimt's The Kiss"],
    ["Christmas lights in winter (as filmed in Video 1)", "Christmas lights in winter"],
    [
      "Baked potato stall (classic potato with garlic-and-chive sauce, as eaten in Video 1)",
      "Baked potato stall (classic potato with garlic-and-chive sauce)",
    ],
    ["very popular (Video 1 found it booked out until 7 Dec)", "very popular (booked out until 7 Dec)"],
    [
      "Site offered online reservations before the closure; Video 1 could not get in (booked through 7 Dec). Booking channel after the reopening not yet published.",
      "Site offered online reservations before the closure (booked through 7 Dec). Booking channel after the reopening not yet published.",
    ],
    [
      "Moncler's Vienna boutique on the luxury shopping street Kohlmarkt, where Chloe bought a warm jacket.",
      "Moncler's Vienna boutique on the luxury shopping street Kohlmarkt.",
    ],
    ["homemade pasta (Video 1)", "homemade pasta"],
    [
      "carousel and illuminated decorations (Video 1 saw the carousel, floating heart and ice rink)",
      "carousel and illuminated decorations (floating heart and ice rink)",
    ],
    ["warm refuge in winter (Video 1 rated it ~4/10)", "warm refuge in winter"],
    [
      "changing special exhibitions (Video 1 saw a Johann Strauss bicentenary display)",
      "changing special exhibitions (a Johann Strauss bicentenary display)",
    ],
    [
      "children's workshop yurt; Video 1 also saw a mini farm and had roast chestnuts and mulled wine",
      "children's workshop yurt; a mini farm, roast chestnuts and mulled wine",
    ],
    [
      "Reservations by phone (+43 1 512 61 77); Video 1 found it fully booked for December.",
      "Reservations by phone (+43 1 512 61 77); fully booked for December.",
    ],
    ["Demel Kaiserschmarrn (150 g portion; Video 1)", "Demel Kaiserschmarrn (150 g portion)"],
    ["Wiener schnitzel (Video 1, ~7/10)", "Wiener schnitzel"],
    [
      "Wiener schnitzel with potatoes, cranberry jam, and lemon; Chloe rated it about 7/10. Restaurant not named.",
      "Wiener schnitzel with potatoes, cranberry jam, and lemon. Restaurant not named.",
    ],
    [
      "Salzburg Airport W. A. Mozart, the city's airport west of the centre, where Video 2 began (arriving from Istanbul).",
      "Salzburg Airport W. A. Mozart, the city's airport west of the centre (arriving from Istanbul).",
    ],
    ["narrow lanes (Video 2 found it crowded)", "narrow lanes (crowded)"],
    [
      "The parish figure is used here. Video 2 found the ossuary closed that day.",
      "The parish figure is used here. The ossuary closed that day.",
    ],
    [
      "Unidentified lakeside restaurant in Hallstatt where Video 2 had lunch (fish, salad, fish soup).",
      "Unidentified lakeside restaurant in Hallstatt (fish, salad, fish soup).",
    ],
    ["near the cathedral (Video 2).", "near the cathedral."],
    [
      "Mozart documents (Video 2 saw the piano area and his handwriting)",
      "Mozart documents (the piano area and his handwriting)",
    ],
    [
      "entrance (Video 2); ask for your language at the desk (Video 2 found a Vietnamese segment)",
      "entrance; ask for your language at the desk",
    ],
    ["Palace apartments (no filming inside, Video 2)", "Palace apartments (no filming inside)"],
    [
      'The voiceover never says "St. Gilgen"; the official video description lists it, and the details match.',
      "",
    ],
    [
      "The square is not named in the video; it is identified from the giant public chess set.",
      "It is identified from the giant public chess set.",
    ],
    [
      "The bridge is not named in the video; this is Salzburg's well-known love-lock bridge.",
      "This is Salzburg's well-known love-lock bridge.",
    ],
    [
      "Found the same pancake dessert from the start of the video (Kaiserschmarrn-style) next to a church.",
      "Found the same pancake dessert (Kaiserschmarrn-style) next to a church.",
    ],
    ["or the National Library in this video.", "or the National Library."],
    ["cone (prices on the sign as filmed in 2025)", "cone (prices on the sign)"],
    ["Ticket desk (FAHOKA).", "Ticket desk."],
    ["Walk with Quang Vinh.", "Walk with."],
    ["Noted by Chloe Nguyen.", "Noted by."],
  ];
  for (const [input, expected] of cases) {
    assert.equal(stripVideoMentions(input), expected, input);
  }
  assert.equal(stripVideoMentions("unknown"), "unknown");
});

test("citation leftovers on the Rathausplatz and Karlsplatz cards read as place facts", () => {
  const data = JSON.parse(readFileSync(join(root, "data/places-enriched.json"), "utf8"));
  const places = data.places.map((raw, index) => normalizePlace(raw, index));
  const rathaus = places.find((place) => place.number === 7);
  const advent = places.find((place) => place.number === 12);
  const hallstatt = places.find((place) => place.number === 22);
  const dessert = places.find((place) => place.number === 36);
  assert.match(rathaus.highlights, /Video 1 saw the carousel/);
  assert.match(advent.highlights, /Video 1 also saw/);
  assert.equal(
    stripVideoMentions(rathaus.highlights),
    "Ice skating between the Burgtheater and City Hall; carousel and illuminated decorations (floating heart and ice rink)",
  );
  assert.equal(
    stripVideoMentions(advent.highlights),
    "About 80 craft exhibitors; live music, walking acts and light shows; children's workshop yurt; a mini farm, roast chestnuts and mulled wine",
  );
  assert.equal(
    stripVideoMentions(hallstatt.highlights),
    "Holy Trinity column; historic salt-trader houses; narrow lanes (crowded)",
  );
  assert.equal(
    stripVideoMentions(dessert.highlights),
    "Kaiserschmarrn small 150 g / large 250 g in a cone (prices on the sign)",
  );
  assert.equal(
    stripVideoMentions("Filmed the padlocks; filming was allowed. Filming is not allowed inside."),
    "Filmed the padlocks; filming was allowed. Filming is not allowed inside.",
  );
});

test("video 3 in-text citations drop from displayed text and keep the place fact", () => {
  const cases = [
    [
      "Direct trains Verona – Innsbruck – Munich (route map shown in the video); passport spot-check by police after crossing from Italy (Video 3)",
      "Direct trains Verona – Innsbruck – Munich (route map); passport spot-check by police after crossing from Italy",
    ],
    [
      "Views to Innsbruck and Karwendel; 'Top of Innsbruck' restaurant; it was −5 °C and windy when Video 3 filmed it in autumn",
      "Views to Innsbruck and Karwendel; 'Top of Innsbruck' restaurant; it was −5 °C and windy in autumn",
    ],
    [
      "Best light in the morning or evening; photographed from the market square across the river; Video 3 compared it to Venice",
      "Best light in the morning or evening; photographed from the market square across the river; compared to Venice",
    ],
    [
      "Show €39 adults incl. 1 drink; Dinner & Show €69 (2026 on-site rates, 10% off online); discount with the Innsbruck Card; Video 3 paid $35 / $60 with dinner and did not recommend it",
      "Show €39 adults incl. 1 drink; Dinner & Show €69 (2026 on-site rates, 10% off online); discount with the Innsbruck Card; paid $35 / $60 with dinner and did not recommend it",
    ],
    [
      "Mozart's childhood violin and clavichord/keyboard shown in Video 3; combined ticket with Mozart's Residence; free once with the Salzburg Card",
      "Mozart's childhood violin and clavichord/keyboard; combined ticket with Mozart's Residence; free once with the Salzburg Card",
    ],
    [
      "Round cheeses in colourful wax (the 'specialty' shown in Video 3 – it is Dutch, not Austrian); gift sets",
      "Round cheeses in colourful wax (the 'specialty' – it is Dutch, not Austrian); gift sets",
    ],
    [
      "To Hallstatt today: bus 150 to Bad Ischl (hourly, sometimes half-hourly), then bus 541 and change at Gosaumühle to 543 for Hallstatt Lahn. Video 3 (2022) took 150 then 542.",
      "To Hallstatt today: bus 150 to Bad Ischl (hourly, sometimes half-hourly), then bus 541 and change at Gosaumühle to 543 for Hallstatt Lahn. In 2022: 150 then 542.",
    ],
    [
      "Rooms with private bath and balcony views; restaurant with pizza; much cheaper than Hallstatt village (Video 3: ~$80 per room vs ~$300)",
      "Rooms with private bath and balcony views; restaurant with pizza; much cheaper than Hallstatt village (~$80 per room vs ~$300)",
    ],
    [
      "Train to Vienna via Attnang-Puchheim (Video 3 paid about $50 per person); ferry connection to the village",
      "Train to Vienna via Attnang-Puchheim (paid about $50 per person); ferry connection to the village",
    ],
    [
      "The ticket in the video is dated 22 Oct 2022, so Video 3 was filmed in October 2022 (uploaded June 2023).",
      "The ticket is dated 22 Oct 2022 (uploaded June 2023).",
    ],
    [
      "Heldenplatz with the Prince Eugene and Archduke Charles statues; Video 3 stayed outside near 5 pm closing",
      "Heldenplatz with the Prince Eugene and Archduke Charles statues; stayed outside near 5 pm closing",
    ],
    [
      "Lobmeyr chandeliers in the Terminal 2 hall; Video 3 slept here before an early flight",
      "Lobmeyr chandeliers in the Terminal 2 hall; slept here before an early flight",
    ],
  ];
  assert.equal(cases.length, 12);
  for (const [input, expected] of cases) {
    assert.equal(stripVideoMentions(input), expected, input);
    assert.match(input, /Video 3|in the video/i);
    assert.doesNotMatch(expected, /Video 3|in the video/i);
  }

  const video3 = JSON.parse(readFileSync(join(root, "data/video3-enriched.json"), "utf8"));
  const places = video3.places.map((raw, index) => normalizePlace(raw, index));
  const byNumber = (number) => places.find((place) => place.number === number);
  const highlightOut = {
    45: cases[0][1],
    47: cases[1][1],
    52: cases[2][1],
    54: cases[3][1],
    56: cases[4][1],
    57: cases[5][1],
    58: cases[6][1],
    59: cases[7][1],
    66: cases[8][1],
    67: cases[10][1],
    71: cases[11][1],
  };
  for (const [number, expected] of Object.entries(highlightOut)) {
    const place = byNumber(Number(number));
    assert.equal(place.highlights, cases.find((pair) => pair[1] === expected)[0]);
    assert.equal(stripVideoMentions(place.highlights), expected);
  }
  const station = byNumber(66);
  assert.equal(station.myNotes, cases[9][0]);
  assert.equal(stripVideoMentions(station.myNotes), cases[9][1]);

  const birth = byNumber(56);
  assert.match(birth.label, /on-screen sign 'Mozart's Birthplace'/);
  const birthHtml = placeCardHtml(birth, { hideCredits: true });
  assert.match(birthHtml, /on-screen sign &#39;Mozart&#39;s Birthplace&#39;/);
  assert.equal(factBody(birthHtml, "Highlights"), escapeHtml(cases[4][1]));
  assert.match(birthHtml, /watch\?v=2C1dw1NpIj8&amp;t=/);
  assert.match(birthHtml, />YouTube<\/a> · <a [^>]*>21:46<\/a>/);
  assert.doesNotMatch(birthHtml, /FAHOKA|Quang Vinh|Chloe Nguyen|shown in Video 3|in the video/i);

  const trains = byNumber(58);
  const trainsHtml = placeCardHtml(trains, { hideCredits: true });
  assert.equal(factBody(trainsHtml, "Highlights"), escapeHtml(cases[6][1]));
  assert.match(factBody(trainsHtml, "Highlights"), /bus 150/);
  assert.match(factBody(trainsHtml, "Highlights"), /In 2022: 150 then 542/);
  assert.match(factBody(trainsHtml, "Highlights"), /542/);
  assert.match(trainsHtml, /2C1dw1NpIj8/);

  const hallstattStation = placeCardHtml(station, { hideCredits: true });
  assert.equal(factBody(hallstattStation, "Notes"), escapeHtml(cases[9][1]));
  assert.match(factBody(hallstattStation, "Notes"), /22 Oct 2022/);
  assert.match(factBody(hallstattStation, "Notes"), /uploaded June 2023/);
  assert.doesNotMatch(factBody(hallstattStation, "Notes"), /filmed/);
  assert.doesNotMatch(hallstattStation, /in the video|Video 3 was filmed|FAHOKA|Quang Vinh|Chloe Nguyen/i);
  assert.match(hallstattStation, /2C1dw1NpIj8/);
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

test("popup keeps real facts and omits rows that only say unknown", () => {
  const raw = standin.places.find((place) => place.Place === "Café Central");
  const place = normalizePlace(raw, 0);
  const html = placeCardHtml(place, { listBanner: true });
  assert.match(html, /Café Central/);
  assert.match(html, /No place has coordinates yet/);
  assert.match(html, /location unknown/);
  for (const label of ["Description", "Highlights", "Hours", "Notes", "Reservation needed", "Booking link"]) {
    assert.doesNotMatch(html, new RegExp(`<dt>${label}</dt>`));
  }
  assert.doesNotMatch(html, /<dd[^>]*>unknown<\/dd>/);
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

function factBody(html, label) {
  const match = html.match(new RegExp(`<dt>${label}</dt><dd>([\\s\\S]*?)</dd>`));
  return match ? match[1] : null;
}

test("hours are shown in full and only once, and bare unknown rows stay hidden", () => {
  assert.equal(isOnlyUnknown("unknown"), true);
  assert.equal(isOnlyUnknown("  Unknown "), true);
  assert.equal(isOnlyUnknown("unknown (closed for renovation)"), false);
  assert.equal(isOnlyUnknown("n/a"), false);
  assert.equal(isOnlyUnknown("n/a (public district, no opening hours)"), false);
  assert.equal(isOnlyUnknown("no"), false);

  assert.equal(hideSummaryWhenOpen(false), false);
  assert.equal(hideSummaryWhenOpen(true), true);

  const data = JSON.parse(readFileSync(join(root, "data/places-enriched.json"), "utf8"));
  const places = data.places.map((raw, index) => normalizePlace(raw, index));
  const central = places.find((place) => place.number === 3);
  const salzburg = places.find((place) => place.number === 20);
  const stephen = places.find((place) => place.number === 43);

  assert.equal(shortSummary(central), `Hours ${hoursText(central)}`);
  assert.match(shortSummary(central), /reopening announced for 10 Dec 2026/);
  assert.notEqual(shortSummary(central), `Hours ${hoursText(central).split(/[;.]/)[0].trim()}`);

  assert.equal(shortSummary(stephen), `Hours ${hoursText(stephen)}`);
  assert.match(shortSummary(stephen), /Sun & holidays/);
  assert.match(shortSummary(stephen), /North tower/);
  assert.notEqual(shortSummary(stephen), `Hours ${hoursText(stephen).split(/[;.]/)[0].trim()}`);

  assert.equal(shortSummary(salzburg), `Hours ${hoursText(salzburg)}`);
  assert.match(shortSummary(salzburg), /no opening hours/);

  const centralHtml = placeCardHtml(central, { hideCredits: true });
  assert.equal((centralHtml.match(/<dt>Hours<\/dt>/g) || []).length, 1);
  assert.equal(factBody(centralHtml, "Hours"), escapeHtml(hoursText(central)));
  assert.match(factBody(centralHtml, "Hours"), /reopening announced for 10 Dec 2026/);
  assert.equal(factBody(centralHtml, "Booking link"), null);
  assert.equal(factBody(centralHtml, "Notes"), null);
  assert.equal(factBody(centralHtml, "Reservation needed"), "recommended");

  const salzburgHtml = placeCardHtml(salzburg, { hideCredits: true });
  assert.equal(factBody(salzburgHtml, "Hours"), escapeHtml(hoursText(salzburg)));
  assert.equal(factBody(salzburgHtml, "Notes"), null);
  assert.equal(factBody(salzburgHtml, "Reservation needed"), "no");
  assert.equal(factBody(salzburgHtml, "Booking link"), "n/a");
  assert.doesNotMatch(salzburgHtml, /Notes unknown|Reservation needed unknown/);

  const stephenHtml = placeCardHtml(stephen, { hideCredits: true });
  assert.equal((stephenHtml.match(/<dt>Hours<\/dt>/g) || []).length, 1);
  assert.equal(factBody(stephenHtml, "Hours"), escapeHtml(hoursText(stephen)));
  assert.equal(factBody(stephenHtml, "Notes"), null);
  assert.equal(factBody(stephenHtml, "Reservation needed"), null);
  assert.match(stephenHtml, /<dt>Booking link<\/dt>/);
  assert.match(stephenHtml, /What they did/);

  const described = normalizePlace({
    label: "Described stop",
    originalType: "Café",
    city: "Vienna",
    description: "First sentence. Second sentence stays; nothing is cut.",
  }, 0);
  assert.equal(shortSummary(described), "First sentence. Second sentence stays; nothing is cut.");

  const listed = normalizePlace({
    label: "Listed stop",
    originalType: "Shop",
    city: "Vienna",
    highlights: ["Shop signs and passages.", "Big stores; still listed."],
  }, 0);
  assert.equal(shortSummary(listed), "Shop signs and passages., Big stores; still listed.");

  const mixed = normalizePlace({
    label: "Mixed stop",
    originalType: "Café",
    city: "Vienna",
    hours: "unknown (closed on Mondays)",
    description: "A real room.",
    myNotes: "n/a",
    reservationNeeded: "no",
    bookingLink: "n/a",
  }, 0);
  const mixedHtml = placeCardHtml(mixed, { hideCredits: true });
  assert.equal(factBody(mixedHtml, "Hours"), "unknown (closed on Mondays)");
  assert.equal(factBody(mixedHtml, "Description"), "A real room.");
  assert.equal(factBody(mixedHtml, "Notes"), "n/a");
  assert.equal(factBody(mixedHtml, "Reservation needed"), "no");
  assert.equal(factBody(mixedHtml, "Booking link"), "n/a");
  assert.equal(shortSummary(mixed), "Hours unknown (closed on Mondays)");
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

test("video 3 places share the map without new city tabs or invented pins", () => {
  const enriched = JSON.parse(readFileSync(join(root, "data/places-enriched.json"), "utf8"));
  const video3 = JSON.parse(readFileSync(join(root, "data/video3-enriched.json"), "utf8"));
  assert.equal(enriched.places.length, 44);
  assert.equal(video3.places.length, 27);
  assert.deepEqual(video3.places.map((place) => place["#"]), Array.from({ length: 27 }, (_, index) => index + 45));

  const earlier = enriched.places.map((raw, index) => normalizePlace(raw, index));
  const added = video3.places.map((raw, index) => normalizePlace(raw, index + earlier.length));
  const places = earlier.concat(added);
  const byNumber = (number) => places.find((place) => place.number === number);

  assert.deepEqual(orderedCities(places), ["Vienna", "Salzburg", "Hallstatt", "St. Gilgen", "Wattens", "Innsbruck"]);
  assert.equal(orderedCities(places).includes("Steeg"), false);
  assert.equal(CITY_CAMERAS.Innsbruck.zoom >= 14, true);

  const airport = byNumber(71);
  const post = byNumber(59);
  const shore = byNumber(60);
  const road = byNumber(61);
  assert.equal(airport.city, "Not stated (probably Vienna)");
  assert.equal(displayCity(airport), "Vienna");
  assert.match(post.city, /^Near Hallstatt/);
  assert.equal(displayCity(post), "Hallstatt");
  assert.equal(displayCity(shore), "Hallstatt");
  assert.equal(road.city, "Hallstatt area");
  assert.equal(displayCity(road), "Hallstatt");
  assert.deepEqual(
    places.filter((place) => displayCity(place) === "Innsbruck").map((place) => place.number),
    [45, 46, 47, 48, 49, 50, 51, 52, 53, 54],
  );

  const unpinned = places.filter((place) => !hasLocation(place)).map((place) => place.number);
  assert.deepEqual(unpinned, [26, 27, 60, 61, 63]);

  const riverside = byNumber(52);
  const show = byNumber(54);
  assert.deepEqual([riverside.lat, riverside.lng], [47.2680372, 11.3888699]);
  assert.deepEqual([show.lat, show.lng], [47.2714304, 11.403338]);

  const pairs = groupByLocation(places)
    .filter((group) => group.length > 1)
    .map((group) => group.map((place) => place.number).sort((a, b) => a - b));
  pairs.sort((a, b) => a[0] - b[0]);
  assert.deepEqual(pairs, [
    [6, 39],
    [9, 68],
    [22, 64],
    [30, 55],
  ]);
  assert.notEqual(locationKey(byNumber(56)), locationKey(byNumber(29)));
  assert.notEqual(locationKey(byNumber(62)), locationKey(byNumber(22)));
  assert.notEqual(locationKey(byNumber(67)), locationKey(byNumber(41)));
  assert.equal(sameLocation(places, byNumber(56)).length, 1);
  assert.equal(sameLocation(places, byNumber(62)).length, 1);
  assert.equal(sameLocation(places, byNumber(67)).length, 1);

  for (const place of places) {
    if (!hasLocation(place)) continue;
    for (const camera of Object.values(CITY_CAMERAS)) {
      assert.ok(!(place.lat === camera.lat && place.lng === camera.lng), place.label);
    }
  }

  for (const place of added) {
    assert.ok(CATEGORIES[place.category], `${place.number} ${place.category}`);
    const html = placeCardHtml(place, { hideCredits: true, sharedPlaces: sameLocation(places, place) });
    assert.doesNotMatch(html, /FAHOKA|Quang Vinh|Chloe Nguyen|Xê Dịch|DU LỊCH/i);
    assert.match(html, /2C1dw1NpIj8/);
    assert.match(html, /<dt>Source video<\/dt>/);
    assert.doesNotMatch(html, />Video 3</);
  }

  const station = byNumber(45);
  assert.equal(station.category, "train-station");
  assert.equal(station.sourceVideoUrl, "https://www.youtube.com/watch?v=2C1dw1NpIj8");
  const stationHtml = placeCardHtml(station, { hideCredits: true });
  assert.match(stationHtml, /href="https:\/\/www\.youtube\.com\/watch\?v=2C1dw1NpIj8&amp;t=148s"/);
  assert.match(stationHtml, />YouTube<\/a> · <a [^>]*>2:28<\/a>/);
  assert.equal(displayCity(station), "Innsbruck");
  assert.match(stationHtml, /Innsbruck, Austria/);

  const cable = byNumber(46);
  assert.equal(cable.category, "cable-car");
  const cableHtml = placeCardHtml(cable, { hideCredits: true });
  assert.match(cableHtml, /t=197s/);
  assert.match(cableHtml, /t=403s/);
  assert.match(cableHtml, />3:17<\/a>/);
  assert.match(cableHtml, />6:43<\/a>/);
  assert.equal(byNumber(59).category, "hotel");

  assert.equal(resolveCategory("train station", "Museum"), "train-station");
  assert.equal(resolveCategory("cable car", "Viewpoint"), "cable-car");
  assert.equal(resolveCategory("hotel", "Restaurant"), "hotel");
  assert.equal(categoryFor("Train station / bus stop"), "train-station");
  assert.equal(categoryFor("Cable car / mountain viewpoint"), "cable-car");
  assert.equal(categoryFor("Funicular / transport"), "cable-car");
  assert.equal(categoryFor("Hotel / lodging"), "hotel");

  function sharedHtml(number) {
    const place = byNumber(number);
    return placeCardHtml(place, { hideCredits: true, sharedPlaces: sameLocation(places, place) });
  }

  const bridgeHtml = sharedHtml(55);
  assert.match(bridgeHtml, /watch\?v=GfGcRi_WPV4&amp;t=1322s/);
  assert.match(bridgeHtml, />22:02<\/a>/);
  assert.match(bridgeHtml, /watch\?v=2C1dw1NpIj8&amp;t=1292s/);
  assert.match(bridgeHtml, />21:32<\/a>/);
  assert.equal(factBody(bridgeHtml, "Source video"), factBody(sharedHtml(30), "Source video"));
  assert.doesNotMatch(bridgeHtml, /FAHOKA|Quang Vinh|Chloe Nguyen/i);

  const squareHtml = sharedHtml(64);
  assert.match(squareHtml, /watch\?v=GfGcRi_WPV4&amp;t=672s/);
  assert.match(squareHtml, />11:12<\/a>/);
  assert.match(squareHtml, /watch\?v=2C1dw1NpIj8&amp;t=2188s/);
  assert.match(squareHtml, />36:28<\/a>/);
  assert.match(squareHtml, /t=2217s/);
  assert.match(squareHtml, />36:57<\/a>/);
  assert.equal(factBody(squareHtml, "Source video"), factBody(sharedHtml(22), "Source video"));
  assert.doesNotMatch(squareHtml, /FAHOKA|Quang Vinh|Chloe Nguyen/i);

  const gardenHtml = sharedHtml(68);
  assert.match(gardenHtml, /watch\?v=9tysWu4Hv-c&amp;t=933s/);
  assert.match(gardenHtml, />15:33<\/a>/);
  assert.match(gardenHtml, /watch\?v=2C1dw1NpIj8&amp;t=2645s/);
  assert.match(gardenHtml, />44:05<\/a>/);
  assert.match(gardenHtml, /t=2670s/);
  assert.match(gardenHtml, />44:30<\/a>/);
  assert.equal(factBody(gardenHtml, "Source video"), factBody(sharedHtml(9), "Source video"));
  assert.doesNotMatch(gardenHtml, /FAHOKA|Quang Vinh|Chloe Nguyen/i);

  const birthHtml = sharedHtml(56);
  assert.match(birthHtml, /2C1dw1NpIj8/);
  assert.doesNotMatch(birthHtml, /GfGcRi_WPV4/);
  const residenceHtml = sharedHtml(29);
  assert.match(residenceHtml, /GfGcRi_WPV4/);
  assert.doesNotMatch(residenceHtml, /2C1dw1NpIj8/);

  const villageHtml = sharedHtml(62);
  assert.match(villageHtml, /2C1dw1NpIj8/);
  assert.doesNotMatch(villageHtml, /GfGcRi_WPV4/);
  const wingHtml = sharedHtml(67);
  assert.match(wingHtml, /2C1dw1NpIj8/);
  assert.doesNotMatch(wingHtml, /GfGcRi_WPV4|9tysWu4Hv-c/);
});

test("duration formatting accepts seconds from OpenRouteService", () => {
  assert.equal(formatDuration("600s"), "10 min");
  assert.equal(formatDuration(600), "10 min");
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

test("a key requests OpenRouteService walking and driving, not transit", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const profile = url.includes("foot-walking") ? "foot" : "car";
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          features: [{
            properties: { summary: { duration: 600, distance: 1200 } },
            geometry: {
              coordinates: profile === "foot"
                ? [[16.37, 48.21], [16.36, 48.2], [16.35, 48.19]]
                : [[16.37, 48.21], [16.35, 48.19]],
            },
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
  assert.deepEqual(result.times.map((item) => item.mode), ["WALK", "DRIVE"]);
  assert.equal(result.times.every((item) => item.ok), true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson");
  assert.equal(calls[1].url, "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson");
  assert.deepEqual(calls[0].body.coordinates, [
    [16.37, 48.21],
    [16.36, 48.2],
    [16.35, 48.19],
  ]);
  assert.equal(calls[0].options.headers.Authorization, "test-key");
  assert.equal(calls[0].options.headers.Authorization.startsWith("Bearer"), false);
  assert.equal(calls.some((call) => call.url.includes("api.openrouteservice.org")), false);
  assert.equal(result.times.some((item) => item.mode === "TRANSIT"), false);
  assert.deepEqual(result.times[0].line, [
    [48.21, 16.37],
    [48.2, 16.36],
    [48.19, 16.35],
  ]);
  assert.equal(result.times[0].duration, 600);
  assert.equal(result.times[0].distanceMeters, 1200);
});
