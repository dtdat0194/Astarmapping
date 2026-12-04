# Enriched places file

The site loads `data/places-enriched.json` when that file exists and its `places` array is not empty, then appends `data/video3-enriched.json` when that file is present. Until the enriched file exists it uses `data/places-visited-standin.json`. Video 3 rows add `overlap_note` and `source_video`; the loader does not rewrite either file.

The committed enriched file is nested. The loader reads it as-is:

- Sheet columns are under `original` (`Place`, `City`, `Type`, `Day in video`, `#`, `Country`, `What they did or ate`, `Video timestamp`, `Certainty`, `Source video`, `Also in other video`, `My notes`, and the other original columns).
- `coordinates.lat` and `coordinates.lng` are numbers, or the string `"unknown"`. Only numbers become a pin. `"unknown"` stays off the map.
- `address`, `hours`, `description`, and `highlights` are objects. The text is `.value`. Hours also use `.seasonal_dates`.
- `reservation.needed` is yes, no, or recommended.
- `booking.link` is a URL, or an `n/a` string.
- Each of those objects can have a `.source` string. URLs in those strings are the popup's Sources links.
- `category` may use spaces or slashes (`Christmas market`, `food stall`, `church/cathedral`, `activity/tour`, `train station`, `cable car`). The loader maps those onto icon ids (`christmas-market`, `food-stall`, `cathedral`, `activity`, `train-station`, `cable-car`, `hotel`).
- `identified_name` and `identification_confidence` are kept beside the original label. `n/a (named in input)` means the sheet already named the place, so the label stays the name. A low-confidence or unverified candidate is shown with its confidence and is not used as the name.

`"unknown"` means a fact was not found in a source. `"n/a ..."` means it does not apply. Both are shown as written.

The loader still accepts the flat shape below. That shape is not what `places-enriched.json` uses.

The enriched file replaces the stand-in. Include every place that should appear, not only the new columns. Keep each original place label. Do not invent coordinates, hours, links, addresses, or names. Leave unknown facts as `null` (or omit them). The page prints **unknown** for those fields and does not hide the row.

A place is drawn on the map only when both `lat` and `lng` are numbers. Anything else stays in the city list as **location unknown**.

`identifiedName` is only for a place whose label starts out unnamed, and only after someone has actually identified it. Put `high`, `medium`, or `low` in `identificationConfidence` at the same time. Leave both `null` when it is still unnamed. Do not replace `label`.

`category` is optional. If it is one of the ids below, the map uses it. Otherwise the app derives a category from `originalType` and still shows that original text.

Category ids: `museum`, `restaurant`, `cafe`, `christmas-market`, `shop`, `park`, `viewpoint`, `neighborhood`, `food-stall`, `market`, `airport`, `square`, `bridge`, `palace`, `library`, `cathedral`, `landmark`, `event`, `activity`, `attraction`, `train-station`, `cable-car`, `hotel`, `other`.

```json
{
  "places": [
    {
      "label": "original place name from the sheet",
      "originalType": "original Type cell",
      "category": "cafe",
      "city": "Vienna",
      "country": "Austria",
      "dayInVideo": "Day 1",
      "number": 1,
      "whatTheyDidOrAte": "text from the sheet, or null",
      "videoTimestamp": "text or null",
      "certainty": "text or null",
      "sourceVideo": "text or null",
      "alsoInOtherVideo": "text or null",
      "go": "Yes, Maybe, No, or null",
      "myDay": "text or null",
      "myNotes": "text or null",
      "lat": null,
      "lng": null,
      "address": null,
      "hours": null,
      "hoursSeasonal": null,
      "description": null,
      "highlights": null,
      "reservationNeeded": null,
      "bookingLink": null,
      "sourceUrls": [],
      "identifiedName": null,
      "identificationConfidence": null
    }
  ]
}
```

Field notes:

- `lat`, `lng`: decimal degrees, or `null`. Both are required before a marker is drawn.
- `address`: street address string, or `null`.
- `hours`: open and close text, such as `"09:00-18:00"`, or `null`.
- `hoursSeasonal`: seasonal dates, such as Christmas market dates, or `null`. The popup shows this with the hours.
- `description`: short description, or `null`.
- `highlights`: a string or an array of strings, or `null`.
- `reservationNeeded`: `"yes"`, `"no"`, or `"recommended"`, or `null`.
- `bookingLink`: an `http` or `https` URL, or `null`.
- `sourceUrls`: URLs for the enriched facts. An empty array shows as unknown.
- `myNotes`: the sheet column "My notes". This is the popup's Notes row.
- `identifiedName`, `identificationConfidence`: see above. The example values are the shape, not facts about a real place.

City-center coordinates used to aim the camera live only in `js/cities.js`. Do not copy them into this file.
