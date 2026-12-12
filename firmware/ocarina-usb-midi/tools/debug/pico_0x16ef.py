from machine import Pin
import time

led = Pin("LED", Pin.OUT, value=1)   # LED ON while pulsing 0x16EF
dp = Pin(2, Pin.OUT, value=0)        # GP2 (Pin 4) -> Ocarina D+
dm = Pin(3, Pin.OUT, value=0)        # GP3 (Pin 5) -> Ocarina D-

KEY = 0x16EF  # 0001 0110 1110 1111

def send_key():
    for bit in range(15, -1, -1):
        dp.value((KEY >> bit) & 1)
        time.sleep_us(15)
        dm.value(1)                  # Rising edge: chip samples D+
        time.sleep_us(20)
        dm.value(0)
        time.sleep_us(15)

t0 = time.ticks_ms()
while time.ticks_diff(time.ticks_ms(), t0) < 2000:
    send_key()

dp.init(Pin.IN)
dm.init(Pin.IN)
led.value(0)
print("Done! Move D+ and D- to host USB now (keep 5V and GND connected).")

while True:
    time.sleep(1)
