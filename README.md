# acrosst

How many days were you and a friend in the same city?

Compares Google Maps Timeline exports, entirely in your browser. No server, no upload, no analytics. Read the source: it is one HTML file and one JS file.

## How it works

1. Get your data. Either export your Maps Timeline on your phone (Maps → profile → Your Timeline → ⋯ → Location & privacy settings → Export Timeline data), or, if Timeline is off, take out your Google Photos (takeout.google.com → Google Photos only) and unzip it. Photos carry GPS and a timestamp; only the small JSON sidecar next to each photo is read.
2. Open the page and drop the Timeline file or the whole Takeout folder in. It is reduced, in your tab, to a **footprint**: city names and the dates you were there. Coordinates, places and times are discarded.
3. Download the footprint (a few KB) and send it to a friend however you like.
4. Drop both footprints on the page. You get the days you were in the same city, per city.

A footprint also carries a `source` tag (`timeline` or `photos`). Photo-based footprints only cover days with a geotagged photo, so the page marks those comparisons as a floor.

Your raw export never leaves your device. Your friend only sees your city-by-day footprint, never coordinates.

## Supported exports

- Android on-device export (`semanticSegments`)
- iOS on-device export (bare array, `geo:` coordinates)
- Legacy Google Takeout Semantic Location History (`timelineObjects`)
- Google Photos Takeout sidecars (`*.json` with `photoTakenTime` and `geoData`), one city-day per geotagged photo

Cities come from [GeoNames](https://download.geonames.org/export/dump/) cities15000 (CC BY 4.0), bundled as `cities.js`. A point resolves to the nearby city with the best distance-to-size ratio, so districts and close suburbs fold into their main city.

## Huge photo libraries

A Google Photos Takeout of a big library can be terabytes, split into dozens of zip parts, and you only need the small JSON sidecars. `tools/takeout-sidecars.sh` streams each part and keeps only the `*.json` files, so the photos never touch your disk. Instructions are at the top of the script.

## Run locally

Open `index.html` directly in a browser, or serve the folder with `python3 -m http.server`. Tests: `node test.js`.
