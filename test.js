// node test.js
const assert = require('assert');
const { makeFootprint, compare, parseLatLng, e7 } = require('./acrosst.js');
const cities = require('./cities.json');

assert.deepStrictEqual(parseLatLng('50.0506312°, 14.3439906°'), [50.0506312, 14.3439906]);
assert.deepStrictEqual(parseLatLng('geo:45.4642,9.1900'), [45.4642, 9.19]);
assert.deepStrictEqual(parseLatLng({ latLng: '-33.87°, 151.21°' }), [-33.87, 151.21]);
assert.strictEqual(e7(4294967296 - 1224000000), -122.4);

// Android: visit in Prague spanning two days, plus a path point in Lisbon with absolute time
const android = { semanticSegments: [
  { startTime: '2024-04-03T22:13:57.000+02:00', endTime: '2024-04-04T08:10:18.000+02:00',
    visit: { topCandidate: { placeLocation: { latLng: '50.0755°, 14.4378°' } } } },
  { startTime: '2024-05-01T10:00:00.000+01:00', endTime: '2024-05-01T11:00:00.000+01:00',
    timelinePath: [{ point: '38.7223°, -9.1393°', time: '2024-05-01T10:30:00.000+01:00' }] },
] };
// iOS: bare array, geo: strings, Prague on 2024-04-04
const ios = [{ startTime: '2024-04-04T09:00:00+02:00', endTime: '2024-04-04T10:00:00+02:00',
  visit: { topCandidate: { placeID: 'x', placeLocation: 'geo:50.0875,14.4213' } } }];
// legacy Takeout: Lisbon on 2024-05-01 via E7
const legacy = { timelineObjects: [{ placeVisit: { location: { latitudeE7: 387223000, longitudeE7: -91393000 },
  duration: { startTimestamp: '2024-05-01T12:00:00Z', endTimestamp: '2024-05-01T13:00:00Z' } } }] };

// Google Photos sidecars: one in Lisbon on 2024-05-01 (UTC 23:30 → still May 1 at lng -9), one with no GPS
const photos = [
  { title: 'a.jpg', photoTakenTime: { timestamp: '1714606200' }, geoData: { latitude: 38.7223, longitude: -9.1393 } },
  { title: 'b.jpg', photoTakenTime: { timestamp: '1714606200' }, geoData: { latitude: 0, longitude: 0 }, geoDataExif: { latitude: 0, longitude: 0 } },
];
const p = makeFootprint(photos, cities, 'p');
assert.deepStrictEqual(p.cities, { 'Lisbon, PT': ['2024-05-01'] });
assert.strictEqual(p.source, 'photos');

const a = makeFootprint(android, cities, 'a');
assert.strictEqual(a.source, 'timeline');
assert.deepStrictEqual(a.cities['Prague, CZ'], ['2024-04-03', '2024-04-04']);
assert.deepStrictEqual(a.cities['Lisbon, PT'], ['2024-05-01']);
const b = makeFootprint(ios, cities, 'b');
assert.deepStrictEqual(b.cities['Prague, CZ'], ['2024-04-04']);
const c = makeFootprint(legacy, cities, 'c');
assert.deepStrictEqual(c.cities['Lisbon, PT'], ['2024-05-01']);

assert.deepStrictEqual(compare(a, b), { shared: { 'Prague, CZ': ['2024-04-04'] }, days: 1, cities: 1 });
assert.deepStrictEqual(compare(a, c).shared, { 'Lisbon, PT': ['2024-05-01'] });
assert.deepStrictEqual(compare(b, c).days, 0);
console.log('ok');
