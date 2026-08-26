// WMO weather codes used by Open-Meteo: https://open-meteo.com/en/docs
const CODES = {
  0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤️"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"], 48: ["Icy fog", "🌫️"],
  51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌦️"],
  56: ["Freezing drizzle", "🌧️"], 57: ["Heavy freezing drizzle", "🌧️"],
  61: ["Light rain", "🌧️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
  66: ["Freezing rain", "🌧️"], 67: ["Heavy freezing rain", "🌧️"],
  71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "❄️"], 77: ["Snow grains", "🌨️"],
  80: ["Light showers", "🌦️"], 81: ["Showers", "🌧️"], 82: ["Violent showers", "⛈️"],
  85: ["Snow showers", "🌨️"], 86: ["Heavy snow showers", "❄️"],
  95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm with hail", "⛈️"], 99: ["Severe thunderstorm", "⛈️"],
};

export function describe(code, isDay = true) {
  const [label, icon] = CODES[code] || ["Unknown", "❔"];
  return { label, icon: !isDay && code <= 1 ? "🌙" : icon };
}

// US air quality index bands
export function airQuality(aqi) {
  if (aqi == null) return null;
  const bands = [[50, "Good", "#4caf50"], [100, "Moderate", "#ffeb3b"], [150, "Unhealthy for sensitive groups", "#ff9800"], [200, "Unhealthy", "#f44336"], [300, "Very unhealthy", "#ab47bc"], [Infinity, "Hazardous", "#8d3b4a"]];
  const [, label, color] = bands.find(([max]) => aqi <= max);
  return { value: Math.round(aqi), label, color };
}

// Short, practical suggestions from the next 12 hours (metric values)
export function advice({ hours, uv, aqi }) {
  const tips = [];
  const next = hours.slice(0, 12);
  const wet = next.find((hour) => hour.rain >= 50);
  if (wet) tips.push(`Take an umbrella: rain is likely around ${wet.time.slice(11, 16)}.`);
  if (next.some((hour) => hour.feels >= 38)) tips.push("Dangerous heat ahead. Drink water and avoid the midday sun.");
  if (next.some((hour) => hour.feels <= 5)) tips.push("It will feel close to freezing. Dress warmly.");
  if (next.some((hour) => hour.wind >= 40)) tips.push("Strong wind expected.");
  if (uv >= 6) tips.push("High UV today. Use sunscreen.");
  if (aqi > 100) tips.push("Air quality is poor. Limit long outdoor exercise.");
  return tips;
}

async function getJson(url) {
  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.reason || "The weather service did not answer");
  return data;
}

export async function searchCities(name) {
  const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=${encodeURIComponent(name)}`);
  return (data.results || []).map((city) => ({
    id: `${city.latitude},${city.longitude}`,
    name: city.name,
    region: [city.admin1, city.country].filter(Boolean).join(", "),
    lat: city.latitude,
    lon: city.longitude,
  }));
}

export async function cityAt(lat, lon) {
  const data = await getJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`).catch(() => ({}));
  return { id: `${lat},${lon}`, name: data.city || data.locality || "Your location", region: [data.principalSubdivision, data.countryName].filter(Boolean).join(", "), lat, lon };
}

