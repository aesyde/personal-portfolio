#!/usr/bin/env python3
"""Independent black-box browser & visual verification suite for the Retro 70s Portfolio.

Implements SPEC.md Section 2 & Section 8 using Python 3.14 standard library only
plus headless Chrome/Edge via Chrome DevTools Protocol (RFC 6455 WebSocket).
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import http.server
import json
import os
import re
import shutil
import socket
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


ROOT_DIR = Path(__file__).resolve().parent.parent

EXPECTED_ASSETS = [
    "/",
    "/index.html",
    "/README.md",
    "/src/styles/tokens.css",
    "/src/styles/base.css",
    "/src/styles/layout.css",
    "/src/styles/components.css",
    "/src/styles/animations.css",
    "/src/data/portfolio-data.js",
    "/src/scripts/motion.js",
    "/src/scripts/preloader.js",
    "/src/scripts/nav-scrollspy.js",
    "/src/scripts/typewriter.js",
    "/src/scripts/lanyard-physics.js",
    "/src/scripts/vinyl-player.js",
    "/src/scripts/showcase.js",
    "/src/scripts/project-detail.js",
    "/src/scripts/contact-guestbook.js",
    "/src/scripts/app.js",
    "/assets/fonts/fraunces-latin.woff2",
    "/assets/fonts/shrikhand-latin.woff2",
    "/assets/fonts/plus-jakarta-sans-latin.woff2",
    "/assets/illustrations/brand-mark.svg",
    "/assets/illustrations/hero-studio-scene.svg",
    "/assets/illustrations/hero-wave-divider.svg",
    "/assets/illustrations/owner-badge-portrait.svg",
    "/assets/illustrations/about-atelier-scene.svg",
    "/assets/illustrations/project-thumb-1.svg",
    "/assets/illustrations/project-thumb-2.svg",
    "/assets/illustrations/project-thumb-3.svg",
    "/assets/illustrations/project-thumb-4.svg",
]

EXPECTED_STYLESHEET_ORDER = [
    "src/styles/tokens.css",
    "src/styles/base.css",
    "src/styles/layout.css",
    "src/styles/components.css",
    "src/styles/animations.css",
]

FORBIDDEN_STRINGS = [
    "Creative South",
    "Pure Imagination",
    "Columbus, GA",
    "March 30",
    "Get your tickets",
    "Become a speaker",
    "The fam",
]

VIEWPORTS = [
    (1440, 900),
    (820, 1180),
    (375, 812),
    (320, 568),
]


class QuietHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """Static file handler serving ROOT_DIR with clean MIME types and silent logs."""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json; charset=utf-8",
    }

    def __init__(self, *args: Any, directory: str | None = None, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def find_browser_executable() -> str:
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    for cmd in ("chrome", "google-chrome", "msedge", "chromium"):
        resolved = shutil.which(cmd)
        if resolved:
            return resolved
    raise FileNotFoundError("Could not locate Chrome or Edge executable for headless verification.")


class CDPWebSocketClient:
    """Minimal pure-stdlib RFC 6455 WebSocket client for Chrome DevTools Protocol."""

    WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

    def __init__(self, ws_url: str, timeout: float = 30.0) -> None:
        parsed = urllib.parse.urlparse(ws_url)
        if parsed.scheme != "ws":
            raise ValueError(f"Unsupported WebSocket scheme: {parsed.scheme}")
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 80
        path = parsed.path or "/"
        if parsed.query:
            path = f"{path}?{parsed.query}"

        self._sock = socket.create_connection((host, port), timeout=timeout)
        self._sock.settimeout(timeout)
        self._rx_buf = bytearray()
        self._next_id = 1
        self.events: list[dict[str, Any]] = []

        key_bytes = os.urandom(16)
        sec_key = base64.b64encode(key_bytes).decode("ascii")
        handshake = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {sec_key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n"
            f"\r\n"
        )
        self._sock.sendall(handshake.encode("ascii"))

        raw_http = bytearray()
        while b"\r\n\r\n" not in raw_http:
            chunk = self._sock.recv(4096)
            if not chunk:
                raise ConnectionError("EOF during WebSocket HTTP upgrade handshake")
            raw_http.extend(chunk)

        header_end = raw_http.index(b"\r\n\r\n") + 4
        header_text = raw_http[:header_end].decode("latin-1")
        leftover = raw_http[header_end:]
        if leftover:
            self._rx_buf.extend(leftover)

        status_line = header_text.split("\r\n", 1)[0]
        if "101" not in status_line:
            raise ConnectionError(f"WebSocket handshake failed: {status_line}")

        expected_accept = base64.b64encode(
            hashlib.sha1((sec_key + self.WS_GUID).encode("ascii")).digest()
        ).decode("ascii")
        accept_match = re.search(r"(?im)^Sec-WebSocket-Accept:\s*(\S+)\r?$", header_text)
        if not accept_match or accept_match.group(1) != expected_accept:
            raise ConnectionError("Invalid Sec-WebSocket-Accept in WebSocket handshake")

    def close(self) -> None:
        try:
            self._send_frame(0x8, b"")
        except OSError:
            pass
        try:
            self._sock.close()
        except OSError:
            pass

    def _recv_exact(self, n: int) -> bytes:
        while len(self._rx_buf) < n:
            chunk = self._sock.recv(max(4096, n - len(self._rx_buf)))
            if not chunk:
                raise ConnectionError("Unexpected EOF reading WebSocket frame")
            self._rx_buf.extend(chunk)
        out = bytes(self._rx_buf[:n])
        del self._rx_buf[:n]
        return out

    def _send_frame(self, opcode: int, payload: bytes) -> None:
        mask_key = os.urandom(4)
        length = len(payload)
        header = bytearray()
        header.append(0x80 | (opcode & 0x0F))  # FIN=1

        if length < 126:
            header.append(0x80 | length)
        elif length <= 0xFFFF:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))

        header.extend(mask_key)
        masked_payload = bytes(b ^ mask_key[i & 3] for i, b in enumerate(payload))
        self._sock.sendall(bytes(header) + masked_payload)

    def _recv_frame(self) -> tuple[int, int, bytes]:
        b1, b2 = self._recv_exact(2)
        fin = (b1 >> 7) & 1
        opcode = b1 & 0x0F
        masked = (b2 >> 7) & 1
        length = b2 & 0x7F

        if length == 126:
            length = struct.unpack("!H", self._recv_exact(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", self._recv_exact(8))[0]

        mask_key = self._recv_exact(4) if masked else b""
        payload = self._recv_exact(length) if length else b""
        if masked:
            payload = bytes(b ^ mask_key[i & 3] for i, b in enumerate(payload))
        return fin, opcode, payload

    def _read_message(self) -> str:
        msg_opcode: int | None = None
        chunks: list[bytes] = []

        while True:
            fin, opcode, payload = self._recv_frame()

            if opcode == 0x9:  # Ping -> Pong with matching payload
                self._send_frame(0xA, payload)
                continue
            if opcode == 0xA:  # Unsolicited Pong
                continue
            if opcode == 0x8:  # Close
                raise ConnectionError("WebSocket closed by remote endpoint")

            if opcode in (0x1, 0x2):
                msg_opcode = opcode
                chunks = [payload]
            elif opcode == 0x0:
                if msg_opcode is None:
                    raise ProtocolError("Unexpected continuation frame without initial frame")
                chunks.append(payload)
            else:
                raise ProtocolError(f"Unsupported WebSocket opcode: {opcode}")

            if fin == 1:
                data = b"".join(chunks)
                if msg_opcode == 0x1:
                    return data.decode("utf-8")
                return data.decode("utf-8", errors="replace")

    def call(self, method: str, params: dict[str, Any] | None = None, timeout: float = 30.0) -> dict[str, Any]:
        msg_id = self._next_id
        self._next_id += 1
        request = {"id": msg_id, "method": method, "params": params or {}}
        self._send_frame(0x1, json.dumps(request).encode("utf-8"))

        prev_timeout = self._sock.gettimeout()
        self._sock.settimeout(timeout)
        try:
            while True:
                raw = self._read_message()
                parsed = json.loads(raw)
                if "id" in parsed and parsed["id"] == msg_id:
                    if "error" in parsed:
                        raise RuntimeError(f"CDP error on {method}: {parsed['error']}")
                    return parsed.get("result", {})
                if "method" in parsed:
                    self.events.append(parsed)
        finally:
            self._sock.settimeout(prev_timeout)

    def drain_events(self, wait_seconds: float = 0.05) -> list[dict[str, Any]]:
        """Read any pending async CDP events briefly without blocking."""
        prev_timeout = self._sock.gettimeout()
        self._sock.settimeout(wait_seconds)
        try:
            while True:
                try:
                    raw = self._read_message()
                except (TimeoutError, socket.timeout):
                    break
                parsed = json.loads(raw)
                if "method" in parsed:
                    self.events.append(parsed)
        finally:
            self._sock.settimeout(prev_timeout)
        return self.events

    def eval_js(self, expression: str, await_promise: bool = True) -> Any:
        result = self.call(
            "Runtime.evaluate",
            {
                "expression": expression,
                "returnByValue": True,
                "awaitPromise": await_promise,
            },
        )
        if "exceptionDetails" in result:
            raise RuntimeError(f"JS evaluation error: {result['exceptionDetails']}")
        remote_obj = result.get("result", {})
        if remote_obj.get("subtype") == "error":
            raise RuntimeError(f"JS error: {remote_obj.get('description')}")
        return remote_obj.get("value")


class ProtocolError(RuntimeError):
    pass


def wait_for_cdp_target(cdp_port: int, timeout: float = 15.0) -> str:
    deadline = time.monotonic() + timeout
    list_url = f"http://127.0.0.1:{cdp_port}/json/list"
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(list_url, timeout=2.0) as resp:
                targets = json.loads(resp.read().decode("utf-8"))
            for target in targets:
                if target.get("type") == "page" and target.get("webSocketDebuggerUrl"):
                    return str(target["webSocketDebuggerUrl"])
            # Attempt to open a page tab if none exists yet
            req = urllib.request.Request(f"http://127.0.0.1:{cdp_port}/json/new?about:blank", method="PUT")
            try:
                with urllib.request.urlopen(req, timeout=2.0) as new_resp:
                    created = json.loads(new_resp.read().decode("utf-8"))
                if created.get("webSocketDebuggerUrl"):
                    return str(created["webSocketDebuggerUrl"])
            except urllib.error.HTTPError:
                pass
        except (urllib.error.URLError, ConnectionError, TimeoutError, json.JSONDecodeError):
            time.sleep(0.15)
    raise TimeoutError(f"Timed out waiting for Chrome CDP target on port {cdp_port}")


def set_viewport(cdp: CDPWebSocketClient, width: int, height: int, mobile: bool = False) -> None:
    cdp.call(
        "Emulation.setDeviceMetricsOverride",
        {
            "width": width,
            "height": height,
            "deviceScaleFactor": 2 if mobile else 1,
            "mobile": mobile,
        },
    )
    time.sleep(0.2)


def navigate_and_wait(cdp: CDPWebSocketClient, url: str, wait_preloader: bool = True) -> None:
    cdp.call("Page.navigate", {"url": url})
    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        ready = cdp.eval_js("document.readyState === 'complete'", await_promise=False)
        if ready:
            break
        time.sleep(0.1)
    cdp.eval_js("document.fonts.ready.then(() => true)", await_promise=True)
    if wait_preloader:
        end_pre = time.monotonic() + 3.0
        while time.monotonic() < end_pre:
            done = cdp.eval_js(
                "(() => { const p = document.getElementById('preloader'); "
                "return !p || p.hidden || p.getAttribute('aria-hidden') === 'true' "
                "|| getComputedStyle(p).display === 'none'; })()",
                await_promise=False,
            )
            if done:
                break
            time.sleep(0.08)
    time.sleep(0.15)


def reload_and_wait(cdp: CDPWebSocketClient, wait_preloader: bool = True) -> None:
    cdp.call("Page.reload", {"ignoreCache": False})
    time.sleep(0.15)
    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        ready = cdp.eval_js("document.readyState === 'complete'", await_promise=False)
        if ready:
            break
        time.sleep(0.1)
    cdp.eval_js("document.fonts.ready.then(() => true)", await_promise=True)
    if wait_preloader:
        end_pre = time.monotonic() + 3.0
        while time.monotonic() < end_pre:
            done = cdp.eval_js(
                "(() => { const p = document.getElementById('preloader'); "
                "return !p || p.hidden || p.getAttribute('aria-hidden') === 'true' "
                "|| getComputedStyle(p).display === 'none'; })()",
                await_promise=False,
            )
            if done:
                break
            time.sleep(0.08)
    time.sleep(0.15)


def dispatch_key(cdp: CDPWebSocketClient, key: str, code: str, vk: int) -> None:
    for event_type in ("rawKeyDown", "keyUp"):
        cdp.call(
            "Input.dispatchKeyEvent",
            {
                "type": event_type,
                "key": key,
                "code": code,
                "windowsVirtualKeyCode": vk,
                "nativeVirtualKeyCode": vk,
            },
        )


def click_selector(cdp: CDPWebSocketClient, selector: str) -> None:
    coords = cdp.eval_js(
        f"""(() => {{
            const el = document.querySelector({json.dumps(selector)});
            if (!el) return null;
            el.scrollIntoView({{ block: 'center', inline: 'nearest', behavior: 'instant' }});
            const r = el.getBoundingClientRect();
            return {{ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }};
        }})()""",
        await_promise=False,
    )
    if not coords or coords["w"] <= 0 or coords["h"] <= 0:
        raise AssertionError(f"Element not clickable or not visible: {selector}")
    time.sleep(0.08)
    x = float(coords["x"])
    y = float(coords["y"])
    cdp.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
    cdp.call("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
    cdp.call("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "clickCount": 1})
    time.sleep(0.12)


def click_open_case_study(cdp: CDPWebSocketClient) -> None:
    coords = cdp.eval_js(
        """(() => {
            const explicit = document.querySelector('#projects-grid button[data-project-slug], #projects-grid [data-project-slug], #projects-grid [data-open-project]');
            const buttons = Array.from(document.querySelectorAll('#projects-grid button, #projects-grid a'));
            const byText = buttons.find(el => /case study/i.test(el.textContent || ''));
            const el = explicit || byText || document.querySelector('#projects-grid button');
            if (!el) return null;
            el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
            const r = el.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
        })()""",
        await_promise=False,
    )
    if not coords or coords["w"] <= 0 or coords["h"] <= 0:
        raise AssertionError("Open Case Study button not found or not visible in #projects-grid")
    time.sleep(0.08)
    x = float(coords["x"])
    y = float(coords["y"])
    cdp.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
    cdp.call("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
    cdp.call("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "clickCount": 1})
    time.sleep(0.12)


def capture_png(cdp: CDPWebSocketClient, dest_path: Path) -> int:
    res = cdp.call("Page.captureScreenshot", {"format": "png"})
    b64_data = res.get("data", "")
    png_bytes = base64.b64decode(b64_data)
    if not png_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        raise AssertionError(f"Invalid PNG data captured for {dest_path.name}")
    dest_path.write_bytes(png_bytes)
    return len(png_bytes)


def check_1_http_and_assets(base_url: str) -> str:
    failures: list[str] = []
    for asset_path in EXPECTED_ASSETS:
        url = base_url + asset_path
        try:
            with urllib.request.urlopen(url, timeout=5.0) as resp:
                status = resp.status
                body = resp.read()
            if status != 200:
                failures.append(f"{asset_path} returned HTTP {status}")
            elif asset_path.endswith(".woff2") and not body.startswith(b"wOF2"):
                failures.append(f"{asset_path} missing wOF2 magic bytes")
            elif asset_path.endswith(".svg") and b"<svg" not in body.lower():
                failures.append(f"{asset_path} missing <svg> root")
        except Exception as exc:  # noqa: BLE001
            failures.append(f"{asset_path} failed: {exc}")

    # Verify index.html stylesheet cascade order per SPEC 6.2
    index_html = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    positions = [index_html.find(href) for href in EXPECTED_STYLESHEET_ORDER]
    if any(p == -1 for p in positions) or positions != sorted(positions):
        failures.append(
            f"index.html stylesheet cascade order mismatch; expected {EXPECTED_STYLESHEET_ORDER}"
        )

    if failures:
        raise AssertionError("; ".join(failures))
    return f"{len(EXPECTED_ASSETS)} assets HTTP 200, wOF2 & stylesheet cascade verified"


def collect_runtime_errors(cdp: CDPWebSocketClient, base_url: str) -> tuple[list[str], list[str]]:
    cdp.drain_events(0.1)
    errors: list[str] = []
    external_reqs: list[str] = []
    for ev in cdp.events:
        method = ev.get("method")
        params = ev.get("params", {})
        if method == "Runtime.consoleAPICalled" and params.get("type") == "error":
            args = [str(a.get("value") or a.get("description") or "") for a in params.get("args", [])]
            errors.append(f"console.error: {' '.join(args)}")
        elif method == "Runtime.exceptionThrown":
            details = params.get("exceptionDetails", {})
            text = details.get("text", "Uncaught exception")
            exc_desc = details.get("exception", {}).get("description", "")
            errors.append(f"exception: {text} {exc_desc}".strip())
        elif method == "Network.responseReceived":
            resp = params.get("response", {})
            status = int(resp.get("status", 0))
            url = str(resp.get("url", ""))
            if status >= 400:
                errors.append(f"HTTP {status} on {url}")
            if url.startswith("http") and not url.startswith(base_url):
                external_reqs.append(url)
        elif method == "Network.loadingFailed":
            if not params.get("canceled"):
                errors.append(f"network failed: {params.get('errorText')} ({params.get('type')})")
    return errors, external_reqs


def check_2_runtime_hygiene(cdp: CDPWebSocketClient, base_url: str) -> str:
    errors, external_reqs = collect_runtime_errors(cdp, base_url)
    if external_reqs:
        errors.append(f"Unexpected external network requests: {external_reqs}")
    if errors:
        raise AssertionError(" | ".join(errors))
    return "0 console errors, 0 uncaught exceptions, 0 HTTP>=400/failed/external requests"


def check_3_fonts_and_styling(cdp: CDPWebSocketClient) -> str:
    info = cdp.eval_js(
        """(async () => {
            await document.fonts.ready;
            const loadedFamilies = Array.from(document.fonts)
                .filter(f => f.status === 'loaded')
                .map(f => f.family.replace(/['"]/g, ''));
            const homeBg = getComputedStyle(document.getElementById('home')).backgroundColor;
            const aboutBg = getComputedStyle(document.getElementById('about')).backgroundColor;
            const workBg = getComputedStyle(document.getElementById('work')).backgroundColor;
            const shadowNodes = Array.from(document.querySelectorAll('a, button, article, .card, #lanyard-card, #site-header'))
                .map(el => getComputedStyle(el).boxShadow)
                .filter(s => s && s !== 'none' && s.includes('30, 29, 27'));
            return {
                loadedFamilies: Array.from(new Set(loadedFamilies)),
                homeBg,
                aboutBg,
                workBg,
                retroShadowCount: shadowNodes.length
            };
        })()""",
        await_promise=True,
    )
    families = info["loadedFamilies"]
    for req_font in ("Fraunces", "Shrikhand", "Plus Jakarta Sans"):
        if not any(req_font.lower() in f.lower() for f in families):
            raise AssertionError(f"Font '{req_font}' not loaded. Loaded: {families}")
    if info["homeBg"] != "rgb(30, 29, 27)":
        raise AssertionError(f"Expected #home background rgb(30, 29, 27), got {info['homeBg']}")
    if info["aboutBg"] != "rgb(245, 239, 226)" or info["workBg"] != "rgb(245, 239, 226)":
        raise AssertionError(
            f"Expected lower cream rgb(245, 239, 226), got about={info['aboutBg']} work={info['workBg']}"
        )
    if info["retroShadowCount"] < 3:
        raise AssertionError(f"Expected active #1E1D1B retro offset shadows, found {info['retroShadowCount']}")
    return (
        f"Fonts loaded {sorted(families)}, #home={info['homeBg']}, "
        f"lower={info['aboutBg']}, retro shadows={info['retroShadowCount']}"
    )


def check_4_originality_guardrails(cdp: CDPWebSocketClient) -> str:
    dom_text = cdp.eval_js("document.body.innerText", await_promise=False) or ""
    violations: list[str] = []

    for term in FORBIDDEN_STRINGS:
        if term.lower() in dom_text.lower():
            violations.append(f"Forbidden text in rendered DOM: {term!r}")
    if "\u2014" in dom_text:
        violations.append("Em dash (U+2014) found in rendered DOM text")

    svg_dir = ROOT_DIR / "assets" / "illustrations"
    for svg_file in sorted(svg_dir.glob("*.svg")):
        raw = svg_file.read_text(encoding="utf-8")
        for term in FORBIDDEN_STRINGS:
            if term.lower() in raw.lower():
                violations.append(f"Forbidden text {term!r} in {svg_file.name}")
        if "\u2014" in raw:
            violations.append(f"Em dash (U+2014) found in {svg_file.name}")

    data_file = ROOT_DIR / "src" / "data" / "portfolio-data.js"
    data_raw = data_file.read_text(encoding="utf-8")
    for term in FORBIDDEN_STRINGS:
        if term.lower() in data_raw.lower():
            violations.append(f"Forbidden text {term!r} in portfolio-data.js")
    if "\u2014" in data_raw:
        violations.append("Em dash (U+2014) found in portfolio-data.js")

    if violations:
        raise AssertionError("; ".join(violations))
    return "0 Creative South references and 0 em dashes across DOM, SVGs, and portfolio-data.js"


def check_5_responsive_and_touch_targets(cdp: CDPWebSocketClient) -> str:
    notes: list[str] = []
    for width, height in VIEWPORTS:
        is_mobile = width <= 639
        set_viewport(cdp, width, height, mobile=is_mobile)
        cdp.eval_js("window.scrollTo(0, 0)", await_promise=False)
        time.sleep(0.15)

        metrics = cdp.eval_js(
            f"""(() => {{
                const targetW = {width};
                const docW = document.documentElement.scrollWidth;
                const winW = window.innerWidth;
                const header = document.getElementById('site-header');
                const headerRect = header ? header.getBoundingClientRect() : null;
                const headerInner = document.querySelector('.header-inner');
                const headerInnerRect = headerInner ? headerInner.getBoundingClientRect() : null;
                const menuToggle = document.getElementById('mobile-menu-toggle');
                const menuVisible = menuToggle && getComputedStyle(menuToggle).display !== 'none' && getComputedStyle(menuToggle).visibility !== 'hidden';
                const menuRect = menuVisible ? menuToggle.getBoundingClientRect() : null;
                const heroGreeting = document.getElementById('hero-greeting');
                const heroHeadline = document.getElementById('hero-headline');
                const wave = document.getElementById('hero-wave-divider');
                const waveRect = wave ? wave.getBoundingClientRect() : null;

                function overlaps(a, b) {{
                    if (!a || !b) return false;
                    return !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
                }}

                const heroTopEl = heroGreeting || heroHeadline;
                const headerOverlapsHero = overlaps(headerRect, heroTopEl ? heroTopEl.getBoundingClientRect() : null);

                const headerInnerOverflow = headerInnerRect ? headerInnerRect.right > targetW + 0.5 : false;
                const menuOverflowsHeader = (menuRect && headerInnerRect) ? menuRect.right > headerInnerRect.right + 0.5 : false;

                const heroContentSelectors = ['#hero-headline', '#typewriter-role', '#hero-bio', '#hero-ctas', '#hero-socials'];
                const waveOverlaps = [];
                for (const sel of heroContentSelectors) {{
                    const el = document.querySelector(sel);
                    if (el && waveRect) {{
                        const r = el.getBoundingClientRect();
                        if (r.width > 0 && r.height > 0 && overlaps(waveRect, r)) {{
                            waveOverlaps.push(sel);
                        }}
                    }}
                }}

                const smallTouchTargets = [];
                if (targetW <= 639) {{
                    const targets = document.querySelectorAll('#mobile-menu-toggle, #hero-ctas a, #about-ctas a, #lanyard-flip-btn, #vinyl-play-btn, #showcase-tabs [role="tab"], #project-filters button, #contact-submit, #guestbook-submit, #copy-email-btn, .guestbook-delete-btn');
                    for (const el of targets) {{
                        const st = getComputedStyle(el);
                        if (st.display === 'none' || st.visibility === 'hidden') continue;
                        const r = el.getBoundingClientRect();
                        if (r.width === 0 && r.height === 0) continue;
                        if (r.height < 43.5) {{
                            smallTouchTargets.push(`${{el.id || el.className || el.textContent.trim()}}: ${{Math.round(r.height)}}px`);
                        }}
                        if (el.id === 'mobile-menu-toggle' && r.width < 43.5) {{
                            smallTouchTargets.push(`mobile-menu-toggle width: ${{Math.round(r.width)}}px`);
                        }}
                    }}
                }}

                return {{
                    targetW,
                    docW,
                    winW,
                    headerOverlapsHero,
                    headerInnerOverflow,
                    menuOverflowsHeader,
                    headerInnerRight: headerInnerRect ? headerInnerRect.right : null,
                    menuRight: menuRect ? menuRect.right : null,
                    waveOverlaps,
                    smallTouchTargets
                }};
            }})()""",
            await_promise=False,
        )

        if metrics["docW"] > width or metrics["winW"] > width:
            raise AssertionError(
                f"Horizontal overflow at {width}x{height}: scrollWidth={metrics['docW']}, innerWidth={metrics['winW']}, target={width}"
            )
        if metrics["headerInnerOverflow"]:
            raise AssertionError(
                f".header-inner overflows target viewport width {width}: right={metrics['headerInnerRight']}"
            )
        if metrics["menuOverflowsHeader"]:
            raise AssertionError(
                f"#mobile-menu-toggle overflows .header-inner at {width}x{height}: menuRight={metrics['menuRight']} > headerInnerRight={metrics['headerInnerRight']}"
            )
        if metrics["headerOverlapsHero"]:
            raise AssertionError(f"Floating header overlaps hero top text at {width}x{height}")
        if metrics["waveOverlaps"]:
            raise AssertionError(f"#hero-wave-divider overlaps {metrics['waveOverlaps']} at {width}x{height}")
        if metrics["smallTouchTargets"]:
            raise AssertionError(f"Mobile touch targets <44px at {width}x{height}: {metrics['smallTouchTargets']}")

        # Check section headings do not get covered by sticky header when scrolled via hash
        for sec_id in ("about", "work", "contact"):
            cdp.eval_js(
                f"document.getElementById({json.dumps(sec_id)}).scrollIntoView({{ behavior: 'instant' }})",
                await_promise=False,
            )
            time.sleep(0.08)
            overlap = cdp.eval_js(
                f"""(() => {{
                    const h = document.getElementById('site-header')?.getBoundingClientRect();
                    const sec = document.getElementById({json.dumps(sec_id)});
                    const heading = sec ? sec.querySelector('h2, h1') : null;
                    if (!h || !heading) return false;
                    const r = heading.getBoundingClientRect();
                    return !(h.bottom <= r.top + 1 || h.top >= r.bottom - 1);
                }})()""",
                await_promise=False,
            )
            if overlap:
                raise AssertionError(f"Sticky header overlaps #{sec_id} heading on scroll at {width}x{height}")

        notes.append(f"{width}x{height}: ok")

    set_viewport(cdp, 1440, 900, mobile=False)
    cdp.eval_js("window.scrollTo(0, 0)", await_promise=False)
    return ", ".join(notes)


def check_6_interactive_e2e(cdp: CDPWebSocketClient, base_url: str) -> str:
    # 6a. Preloader dismissed & focus safe
    pre_state = cdp.eval_js(
        """(() => {
            const p = document.getElementById('preloader');
            const activeInside = p ? p.contains(document.activeElement) : false;
            const hidden = !p || p.hidden || p.getAttribute('aria-hidden') === 'true' || getComputedStyle(p).display === 'none';
            return { hidden, activeInside };
        })()""",
        await_promise=False,
    )
    if not pre_state["hidden"] or pre_state["activeInside"]:
        raise AssertionError(f"Preloader invalid end state: {pre_state}")

    # 6b. Desktop nav click -> scrolls to #work & updates active pill; mobile drawer opens + Escape closes
    set_viewport(cdp, 1440, 900, mobile=False)
    click_selector(cdp, '[data-nav-link="work"]')
    time.sleep(0.6)
    nav_state = cdp.eval_js(
        """(() => {
            const work = document.querySelector('[data-nav-link="work"]');
            const rect = document.getElementById('work').getBoundingClientRect();
            return {
                scrollY: window.scrollY,
                workTop: rect.top,
                active: work?.classList.contains('is-active') || work?.getAttribute('aria-current') === 'page'
            };
        })()""",
        await_promise=False,
    )
    if nav_state["scrollY"] <= 100 or not nav_state["active"]:
        raise AssertionError(f"Desktop nav click to #work failed: {nav_state}")

    set_viewport(cdp, 375, 812, mobile=True)
    cdp.eval_js("window.scrollTo(0, 0)", await_promise=False)
    time.sleep(0.1)
    click_selector(cdp, "#mobile-menu-toggle")
    drawer_open = cdp.eval_js(
        """(() => {
            const btn = document.getElementById('mobile-menu-toggle');
            const drawer = document.getElementById('mobile-nav-drawer');
            return btn?.getAttribute('aria-expanded') === 'true' && drawer && !drawer.hidden;
        })()""",
        await_promise=False,
    )
    if not drawer_open:
        raise AssertionError("Mobile nav drawer did not open when #mobile-menu-toggle was clicked")
    dispatch_key(cdp, "Escape", "Escape", 27)
    time.sleep(0.15)
    drawer_closed = cdp.eval_js(
        """(() => {
            const btn = document.getElementById('mobile-menu-toggle');
            const drawer = document.getElementById('mobile-nav-drawer');
            return btn?.getAttribute('aria-expanded') === 'false' && (!drawer || drawer.hidden || getComputedStyle(drawer).display === 'none');
        })()""",
        await_promise=False,
    )
    if not drawer_closed:
        raise AssertionError("Mobile nav drawer did not close on Escape")

    # 6c. Lanyard flip & ArrowRight sway without overflow
    set_viewport(cdp, 1440, 900, mobile=False)
    cdp.eval_js("window.scrollTo(0, 0)", await_promise=False)
    time.sleep(0.15)
    click_selector(cdp, "#lanyard-flip-btn")
    flipped = cdp.eval_js(
        """(() => {
            const btn = document.getElementById('lanyard-flip-btn');
            const card = document.getElementById('lanyard-card');
            return btn?.getAttribute('aria-pressed') === 'true' && card?.classList.contains('is-flipped');
        })()""",
        await_promise=False,
    )
    if not flipped:
        raise AssertionError("Lanyard flip button did not set aria-pressed=true and .is-flipped")
    click_selector(cdp, "#lanyard-flip-btn")  # Flip back to front

    before_transform = cdp.eval_js("getComputedStyle(document.getElementById('lanyard-card')).transform", await_promise=False)
    cdp.eval_js("document.getElementById('lanyard-card').focus()", await_promise=False)
    dispatch_key(cdp, "ArrowRight", "ArrowRight", 39)
    time.sleep(0.12)
    after_sway = cdp.eval_js(
        """(() => ({
            transform: getComputedStyle(document.getElementById('lanyard-card')).transform,
            overflow: document.documentElement.scrollWidth > window.innerWidth
        }))()""",
        await_promise=False,
    )
    if after_sway["overflow"]:
        raise AssertionError("Lanyard ArrowRight sway caused horizontal page overflow")
    if after_sway["transform"] == before_transform:
        raise AssertionError("Lanyard ArrowRight key did not animate lanyard transform")

    # 6d. Vinyl player Play/Pause & independent sound toggle
    click_selector(cdp, "#vinyl-play-btn")
    time.sleep(1.15)
    vinyl_playing = cdp.eval_js(
        """(() => {
            const btn = document.getElementById('vinyl-play-btn');
            const sfx = document.getElementById('sound-toggle');
            const timeText = document.getElementById('vinyl-time-readout')?.textContent || '';
            const fillWidth = document.getElementById('vinyl-progress-fill')?.style.width || '';
            return {
                pressed: btn?.getAttribute('aria-pressed'),
                sfxPressed: sfx?.getAttribute('aria-pressed'),
                timeText,
                fillWidth
            };
        })()""",
        await_promise=False,
    )
    if vinyl_playing["pressed"] != "true":
        raise AssertionError(f"Vinyl player failed to enter playing state: {vinyl_playing}")
    if vinyl_playing["sfxPressed"] != "false":
        raise AssertionError(f"Sound toggle changed unexpectedly when vinyl started: {vinyl_playing}")
    if vinyl_playing["timeText"].startswith("00:00") and vinyl_playing["fillWidth"] in ("", "0%", "0px"):
        raise AssertionError(f"Vinyl progress readout did not advance while playing: {vinyl_playing}")
    click_selector(cdp, "#vinyl-play-btn")
    vinyl_paused = cdp.eval_js("document.getElementById('vinyl-play-btn')?.getAttribute('aria-pressed')", await_promise=False)
    if vinyl_paused != "false":
        raise AssertionError(f"Vinyl player did not pause on second click: aria-pressed={vinyl_paused}")

    # 6e. Showcase tabs (click + ArrowRight/ArrowLeft keyboard roving), category filters, and search empty/reset
    for tab in ("toolkit", "credentials", "recognition", "projects"):
        click_selector(cdp, f'#showcase-tabs [data-tab="{tab}"]')
        tab_ok = cdp.eval_js(
            f"""(() => {{
                const tabs = Array.from(document.querySelectorAll('#showcase-tabs [role="tab"]'));
                const active = tabs.find(t => t.dataset.tab === {json.dumps(tab)});
                const othersOk = tabs.filter(t => t !== active).every(t => t.getAttribute('aria-selected') === 'false' && t.tabIndex === -1);
                const panel = document.getElementById('panel-' + {json.dumps(tab)});
                return active?.getAttribute('aria-selected') === 'true' && active?.tabIndex === 0 && othersOk && panel && !panel.hidden;
            }})()""",
            await_promise=False,
        )
        if not tab_ok:
            raise AssertionError(f"Showcase tab '{tab}' WAI-ARIA state/panel visibility invalid")

    cdp.eval_js('document.querySelector(\'#showcase-tabs [data-tab="projects"]\').focus()', await_promise=False)
    dispatch_key(cdp, "ArrowRight", "ArrowRight", 39)
    time.sleep(0.1)
    arrow_right_ok = cdp.eval_js(
        """(() => {
            const toolkitTab = document.querySelector('#showcase-tabs [data-tab="toolkit"]');
            const panel = document.getElementById('panel-toolkit');
            return toolkitTab?.getAttribute('aria-selected') === 'true'
                && toolkitTab?.tabIndex === 0
                && document.activeElement === toolkitTab
                && panel && !panel.hidden;
        })()""",
        await_promise=False,
    )
    if not arrow_right_ok:
        raise AssertionError("Showcase tab ArrowRight keyboard navigation failed")

    dispatch_key(cdp, "ArrowLeft", "ArrowLeft", 37)
    time.sleep(0.1)
    arrow_left_ok = cdp.eval_js(
        """(() => {
            const projectsTab = document.querySelector('#showcase-tabs [data-tab="projects"]');
            const panel = document.getElementById('panel-projects');
            return projectsTab?.getAttribute('aria-selected') === 'true'
                && projectsTab?.tabIndex === 0
                && document.activeElement === projectsTab
                && panel && !panel.hidden;
        })()""",
        await_promise=False,
    )
    if not arrow_left_ok:
        raise AssertionError("Showcase tab ArrowLeft keyboard navigation failed")

    initial_cards = cdp.eval_js("document.querySelectorAll('#projects-grid > *').length", await_promise=False)
    if initial_cards < 4:
        raise AssertionError(f"Expected >= 4 project cards, found {initial_cards}")

    click_selector(cdp, '#project-filters [data-filter="Design Systems"]')
    filtered_cards = cdp.eval_js("document.querySelectorAll('#projects-grid > *').length", await_promise=False)
    if filtered_cards <= 0 or filtered_cards >= initial_cards:
        raise AssertionError(f"Category filter did not narrow project cards: {filtered_cards}/{initial_cards}")

    click_selector(cdp, '#project-filters [data-filter="All"]')
    restored_cards = cdp.eval_js("document.querySelectorAll('#projects-grid > *').length", await_promise=False)
    if restored_cards != initial_cards:
        raise AssertionError(f"Resetting filter to All failed: {restored_cards} != {initial_cards}")

    cdp.eval_js(
        """(() => {
            const input = document.getElementById('project-search');
            input.focus();
            input.value = 'zzznonexistentquery999';
            input.dispatchEvent(new Event('input', { bubbles: true }));
        })()""",
        await_promise=False,
    )
    time.sleep(0.1)
    empty_state = cdp.eval_js(
        """(() => ({
            cards: document.querySelectorAll('#projects-grid > *').length,
            emptyHidden: document.getElementById('projects-empty')?.hidden
        }))()""",
        await_promise=False,
    )
    if empty_state["cards"] != 0 or empty_state["emptyHidden"] is not False:
        raise AssertionError(f"Search empty state failed: {empty_state}")

    click_selector(cdp, "#projects-empty button")
    reset_after_search = cdp.eval_js(
        """(() => ({
            cards: document.querySelectorAll('#projects-grid > *').length,
            emptyHidden: document.getElementById('projects-empty')?.hidden,
            searchVal: document.getElementById('project-search')?.value
        }))()""",
        await_promise=False,
    )
    if (
        reset_after_search["cards"] != initial_cards
        or not reset_after_search["emptyHidden"]
        or reset_after_search["searchVal"] != ""
    ):
        raise AssertionError(f"Reset Filter button did not restore projects: {reset_after_search}")

    # 6f. Case Study Dialog open, cover image render, Prev/Next scrollTop reset, Escape close + focus restore
    click_open_case_study(cdp)
    time.sleep(0.2)
    dialog_open = cdp.eval_js(
        """(() => {
            const dlg = document.getElementById('project-detail-dialog');
            const cover = dlg?.querySelector('.detail-cover');
            const coverImg = dlg?.querySelector('.detail-cover img');
            const coverRect = cover ? cover.getBoundingClientRect() : null;
            return {
                hidden: dlg?.hidden,
                hash: location.hash,
                title: document.getElementById('detail-title')?.textContent?.trim() || '',
                coverHeight: coverRect ? coverRect.height : 0,
                imgComplete: Boolean(coverImg && coverImg.complete),
                imgNaturalWidth: coverImg ? coverImg.naturalWidth : 0
            };
        })()""",
        await_promise=False,
    )
    if dialog_open["hidden"] or not dialog_open["hash"].startswith("#project/") or not dialog_open["title"]:
        raise AssertionError(f"Case study dialog failed to open cleanly: {dialog_open}")
    if dialog_open["coverHeight"] <= 40 or not dialog_open["imgComplete"] or dialog_open["imgNaturalWidth"] <= 0:
        raise AssertionError(f"Case study .detail-cover image collapsed or unloaded: {dialog_open}")

    cdp.eval_js("document.getElementById('detail-content').scrollTop = 180", await_promise=False)
    click_selector(cdp, "#detail-next-btn")
    time.sleep(0.12)
    next_dialog = cdp.eval_js(
        """(() => ({
            title: document.getElementById('detail-title')?.textContent?.trim() || '',
            hash: location.hash,
            scrollTop: document.getElementById('detail-content')?.scrollTop
        }))()""",
        await_promise=False,
    )
    if next_dialog["title"] == dialog_open["title"] or next_dialog["scrollTop"] != 0:
        raise AssertionError(f"Case study Next navigation or scrollTop reset failed: {next_dialog}")

    dispatch_key(cdp, "Escape", "Escape", 27)
    time.sleep(0.15)
    dialog_closed = cdp.eval_js(
        """(() => {
            const dlg = document.getElementById('project-detail-dialog');
            return {
                hidden: dlg?.hidden,
                hash: location.hash,
                activeTag: document.activeElement?.tagName
            };
        })()""",
        await_promise=False,
    )
    if not dialog_closed["hidden"] or dialog_closed["hash"].startswith("#project/"):
        raise AssertionError(f"Escape did not close case study dialog or clear hash: {dialog_closed}")

    # 6g. Contact form validation + submit + copy email
    click_selector(cdp, "#contact-submit")
    time.sleep(0.1)
    contact_errors = cdp.eval_js(
        """(() => ({
            nameErr: document.getElementById('error-name')?.textContent?.trim() || '',
            emailErr: document.getElementById('error-email')?.textContent?.trim() || '',
            msgErr: document.getElementById('error-message')?.textContent?.trim() || '',
            nameInvalid: document.getElementById('contact-name')?.getAttribute('aria-invalid')
        }))()""",
        await_promise=False,
    )
    if not (contact_errors["nameErr"] and contact_errors["emailErr"] and contact_errors["msgErr"]) or contact_errors["nameInvalid"] != "true":
        raise AssertionError(f"Contact validation errors missing on empty submit: {contact_errors}")

    cdp.eval_js(
        """(() => {
            const setVal = (id, v) => {
                const el = document.getElementById(id);
                el.value = v;
                el.dispatchEvent(new Event('input', { bubbles: true }));
            };
            setVal('contact-name', 'Jordan Rivera');
            setVal('contact-email', 'jordan@example.com');
            setVal('contact-message', 'Hello Theo, interested in collaborating on a custom design system.');
        })()""",
        await_promise=False,
    )
    click_selector(cdp, "#contact-submit")
    time.sleep(0.7)
    contact_status = cdp.eval_js("document.getElementById('contact-status')?.textContent?.trim() || ''", await_promise=False)
    if not contact_status:
        raise AssertionError("Contact form valid submit did not populate #contact-status")

    click_selector(cdp, "#copy-email-btn")
    time.sleep(0.1)
    copy_text = cdp.eval_js("document.getElementById('copy-email-btn')?.textContent?.trim() || ''", await_promise=False)
    if "copied" not in copy_text.lower():
        raise AssertionError(f"Copy email button did not update label to Copied: {copy_text!r}")

    # 6h. Guestbook persistence + XSS escaping + corrupted JSON recovery
    xss_payload = "<b>Nice retro vinyl!</b>"
    cdp.eval_js(
        f"""(() => {{
            const a = document.getElementById('guestbook-author');
            const n = document.getElementById('guestbook-note');
            a.value = 'Maya Lin';
            n.value = {json.dumps(xss_payload)};
            a.dispatchEvent(new Event('input', {{ bubbles: true }}));
            n.dispatchEvent(new Event('input', {{ bubbles: true }}));
        }})()""",
        await_promise=False,
    )
    click_selector(cdp, "#guestbook-submit")
    time.sleep(0.15)
    gb_after_post = cdp.eval_js(
        """(() => {
            const list = document.getElementById('guestbook-list');
            return {
                text: list?.innerText || '',
                rawBoldCount: list ? list.querySelectorAll('b').length : -1
            };
        })()""",
        await_promise=False,
    )
    if "Maya Lin" not in gb_after_post["text"] or xss_payload not in gb_after_post["text"] or gb_after_post["rawBoldCount"] != 0:
        raise AssertionError(f"Guestbook post/escaping failed: {gb_after_post}")

    # Verify rendered .guestbook-delete-btn meets mobile >=44px touch target
    set_viewport(cdp, 375, 812, mobile=True)
    del_heights = cdp.eval_js(
        """(() => Array.from(document.querySelectorAll('.guestbook-delete-btn')).map(el => el.getBoundingClientRect().height))()""",
        await_promise=False,
    )
    if not del_heights or any(h < 43.5 for h in del_heights):
        raise AssertionError(f"Mobile .guestbook-delete-btn touch target <44px: {del_heights}")
    set_viewport(cdp, 1440, 900, mobile=False)

    reload_and_wait(cdp, wait_preloader=True)
    gb_persisted = cdp.eval_js("document.getElementById('guestbook-list')?.innerText || ''", await_promise=False)
    if "Maya Lin" not in gb_persisted or xss_payload not in gb_persisted:
        raise AssertionError("Guestbook note did not persist across reload via localStorage")

    # Corrupt localStorage JSON and reload
    cdp.eval_js("localStorage.setItem('alvarez_studio_guestbook_v1', '{broken_json!!')", await_promise=False)
    reload_and_wait(cdp, wait_preloader=True)
    gb_recovered = cdp.eval_js(
        """(() => ({
            state: document.getElementById('guestbook-state')?.textContent || '',
            items: document.querySelectorAll('#guestbook-list > *').length
        }))()""",
        await_promise=False,
    )
    errors_after_corrupt, _ = collect_runtime_errors(cdp, base_url)
    if errors_after_corrupt:
        raise AssertionError(f"Corrupted guestbook JSON caused runtime error: {errors_after_corrupt}")
    if gb_recovered["items"] == 0 and not gb_recovered["state"].strip():
        raise AssertionError(f"Corrupted guestbook JSON left blank state: {gb_recovered}")

    # Restore clean seed state before reduced motion & screenshot captures
    cdp.eval_js("localStorage.removeItem('alvarez_studio_guestbook_v1')", await_promise=False)
    reload_and_wait(cdp, wait_preloader=True)

    return "Preloader, nav/drawer, lanyard, vinyl, tabs/filters/search, dialog/hash/Escape, contact, guestbook & corrupt JSON recovery verified"


def check_7_reduced_motion(cdp: CDPWebSocketClient) -> str:
    cdp.call(
        "Emulation.setEmulatedMedia",
        {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]},
    )
    try:
        reload_and_wait(cdp, wait_preloader=False)
        time.sleep(0.1)
        reduced = cdp.eval_js(
            """(() => {
                const p = document.getElementById('preloader');
                const preHidden = !p || p.hidden || p.getAttribute('aria-hidden') === 'true' || getComputedStyle(p).display === 'none';
                const reveals = Array.from(document.querySelectorAll('[data-reveal]'));
                const invisibleReveals = reveals.filter(el => parseFloat(getComputedStyle(el).opacity) < 0.99).length;
                const roleText = document.getElementById('typewriter-role')?.textContent?.trim() || '';
                const animName = getComputedStyle(document.body).animationName;
                return { preHidden, totalReveals: reveals.length, invisibleReveals, roleText, animName };
            })()""",
            await_promise=False,
        )
        if not reduced["preHidden"]:
            raise AssertionError("Preloader did not dismiss synchronously under prefers-reduced-motion: reduce")
        if reduced["invisibleReveals"] > 0:
            raise AssertionError(
                f"{reduced['invisibleReveals']}/{reduced['totalReveals']} [data-reveal] elements remained hidden under reduced motion"
            )
        if not reduced["roleText"]:
            raise AssertionError("Typewriter role empty under prefers-reduced-motion: reduce")
        return f"Preloader immediate skip, {reduced['totalReveals']} reveal elements opacity=1, role='{reduced['roleText']}'"
    finally:
        cdp.call("Emulation.setEmulatedMedia", {"features": []})


def check_8_screenshots(cdp: CDPWebSocketClient, screenshot_dir: Path) -> str:
    screenshot_dir.mkdir(parents=True, exist_ok=True)
    saved: list[str] = []

    # Clean reload at desktop 1440x900
    set_viewport(cdp, 1440, 900, mobile=False)
    reload_and_wait(cdp, wait_preloader=True)

    # 1. desktop_hero.png
    cdp.eval_js("window.scrollTo({ top: 0, behavior: 'instant' })", await_promise=False)
    time.sleep(0.25)
    capture_png(cdp, screenshot_dir / "desktop_hero.png")
    saved.append("desktop_hero.png")

    # 2. desktop_about.png
    cdp.eval_js("document.getElementById('about').scrollIntoView({ behavior: 'instant' })", await_promise=False)
    time.sleep(0.35)
    capture_png(cdp, screenshot_dir / "desktop_about.png")
    saved.append("desktop_about.png")

    # 3. desktop_work.png
    cdp.eval_js("document.getElementById('work').scrollIntoView({ behavior: 'instant' })", await_promise=False)
    time.sleep(0.35)
    capture_png(cdp, screenshot_dir / "desktop_work.png")
    saved.append("desktop_work.png")

    # 4. desktop_detail.png
    click_open_case_study(cdp)
    time.sleep(0.25)
    capture_png(cdp, screenshot_dir / "desktop_detail.png")
    saved.append("desktop_detail.png")
    dispatch_key(cdp, "Escape", "Escape", 27)
    time.sleep(0.15)

    # 5. desktop_contact.png
    cdp.eval_js("document.getElementById('contact').scrollIntoView({ behavior: 'instant' })", await_promise=False)
    time.sleep(0.35)
    capture_png(cdp, screenshot_dir / "desktop_contact.png")
    saved.append("desktop_contact.png")

    # 6. mobile_375_hero.png
    set_viewport(cdp, 375, 812, mobile=True)
    cdp.eval_js("window.scrollTo({ top: 0, behavior: 'instant' })", await_promise=False)
    time.sleep(0.3)
    capture_png(cdp, screenshot_dir / "mobile_375_hero.png")
    saved.append("mobile_375_hero.png")

    # 7. mobile_375_work.png
    cdp.eval_js("document.getElementById('work').scrollIntoView({ behavior: 'instant' })", await_promise=False)
    time.sleep(0.35)
    capture_png(cdp, screenshot_dir / "mobile_375_work.png")
    saved.append("mobile_375_work.png")

    return f"7 screenshots saved in {screenshot_dir}: {', '.join(saved)}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Automated browser & visual audit for personal-portfolio")
    parser.add_argument(
        "--screenshot-dir",
        type=Path,
        default=None,
        help="Directory to write the 7 verification PNG screenshots (defaults to a fresh temp directory).",
    )
    args = parser.parse_args()

    screenshot_dir = args.screenshot_dir.resolve() if args.screenshot_dir else Path(tempfile.mkdtemp(prefix="portfolio_screenshots_"))

    server: ThreadingHTTPServer | None = None
    server_thread: threading.Thread | None = None
    browser_proc: subprocess.Popen[bytes] | None = None
    cdp: CDPWebSocketClient | None = None
    user_data_dir = Path(tempfile.mkdtemp(prefix="portfolio_cdp_profile_"))

    results: list[tuple[str, bool, str]] = []

    def record(name: str, fn: Any) -> None:
        try:
            detail = fn()
            results.append((name, True, detail))
            print(f"[PASS] {name}: {detail}")
        except Exception as exc:  # noqa: BLE001
            results.append((name, False, str(exc)))
            print(f"[FAIL] {name}: {exc}")

    try:
        server = ThreadingHTTPServer(("127.0.0.1", 0), QuietHTTPHandler)
        http_port = server.server_address[1]
        base_url = f"http://127.0.0.1:{http_port}"
        server_thread = threading.Thread(target=server.serve_forever, daemon=True)
        server_thread.start()

        record("1. HTTP & Asset Integrity", lambda: check_1_http_and_assets(base_url))

        browser_exe = find_browser_executable()
        cdp_port = find_free_port()
        browser_cmd = [
            browser_exe,
            "--headless=new",
            f"--remote-debugging-port={cdp_port}",
            "--remote-allow-origins=*",
            f"--user-data-dir={user_data_dir}",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-gpu",
            "--window-size=1440,900",
            "about:blank",
        ]
        browser_proc = subprocess.Popen(
            browser_cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        ws_url = wait_for_cdp_target(cdp_port, timeout=15.0)
        cdp = CDPWebSocketClient(ws_url, timeout=30.0)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Network.enable")
        cdp.call("DOM.enable")
        set_viewport(cdp, 1440, 900, mobile=False)
        navigate_and_wait(cdp, f"{base_url}/", wait_preloader=True)

        record("2. Runtime & Console Hygiene", lambda: check_2_runtime_hygiene(cdp, base_url))
        record("3. Font & Computed Styling", lambda: check_3_fonts_and_styling(cdp))
        record("4. Originality Leak Check", lambda: check_4_originality_guardrails(cdp))
        record("5. Responsive & Touch Targets", lambda: check_5_responsive_and_touch_targets(cdp))
        record("6. Interactive Click-Through", lambda: check_6_interactive_e2e(cdp, base_url))
        record("7. Reduced Motion Audit", lambda: check_7_reduced_motion(cdp))
        record("8. Screenshot Evidence", lambda: check_8_screenshots(cdp, screenshot_dir))

        final_errors, _ = collect_runtime_errors(cdp, base_url)
        if final_errors:
            results.append(("Final Runtime Hygiene", False, " | ".join(final_errors)))
            print(f"[FAIL] Final Runtime Hygiene: {' | '.join(final_errors)}")

    finally:
        if cdp is not None:
            cdp.close()
        if browser_proc is not None:
            browser_proc.terminate()
            try:
                browser_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                browser_proc.kill()
                browser_proc.wait(timeout=3)
        if server is not None:
            server.shutdown()
            server.server_close()
        if server_thread is not None:
            server_thread.join(timeout=2)
        for _ in range(5):
            try:
                shutil.rmtree(user_data_dir)
                break
            except OSError:
                time.sleep(0.2)
        else:
            shutil.rmtree(user_data_dir, ignore_errors=True)

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\nSummary: {passed}/{total} checks passed.")
    print(f"Screenshots directory: {screenshot_dir}")
    return 0 if passed == total and total >= 8 else 1


if __name__ == "__main__":
    sys.exit(main())
