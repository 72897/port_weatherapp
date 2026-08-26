import { advice, airQuality, bestTime, cityAt, dayLength, dayName, describe, fromLink, loadNow, loadWeather, moonPhase, searchCities, toLink, toSpeed, toTemp } from "./weather.js";

const find = (name) => document.querySelector(`[data-${name}]`);
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(`weather.${key}`)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => localStorage.setItem(`weather.${key}`, JSON.stringify(value));

let metric = read("metric", true);
let saved = read("saved", []);
let city = read("last", null);
let weather = null;
let request = 0; // ignores answers that arrive after a newer request

function make(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function notice(text, image = "location.png") {
  find("notice").hidden = !text;
  find("noticeText").textContent = text || "";
  if (text) find("noticeImage").src = `./images/${image}`;
}

async function show(next) {
  const id = ++request;
  city = next;
  find("suggestions").replaceChildren();
  find("result").hidden = true;
  notice("Loading...", "loading.gif");
  try {
    const data = await loadWeather(next);
    if (id !== request) return;
    weather = data;
    write("last", next);
    notice("");
    find("result").hidden = false;
    render();
  } catch (error) {
    if (id === request) notice(error.message, "not-found.png");
  }
}

function render() {
  find("units").textContent = metric ? "Show °F" : "Show °C";
  renderSaved();
  if (!weather) return;
  const { current, hours, days, aqi } = weather;
  const { label, icon } = describe(current.code, current.isDay);
  find("city").textContent = city.name;
  find("region").textContent = city.region;
  find("temp").textContent = toTemp(current.temp, metric);
  find("desc").textContent = `${label}, feels like ${toTemp(current.feels, metric)}`;
  find("icon").textContent = icon;
  find("save").textContent = saved.some((item) => item.id === city.id) ? "★ Saved" : "☆ Save";
  const tips = advice({ hours, uv: days[0].uv, aqi });
  const best = bestTime(hours);
  if (best) {
    const tomorrow = best.from.slice(0, 10) !== current.time.slice(0, 10);
    tips.push(`Best time to be outside: ${tomorrow ? "tomorrow " : ""}from ${best.from.slice(11, 16)}, when it feels like ${toTemp(best.feels, metric)}.`);
  }
  find("tips").replaceChildren(...tips.map((tip) => make("li", tip)));

  const air = airQuality(aqi);
  const moon = moonPhase(`${current.time}Z`);
  const details = [
    ["Wind", toSpeed(current.wind, metric)],
    ["Humidity", `${current.humidity}%`],
    ["Clouds", `${current.clouds}%`],
    ["Pressure", `${Math.round(current.pressure)} hPa`],
    ["UV index", days[0].uv == null ? "-" : days[0].uv.toFixed(1)],
    ["Air quality", air ? `${air.value} · ${air.label}` : "-", air?.color],
    ["Sunrise", days[0].sunrise.slice(11)],
    ["Sunset", days[0].sunset.slice(11)],
    ["Daylight", dayLength(days[0].sunrise, days[0].sunset)],
    ["Moon", `${moon.icon} ${moon.label}, ${moon.light}% lit`],
  ];
  find("details").replaceChildren(
    ...details.map(([name, value, color]) => {
      const box = make("div");
      const strong = make("strong", value);
      if (color) strong.style.color = color;
      box.append(make("small", name), strong);
      return box;
    })
  );
  renderDays(days);
  renderChart(hours);
}

function renderDays(days) {
  const low = Math.min(...days.map((day) => day.min));
  const span = Math.max(...days.map((day) => day.max)) - low || 1;
  find("days").replaceChildren(
    ...days.map((day, index) => {
      const row = make("li");
      const info = describe(day.code);
      const icon = make("span", info.icon);
      icon.title = info.label;
      const track = make("div", undefined, "range");
      const bar = make("div");
      bar.style.marginLeft = `${((day.min - low) / span) * 100}%`;
      bar.style.width = `${((day.max - day.min) / span) * 100}%`;
      track.append(bar);
      row.append(make("span", dayName(day.date, index)), icon, make("small", `${day.rain}%`), make("span", toTemp(day.min, metric)), track, make("span", toTemp(day.max, metric)));
      return row;
    })
  );
}

function renderChart(hours) {
  const step = 44;
  const width = step * hours.length;
  const height = 170;
  const svg = find("chart");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.replaceChildren();
  const draw = (tag, attributes, text) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    svg.append(node);
  };
  const temps = hours.map((hour) => hour.temp);
  const min = Math.min(...temps);
  const span = Math.max(...temps) - min || 1;
  const points = temps.map((temp, i) => [step * (i + 0.5), 95 - ((temp - min) / span) * 65]);
  hours.forEach((hour, i) => {
    const x = step * (i + 0.5);
    const bar = hour.rain * 0.3;
    draw("rect", { x: x - 12, y: 135 - bar, width: 24, height: bar, class: "rain" });
    if (hour.rain) draw("text", { x, y: 131 - bar, class: "muted" }, `${hour.rain}%`);
    draw("text", { x, y: points[i][1] - 9 }, toTemp(hour.temp, metric));
    draw("text", { x, y: 155, class: "muted" }, i ? hour.time.slice(11, 13) : "Now");
  });
  draw("polyline", { points: points.map((point) => point.join(",")).join(" "), class: "line" });
}

