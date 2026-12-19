# WireLab

A browser-based circuit and IoT simulator in the spirit of Tinkercad Circuits, extended with ESP32 / ESP8266 / Arduino Mega / Nano boards, a virtual Wi-Fi + MQTT / Adafruit IO / Blynk cloud, and a drag-and-drop dashboard designer. Test an IoT project without any hardware.

**Live demo:** https://wirelab-opal.vercel.app  
**Demo video (3 min, narrated, with subtitles):** [demo/suhaib-mscs26009.mp4](demo/suhaib-mscs26009.mp4)

## Features
- **Accounts** – register / log in (stored locally in your browser), per-user project library with autosave.
- **Circuit Designer** – drag boards, breadboard and components onto the canvas, wire them, write Arduino C++ code, compile and run it, and read the Serial Monitor / Serial Plotter. Live sliders set what each sensor measures.
- **Dashboard Designer** – drag-drop gauges, charts, switches, sliders, LEDs and more; connect via MQTT, Adafruit IO, Blynk or a board pin; generates the matching device sketch.
- **Guide** – step-by-step how to use the site, plus ready-to-run recipes for every sensor.
- **Boards:** Arduino Uno, Nano, Mega 2560, ESP32 DevKit, NodeMCU ESP8266.
- **Components:** resistor, LED, button, potentiometer, buzzer modules, servo, DC / stepper motor, L298N, OLED, LCD I²C, NeoPixel, 7-segment, transistors, diode, relays and more.
- **Sensors:** DHT11/22, ultrasonic, PIR, LDR, LM35, DS18B20, soil moisture, flame, rain, sound, IR, limit switch, MQ-2/3/4/7/135/137, BME280, BME680, ADS1115, AD8232 ECG, pulse sensor, MAX485 + NPK soil sensor (Modbus).

## Setup & run
Requirements: any modern browser (Chrome, Edge, Firefox). Node.js 18+ is only needed to run the tests.

No build step and no dependencies – it is a plain static site.
```
git clone https://github.com/suhaib-2002/Wire-Lab.git
cd Wire-Lab
# option 1: just double-click index.html
# option 2: serve it locally
npx serve .            # or: python -m http.server 8080
```
Then open `index.html`, create an account (stored locally) and click **Circuit Designer**. Use the **Guide** tab for a walkthrough.

## Project structure
```
index.html / app.html   landing + auth page, and the workspace (projects, designers, guide)
css/                    site.css (landing), style.css + app2.css (workspace)
js/auth.js              local accounts and per-user projects
js/solver.js, sim.js    circuit solver (MNA) and simulation engine
js/compiler.js          Arduino C++ subset -> JavaScript
js/runtime.js, libs*.js Arduino runtime and libraries (Wi-Fi, MQTT, sensors, I2C, UART)
js/cloud.js             virtual Wi-Fi / MQTT broker / Adafruit IO / Blynk
js/boards.js, parts*.js board and component definitions and artwork
js/dashdesigner.js      dashboard designer
js/guide.js             in-app guide and sensor recipes
test/                   Node test suites
```

## Tests
```
node test/engine.test.js
node test/sensors.test.js
node test/advanced.test.js
node test/dash.test.js
node test/auth.test.js
node test/parts2.test.js
node test/examples.test.js
```

## Limits
Accounts and projects live in your browser's localStorage only – there is no server, so they are not shared between devices.

---
Designed and developed by Suhaib Ahmad

## Security and tests
The app is a static site with **no server and no database**, so there is nothing for SQL injection to reach; accounts and projects stay in the browser's `localStorage` (passwords salted and hashed with PBKDF2). Client-side accounts separate projects on one device; they are not a protection against someone with access to that browser.

Protections for the real risks, shared project files:
- imported project data is cleaned before it is drawn (cross-site scripting);
- sketches run inside a restricted scope with no access to `window`, `document`, storage or the network (`js/guard.js`);
- Content-Security-Policy and related headers (`vercel.json`).

This is defence in depth for a browser simulator, not a formally verified sandbox.

```
for f in test/*.test.js; do node $f; done          # engine, parts, examples, auth, dashboard
npm i --no-save playwright && node test/security.e2e.js   # browser attack tests (needs Edge or Chrome)
```
