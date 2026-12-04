# Astar trip map

Pixel-art map of places logged from the Austria travel videos. It is a static site (HTML, CSS, and JavaScript, no build step) so it can run on localhost now and on GitHub Pages later.

The mascot is an original pixel king named King Bob. The drawing is made by `scripts/make_pixel_art.py`. It is not copied from a film still or a logo.

## Run on localhost

```bash
python3 scripts/serve.py
```

Open http://127.0.0.1:8080

The page starts zoomed in on Vienna and loads `data/places-enriched.json`. Places with numeric coordinates are pins. Two places keep the coordinate string "unknown" and stay in the list as location unknown. Click a pin or a name to open the popup. Choose **Add** on a few places to line them up in the route panel.

## OpenRouteService key

Walking and car travel times use OpenRouteService (`https://api.heigit.org/openrouteservice/v2/directions/{profile}/geojson`). Public transport is unavailable because that API has no transit profile. The key is not in the repo.

`scripts/serve.py` checks, in order:

1. The `OPENROUTESERVICE_API_KEY` environment variable.
2. `config.local.json` (gitignored) if you created one.

`config.example.json` is the committed example. Its key is empty. Copy it and paste a key only on your machine:

```bash
cp config.example.json config.local.json
```

Or start the server with the variable set:

```bash
OPENROUTESERVICE_API_KEY=your-key python3 scripts/serve.py
```

The server does not write the key to disk and does not print it. Do not commit a key. `config.local.json` is listed in `.gitignore`.

Until a key is present, the route panel still lists the places you selected and says that walking and car travel times are not available. It does not invent times. With a key, `js/routing.js` calls OpenRouteService once for walking and once for driving. The browser sends the key in the `Authorization` header, with no `Bearer` prefix.

## Data

The app loads `data/places-enriched.json` when that file exists and its `places` array is not empty. Otherwise it loads `data/places-visited-standin.json`.

`data/places-enriched.json` is the researcher's nested file. The loader reads `original.*` sheet columns, `coordinates.lat` / `coordinates.lng`, and the `.value` / `.source` objects. It does not rewrite that file. A coordinate that is the string "unknown" is not a pin. The stand-in file is the fallback when the enriched file is missing or empty. The spreadsheet is reference only. The site does not read it. The "Mentioned only" sheet is not mapped.

Field details are in [data/ENRICHED_SHAPE.md](data/ENRICHED_SHAPE.md). Missing facts stay as written ("unknown" or "n/a ..."). The original place label stays the displayed name. An identified name is shown with its confidence, and a low-confidence or unverified candidate is not used as the name.

City buttons come from the `city` field, so a new city shows up when the data has it. The camera centers for Vienna, Salzburg, Hallstatt, St. Gilgen, and Wattens live only in `js/cities.js`. They are view centers, not place locations. A city with no entry there is listed, and the map does not jump to a guessed point.

## Tests

```bash
node --test js/logic.test.js
```

## Credits

Map tiles are from OpenStreetMap. If those tiles fail to load, the map switches to CARTO's Voyager style, which is also OpenStreetMap data. Leaflet 1.9.4 (BSD-2-Clause) is vendored in `vendor/leaflet`. Nunito and Press Start 2P are under the SIL Open Font License (`vendor/fonts`).
