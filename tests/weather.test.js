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
