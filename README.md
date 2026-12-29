# Weather app (plain JavaScript)

A weather page with forecast, air quality and practical advice, written without a framework.

## The problem it solves

Weather sites show many numbers and many ads. Most people only want to know what to wear, whether to carry an umbrella and whether the air is fine for a run.

**What users run into**

- Numbers such as UV 8 or AQI 140 mean little without an explanation
- Cities have to be searched again on every visit
- Student weather apps stop working when the API key in their code expires

## Features

- Current weather, the next hours and a seven-day forecast
- Air quality and UV index
- Plain advice, such as taking an umbrella or using sunscreen
- The best two hours to be outside in the next day
- Search with suggestions and "use my location"
- Saved cities with their current weather next to each other
- Celsius or Fahrenheit
- Length of the day, phase of the moon, and a link to share a city

## Built with

- HTML, CSS and JavaScript modules
- [Open-Meteo](https://open-meteo.com) for weather, air quality and city search. It needs no API key

## How to run it

1. Install [Node.js](https://nodejs.org) 22 or newer.

2. On this page, click the green **Code** button, then **Download ZIP**. Extract the ZIP file.

3. Open the extracted folder. On Windows, click the address bar, type `cmd` and press Enter. A black window opens in this folder.

4. Start the app.

   ```bash
   npm start
   ```

5. Open the address it prints in your browser.

To stop the app, press Ctrl + C in the black window.

Tests: `npm test`

The first version of the page is kept in `prototype/`.

## Author

Kunal Singh, [github.com/72897](https://github.com/72897)
