// acrosst: reduce a Google Maps Timeline export to a city-by-day footprint, and compare footprints.
// Runs entirely in the browser; also loadable from node for tests.

// --- coordinate + time parsing -------------------------------------------------

// "50.05°, 14.34°" | "geo:50.05,14.34" | {latLng: "..."} -> [lat, lng] or null
function parseLatLng(v) {
  if (v && typeof v === 'object') v = v.latLng;
  if (typeof v !== 'string') return null;
  const m = v.replace(/^geo:/, '').match(/(-?\d+\.?\d*)°?\s*,\s*(-?\d+\.?\d*)°?/);
  return m ? [+m[1], +m[2]] : null;
}

// legacy Takeout E7 ints; some files store negatives as unsigned 32-bit
function e7(v) {
  if (typeof v !== 'number') return null;
  if (v > 1800000000) v -= 4294967296;
  return v / 1e7;
}

// Local calendar date of an ISO timestamp. The string carries its own offset, so the
// first 10 chars are already the local date. shortcut: legacy "Z" timestamps give the UTC date, fine for city-level.
function day(ts) {
  return typeof ts === 'string' && /^\d{4}-\d{2}-\d{2}/.test(ts) ? ts.slice(0, 10) : null;
}

function* daysBetween(a, b) {
  if (!a) return;
  if (!b || b < a) b = a;
  const d = new Date(a + 'T00:00:00Z');
  const end = new Date(b + 'T00:00:00Z');
  for (; d <= end; d.setUTCDate(d.getUTCDate() + 1)) yield d.toISOString().slice(0, 10);
}

// --- export parsing: yields {lat, lng, from, to} with from/to as YYYY-MM-DD ----

// Google Photos Takeout sidecar: {photoTakenTime: {timestamp}, geoData: {latitude, longitude}}
function photoSample(p) {
  const g = (p.geoData?.latitude || p.geoData?.longitude) ? p.geoData : p.geoDataExif;
  const ts = +p.photoTakenTime?.timestamp;
  if (!g || (!g.latitude && !g.longitude) || !ts) return null;
  // shortcut: sidecars carry UTC only, so approximate the local date from longitude (15° per hour)
  const d = new Date((ts + g.longitude / 15 * 3600) * 1000).toISOString().slice(0, 10);
  return { lat: g.latitude, lng: g.longitude, from: d, to: d };
}

function* segmentSamples(s) {
  const from = day(s.startTime), to = day(s.endTime);
  const push = (ll) => ll && { lat: ll[0], lng: ll[1], from, to };
  const v = s.visit?.topCandidate?.placeLocation;
  if (v) { const p = push(parseLatLng(v)); if (p) yield p; }
  if (s.activity) {
    for (const k of ['start', 'end']) { const p = push(parseLatLng(s.activity[k])); if (p) yield { ...p, to: p.from }; }
  }
  for (const pt of s.timelinePath || []) {
    const ll = parseLatLng(pt.point);
    const d = day(pt.time) || from;
    if (ll) yield { lat: ll[0], lng: ll[1], from: d, to: d };
  }
}

// data: Android export object, iOS bare array, legacy Takeout object, or an array of Photos sidecars
function* samples(data) {
  const items = Array.isArray(data) ? data : data.semanticSegments;
  if (items) {
    for (const s of items) {
      if (!s || typeof s !== 'object') continue;
      if (s.photoTakenTime) { const p = photoSample(s); if (p) yield p; }
      else yield* segmentSamples(s);
    }
    return;
  }
  for (const o of data.timelineObjects || []) {
    const pv = o.placeVisit;
    if (!pv) continue;
    const loc = (pv.location?.latitudeE7 != null || pv.location?.centerLatE7 != null) ? pv.location : pv.otherCandidateLocations?.[0];
    if (!loc) continue;
    const lat = e7(loc.latitudeE7 ?? loc.centerLatE7), lng = e7(loc.longitudeE7 ?? loc.centerLngE7);
    if (lat == null || lng == null) continue;
    yield { lat, lng, from: day(pv.duration?.startTimestamp), to: day(pv.duration?.endTimestamp) };
  }
}

// --- offline reverse geocode: best city in a 1° grid neighbourhood ----------------

// cities: [[name, countryCode, lat, lng, population], ...]
function makeGeocoder(cities) {
  const grid = new Map();
  cities.forEach((c, i) => {
    const k = Math.floor(c[2]) + ',' + Math.floor(c[3]);
    (grid.get(k) || grid.set(k, []).get(k)).push(i);
  });
  const cache = new Map();
  return (lat, lng) => {
    const ck = lat.toFixed(2) + ',' + lng.toFixed(2);
    if (cache.has(ck)) return cache.get(ck);
    let best = null, bestD = Infinity;
    const cos = Math.cos(lat * Math.PI / 180);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      for (const i of grid.get((Math.floor(lat) + dy) + ',' + (Math.floor(lng) + dx)) || []) {
        const c = cities[i];
        const a = (c[2] - lat), b = (c[3] - lng) * cos;
        // distance / sqrt(population): a district or near suburb resolves to the big city it belongs to
        const d = Math.sqrt(a * a + b * b) / Math.sqrt(c[4] || 1);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    const r = best ? best[0] + ', ' + best[1] : null;
    cache.set(ck, r);
    return r;
  };
}

// --- footprint ------------------------------------------------------------------

function makeFootprint(data, cities, name) {
  const geo = makeGeocoder(cities);
  const cityDays = {};
  for (const s of samples(data)) {
    const city = geo(s.lat, s.lng);
    if (!city) continue;
    const set = cityDays[city] || (cityDays[city] = new Set());
    for (const d of daysBetween(s.from, s.to)) set.add(d);
  }
  const out = {};
  for (const [c, set] of Object.entries(cityDays).sort()) out[c] = [...set].sort();
  const source = Array.isArray(data) && data.some(d => d?.photoTakenTime) ? 'photos' : 'timeline';
  return { acrosst: 1, name, source, cities: out };
}

function isFootprint(data) { return data && data.acrosst === 1 && typeof data.cities === 'object'; }

// {city: [dates]} shared between two footprints, plus totals
function compare(a, b) {
  const shared = {};
  let days = 0;
  for (const [city, dates] of Object.entries(a.cities)) {
    const other = new Set(b.cities[city] || []);
    const both = dates.filter(d => other.has(d));
    if (both.length) { shared[city] = both; days += both.length; }
  }
  return { shared, days, cities: Object.keys(shared).length };
}

if (typeof module !== 'undefined') module.exports = { parseLatLng, e7, day, daysBetween, samples, photoSample, makeGeocoder, makeFootprint, isFootprint, compare };
