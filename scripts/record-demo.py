from pathlib import Path
import re
import subprocess
import time
import urllib.request
import xml.etree.ElementTree as ET

PKG = "com.aiyingliulang.pocketscope"
EVIDENCE = Path("android-smoke-evidence")
EVIDENCE.mkdir(exist_ok=True)
MARKER = EVIDENCE / "fixture-price"
MARKER.write_text("100")


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=30)


def tree():
    adb("shell", "uiautomator", "dump", "/sdcard/pocketscope-window.xml")
    return ET.fromstring(adb("shell", "cat", "/sdcard/pocketscope-window.xml"))


def bounds(attrs):
    x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", attrs["bounds"]))
    if x1 < x2 and y1 < y2:
        return x1, y1, x2, y2


def scroll_detail(nodes):
    for attrs in nodes:
        if attrs.get("package") == PKG and attrs.get("scrollable") == "true":
            viewport = bounds(attrs)
            if viewport:
                x1, y1, x2, y2 = viewport
                x, height = (x1 + x2) // 2, y2 - y1
                adb("shell", "input", "swipe", str(x), str(y1 + height * 4 // 5),
                    str(x), str(y1 + height // 5), "350")
                return True
    return False


def locate(names, duration=70, *, scroll=False):
    cutoff = time.monotonic() + duration
    remaining_swipes = 4 if scroll else 0
    while time.monotonic() < cutoff:
        try:
            nodes = [node.attrib for node in tree().iter("node")]
            for attrs in nodes:
                possibilities = (attrs.get("text"), attrs.get("content-desc"), attrs.get("resource-id", "").split(":id/")[-1])
                if any(value and any(value == name or value.startswith(name + ",") for name in names) for value in possibilities):
                    rectangle = bounds(attrs)
                    if rectangle:
                        return rectangle
            if remaining_swipes and scroll_detail(nodes):
                remaining_swipes -= 1
        except (ET.ParseError, subprocess.SubprocessError):
            pass
        time.sleep(0.5)
    raise AssertionError("Could not find " + repr(names))


def tap(*names, scroll=False):
    x1, y1, x2, y2 = locate(names, scroll=scroll)
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def screenshot(name):
    (EVIDENCE / (name + ".png")).write_bytes(adb("exec-out", "screencap", "-p"))


recording = None
try:
    adb("shell", "settings", "put", "global", "hide_error_dialogs", "1")
    adb("shell", "input", "keyevent", "82")
    adb("logcat", "-c")

    adb("install", "fakewallet-v1-release.apk")
    adb("install", "PocketScope.apk")
    adb("shell", "pm", "grant", PKG, "android.permission.POST_NOTIFICATIONS")
    adb("shell","settings","put","system","show_touches","1")
    recording = subprocess.Popen(["adb","shell","screenrecord","--size","720x1280","--bit-rate","4000000","/sdcard/demo.mp4"])
    time.sleep(1)
    startup = adb("shell", "am", "start", "-W", "-n", PKG + "/.MainActivity").decode()
    (EVIDENCE / "startup.txt").write_text(startup)
    assert "Status: ok" in startup, startup
    locate(("Data by CoinGecko",))
    locate(("Bitcoin",))
    screenshot("01-markets")
    tap("Movers")
    time.sleep(1)
    screenshot("gainers")
    tap("Losers")
    time.sleep(1)
    screenshot("losers")
    tap("Wallet")
    tap("Connect wallet")
    time.sleep(2)
    screenshot("authorize")
    tap("btn_authorize", "AUTHORIZE", "Authorize")
    locate(("Wallet connected",))
    screenshot("02-wallet-connected")

    tap("Sign message")
    time.sleep(2)
    screenshot("sign")
    tap("btn_authorize", "AUTHORIZE", "Authorize")
    locate(("Signature verified",))
    screenshot("03-signature-verified")
    print("Real Fake Wallet authorization and Ed25519 message verification passed", flush=True)

    tap("Markets")
    tap("Bitcoin")
    locate(("24-hour price history",))
    time.sleep(3)
    screenshot("04-detail")
    tap("Add to watchlist", scroll=True)
    locate(("Remove from watchlist",))
    tap("Watchlist")
    time.sleep(2)
    screenshot("saved")
    locate(("Bitcoin",))
    tap("Bitcoin")
    locate(("24-hour price history",))
    tap("Target price in USD", scroll=True)
    adb("shell", "input", "text", "60000")
    adb("shell", "input", "keyevent", "4")
    tap("Save alert", scroll=True)
    locate(("Alert saved. Manage it in Alerts.",), scroll=True)
    tap("Alerts")
    locate(("WATCHING",))
    jobs = adb("shell", "dumpsys", "jobscheduler", PKG).decode()
    (EVIDENCE / "jobs-after-save.txt").write_text(jobs)
    assert any(PKG in line and "SystemJobService" in line for line in jobs.splitlines()), "WorkManager job is missing"
    time.sleep(2)
    screenshot("watching")
    tap("Check prices now")
    time.sleep(3)
except BaseException:
    screenshot("failure")
    try:
        (EVIDENCE / "last-window.xml").write_bytes(ET.tostring(tree()))
    except (ET.ParseError, subprocess.SubprocessError):
        pass
    raise
finally:
    (EVIDENCE / "logcat.txt").write_bytes(adb(
        "logcat", "-d", "-b", "crash", "-b", "main", "-b", "system",
        "ReactNativeJS:V", "AndroidRuntime:V", "ActivityTaskManager:I", "PocketScope:V", "*:S",
    ))
    if recording:
        subprocess.run(["adb","shell","pkill","-2","screenrecord"])
        recording.wait(timeout=15)
        adb("pull","/sdcard/demo.mp4",str(EVIDENCE / "demo.mp4"))
