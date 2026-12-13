/* WireLab – ready-made circuits + sketches */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const E = [];
  const part = (type, id, x, y, props, rot) => ({ type, id, x, y, props: props || {}, rot: rot || 0 });

  E.push({
    id: 'uno-blink', title: 'Blink an LED', board: 'uno', level: 'Beginner',
    desc: 'The classic first sketch. D13 drives an LED through a 220 Ω resistor; the on-board "L" LED blinks too.',
    parts: [part('resistor', 'r1', 200, -20), part('led', 'l1', 330, -70)],
    wires: [['board.D13', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND1']],
    code: `// Blink – D13 -> 220 ohm -> LED -> GND
const int ledPin = 13;

void setup() {
  pinMode(ledPin, OUTPUT);
  Serial.begin(9600);
  Serial.println("Blink started!");
}

void loop() {
  digitalWrite(ledPin, HIGH);
  Serial.println("LED on");
  delay(500);
  digitalWrite(ledPin, LOW);
  Serial.println("LED off");
  delay(500);
}
`,
  });

  E.push({
    id: 'uno-button', title: 'Button controls an LED', board: 'uno', level: 'Beginner',
    desc: 'INPUT_PULLUP button on D2 toggles an LED on D8. Click the button cap in the workspace while the simulation runs.',
    parts: [part('button', 'b1', 360, -100), part('resistor', 'r1', 200, -20), part('led', 'l1', 330, -70)],
    wires: [['b1.1a', 'board.D2'], ['b1.2a', 'board.GND1'], ['board.D8', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND1']],
    code: `const int buttonPin = 2;
const int ledPin = 8;
bool ledState = false;
int lastButton = HIGH;

void setup() {
  pinMode(buttonPin, INPUT_PULLUP);   // pressed = LOW
  pinMode(ledPin, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int now = digitalRead(buttonPin);
  if (lastButton == HIGH && now == LOW) {   // falling edge
    ledState = !ledState;
    digitalWrite(ledPin, ledState);
    Serial.print("Button pressed, LED is ");
    Serial.println(ledState ? "ON" : "OFF");
  }
  lastButton = now;
  delay(20);   // simple debounce
}
`,
  });

  E.push({
    id: 'uno-pot', title: 'Potentiometer fades an LED (PWM)', board: 'uno', level: 'Beginner',
    desc: 'analogRead() on A0 controls analogWrite() brightness on a PWM pin. Turn the knob (drag it or use the slider). Watch the Serial Plotter!',
    parts: [part('pot', 'p1', 150, 300, { pos: 40 }, 180), part('resistor', 'r1', 140, -20), part('led', 'l1', 270, -70, { color: 'green' })],
    wires: [['p1.B', 'board.5V'], ['p1.A', 'board.GND2'], ['p1.W', 'board.A0'], ['board.D9', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND1']],
    code: `const int potPin = A0;
const int ledPin = 9;      // PWM pin (~)

void setup() {
  pinMode(ledPin, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(potPin);              // 0..1023
  int brightness = map(raw, 0, 1023, 0, 255);
  analogWrite(ledPin, brightness);
  float volts = raw * (5.0 / 1023.0);
  Serial.println(volts);                      // try the Serial Plotter tab
  delay(50);
}
`,
  });

  E.push({
    id: 'uno-ultrasonic', title: 'Ultrasonic parking sensor', board: 'uno', level: 'Intermediate',
    desc: 'HC-SR04 measures distance; the buzzer beeps faster as an object gets closer. Move the distance slider.',
    parts: [part('hcsr04', 'u1', 150, 310, { dist: 80 }, 180), part('buzzer', 'z1', 330, 310, { kind: 'passive' }, 180)],
    wires: [['u1.VCC', 'board.5V'], ['u1.GND', 'board.GND2'], ['u1.TRIG', 'board.A0'], ['u1.ECHO', 'board.A1'], ['z1.+', 'board.A2'], ['z1.-', 'board.GND3']],
    code: `// Analog pins work as digital pins too: A0 = trig, A1 = echo, A2 = buzzer
const int trigPin = A0;
const int echoPin = A1;
const int buzzPin = A2;

long measureCm() {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);
  long duration = pulseIn(echoPin, HIGH, 30000);
  return duration / 58;                       // microseconds -> cm
}

void setup() {
  pinMode(trigPin, OUTPUT);
  pinMode(echoPin, INPUT);
  pinMode(buzzPin, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  long cm = measureCm();
  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  if (cm > 0 && cm < 100) {
    tone(buzzPin, 1800, 60);
    delay(cm * 4);                            // closer = faster beeps
  } else {
    noTone(buzzPin);
    delay(300);
  }
}
`,
  });

  E.push({
    id: 'uno-dht-lcd', title: 'Weather station (DHT22 + LCD)', board: 'uno', level: 'Intermediate',
    desc: 'DHT22 on pin 8-like data line shows temperature and humidity on an I2C 16x2 LCD (SDA = A4, SCL = A5). Change the sliders.',
    parts: [part('dht22', 'd1', 60, 320, { temp: 24.5, hum: 48 }, 180), part('lcd', 'lcd1', 200, 330, {}, 180)],
    wires: [['d1.VCC', 'board.5V'], ['d1.GND', 'board.GND2'], ['d1.DATA', 'board.A0'], ['lcd1.GND', 'board.GND3'], ['lcd1.VCC', 'board.VIN'], ['lcd1.SDA', 'board.A4'], ['lcd1.SCL', 'board.A5']],
    code: `#include <DHT.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

#define DHTPIN A0
#define DHTTYPE DHT22

DHT dht(DHTPIN, DHTTYPE);
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  Serial.begin(9600);
  dht.begin();
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Weather station");
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Failed to read from DHT sensor! Check wiring.");
    lcd.setCursor(0, 1);
    lcd.print("sensor error    ");
  } else {
    Serial.print("T=");  Serial.print(t);
    Serial.print(" C  H="); Serial.print(h); Serial.println(" %");
    lcd.setCursor(0, 1);
    lcd.print(String(t, 1) + "C  " + String(h, 0) + "%    ");
  }
  delay(2000);
}
`,
  });

  E.push({
    id: 'mega-servo', title: 'Arduino Mega: servo + knob', board: 'mega', level: 'Intermediate',
    desc: 'The pot on A0 positions a servo on D9. Mega 2560 has 54 digital pins, 16 analog pins and 4 hardware serial ports.',
    parts: [part('servo', 's1', 220, -70), part('pot', 'p1', 230, 310, { pos: 25 }, 180)],
    wires: [['s1.SIG', 'board.D9'], ['s1.V+', 'board.5V'], ['s1.GND', 'board.GND1'], ['p1.B', 'board.5V'], ['p1.A', 'board.GND2'], ['p1.W', 'board.A0']],
    code: `#include <Servo.h>

Servo arm;
const int potPin = A0;

void setup() {
  Serial.begin(115200);
  arm.attach(9);
}

void loop() {
  int raw = analogRead(potPin);
  int angle = map(raw, 0, 1023, 0, 180);
  arm.write(angle);
  Serial.print("angle = ");
  Serial.println(angle);
  delay(20);
}
`,
  });

  E.push({
    id: 'esp32-wifi', title: 'ESP32: Wi-Fi scan + connect + HTTP', board: 'esp32', level: 'Intermediate',
    desc: 'No wiring needed. Try breaking things in the Network tab: change the password, switch the access point off, cut the internet - your sketch has to cope, just like on real hardware.',
    parts: [],
    wires: [],
    code: `#include <WiFi.h>
#include <HTTPClient.h>

const char* ssid     = "WireLab-WiFi";
const char* password = "wirelab123";

void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("Scanning...");
  int n = WiFi.scanNetworks();
  for (int i = 0; i < n; i++) {
    Serial.print(i + 1); Serial.print(": ");
    Serial.print(WiFi.SSID(i));
    Serial.print("  (");  Serial.print(WiFi.RSSI(i)); Serial.println(" dBm)");
  }

  Serial.print("Connecting to "); Serial.println(ssid);
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);

  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 20) {
    delay(500);
    Serial.print(".");
    tries++;
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("WiFi connected!");
    Serial.print("IP address: "); Serial.println(WiFi.localIP());
    Serial.print("Signal: ");     Serial.print(WiFi.RSSI()); Serial.println(" dBm");
  } else {
    Serial.print("Failed, status code = "); Serial.println(WiFi.status());
    Serial.println("(1 = SSID not found, 4 = wrong password / weak signal)");
  }
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin("http://worldtimeapi.org/api/timezone/Etc/UTC");
    int code = http.GET();
    Serial.print("HTTP GET -> "); Serial.println(code);
    if (code > 0) Serial.println(http.getString());
    http.end();
  } else {
    Serial.println("offline - retrying Wi-Fi");
    WiFi.reconnect();
  }
  delay(10000);
}
`,
  });

  const mqttDash = [
    { type: 'gauge', title: 'Temperature', source: 'mqtt', topic: 'wirelab/esp32/temperature', min: -10, max: 50, unit: '°C' },
    { type: 'gauge', title: 'Humidity', source: 'mqtt', topic: 'wirelab/esp32/humidity', min: 0, max: 100, unit: '%' },
    { type: 'chart', title: 'Temperature history', source: 'mqtt', topic: 'wirelab/esp32/temperature', min: 0, max: 50, unit: '°C' },
    { type: 'switch', title: 'LED', source: 'mqtt', topic: 'wirelab/esp32/led', on: 'on', off: 'off', retain: true },
    { type: 'led', title: 'Device LED state', source: 'mqtt', topic: 'wirelab/esp32/led/state', on: 'on' },
  ];
  E.push({
    id: 'esp32-mqtt', title: 'ESP32 + MQTT sensor & remote LED', board: 'esp32', level: 'Advanced',
    desc: 'Publishes DHT22 readings to a public broker and listens for on/off commands. Use the Dashboard tab switch to toggle the LED - the whole IoT loop without hardware.',
    parts: [part('dht22', 'd1', 60, 300, { temp: 26.3, hum: 52 }, 180), part('resistor', 'r1', 230, 250), part('led', 'l1', 340, 230, { color: 'blue' }, 180)],
    wires: [['d1.VCC', 'board.3V3'], ['d1.GND', 'board.GND2'], ['d1.DATA', 'board.D4'], ['board.D2', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND2']],
    dashboard: mqttDash,
    code: `#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>

#define DHTPIN  4
#define LEDPIN  2

const char* ssid        = "Wokwi-GUEST";
const char* password    = "";
const char* mqtt_server = "test.mosquitto.org";

WiFiClient espClient;
PubSubClient client(espClient);
DHT dht(DHTPIN, DHT22);

unsigned long lastMsg = 0;
char msg[16];

void setup_wifi() {
  Serial.print("Connecting to "); Serial.println(ssid);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("WiFi connected, IP: "); Serial.println(WiFi.localIP());
}

void callback(char* topic, byte* payload, unsigned int length) {
  String message;
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.print("["); Serial.print(topic); Serial.print("] "); Serial.println(message);

  if (String(topic) == "wirelab/esp32/led") {
    bool on = (message == "on");
    digitalWrite(LEDPIN, on ? HIGH : LOW);
    client.publish("wirelab/esp32/led/state", on ? "on" : "off", true);
  }
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("Connecting to MQTT...");
    if (client.connect("wirelab-esp32-demo")) {
      Serial.println("connected");
      client.subscribe("wirelab/esp32/led");
    } else {
      Serial.print("failed, rc="); Serial.print(client.state());
      Serial.println(" - retry in 3 s");
      delay(3000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(LEDPIN, OUTPUT);
  dht.begin();
  setup_wifi();
  client.setServer(mqtt_server, 1883);
  client.setCallback(callback);
}

void loop() {
  if (!client.connected()) reconnect();
  client.loop();

  unsigned long now = millis();
  if (now - lastMsg > 3000) {
    lastMsg = now;
    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (isnan(t) || isnan(h)) {
      Serial.println("DHT read failed - check wiring");
      return;
    }
    snprintf(msg, sizeof(msg), "%.1f", t);
    client.publish("wirelab/esp32/temperature", msg);
    snprintf(msg, sizeof(msg), "%.0f", h);
    client.publish("wirelab/esp32/humidity", msg);
    Serial.print("Published T="); Serial.print(t); Serial.print(" H="); Serial.println(h);
  }
}
`,
  });

  E.push({
    id: 'esp32-blynk', title: 'ESP32 + Blynk dashboard', board: 'esp32', level: 'Advanced',
    desc: 'Blynk virtual pins: V0 switch controls the LED, V1 shows temperature, V2 shows humidity. Open the Dashboard tab - Blynk widgets talk to your sketch exactly like the phone app.',
    parts: [part('dht22', 'd1', 60, 300, { temp: 22.8, hum: 61 }, 180), part('resistor', 'r1', 230, 250), part('led', 'l1', 340, 230, { color: 'green' }, 180)],
    wires: [['d1.VCC', 'board.3V3'], ['d1.GND', 'board.GND2'], ['d1.DATA', 'board.D4'], ['board.D2', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND2']],
    dashboard: [
      { type: 'switch', title: 'Light (V0)', source: 'blynk', pin: 0, on: '1', off: '0' },
      { type: 'gauge', title: 'Temperature (V1)', source: 'blynk', pin: 1, min: 0, max: 50, unit: '°C' },
      { type: 'gauge', title: 'Humidity (V2)', source: 'blynk', pin: 2, min: 0, max: 100, unit: '%' },
      { type: 'chart', title: 'Temperature chart', source: 'blynk', pin: 1, min: 0, max: 50, unit: '°C' },
    ],
    code: `#define BLYNK_TEMPLATE_ID   "TMPL_wirelab"
#define BLYNK_TEMPLATE_NAME "WireLab Demo"
#define BLYNK_AUTH_TOKEN    "wirelab-demo-token-123"

#include <WiFi.h>
#include <BlynkSimpleEsp32.h>
#include <DHT.h>

char ssid[] = "Wokwi-GUEST";
char pass[] = "";

DHT dht(4, DHT22);
BlynkTimer timer;

// Switch widget on V0
BLYNK_WRITE(V0) {
  int value = param.asInt();
  digitalWrite(2, value);
  Serial.print("V0 = "); Serial.println(value);
}

// Runs every time the device (re)connects to Blynk
BLYNK_CONNECTED() {
  Blynk.syncVirtual(V0);
}

void sendSensor() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Failed to read from DHT sensor!");
    return;
  }
  Blynk.virtualWrite(V1, t);
  Blynk.virtualWrite(V2, h);
}

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  dht.begin();
  Blynk.begin(BLYNK_AUTH_TOKEN, ssid, pass);
  timer.setInterval(2000L, sendSensor);
}

void loop() {
  Blynk.run();
  timer.run();
}
`,
  });

  E.push({
    id: 'esp8266-pump', title: 'ESP8266: soil moisture + relay pump (MQTT)', board: 'esp8266', level: 'Advanced',
    desc: 'NodeMCU reads a soil sensor on A0, publishes the moisture over MQTT, and switches a relay (a 9 V lamp stands in for the pump) automatically or from the dashboard.',
    parts: [part('soil', 'sm1', 370, -150, { moist: 30 }, 180), part('relay', 'k1', 330, 240, { trigger: 'High' }), part('battery', 'b1', 520, 120, { volts: 9 }), part('resistor', 'r1', 480, 290), part('led', 'l1', 600, 230, { color: 'yellow' }, 180)],
    wires: [['sm1.VCC', 'board.3V3a'], ['sm1.GND', 'board.GND1'], ['sm1.AO', 'board.A0'], ['k1.VCC', 'board.3V3c'], ['k1.GND', 'board.GND4'], ['k1.IN', 'board.D1'], ['b1.+', 'k1.COM'], ['k1.NO', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'b1.-']],
    dashboard: [
      { type: 'gauge', title: 'Soil moisture', source: 'mqtt', topic: 'wirelab/garden/moisture', min: 0, max: 100, unit: '%' },
      { type: 'chart', title: 'Moisture history', source: 'mqtt', topic: 'wirelab/garden/moisture', min: 0, max: 100, unit: '%' },
      { type: 'switch', title: 'Manual pump', source: 'mqtt', topic: 'wirelab/garden/pump/set', on: 'on', off: 'off' },
      { type: 'led', title: 'Pump running', source: 'mqtt', topic: 'wirelab/garden/pump', on: 'on' },
    ],
    code: `#include <ESP8266WiFi.h>
#include <PubSubClient.h>

const char* ssid        = "Wokwi-GUEST";
const char* password    = "";
const char* mqtt_server = "broker.hivemq.com";

#define RELAY_PIN D1
#define DRY_LIMIT 35        // % - start pumping below this

WiFiClient espClient;
PubSubClient client(espClient);

bool manual = false;
bool pumpOn = false;
unsigned long lastRead = 0;

void setPump(bool on) {
  if (on == pumpOn) return;
  pumpOn = on;
  digitalWrite(RELAY_PIN, on ? HIGH : LOW);
  client.publish("wirelab/garden/pump", on ? "on" : "off", true);
  Serial.println(on ? "Pump ON" : "Pump OFF");
}

void callback(char* topic, byte* payload, unsigned int length) {
  String m = "";
  for (unsigned int i = 0; i < length; i++) m += (char)payload[i];
  manual = (m == "on");
  setPump(manual);
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("MQTT...");
    if (client.connect("wirelab-garden-8266")) {
      Serial.println("ok");
      client.subscribe("wirelab/garden/pump/set");
    } else {
      Serial.print("rc="); Serial.println(client.state());
      delay(2000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) { delay(400); Serial.print("."); }
  Serial.print("\\nIP: "); Serial.println(WiFi.localIP());
  client.setServer(mqtt_server, 1883);
  client.setCallback(callback);
}

void loop() {
  if (!client.connected()) reconnect();
  client.loop();

  if (millis() - lastRead > 2000) {
    lastRead = millis();
    int raw = analogRead(A0);                 // 0..1023, dry = high voltage
    int moisture = map(raw, 1023, 0, 0, 100); // -> % wet
    moisture = constrain(moisture, 0, 100);
    Serial.print("moisture = "); Serial.print(moisture); Serial.println(" %");
    client.publish("wirelab/garden/moisture", String(moisture).c_str());
    if (!manual) setPump(moisture < DRY_LIMIT);
  }
}
`,
  });

  WL.EXAMPLES = E;
})();