// Everything is requested in metric units and converted only for display
export async function loadWeather({ lat, lon }) {
  const place = `latitude=${lat}&longitude=${lon}&timezone=auto`;
  const [forecast, air] = await Promise.all([
    getJson(
      `https://api.open-meteo.com/v1/forecast?${place}&forecast_days=7` +
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,pressure_msl,wind_speed_10m" +
        "&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m,is_day" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max"
    ),
    // Air quality is a bonus: the page still works without it
    getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${place}&current=us_aqi`).catch(() => null),
  ]);
  const { current, hourly, daily } = forecast;
  const from = Math.max(0, hourly.time.findIndex((time) => time >= current.time.slice(0, 13)));
  return {
    current: {
      temp: current.temperature_2m,
      feels: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      wind: current.wind_speed_10m,
      clouds: current.cloud_cover,
      pressure: current.pressure_msl,
      code: current.weather_code,
      isDay: Boolean(current.is_day),
      time: current.time,
    },
    hours: hourly.time.slice(from, from + 24).map((time, i) => ({
      time,
      temp: hourly.temperature_2m[from + i],
      feels: hourly.apparent_temperature[from + i],
      rain: hourly.precipitation_probability[from + i] ?? 0,
      wind: hourly.wind_speed_10m[from + i],
      code: hourly.weather_code[from + i],
      isDay: Boolean(hourly.is_day[from + i]),
    })),
    days: daily.time.map((date, i) => ({
      date,
      code: daily.weather_code[i],
      max: daily.temperature_2m_max[i],
      min: daily.temperature_2m_min[i],
      rain: daily.precipitation_probability_max[i] ?? 0,
      uv: daily.uv_index_max[i],
      sunrise: daily.sunrise[i],
      sunset: daily.sunset[i],
    })),
    aqi: air?.current?.us_aqi ?? null,
  };
}

export const toTemp = (celsius, metric) => `${Math.round(metric ? celsius : celsius * 1.8 + 32)}°`;
export const toSpeed = (kmh, metric) => (metric ? `${Math.round(kmh)} km/h` : `${Math.round(kmh / 1.609344)} mph`);
export const dayName = (date, index) =>
  index === 0 ? "Today" : new Date(`${date}T12:00:00Z`).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" });

// Lower is better: distance from 22 degrees, rain chance and wind above a light breeze
const discomfort = (hour) => Math.abs(hour.feels - 22) + hour.rain * 0.4 + Math.max(0, hour.wind - 15) * 0.5;

// The best two daylight hours in a row, or null when the whole day is unpleasant
export function bestTime(hours) {
  let best = null;
  for (let i = 0; i + 1 < hours.length; i++) {
    const pair = [hours[i], hours[i + 1]];
    if (!pair.every((hour) => hour.isDay && hour.rain < 50)) continue;
    const score = discomfort(pair[0]) + discomfort(pair[1]);
    if (!best || score < best.score) best = { score, from: pair[0].time, feels: pair[0].feels };
  }
  return best && best.score <= 40 ? best : null;
}

const MOONS = [["New moon", "🌑"], ["Waxing crescent", "🌒"], ["First quarter", "🌓"], ["Waxing gibbous", "🌔"], ["Full moon", "🌕"], ["Waning gibbous", "🌖"], ["Last quarter", "🌗"], ["Waning crescent", "🌘"]];

// Counts average moon months from a known new moon. Right to within about half a day.
export function moonPhase(date) {
  const MONTH = 29.530588853;
  const days = (new Date(date).getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  const share = (((days / MONTH) % 1) + 1) % 1;
  const [label, icon] = MOONS[Math.round(share * 8) % 8];
  return { label, icon, light: Math.round(((1 - Math.cos(share * 2 * Math.PI)) / 2) * 100) };
}

export function dayLength(sunrise, sunset) {
  const minutes = Math.round((Date.parse(`${sunset}Z`) - Date.parse(`${sunrise}Z`)) / 60000);
  return minutes > 0 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : "-";
}

// Current values for many places with a single request
export async function loadNow(cities) {
  if (!cities.length) return [];
  const list = (key) => cities.map((city) => city[key]).join(",");
  const data = await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${list("lat")}&longitude=${list("lon")}&current=temperature_2m,weather_code,is_day`
  );
  // One place comes back as an object, several as a list
  return [data].flat().map(({ current }) => ({ temp: current.temperature_2m, code: current.weather_code, isDay: Boolean(current.is_day) }));
}

export function toLink(city) {
  return `#${new URLSearchParams({ lat: city.lat, lon: city.lon, name: city.name, region: city.region })}`;
}

// Links can be edited by anybody, so the numbers are checked
export function fromLink(hash) {
  const values = new URLSearchParams(hash.replace(/^#/, ""));
  const [lat, lon] = ["lat", "lon"].map((key) => (values.get(key) ? Number(values.get(key)) : NaN));
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  return { id: `${lat},${lon}`, name: (values.get("name") || "Shared place").slice(0, 80), region: (values.get("region") || "").slice(0, 120), lat, lon };
}