let now = {}; // current weather of the saved cities by id

async function refreshSaved() {
  const cities = saved;
  const list = await loadNow(cities).catch(() => []);
  now = Object.fromEntries(list.map((item, i) => [cities[i].id, item]));
  renderSaved();
}

function renderSaved() {
  find("saved").replaceChildren(
    ...saved.map((item) => {
      const row = make("li");
      const known = now[item.id];
      const button = make("button", known ? `${item.name} ${describe(known.code, known.isDay).icon} ${toTemp(known.temp, metric)}` : item.name, "btn small");
      button.type = "button";
      button.addEventListener("click", () => show(item));
      row.append(button);
      return row;
    })
  );
}

function renderSuggestions(cities) {
  find("suggestions").replaceChildren(
    ...cities.map((item) => {
      const row = make("li");
      const button = make("button", `${item.name}, ${item.region}`);
      button.type = "button";
      button.addEventListener("click", () => show(item));
      row.append(button);
      return row;
    })
  );
}

let timer;
let lastSearch = 0;
find("searchInput").addEventListener("input", (event) => {
  clearTimeout(timer);
  const id = ++lastSearch;
  const text = event.target.value.trim();
  if (text.length < 2) return renderSuggestions([]);
  timer = setTimeout(async () => {
    const cities = await searchCities(text).catch(() => []);
    if (id === lastSearch) renderSuggestions(cities);
  }, 300);
});

find("searchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearTimeout(timer);
  lastSearch++;
  const text = find("searchInput").value.trim();
  if (!text) return;
  try {
    const [first] = await searchCities(text);
    if (first) return show(first);
    find("result").hidden = true;
    notice(`No city called "${text}" was found`, "not-found.png");
  } catch (error) {
    notice(error.message, "not-found.png");
  }
});

find("locate").addEventListener("click", () => {
  if (!navigator.geolocation) return notice("This browser cannot share your location");
  notice("Finding you...", "loading.gif");
  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => show(await cityAt(coords.latitude, coords.longitude)),
    () => notice(weather ? "Location access was denied" : "Location access was denied. Search for a city instead.")
  );
});

find("units").addEventListener("click", () => {
  metric = !metric;
  write("metric", metric);
  render();
});

find("save").addEventListener("click", () => {
  const exists = saved.some((item) => item.id === city.id);
  saved = exists ? saved.filter((item) => item.id !== city.id) : [...saved, city];
  write("saved", saved);
  render();
  refreshSaved();
});

find("share").addEventListener("click", async () => {
  const link = location.href.split("#")[0] + toLink(city);
  find("share").textContent = await navigator.clipboard.writeText(link).then(() => "Link copied", () => "Not copied");
  setTimeout(() => (find("share").textContent = "Share"), 1500);
});

const shared = fromLink(location.hash);
if (shared) {
  city = shared;
  history.replaceState(null, "", location.pathname + location.search); // so a reload shows the last city again
}
render();
refreshSaved();
if (city) show(city);
else notice("Search for a city or use your location");
