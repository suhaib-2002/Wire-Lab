/* WireLab – more examples: breadboard, OLED, motors, L298N, stepper, transistor, NeoPixel */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const E = WL.EXAMPLES;
  const part = (type, id, x, y, props, rot, at) => ({ type, id, x, y, props: props || {}, rot: rot || 0, at });

  // place a part so that one of its pins sits exactly in a breadboard hole
  WL.resolveExample = function (ex) {
    const out = JSON.parse(JSON.stringify(ex));
    for (const p of out.parts) {
      if (!p.at) continue;
      const bb = out.parts.find((q) => q.id === p.at[0]), def = WL.PARTS[p.type];
      const hole = WL.PARTS.breadboard.pins.find((h) => h.n === p.at[1]), pin = def.pins.find((q) => q.n === p.at[2]);
      const hx = bb.x + hole.x, hy = bb.y + hole.y;
      if ((p.rot || 0) === 180) { p.x = hx - (def.w - pin.x); p.y = hy - (def.h - pin.y); } else { p.x = hx - pin.x; p.y = hy - pin.y; }
    }
    return out;
  };

  E.push({
    id: 'uno-breadboard', title: 'Breadboard: LED + resistor + button', board: 'uno', level: 'Beginner',
    desc: 'Parts snap into the breadboard holes – each column (a-e, f-j) and each rail is connected inside. Drag the breadboard and the parts move with it. Hold the button down to light the LED.',
    parts: [part('breadboard', 'bb1', 60, -290),
      part('resistor', 'r1', 0, 0, { ohms: 220 }, 0, ['bb1', '5h', '1']),
      part('led', 'l1', 0, 0, { color: 'red' }, 0, ['bb1', '12j', 'A']),
      part('button', 'b1', 0, 0, {}, 0, ['bb1', '20e', '1a'])],
    wires: [['board.D13', 'bb1.5f'], ['board.GND1', 'bb1.B-1'], ['bb1.13f', 'bb1.B-3'], ['board.D2', 'bb1.24h'], ['bb1.20i', 'bb1.B-5']],
    code: `// D13 -> 220 ohm -> LED -> GND rail        D2 <- button -> GND rail
const int ledPin = 13;
const int buttonPin = 2;

void setup() {
  pinMode(ledPin, OUTPUT);
  pinMode(buttonPin, INPUT_PULLUP);
  Serial.begin(9600);
}

void loop() {
  bool pressed = (digitalRead(buttonPin) == LOW);
  digitalWrite(ledPin, pressed);
  if (pressed) Serial.println("pressed!");
  delay(50);
}
`,
  });

  E.push({
    id: 'uno-oled', title: 'OLED display + potentiometer gauge', board: 'uno', level: 'Intermediate',
    desc: 'SSD1306 128×64 OLED on I2C (SDA = A4, SCL = A5) shows the knob position as text and a bar graph. Check the I2C address if it stays blank!',
    parts: [part('oled', 'oled1', 300, 330, {}, 0), part('pot', 'p1', 120, 320, { pos: 60 }, 180)],
    wires: [['oled1.SDA', 'board.A4'], ['oled1.SCL', 'board.A5'], ['oled1.VCC', 'board.5V'], ['oled1.GND', 'board.GND3'], ['p1.B', 'board.5V'], ['p1.A', 'board.GND2'], ['p1.W', 'board.A0']],
    code: `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

void setup() {
  Serial.begin(9600);
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("SSD1306 allocation failed"));
    for (;;);                      // stop here
  }
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  int raw = analogRead(A0);
  int percent = map(raw, 0, 1023, 0, 100);

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("WireLab OLED demo");
  display.setTextSize(2);
  display.setCursor(0, 16);
  display.print(percent);
  display.println(" %");
  display.drawRect(0, 42, 128, 14, SSD1306_WHITE);
  display.fillRect(2, 44, map(percent, 0, 100, 0, 124), 10, SSD1306_WHITE);
  display.display();
  delay(100);
}
`,
  });

  E.push({
    id: 'uno-motor-l298n', title: 'L298N motor driver: speed & direction', board: 'uno', level: 'Intermediate',
    desc: 'A 9 V supply powers the L298N, the Uno controls it. Potentiometer = speed (PWM on ENA), button = reverse. Notice the shared GND wire – without it nothing moves.',
    parts: [part('l298n', 'drv1', 150, -200, {}, 180), part('dcmotor', 'm1', 400, -180), part('battery', 'bat1', 330, -330, { volts: 9 }, 180),
      part('pot', 'p1', 150, 320, { pos: 70 }, 180), part('button', 'b1', 420, 100, {})],
    wires: [['drv1.ENA', 'board.D5'], ['drv1.IN1', 'board.D6'], ['drv1.IN2', 'board.D7'], ['drv1.OUT1', 'm1.B'], ['drv1.OUT2', 'm1.A'],
      ['bat1.+', 'drv1.VS'], ['bat1.-', 'drv1.GND'], ['drv1.GND', 'board.GND1'],
      ['p1.B', 'board.5V'], ['p1.A', 'board.GND2'], ['p1.W', 'board.A0'], ['b1.1a', 'board.D2'], ['b1.2a', 'board.GND1']],
    code: `// L298N channel A: ENA = speed (PWM), IN1/IN2 = direction
const int ENA = 5;
const int IN1 = 6;
const int IN2 = 7;
const int BTN = 2;
const int POT = A0;

bool forward = true;
int lastBtn = HIGH;

void setup() {
  pinMode(ENA, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(BTN, INPUT_PULLUP);
  Serial.begin(9600);
}

void loop() {
  int speed = map(analogRead(POT), 0, 1023, 0, 255);

  int b = digitalRead(BTN);
  if (lastBtn == HIGH && b == LOW) forward = !forward;   // reverse on press
  lastBtn = b;

  digitalWrite(IN1, forward ? HIGH : LOW);
  digitalWrite(IN2, forward ? LOW : HIGH);
  analogWrite(ENA, speed);

  Serial.print(forward ? "FWD " : "REV ");
  Serial.println(speed);
  delay(100);
}
`,
  });

  E.push({
    id: 'uno-transistor-motor', title: 'Transistor + flyback diode drives a motor', board: 'uno', level: 'Intermediate',
    desc: 'Never drive a motor straight from a pin (try it – the pin overcurrent warning fires). An NPN transistor switches the motor from its own 9 V supply; the diode protects against inductive spikes. PWM on D9 ramps the speed.',
    parts: [part('resistor', 'r1', 150, -70, { ohms: 1000 }), part('npn', 'q1', 260, -120), part('dcmotor', 'm1', 400, -180), part('diode', 'd1', 330, -230), part('battery', 'bat1', 470, -330, { volts: 9 })],
    wires: [['board.D9', 'r1.1'], ['r1.2', 'q1.B'], ['q1.E', 'board.GND1'], ['q1.C', 'm1.B'], ['m1.A', 'bat1.+'], ['bat1.-', 'board.GND1'], ['d1.K', 'm1.A'], ['d1.A', 'm1.B']],
    code: `const int motorPin = 9;     // PWM pin -> 1k resistor -> transistor base

void setup() {
  pinMode(motorPin, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  for (int speed = 0; speed <= 255; speed += 15) {
    analogWrite(motorPin, speed);
    Serial.print("speed = ");
    Serial.println(speed);
    delay(300);
  }
  for (int speed = 255; speed >= 0; speed -= 15) {
    analogWrite(motorPin, speed);
    delay(150);
  }
}
`,
  });

  E.push({
    id: 'uno-stepper', title: 'Stepper motor 28BYJ-48 (ULN2003)', board: 'uno', level: 'Intermediate',
    desc: 'The Stepper library wants the pins in the order IN1, IN3, IN2, IN4 – a classic gotcha. Change it to (A0, A1, A2, A3) and watch the motor judder instead of turning.',
    parts: [part('stepper', 'stp1', 100, 310, {}, 180)],
    wires: [['stp1.IN1', 'board.A0'], ['stp1.IN2', 'board.A1'], ['stp1.IN3', 'board.A2'], ['stp1.IN4', 'board.A3'], ['stp1.VCC', 'board.5V'], ['stp1.GND', 'board.GND2']],
    code: `#include <Stepper.h>

const int stepsPerRev = 2048;                       // 28BYJ-48 geared output
Stepper myStepper(stepsPerRev, A0, A2, A1, A3);     // IN1, IN3, IN2, IN4

void setup() {
  Serial.begin(9600);
  myStepper.setSpeed(12);                           // rpm
}

void loop() {
  Serial.println("clockwise: one revolution");
  myStepper.step(stepsPerRev);
  delay(500);
  Serial.println("counter-clockwise: half a revolution");
  myStepper.step(-stepsPerRev / 2);
  delay(500);
}
`,
  });

  E.push({
    id: 'esp32-oled-weather', title: 'ESP32 weather display (OLED + DHT22 + Wi-Fi)', board: 'esp32', level: 'Advanced',
    desc: 'Temperature, humidity, IP address and Wi-Fi signal on an OLED. Switch the access point off in the Network tab and watch the screen react.',
    parts: [part('dht22', 'd1', 60, 300, { temp: 24.2, hum: 47 }, 180), part('oled', 'oled1', 300, 250, {}, 0)],
    wires: [['d1.VCC', 'board.3V3'], ['d1.GND', 'board.GND2'], ['d1.DATA', 'board.D4'], ['oled1.SDA', 'board.D21'], ['oled1.SCL', 'board.D22'], ['oled1.VCC', 'board.3V3'], ['oled1.GND', 'board.GND2']],
    code: `#include <WiFi.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);
DHT dht(4, DHT22);

const char* ssid = "WireLab-WiFi";
const char* password = "wirelab123";

void setup() {
  Serial.begin(115200);
  dht.begin();
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("OLED not found");
    for (;;) delay(1000);
  }
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.println("Connecting Wi-Fi...");
  display.display();
  WiFi.begin(ssid, password);
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  if (WiFi.status() == WL_CONNECTED) {
    display.print("WiFi ");
    display.print(WiFi.RSSI());
    display.println(" dBm");
    display.println(WiFi.localIP());
  } else {
    display.println("WiFi OFFLINE");
    WiFi.reconnect();
  }
  display.setTextSize(2);
  display.setCursor(0, 28);
  display.print(t, 1);
  display.println(" C");
  display.print(h, 0);
  display.println(" %");
  display.display();
  delay(1000);
}
`,
  });

  E.push({
    id: 'uno-joystick-neopixel', title: 'Joystick steers a NeoPixel strip', board: 'uno', level: 'Intermediate',
    desc: 'Move the joystick sliders at the bottom: X picks which pixel lights up, pressing the stick cycles its colour.',
    parts: [part('joystick', 'joy1', 120, 320, {}, 180), part('neopixel', 'np1', 440, 330)],
    wires: [['joy1.GND', 'board.GND2'], ['joy1.VCC', 'board.5V'], ['joy1.VRX', 'board.A0'], ['joy1.SW', 'board.A2'], ['np1.GND', 'board.GND3'], ['np1.VCC', 'board.VIN'], ['np1.DIN', 'board.A3']],
    code: `#include <Adafruit_NeoPixel.h>

#define PIN    A3
#define COUNT  8
Adafruit_NeoPixel strip(COUNT, PIN, NEO_GRB + NEO_KHZ800);

const int SW = A2;
int colorIndex = 0;
int lastSw = HIGH;
uint32_t colors[3];

void setup() {
  Serial.begin(9600);
  pinMode(SW, INPUT_PULLUP);
  strip.begin();
  strip.setBrightness(80);
  colors[0] = strip.Color(255, 0, 0);
  colors[1] = strip.Color(0, 255, 0);
  colors[2] = strip.Color(0, 80, 255);
}

void loop() {
  int x = analogRead(A0);
  int pixel = map(x, 0, 1023, 0, COUNT - 1);

  int s = digitalRead(SW);
  if (lastSw == HIGH && s == LOW) colorIndex = (colorIndex + 1) % 3;
  lastSw = s;

  strip.clear();
  strip.setPixelColor(pixel, colors[colorIndex]);
  strip.show();
  delay(30);
}
`,
  });

  E.push({
    id: 'esp32-adafruit', title: 'ESP32 + Adafruit IO (feeds & LED control)', board: 'esp32', level: 'Intermediate',
    desc: 'Publishes a temperature feed to Adafruit IO and listens to an "led" feed. In the Dashboard Designer add a Gauge on feed "temperature" and a Switch on feed "led" (source: Adafruit IO).',
    parts: [part('dht22', 'd1', 60, 300, { temp: 24.2, hum: 47 }, 180), part('resistor', 'r1', 330, 290, { ohms: 220 }), part('led', 'l1', 420, 290, { color: 'green' })],
    wires: [['d1.VCC', 'board.3V3'], ['d1.GND', 'board.GND2'], ['d1.DATA', 'board.D4'], ['board.D2', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND2']],
    dashboard: [
      { id: 'a1', type: 'gauge', title: 'Temperature', source: 'adafruit', feed: 'temperature', min: 0, max: 50, unit: '°C', x: 24, y: 24, w: 240, h: 190 },
      { id: 'a2', type: 'switch', title: 'LED', source: 'adafruit', feed: 'led', on: 'ON', off: 'OFF', x: 288, y: 24, w: 190, h: 120 },
      { id: 'a3', type: 'chart', title: 'Temperature history', source: 'adafruit', feed: 'temperature', min: 0, max: 50, x: 24, y: 238, w: 454, h: 200 },
    ],
    code: `#include <WiFi.h>
#include "Adafruit_MQTT.h"
#include "Adafruit_MQTT_Client.h"
#include <DHT.h>

#define WLAN_SSID   "WireLab-WiFi"
#define WLAN_PASS   "wirelab123"

#define AIO_SERVER      "io.adafruit.com"
#define AIO_SERVERPORT  1883
#define AIO_USERNAME    "wirelab_user"
#define AIO_KEY         "aio_demoKey123"

WiFiClient client;
Adafruit_MQTT_Client mqtt(&client, AIO_SERVER, AIO_SERVERPORT, AIO_USERNAME, AIO_KEY);

Adafruit_MQTT_Publish  temperature = Adafruit_MQTT_Publish(&mqtt, AIO_USERNAME "/feeds/temperature");
Adafruit_MQTT_Subscribe ledFeed    = Adafruit_MQTT_Subscribe(&mqtt, AIO_USERNAME "/feeds/led");

DHT dht(4, DHT22);
const int LED = 2;

void MQTT_connect() {
  if (mqtt.connected()) return;
  Serial.print("Connecting to Adafruit IO... ");
  int8_t ret;
  while ((ret = mqtt.connect()) != 0) {
    Serial.println(mqtt.connectErrorString(ret));
    Serial.println("Retrying in 3 seconds");
    mqtt.disconnect();
    delay(3000);
  }
  Serial.println("connected!");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  dht.begin();
  WiFi.begin(WLAN_SSID, WLAN_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("WiFi connected");
  mqtt.subscribe(&ledFeed);
}

unsigned long lastSend = 0;

void loop() {
  MQTT_connect();

  Adafruit_MQTT_Subscribe *subscription;
  while ((subscription = mqtt.readSubscription(200))) {
    if (subscription == &ledFeed) {
      Serial.print("led feed: ");
      Serial.println((char *)ledFeed.lastread);
      digitalWrite(LED, strcmp((char *)ledFeed.lastread, "ON") == 0 ? HIGH : LOW);
    }
  }

  if (millis() - lastSend > 3000) {
    lastSend = millis();
    float t = dht.readTemperature();
    Serial.print("Publishing temperature ");
    Serial.println(t);
    temperature.publish(t);
  }
}
`,
  });
})();
