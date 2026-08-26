import test from "node:test";
import assert from "node:assert";
import * as weather from "../weather.js";

const { advice, airQuality, dayName, describe, loadWeather, searchCities, toSpeed, toTemp } = weather;

const hour = (over) => ({ time: "2024-05-01T10:00", rain: 0, feels: 20, wind: 5, ...over });

test("describes codes by day and night", () => {
  assert.strictEqual(describe(0).icon, "☀️");
  assert.strictEqual(describe(0, false).icon, "🌙");
  assert.strictEqual(describe(1234).label, "Unknown");
});

test("air quality bands", () => {
  assert.strictEqual(airQuality(null), null);
  assert.strictEqual(airQuality(50).label, "Good");
  assert.strictEqual(airQuality(151).label, "Unhealthy");
  assert.strictEqual(airQuality(900).label, "Hazardous");
});

test("advice looks 12 hours ahead", () => {
  assert.deepStrictEqual(advice({ hours: [hour()], uv: 3, aqi: 20 }), []);
  assert.match(advice({ hours: [hour(), hour({ rain: 80, time: "2024-05-01T15:00" })], uv: 0 })[0], /15:00/);
  assert.deepStrictEqual(advice({ hours: [...Array(12).fill(hour()), hour({ rain: 90 })], uv: 0 }), []);
});

test("units and day names", () => {
  assert.strictEqual(toTemp(100, false), "212°");
  assert.strictEqual(toSpeed(100, false), "62 mph");
  assert.strictEqual(dayName("2024-05-01", 1), "Wed");
});

test("hourly forecast starts at the current hour and survives missing air data", async () => {
  const time = Array.from({ length: 48 }, (_, i) => `2024-05-0${1 + Math.floor(i / 24)}T${String(i % 24).padStart(2, "0")}:00`);
  const zeros = time.map((_, i) => i);
  globalThis.fetch = async (url) =>
    url.includes("air-quality")
      ? { ok: false, json: async () => ({}) }
      : {
          ok: true,
          json: async () => ({
            current: { time: "2024-05-01T09:45", temperature_2m: 9 },
            hourly: { time, temperature_2m: zeros, apparent_temperature: zeros, precipitation_probability: zeros, weather_code: zeros, wind_speed_10m: zeros, is_day: zeros },
            daily: { time: ["2024-05-01"], weather_code: [0], temperature_2m_max: [1], temperature_2m_min: [0], sunrise: [""], sunset: [""], uv_index_max: [1], precipitation_probability_max: [null] },
          }),
        };
  const result = await loadWeather({ lat: 1, lon: 2 });
  assert.strictEqual(result.hours.length, 24);
  assert.strictEqual(result.hours[0].time, "2024-05-01T09:00");
  assert.strictEqual(result.aqi, null);
  assert.strictEqual(result.days[0].rain, 0);
});

test("no matching city gives an empty list", async () => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });
  assert.deepStrictEqual(await searchCities("zzzz"), []);
});

test("the best time is dry, mild and in daylight", () => {
  const hours = [
    hour({ time: "2026-01-20T12:00", feels: 35, isDay: true }),
    hour({ time: "2026-01-20T16:00", feels: 24, isDay: true }),
    hour({ time: "2026-01-20T17:00", feels: 23, isDay: true }),
    hour({ time: "2026-01-20T20:00", feels: 22, isDay: false }),
  ];
  assert.strictEqual(weather.bestTime(hours).from, "2026-01-20T16:00");
  assert.strictEqual(weather.bestTime(hours.map((item) => ({ ...item, rain: 80 }))), null);
  assert.strictEqual(weather.bestTime(hours.map((item) => ({ ...item, feels: 45 }))), null);
  assert.strictEqual(weather.bestTime([]), null);
});

test("knows full and new moons", () => {
  // Dates from the almanac: full moon 3 January 2026 and 3 March 2026, new moon 18 January 2026
  assert.strictEqual(weather.moonPhase("2026-01-03T10:00Z").label, "Full moon");
  assert.strictEqual(weather.moonPhase("2026-03-03T11:00Z").label, "Full moon");
  assert.strictEqual(weather.moonPhase("2026-01-18T20:00Z").label, "New moon");
  assert.ok(weather.moonPhase("2026-01-03T10:00Z").light > 97);
  assert.ok(weather.moonPhase("1999-12-22T18:00Z").light > 97); // before the starting point
});

test("the length of the day", () => {
  assert.strictEqual(weather.dayLength("2026-01-20T07:14", "2026-01-20T17:49"), "10 h 35 min");
  assert.strictEqual(weather.dayLength("2026-01-20T00:00", "2026-01-20T00:00"), "-"); // polar night
});

test("reads the weather of one or many places", async (t) => {
  const place = (temp) => ({ current: { temperature_2m: temp, weather_code: 1, is_day: 0 } });
  const cities = [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }];
  const answer = (body) => t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify(body)));
  let mock = answer([place(10), place(20)]);
  assert.deepStrictEqual((await weather.loadNow(cities)).map((item) => item.temp), [10, 20]);
  assert.match(mock.mock.calls[0].arguments[0], /latitude=1,3&longitude=2,4/);
  answer(place(5));
  assert.deepStrictEqual(await weather.loadNow(cities.slice(0, 1)), [{ temp: 5, code: 1, isDay: false }]);
  assert.deepStrictEqual(await weather.loadNow([]), []);
});

test("a shared link gives the same city back", () => {
  const city = { id: "28.61,77.2", name: "New Delhi & more", region: "Delhi, India", lat: 28.61, lon: 77.2 };
  assert.deepStrictEqual(weather.fromLink(weather.toLink(city)), city);
  for (const bad of ["", "#lat=1", "#lat=95&lon=1", "#lat=x&lon=2"]) assert.strictEqual(weather.fromLink(bad), null);
});
