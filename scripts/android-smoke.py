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


proxy = subprocess.Popen(["node", "scripts/smoke-proxy.mjs", str(MARKER)])
try:
    for _ in range(20):
        try:
            urllib.request.urlopen("http://127.0.0.1:8787/health", timeout=1).close()
            break
        except OSError:
            time.sleep(0.5)
    adb("shell", "settings", "put", "global", "hide_error_dialogs", "1")
    adb("shell", "input", "keyevent", "82")
    adb("logcat", "-c")
    adb("reverse", "tcp:8787", "tcp:8787")
    adb("install", "fakewallet-v1-release.apk")
    adb("install", "PocketScope.apk")
    adb("shell", "pm", "grant", PKG, "android.permission.POST_NOTIFICATIONS")
    startup = adb("shell", "am", "start", "-W", "-n", PKG + "/.MainActivity").decode()
    (EVIDENCE / "startup.txt").write_text(startup)
    assert "Status: ok" in startup, startup
    locate(("Data by CoinGecko",))
    locate(("Bitcoin",))
    screenshot("01-markets")
    tap("Movers")
    tap("Losers")
    locate(("Ethereum",))
    tap("Wallet")
    tap("Connect wallet")
    tap("btn_authorize", "AUTHORIZE", "Authorize")
    locate(("Wallet connected",))
    screenshot("02-wallet-connected")

    tap("Sign message")
    tap("btn_authorize", "AUTHORIZE", "Authorize")
    locate(("Signature verified",))
    screenshot("03-signature-verified")
    print("Real Fake Wallet authorization and Ed25519 message verification passed", flush=True)

    tap("Markets")
    tap("Bitcoin")
    locate(("24-hour price history",))
    screenshot("04-detail")
    tap("Add to watchlist", scroll=True)
    locate(("Remove from watchlist",))
    tap("Watchlist")
    locate(("Bitcoin",))
    tap("Bitcoin")
    locate(("24-hour price history",))
    tap("Target price in USD", scroll=True)
    adb("shell", "input", "text", "110")
    adb("shell", "input", "keyevent", "4")
    tap("Save alert", scroll=True)
    locate(("Alert saved. Manage it in Alerts.",), scroll=True)
    tap("Alerts")
    locate(("WATCHING",))
    jobs = adb("shell", "dumpsys", "jobscheduler", PKG).decode()
    (EVIDENCE / "jobs-after-save.txt").write_text(jobs)
    assert any(PKG in line and "SystemJobService" in line for line in jobs.splitlines()), "WorkManager job is missing"
    MARKER.write_text("120")
    tap("Check prices now")
    locate(("TRIGGERED",))
    screenshot("05-triggered")
    adb("shell", "cmd", "statusbar", "expand-notifications")
    locate(("BTC reached $110.00",))
    screenshot("06-notification")
    print("Watchlist, price crossing, and Android notification passed", flush=True)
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
    proxy.terminate()
    proxy.wait(timeout=10)
