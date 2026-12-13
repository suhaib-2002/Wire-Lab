# WireLab

A browser-based circuit and IoT simulator in the spirit of Tinkercad Circuits, extended with ESP32 / ESP8266 / Arduino Mega / Nano boards, a virtual Wi-Fi + MQTT / Adafruit IO / Blynk cloud, and a drag-and-drop dashboard designer. Test an IoT project without any hardware.

**Live demo:** https://wirelab-opal.vercel.app

## Features
- **Accounts** – register / log in (stored locally in your browser), per-user project library with autosave.
- **Circuit Designer** – drag boards, breadboard and components onto the canvas, wire them, write Arduino C++ code, compile and run it, and read the Serial Monitor / Serial Plotter. Live sliders set what each sensor measures.
- **Dashboard Designer** – drag-drop gauges, charts, switches, sliders, LEDs and more; connect via MQTT, Adafruit IO, Blynk or a board pin; generates the matching device sketch.
- **Guide** – step-by-step how to use the site, plus ready-to-run recipes for every sensor.
- **Boards:** Arduino Uno, Nano, Mega 2560, ESP32 DevKit, NodeMCU ESP8266.
- **Components:** resistor, LED, button, potentiometer, buzzer modules, servo, DC / stepper motor, L298N, OLED, LCD I²C, NeoPixel, 7-segment, transistors, diode, relays and more.
- **Sensors:** DHT11/22, ultrasonic, PIR, LDR, LM35, DS18B20, soil moisture, flame, rain, sound, IR, limit switch, MQ-2/3/4/7/135/137, BME280, BME680, ADS1115, AD8232 ECG, pulse sensor, MAX485 + NPK soil sensor (Modbus).

## Run it
No build step – it is a static site.
```
open index.html        # or serve the folder with any static server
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
