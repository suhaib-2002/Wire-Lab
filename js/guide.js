/* WireLab – in-app guide: how to use the site + wiring/code recipes for every sensor */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  // wiring + sketch for each sensor (Uno wiring; ESP boards use their own pin numbers)
  const RECIPES = [
    { id: 'soil', part: 'soil', title: 'Soil moisture sensor', wire: ['VCC → 5V', 'GND → GND', 'AO → A0'], note: 'Drag the "Soil moisture" slider in the panel under the workspace while running. Dry soil reads high (≈ 1023), wet soil low.',
      code: `void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int raw = analogRead(A0);\n  int percent = map(raw, 1023, 300, 0, 100);   // dry → wet\n  percent = constrain(percent, 0, 100);\n  Serial.print("Soil moisture: ");\n  Serial.print(percent);\n  Serial.println(" %");\n  delay(500);\n}\n` },
    { id: 'dht', part: 'dht22', title: 'DHT11 / DHT22 temperature & humidity', wire: ['VCC → 5V', 'DATA → D2', 'GND → GND'], note: 'Use the DHT11 or DHT22 part – and make the type in the code match the part, or you get "nan".',
      code: `#include <DHT.h>\n\n#define DHTPIN 2\n#define DHTTYPE DHT22      // use DHT11 for the blue sensor\nDHT dht(DHTPIN, DHTTYPE);\n\nvoid setup() {\n  Serial.begin(9600);\n  dht.begin();\n}\n\nvoid loop() {\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  if (isnan(t) || isnan(h)) {\n    Serial.println("Sensor not found – check wiring and type");\n  } else {\n    Serial.print("Temp: "); Serial.print(t); Serial.print(" C   Humidity: "); Serial.print(h); Serial.println(" %");\n  }\n  delay(2000);\n}\n` },
    { id: 'hcsr04', part: 'hcsr04', title: 'Ultrasonic distance sensor (HC-SR04)', wire: ['VCC → 5V', 'TRIG → D9', 'ECHO → D10', 'GND → GND'], note: 'Change the "Distance" slider while running. TRIG must be an OUTPUT pin or the echo never comes back.',
      code: `const int trigPin = 9;\nconst int echoPin = 10;\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(trigPin, OUTPUT);\n  pinMode(echoPin, INPUT);\n}\n\nvoid loop() {\n  digitalWrite(trigPin, LOW);\n  delayMicroseconds(2);\n  digitalWrite(trigPin, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(trigPin, LOW);\n  long duration = pulseIn(echoPin, HIGH);\n  float cm = duration / 58.2;\n  Serial.print("Distance: "); Serial.print(cm); Serial.println(" cm");\n  delay(300);\n}\n` },
    { id: 'flame', part: 'flame', title: 'Flame sensor', wire: ['VCC → 5V', 'GND → GND', 'AO → A0 (analog level)', 'DO → D7 (digital alarm)'], note: 'The module output goes LOW when a flame is detected. The "Threshold" in the inspector decides when DO trips.',
      code: `const int flameDO = 7;\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(flameDO, INPUT);\n}\n\nvoid loop() {\n  int level = analogRead(A0);          // lower = bigger flame\n  bool fire = (digitalRead(flameDO) == LOW);\n  Serial.print("Level: "); Serial.print(level);\n  Serial.println(fire ? "  FLAME DETECTED!" : "  safe");\n  delay(300);\n}\n` },
    { id: 'ir', part: 'irsensor', title: 'IR obstacle sensor', wire: ['VCC → 5V', 'GND → GND', 'AO → A0 (analog: how close)', 'DO → D2 (digital: obstacle yes/no)'], note: 'Use the "Object proximity" slider under the workspace: 100% = object right in front (AO reads 1023), 0% = nothing there (AO reads 0). DO goes LOW once the proximity passes the threshold.',
      code: `const int irDO = 2;\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(irDO, INPUT);\n}\n\nvoid loop() {\n  int proximity = analogRead(A0);       // 0 = far, 1023 = touching\n  bool blocked = (digitalRead(irDO) == LOW);\n  Serial.print("Proximity: "); Serial.print(proximity);\n  Serial.println(blocked ? "  Obstacle ahead!" : "  clear");\n  delay(200);\n}\n` },
    { id: 'gas', part: 'mq2', title: 'Gas sensors (MQ-2, MQ-135 air quality)', wire: ['VCC → 5V', 'GND → GND', 'AO → A0', 'DO → D7 (MQ-135 only, optional)'], note: 'Real MQ sensors need a minute to warm up – here they answer straight away. Raise the "Gas" slider to simulate smoke.',
      code: `void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int gas = analogRead(A0);\n  Serial.print("Gas level: ");\n  Serial.print(gas);\n  if (gas > 600) Serial.print("  DANGER");\n  Serial.println();\n  delay(500);\n}\n` },
    { id: 'lcd', part: 'lcd', title: 'LCD 16x2 with I2C backpack', wire: ['GND → GND', 'VCC → 5V', 'SDA → A4  (ESP32: D21, Mega: D20)', 'SCL → A5  (ESP32: D22, Mega: D21)'], note: 'The address in the code must match the part: 0x27 or 0x3F (change it in the inspector). A wrong address leaves the screen blank.',
      code: `#include <Wire.h>\n#include <LiquidCrystal_I2C.h>\n\nLiquidCrystal_I2C lcd(0x27, 16, 2);\n\nvoid setup() {\n  lcd.init();\n  lcd.backlight();\n  lcd.setCursor(0, 0);\n  lcd.print("Hello, WireLab!");\n}\n\nvoid loop() {\n  lcd.setCursor(0, 1);\n  lcd.print("Uptime: ");\n  lcd.print(millis() / 1000);\n  lcd.print(" s   ");\n  delay(250);\n}\n` },
    { id: 'ldr', part: 'ldr', title: 'LDR (light sensor)', wire: ['5V → LDR pin 1', 'LDR pin 2 → A0', 'A0 → 10 kΩ resistor → GND  (voltage divider)'], note: 'The LDR is just a resistor that changes with light, so it needs a fixed resistor to make a voltage. Brighter light = higher reading.',
      code: `void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int light = analogRead(A0);\n  Serial.print("Light: ");\n  Serial.println(light);\n  delay(300);\n}\n` },
    { id: 'lm35', part: 'lm35', title: 'LM35 / TMP36 analog temperature', wire: ['VS → 5V', 'VOUT → A0', 'GND → GND'], note: 'LM35 gives 10 mV per °C. For the TMP36 choose its model in the inspector and subtract 0.5 V first.',
      code: `void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int raw = analogRead(A0);\n  float volts = raw * 5.0 / 1023.0;\n  float tempC = volts * 100.0;          // LM35: 10 mV per degree\n  Serial.print("Temperature: ");\n  Serial.print(tempC);\n  Serial.println(" C");\n  delay(500);\n}\n` },
    { id: 'ds18b20', part: 'ds18b20', title: 'DS18B20 digital thermometer', wire: ['GND → GND', 'VDD → 5V', 'DQ → D4', 'Add a 4.7 kΩ resistor between DQ and VDD (pull-up) – required!'], note: 'Without the pull-up the sensor is not found and the library returns -127. WireLab warns you in the Output tab.',
      code: `#include <OneWire.h>\n#include <DallasTemperature.h>\n\nOneWire oneWire(4);\nDallasTemperature sensors(&oneWire);\n\nvoid setup() {\n  Serial.begin(9600);\n  sensors.begin();\n  Serial.print("Devices found: ");\n  Serial.println(sensors.getDeviceCount());\n}\n\nvoid loop() {\n  sensors.requestTemperatures();\n  float t = sensors.getTempCByIndex(0);\n  if (t == DEVICE_DISCONNECTED_C) Serial.println("Sensor not found");\n  else { Serial.print(t); Serial.println(" C"); }\n  delay(1000);\n}\n` },
    { id: 'limit', part: 'limitswitch', title: 'Limit switch / push buttons', wire: ['COM → GND', 'NO → D2  (normally open)', 'Use NC instead of NO for a switch that is closed until pressed'], note: 'Click the lever on the canvas (or tick "Lever pressed"). INPUT_PULLUP means the pin reads HIGH until the switch connects it to GND.',
      code: `const int limitPin = 2;\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(limitPin, INPUT_PULLUP);\n}\n\nvoid loop() {\n  if (digitalRead(limitPin) == LOW) Serial.println("Limit reached – STOP");\n  else Serial.println("Moving...");\n  delay(150);\n}\n` },
    { id: 'mq3', part: 'mq3', title: 'MQ-3 / MQ-4 / MQ-7 / MQ-137 gas modules', wire: ['VCC → 5V', 'GND → GND', 'AO → A0', 'DO → D7 (optional alarm output)'], note: 'All MQ modules share this wiring – only the gas they respond to differs (MQ-3 alcohol, MQ-4 methane, MQ-7 carbon monoxide, MQ-135 air quality, MQ-137 ammonia). Real ones need ~2 min of heater warm-up.',
      code: `const int gasPin = A0;\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(7, INPUT);\n  Serial.println("Warming up...");\n  delay(1000);\n}\n\nvoid loop() {\n  int raw = analogRead(gasPin);\n  Serial.print("Gas level: ");\n  Serial.print(raw);\n  Serial.println(digitalRead(7) == LOW ? "  ALARM" : "  ok");\n  delay(400);\n}\n` },
    { id: 'bme680', part: 'bme680', title: 'BME680 / BME280 environment sensor (I²C)', wire: ['VCC → 5V (3.3V on ESP32)', 'GND → GND', 'SDA → A4  (ESP32: D21, Mega: D20)', 'SCL → A5  (ESP32: D22, Mega: D21)'], note: 'Reads temperature, humidity, pressure and (BME680 only) gas resistance. The default address is 0x77; if begin() fails, check the I²C address in the inspector. Gas resistance falls when VOCs rise.',
      code: `#include <Wire.h>\n#include <Adafruit_BME680.h>\n\nAdafruit_BME680 bme;\n\nvoid setup() {\n  Serial.begin(9600);\n  if (!bme.begin(0x77)) {\n    Serial.println("BME680 not found - check wiring!");\n    while (1) delay(10);\n  }\n  bme.setTemperatureOversampling(BME680_OS_8X);\n  bme.setGasHeater(320, 150);\n}\n\nvoid loop() {\n  if (!bme.performReading()) { Serial.println("Read failed"); return; }\n  Serial.print("T: "); Serial.print(bme.temperature); Serial.print(" C  ");\n  Serial.print("H: "); Serial.print(bme.humidity); Serial.print(" %  ");\n  Serial.print("P: "); Serial.print(bme.pressure / 100.0); Serial.print(" hPa  ");\n  Serial.print("Gas: "); Serial.print(bme.gas_resistance / 1000.0); Serial.println(" kOhm");\n  delay(1000);\n}\n` },
    { id: 'ads1115', part: 'ads1115', title: 'ADS1115 16-bit ADC (extra analog inputs)', wire: ['VDD → 5V', 'GND → GND', 'SDA → A4  /  SCL → A5', 'ADDR → GND (address 0x48)', 'A0 → the voltage you want to measure (e.g. potentiometer wiper)'], note: 'Far more precise than analogRead (16 bit) and adds 4 channels. Changing the gain changes the full-scale range: GAIN_ONE = ±4.096 V. ADDR→VDD makes the address 0x49.',
      code: `#include <Adafruit_ADS1X15.h>\n\nAdafruit_ADS1115 ads;\n\nvoid setup() {\n  Serial.begin(9600);\n  if (!ads.begin(0x48)) {\n    Serial.println("ADS1115 not found");\n    while (1) delay(10);\n  }\n  ads.setGain(GAIN_ONE);        // +/- 4.096 V\n}\n\nvoid loop() {\n  int16_t raw = ads.readADC_SingleEnded(0);\n  float volts = ads.computeVolts(raw);\n  Serial.print("A0 raw: "); Serial.print(raw);\n  Serial.print("   volts: "); Serial.println(volts, 4);\n  delay(300);\n}\n` },
    { id: 'ad8232', part: 'ad8232', title: 'AD8232 ECG heart monitor', wire: ['3.3V → 3V3  (never 5 V)', 'GND → GND', 'OUTPUT → A0', 'LO+ → D10,  LO− → D11'], note: 'Open the Serial Plotter to see the ECG trace: a sharp R-peak every beat. Tick "Electrodes detached" in the live panel and LO+/LO− go HIGH. Set the heart rate with the slider.',
      code: `void setup() {\n  Serial.begin(9600);\n  pinMode(10, INPUT);   // LO+\n  pinMode(11, INPUT);   // LO-\n}\n\nvoid loop() {\n  if (digitalRead(10) == 1 || digitalRead(11) == 1) {\n    Serial.println(0);            // electrodes off\n  } else {\n    Serial.println(analogRead(A0));\n  }\n  delay(4);\n}\n` },
    { id: 'npk', part: 'npk', title: 'NPK soil sensor (RS-485 / Modbus)', wire: ['MAX485: RO → D2, DI → D3, DE + RE → D4 (joined), VCC → 5V, GND → GND', 'MAX485 A → sensor A (yellow), B → sensor B (blue)', 'Sensor brown → DC supply + (set 12 V), black → GND (supply − and board GND together)'], note: 'The probe speaks Modbus-RTU. Pull DE/RE HIGH to transmit the request, LOW to receive the 11-byte reply (address, function, length, N, P, K, CRC). Values are in mg/kg.',
      code: `#include <SoftwareSerial.h>\n\nSoftwareSerial mod(2, 3);       // RX, TX\nconst int DE_RE = 4;\nconst byte request[] = {0x01, 0x03, 0x00, 0x1E, 0x00, 0x03, 0x65, 0xCD};\nbyte reply[11];\n\nvoid setup() {\n  Serial.begin(9600);\n  mod.begin(9600);\n  pinMode(DE_RE, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(DE_RE, HIGH);              // transmit\n  delay(10);\n  for (int i = 0; i < 8; i++) mod.write(request[i]);\n  mod.flush();\n  digitalWrite(DE_RE, LOW);               // receive\n  delay(100);\n\n  int n = 0;\n  while (mod.available() && n < 11) reply[n++] = mod.read();\n  if (n == 11) {\n    Serial.print("N: "); Serial.print((reply[3] << 8) | reply[4]);\n    Serial.print("  P: "); Serial.print((reply[5] << 8) | reply[6]);\n    Serial.print("  K: "); Serial.print((reply[7] << 8) | reply[8]);\n    Serial.println(" mg/kg");\n  } else {\n    Serial.println("No reply - check A/B, 12 V power and DE/RE");\n  }\n  delay(1000);\n}\n` },
    { id: 'buzzer', part: 'buzzer_passive', title: 'Buzzer module (active / passive)', wire: ['SIG → D8', 'VCC → 5V', 'GND → GND'], note: 'An ACTIVE buzzer beeps whenever SIG is HIGH. A PASSIVE buzzer needs tone(pin, frequency) – that is how you play melodies. Turn the sound on in your browser by pressing Start.',
      code: `const int buzzer = 8;\n\nvoid setup() {\n  pinMode(buzzer, OUTPUT);\n}\n\nvoid loop() {\n  tone(buzzer, 523);  delay(300);   // C5\n  tone(buzzer, 659);  delay(300);   // E5\n  tone(buzzer, 784);  delay(300);   // G5\n  noTone(buzzer);     delay(800);\n}\n` },
  ];
  WL.GUIDE_RECIPES = RECIPES;

  function partThumb(k) { const d = WL.PARTS[k]; return d ? `<svg viewBox="-4 -4 ${d.w + 8} ${d.h + 8}">${d.art({ props: Object.assign({}, d.props), rt: {}, id: 'g', type: k }, {})}</svg>` : ''; }

  function render() {
    const box = document.getElementById('view-guide'); if (!box) return;
    const cats = {}; Object.entries(WL.PARTS).forEach(([k, d]) => { (cats[d.cat] = cats[d.cat] || []).push([k, d]); });
    const catHtml = (WL.PALETTE_ORDER || Object.keys(cats)).filter((c) => cats[c]).map((c) => `<h4>${c}</h4><div class="gparts">${cats[c].map(([k, d]) => `<div class="gp"><div class="gpi">${partThumb(k)}</div><div><b>${esc(d.name)}</b><small>${d.pins.filter((p) => !p.bb).map((p) => p.n).join(' · ') || 'holes a–j, rails'}</small></div></div>`).join('')}</div>`).join('');
    box.innerHTML = `<div class="guide"><nav class="gtoc"><b>Guide</b>
<a href="#g-start">Quick start</a><a href="#g-add">1 · Add components</a><a href="#g-place">2 · Place &amp; wire</a><a href="#g-set">3 · Set values</a><a href="#g-code">4 · Write code &amp; run</a><a href="#g-serial">5 · Serial monitor</a><a href="#g-debug">6 · Debugging</a><a href="#g-iot">7 · Wi-Fi &amp; IoT</a><a href="#g-dash">8 · Dashboard Designer</a><a href="#g-recipes">Sensor recipes</a><a href="#g-parts">All components</a><a href="#g-mistakes">Common mistakes</a><a href="#g-keys">Shortcuts</a></nav>
<div class="gbody">
<h1>How to use WireLab</h1><p class="glead">Build a circuit, write the code, press run and watch it work – no hardware needed. This guide walks through every step.</p>

<section id="g-start"><h2>Quick start – your first circuit in 5 steps</h2>
<div class="gsteps">
<div><i>1</i><b>Create a project</b><p>Go to <em>Projects → New project</em>, give it a name and pick a board (Uno, Nano, Mega, ESP32 or ESP8266).</p></div>
<div><i>2</i><b>Add parts</b><p>In the <em>Circuit Designer</em>, drag components from the left list onto the workspace.</p></div>
<div><i>3</i><b>Wire them</b><p>Click a pin, then click another pin. A wire appears. Repeat until everything is connected.</p></div>
<div><i>4</i><b>Write code</b><p>Type your sketch in the editor on the right (or copy a <a href="#g-recipes">recipe</a> below).</p></div>
<div><i>5</i><b>Run</b><p>Press <kbd>▶ Upload &amp; run</kbd>. Open the <em>Serial Monitor</em> at the bottom to see the output.</p></div>
</div></section>

<section id="g-add"><h2>1 · Add components</h2>
<ul>
<li><b>Drag &amp; drop</b> a part from the left list onto the workspace – or just <b>click</b> it and it appears in the middle.</li>
<li>Use the <b>search box</b> at the top of the list: try "temp", "motor" or "gas".</li>
<li>The list is grouped: <em>Boards, Wiring (breadboard), Basic, Input, Sensors, Output, Motors, Power</em>.</li>
<li><b>Boards</b> are at the top. Click or drag a different board onto the workspace to switch (wires that don't fit the new board are removed).</li>
<li>Pick any component and check its pin names in <a href="#g-parts">All components</a> below.</li></ul></section>

<section id="g-place"><h2>2 · Place &amp; wire</h2>
<div class="gcols"><div>
<h4>Moving things</h4><ul><li><b>Drag</b> a part to move it. Parts snap to a grid.</li><li>Select a part and press <kbd>R</kbd> to rotate, <kbd>Del</kbd> to delete.</li><li><b>Pan</b> the view: hold <kbd>Space</kbd> and drag, or drag empty space. <b>Zoom</b>: mouse wheel or the + / − buttons. ⤢ fits everything.</li><li><kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes, <kbd>Ctrl</kbd>+<kbd>Y</kbd> redoes.</li></ul></div>
<div><h4>Wiring</h4><ul><li>Click a <b>pin</b> (small circle on a part or board), then click another pin – a wire is drawn. You can also drag from pin to pin.</li><li>Click a wire to select it; change its colour or delete it.</li><li>Hover a pin to see its name (e.g. <code>D13</code>, <code>A0</code>, <code>5V</code>).</li><li>Every circuit needs a <b>GND</b> connection back to the board.</li></ul></div></div>
<h4>Using the breadboard</h4><p>Add the <em>Breadboard (half)</em>. When you drop a part so its pins sit over the holes, it <b>snaps in</b>. Inside the board, each column of 5 holes (a–e and f–j) is connected, and the long rails on top and bottom run the whole length. Move the breadboard and the parts on it move with it.</p></section>

<section id="g-set"><h2>3 · Set values &amp; interact</h2>
<ul><li><b>Click a part</b> to open its panel: change a resistor's value, an LED's colour, the I2C address of an LCD, and so on.</li>
<li><b>Sensors have sliders</b> in the panel at the bottom of the workspace – click the sensor and drag its slider to change what it measures: move an object closer to the IR sensor (AO climbs towards 1023), change the distance for the ultrasonic sensor, add light, heat, gas or moisture. The serial monitor follows instantly.</li>
<li><b>Buttons and switches</b> are clickable right on the canvas. Potentiometer knobs can be dragged.</li></ul></section>

<section id="g-code"><h2>4 · Write code &amp; run</h2>
<ul><li>The <b>Code</b> tab holds your Arduino C++ sketch with syntax colours. Write <code>setup()</code> and <code>loop()</code> as usual.</li>
<li>Press <kbd>▶ Upload &amp; run</kbd> (or <kbd>Ctrl</kbd>+<kbd>Enter</kbd>). Errors appear under the editor with line numbers – click one to jump to it.</li>
<li>Use <b>■ Stop</b> to power off; edit your code or wiring and run again. The <b>Speed</b> menu slows the simulation down or speeds it up.</li>
<li><b>#include</b> checks are strict like the real IDE: using <code>WiFi.h</code> on an Uno is an error – pick an ESP32 or ESP8266.</li>
<li>Your project <b>saves automatically</b> – see "✓ Saved" at the top.</li></ul></section>

<section id="g-serial"><h2>5 · Serial monitor &amp; plotter</h2>
<ul><li>The <b>Serial Monitor</b> at the bottom shows everything your sketch prints with <code>Serial.println()</code>.</li>
<li>Match the <b>baud rate</b> to <code>Serial.begin(...)</code> – a mismatch shows garbage, just like the real thing (or leave <em>Auto baud</em> ticked).</li>
<li>Type in the box and press <kbd>Enter</kbd> to send text to <code>Serial.read()</code>.</li>
<li>The <b>Serial Plotter</b> graphs numbers you print – print one value per line.</li>
<li>The <b>Output</b> tab lists compiler messages and hardware warnings (burnt LEDs, missing pull-ups, wrong pins…).</li></ul></section>

<section id="g-debug"><h2>6 · Debugging</h2>
<ul><li>Click the <b>line number</b> in the editor to set a breakpoint (red dot). The program pauses there.</li>
<li>While paused: <kbd>F10</kbd> <b>steps</b> one line, <kbd>F8</kbd> <b>continues</b>. Or use the buttons above the editor.</li>
<li>The <b>Variables</b> panel under the editor shows globals and locals, updated live.</li>
<li>Toasts and the Output tab warn about wiring mistakes, e.g. an LED without a resistor.</li></ul></section>

<section id="g-iot"><h2>7 · Wi-Fi &amp; IoT (ESP32 / ESP8266)</h2>
<ul><li>Choose an ESP32 or ESP8266 board, then use <code>WiFi.begin("WireLab-WiFi", "wirelab123")</code>. Other networks are listed in the <b>Network</b> tab (right side).</li>
<li>In the Network tab you can switch an access point off, cut the internet, take the broker down, or add latency and packet loss – to see how your code copes.</li>
<li>Supported: <b>PubSubClient (MQTT)</b>, <b>Adafruit IO</b> (<code>Adafruit_MQTT</code>), <b>Blynk</b>, and <b>HTTPClient</b>.</li>
<li>The <b>Network log</b> in the bottom dock shows every message sent and received.</li></ul></section>

<section id="g-dash"><h2>8 · Dashboard Designer</h2>
<p>Open the <em>Dashboard Designer</em> tab at the top. It is a control panel for your device.</p>
<ol><li><b>Drag a widget</b> (gauge, number, bar, chart, switch, button, slider, LED, log) onto the canvas. Move it by dragging; resize with the corner handle.</li>
<li>Select it and choose a <b>Data source</b> on the right: <b>MQTT</b> topic, <b>Adafruit IO</b> feed, <b>Blynk</b> virtual pin, or a <b>Board pin</b> of your circuit (read-only).</li>
<li>Copy the <b>Device code</b> shown for that widget into your sketch – or press <b>Generate full sketch</b> for a complete program.</li>
<li>Press <b>▶ Run simulation</b> and switch to <b>Live</b> mode: gauges move, and switches/sliders send commands to your device.</li>
<li>Set the credentials (Adafruit IO username &amp; key, MQTT user, Blynk token) in <b>Connections &amp; accounts</b>. The simulated cloud rejects wrong ones, like the real services.</li></ol></section>

<section id="g-recipes"><h2>Sensor recipes – wiring &amp; code</h2><p>Each recipe shows how to wire a sensor (Uno pins) and a sketch that works. <b>Use as sketch</b> puts the code in the editor of your current project.</p>
${RECIPES.map((r) => `<article class="rec"><div class="rhead"><div class="gpi">${partThumb(r.part)}</div><h3>${esc(r.title)}</h3></div>
<div class="rwire"><b>Wiring</b><ul>${r.wire.map((w) => `<li>${esc(w)}</li>`).join('')}</ul><p class="rnote">${esc(r.note)}</p></div>
<div class="rcode"><pre>${esc(r.code)}</pre><div class="racts"><button data-use="${r.id}" class="primary">Use as sketch</button><button data-copy="${r.id}">Copy code</button></div></div></article>`).join('')}</section>

<section id="g-parts"><h2>All components</h2><p>Pin names to look for when wiring:</p>${catHtml}</section>

<section id="g-mistakes"><h2>Common mistakes</h2>
<table class="gtab"><tr><th>Symptom</th><th>Likely cause</th></tr>
<tr><td>Nothing happens, sensors read 0</td><td>No <b>GND</b> wire back to the board, or VCC not connected.</td></tr>
<tr><td>LED burns out / "burnt" warning</td><td>No series resistor (use 220 Ω – 1 kΩ).</td></tr>
<tr><td>Button reads randomly</td><td>Floating input – use <code>INPUT_PULLUP</code> and wire the button to GND.</td></tr>
<tr><td>DHT prints <code>nan</code></td><td>DHT11 vs DHT22 mismatch, or DATA wired to the wrong pin.</td></tr>
<tr><td>DS18B20 reads −127</td><td>Missing 4.7 kΩ pull-up between DQ and VDD.</td></tr>
<tr><td>LCD / OLED stays blank</td><td>Wrong I2C address, or SDA/SCL on the wrong pins (Uno: A4/A5).</td></tr>
<tr><td>Garbage in the serial monitor</td><td>Baud rate differs from <code>Serial.begin()</code>.</td></tr>
<tr><td>ESP32 <code>analogRead</code> returns 0</td><td>ADC2 pins can't be used while Wi-Fi is on – use ADC1 (GPIO 32–39).</td></tr>
<tr><td>Motor doesn't turn</td><td>Driver not powered / GND not shared between motor supply and board.</td></tr>
<tr><td>MQTT won't connect</td><td>Wi-Fi not connected yet, wrong broker name, or the broker is switched off in the Network tab.</td></tr></table></section>

<section id="g-keys"><h2>Keyboard shortcuts</h2>
<table class="gtab"><tr><td><kbd>Ctrl</kbd>+<kbd>Enter</kbd></td><td>Upload &amp; run</td></tr><tr><td><kbd>F10</kbd> / <kbd>F8</kbd></td><td>Step / continue (when paused)</td></tr><tr><td><kbd>R</kbd></td><td>Rotate selected part</td></tr><tr><td><kbd>Del</kbd></td><td>Delete selected part, wire or widget</td></tr><tr><td><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd></td><td>Undo / redo</td></tr><tr><td><kbd>Space</kbd>+drag</td><td>Pan the workspace</td></tr><tr><td><kbd>Esc</kbd></td><td>Cancel the wire you are drawing</td></tr></table></section>
</div></div>`;
    box.querySelectorAll('[data-use]').forEach((b) => (b.onclick = () => {
      const r = RECIPES.find((x) => x.id === b.dataset.use), ed = WL.ui && WL.ui.editor;
      if (!WL.shell.id) { WL.ui.toast('Open or create a project first, then use the recipe.'); WL.shell.setView('projects'); return; }
      if (ed.getValue().trim() && !confirm('Replace the sketch in your current project with this recipe?')) return;
      ed.setValue(r.code); WL.ui.toast('Sketch loaded. Now add the parts and wires listed in the recipe, then press Upload & run.', 6500); WL.shell.setView('circuit');
    }));
    box.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => { const r = RECIPES.find((x) => x.id === b.dataset.copy); (navigator.clipboard ? navigator.clipboard.writeText(r.code) : Promise.reject()).then(() => WL.ui.toast('Code copied.'), () => WL.ui.toast('Select the code and press Ctrl+C.')); }));
    box.querySelectorAll('.gtoc a').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const t = box.querySelector(a.getAttribute('href')); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }
  WL.guide = { render };
})();
