#!/usr/bin/env python3
"""Adversarial regression test suite for the Retro 70s Personal Portfolio.

Reuses the pure-stdlib HTTP server and Chrome CDP WebSocket client from
`tests/verify_portfolio.py` to test boundary, security, routing, audio/motion,
and mobile viewport invariants.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "tests"))

import verify_portfolio as vp  # noqa: E402


def dispatch_key(cdp: vp.CDPWebSocketClient, key: str, code: str, windows_vk: int, shift: bool = False) -> None:
    modifiers = 8 if shift else 0
    cdp.call("Input.dispatchKeyEvent", {
        "type": "rawKeyDown",
        "key": key,
        "code": code,
        "windowsVirtualKeyCode": windows_vk,
        "modifiers": modifiers,
    })
    cdp.call("Input.dispatchKeyEvent", {
        "type": "keyUp",
        "key": key,
        "code": code,
        "windowsVirtualKeyCode": windows_vk,
        "modifiers": modifiers,
    })


def test_mobile_overflow_and_lanyard_drag(cdp: vp.CDPWebSocketClient, base_url: str) -> None:
    """Bug regression: mobile header must not overflow 320px/375px and lanyard drag must stay bounded."""
    cdp.call("Emulation.setEmulatedMedia", {
        "features": [{"name": "prefers-reduced-motion", "value": "no-preference"}]
    })
    failures: list[str] = []

    for width, height in ((320, 568), (375, 812)):
        vp.set_viewport(cdp, width, height, mobile=True)
        vp.navigate_and_wait(cdp, f"{base_url}/?skipIntro=1", wait_preloader=True)

        metrics = cdp.eval_js(
            f"""(() => {{
                const target = {width};
                const culprits = [];
                document.querySelectorAll('#site-header, #site-header *').forEach((el) => {{
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 && (r.right > target + 0.5 || r.left < -0.5)) {{
                        culprits.push({{
                            id: el.id || null,
                            cls: typeof el.className === 'string' ? el.className : null,
                            left: Math.round(r.left * 100) / 100,
                            right: Math.round(r.right * 100) / 100
                        }});
                    }}
                }});
                return {{
                    clientWidth: document.documentElement.clientWidth,
                    innerWidth: window.innerWidth,
                    scrollWidth: document.documentElement.scrollWidth,
                    culprits
                }};
            }})()""",
            await_promise=False,
        )
        if metrics["scrollWidth"] > width or metrics["culprits"]:
            failures.append(
                f"{width}x{height}: scrollWidth={metrics['scrollWidth']} (target={width}, "
                f"innerWidth={metrics['innerWidth']}), culprits={metrics['culprits']}"
            )

        # Aggressive lanyard drag + release recovery under normal motion
        cdp.eval_js(
            """(() => {
                const card = document.getElementById('lanyard-card');
                const r = card.getBoundingClientRect();
                const cx = r.left + r.width / 2;
                const cy = r.top + r.height / 2;
                card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: cx, clientY: cy }));
                card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: cx + 400, clientY: cy + 250 }));
                card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: cx - 400, clientY: cy - 200 }));
                card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientX: cx - 400, clientY: cy - 200 }));
            })()""",
            await_promise=False,
        )
        time.sleep(1.5)
        settled = cdp.eval_js(
            """(() => ({
                scrollWidth: document.documentElement.scrollWidth,
                transform: document.getElementById('lanyard-card').style.transform
            }))()""",
            await_promise=False,
        )
        if settled["scrollWidth"] > width:
            failures.append(f"{width}x{height} post-drag overflow: {settled}")

    assert not failures, " | ".join(failures)


def test_lanyard_drag_under_reduced_motion(cdp: vp.CDPWebSocketClient, base_url: str) -> None:
    """Bug regression: dragging & releasing lanyard under prefers-reduced-motion must not leave it stuck tilted."""
    vp.set_viewport(cdp, 1440, 900, mobile=False)
    cdp.call("Emulation.setEmulatedMedia", {
        "features": [{"name": "prefers-reduced-motion", "value": "reduce"}]
    })
    vp.navigate_and_wait(cdp, f"{base_url}/?skipIntro=1", wait_preloader=True)

    after_up = cdp.eval_js(
        """(() => {
            const card = document.getElementById('lanyard-card');
            const r = card.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: cx, clientY: cy }));
            card.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: cx + 120, clientY: cy + 60 }));
            card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: cx + 120, clientY: cy + 60 }));
            return card.style.transform;
        })()""",
        await_promise=False,
    )
    time.sleep(0.25)
    settled = cdp.eval_js("document.getElementById('lanyard-card').style.transform", await_promise=False)
    assert settled in ("", "none", "translate3d(0px, 0px, 0px) rotate(0deg)", "translate3d(0.00px, 0.00px, 0) rotate(0.00deg)"), (
        f"Lanyard card stuck off-center/tilted after pointerup under prefers-reduced-motion: "
        f"after_up={after_up!r}, settled={settled!r}"
    )


def test_hash_routing_and_focus_trap(cdp: vp.CDPWebSocketClient, base_url: str) -> None:
    vp.set_viewport(cdp, 1440, 900, mobile=False)
    cdp.call("Emulation.setEmulatedMedia", {
        "features": [{"name": "prefers-reduced-motion", "value": "no-preference"}]
    })

    # Invalid slug recovery
    vp.navigate_and_wait(cdp, f"{base_url}/?skipIntro=1#project/nonexistent-slug", wait_preloader=True)
    bad = cdp.eval_js(
        "({ hidden: document.getElementById('project-detail-dialog').hidden, hash: location.hash })",
        await_promise=False,
    )
    assert bad["hidden"] is True and bad["hash"] == "", f"Bad slug did not recover cleanly: {bad}"

    # Direct deep-link + Tab/Shift+Tab trap + Prev/Next scrollTop reset
    vp.navigate_and_wait(cdp, f"{base_url}/?skipIntro=1#project/dialtone-grid-system", wait_preloader=True)
    good = cdp.eval_js(
        "({ hidden: document.getElementById('project-detail-dialog').hidden, title: document.getElementById('detail-title').textContent })",
        await_promise=False,
    )
    assert good["hidden"] is False and good["title"] == "Dialtone Grid System", f"Deep-link failed: {good}"

    for shift in (False, True):
        for _ in range(20):
            dispatch_key(cdp, "Tab", "Tab", 9, shift=shift)
            time.sleep(0.015)
            inside = cdp.eval_js(
                "Boolean(document.querySelector('#project-detail-dialog .dialog-sheet')?.contains(document.activeElement))",
                await_promise=False,
            )
            assert inside, f"Focus escaped dialog sheet during {'Shift+Tab' if shift else 'Tab'}"

    scroll_res = cdp.eval_js(
        """(() => {
            const content = document.getElementById('detail-content');
            content.scrollTop = 240;
            document.getElementById('detail-next-btn').click();
            const afterNext = content.scrollTop;
            content.scrollTop = 200;
            document.getElementById('detail-prev-btn').click();
            const afterPrev = content.scrollTop;
            return { afterNext, afterPrev };
        })()""",
        await_promise=False,
    )
    assert scroll_res == {"afterNext": 0, "afterPrev": 0}, f"ScrollTop did not reset: {scroll_res}"

    # Clean history back/forward from normal page
    vp.navigate_and_wait(cdp, f"{base_url}/?skipIntro=1", wait_preloader=True)
    cdp.eval_js("document.querySelector('[data-project-slug=\"dialtone-grid-system\"]').click()", await_promise=False)
    time.sleep(0.08)
    cdp.eval_js("document.getElementById('detail-next-btn').click()", await_promise=False)
    time.sleep(0.08)
    cdp.eval_js("history.back()", await_promise=False)
    time.sleep(0.15)
    assert cdp.eval_js("location.hash", await_promise=False) == "#project/dialtone-grid-system"
    cdp.eval_js("history.back()", await_promise=False)
    time.sleep(0.15)
    assert cdp.eval_js("document.getElementById('project-detail-dialog').hidden", await_promise=False) is True
    cdp.eval_js("history.forward()", await_promise=False)
    time.sleep(0.15)
    assert cdp.eval_js("document.getElementById('project-detail-dialog').hidden", await_promise=False) is False


def test_xss_and_corrupted_storage(cdp: vp.CDPWebSocketClient, base_url: str) -> None:
    vp.set_viewport(cdp, 1440, 900, mobile=False)
    vp.navigate_and_wait(cdp, f"{base_url}/?skipIntro=1", wait_preloader=True)

    gb = cdp.eval_js(
        """(() => {
            document.getElementById('guestbook-author').value = '<img src=x onerror="window.__xss=1">';
            document.getElementById('guestbook-note').value = '<b>bold</b> <img src=x onerror="window.__xss=2">';
            document.getElementById('guestbook-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            const list = document.getElementById('guestbook-list');
            return {
                xss: window.__xss,
                boldTags: list.querySelectorAll('b').length,
                imgTags: list.querySelectorAll('img').length,
                authorText: list.querySelector('.guestbook-author').textContent
            };
        })()""",
        await_promise=False,
    )
    assert gb.get("xss") is None and gb["boldTags"] == 0 and gb["imgTags"] == 0, f"XSS in guestbook: {gb}"
    assert '<img src=x onerror="window.__xss=1">' in gb["authorText"]

    cdp.eval_js(
        """(() => {
            document.getElementById('contact-name').value = '<img src=x onerror="window.__xss=3">';
            document.getElementById('contact-email').value = 'probe@example.com';
            document.getElementById('contact-message').value = '<b>bold</b> inquiry <img src=x onerror="window.__xss=4">';
            document.getElementById('contact-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        })()""",
        await_promise=False,
    )
    time.sleep(0.45)
    ct = cdp.eval_js(
        """(() => {
            const st = document.getElementById('contact-status');
            return { xss: window.__xss, boldTags: st.querySelectorAll('b').length, imgTags: st.querySelectorAll('img').length };
        })()""",
        await_promise=False,
    )
    assert ct.get("xss") is None and ct["boldTags"] == 0 and ct["imgTags"] == 0, f"XSS in contact form: {ct}"

    cdp.eval_js("localStorage.setItem('alvarez_studio_guestbook_v1', '{bad json')", await_promise=False)
    vp.reload_and_wait(cdp, wait_preloader=True)
    recovered = cdp.eval_js(
        """(() => ({
            state: document.getElementById('guestbook-state').dataset.state,
            count: document.querySelectorAll('#guestbook-list .guestbook-entry').length
        }))()""",
        await_promise=False,
    )
    assert recovered["state"] == "error" and recovered["count"] >= 1, f"Corrupt storage failed to recover: {recovered}"


def test_audio_timer_and_dynamic_reduced_motion(cdp: vp.CDPWebSocketClient, base_url: str) -> None:
    vp.set_viewport(cdp, 1440, 900, mobile=False)
    cdp.call("Emulation.setEmulatedMedia", {
        "features": [{"name": "prefers-reduced-motion", "value": "no-preference"}]
    })
    vp.navigate_and_wait(cdp, f"{base_url}/?skipIntro=1", wait_preloader=True)

    cdp.eval_js(
        """(() => {
            const playBtn = document.getElementById('vinyl-play-btn');
            const tracks = Array.from(document.querySelectorAll('#vinyl-track-list button'));
            playBtn.click();
            playBtn.click();
            playBtn.click();
            tracks[1]?.click();
            tracks[2]?.click();
            const soundBtn = document.getElementById('sound-toggle');
            soundBtn.click();
            soundBtn.click();
        })()""",
        await_promise=False,
    )
    time.sleep(1.2)
    playing_readout = cdp.eval_js("document.getElementById('vinyl-time-readout').textContent", await_promise=False)
    assert playing_readout != "00:00 / 00:24", f"Vinyl timer did not advance: {playing_readout}"

    cdp.eval_js("document.getElementById('vinyl-play-btn').click()", await_promise=False)
    paused_0 = cdp.eval_js("document.getElementById('vinyl-time-readout').textContent", await_promise=False)
    time.sleep(0.6)
    paused_1 = cdp.eval_js("document.getElementById('vinyl-time-readout').textContent", await_promise=False)
    assert paused_0 == paused_1, f"Vinyl timer kept advancing after pause: {paused_0} -> {paused_1}"

    # Start vinyl again, then dynamically toggle prefers-reduced-motion: reduce
    cdp.eval_js("document.getElementById('vinyl-play-btn').click()", await_promise=False)
    time.sleep(0.1)
    assert cdp.eval_js("document.getElementById('vinyl-disc').classList.contains('is-spinning')", await_promise=False) is True

    cdp.call("Emulation.setEmulatedMedia", {
        "features": [{"name": "prefers-reduced-motion", "value": "reduce"}]
    })
    time.sleep(0.25)
    reduced_state = cdp.eval_js(
        """(() => ({
            matches: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            spinning: document.getElementById('vinyl-disc').classList.contains('is-spinning'),
            discAnimation: getComputedStyle(document.getElementById('vinyl-disc')).animationName,
            hiddenReveals: Array.from(document.querySelectorAll('[data-reveal]')).filter(
                (el) => parseFloat(getComputedStyle(el).opacity) < 0.99
            ).length,
            typewriter: document.getElementById('typewriter-role').textContent
        }))()""",
        await_promise=False,
    )
    assert (
        reduced_state["matches"] is True
        and reduced_state["spinning"] is False
        and reduced_state["discAnimation"] == "none"
        and reduced_state["hiddenReveals"] == 0
    ), f"Dynamic reduced-motion failed: {reduced_state}"

    # Verify nav pill & showcase tab indicators STILL align accurately under reduced motion
    pill_alignment = cdp.eval_js(
        """(() => {
            const workNav = document.querySelector('#primary-nav [data-nav-link="work"]');
            workNav.click();
            const toolkitTab = document.querySelector('#showcase-tabs [data-tab="toolkit"]');
            toolkitTab.click();
            const navInd = document.getElementById('nav-pill-indicator').getBoundingClientRect();
            const workRect = workNav.getBoundingClientRect();
            const tabInd = document.getElementById('tab-indicator').getBoundingClientRect();
            const tabRect = toolkitTab.getBoundingClientRect();
            return {
                navDeltaX: Math.abs(navInd.left - workRect.left),
                tabDeltaX: Math.abs(tabInd.left - tabRect.left),
                tabDeltaY: Math.abs(tabInd.top - tabRect.top)
            };
        })()""",
        await_promise=False,
    )
    assert (
        pill_alignment["navDeltaX"] <= 3.0
        and pill_alignment["tabDeltaX"] <= 3.0
        and pill_alignment["tabDeltaY"] <= 3.0
    ), f"Pill indicators misaligned under reduced motion: {pill_alignment}"


def test_curtain_reveal_and_card_tilt_reset(cdp: vp.CDPWebSocketClient, base_url: str) -> None:
    vp.set_viewport(cdp, 1440, 900, mobile=False)
    cdp.call("Emulation.setEmulatedMedia", {
        "features": [{"name": "prefers-reduced-motion", "value": "no-preference"}]
    })
    vp.navigate_and_wait(cdp, f"{base_url}/", wait_preloader=True)
    time.sleep(0.7)

    hero_state = cdp.eval_js(
        """(() => {
            const heroReveals = Array.from(document.querySelectorAll('#home [data-reveal]'));
            return {
                preloaderHidden: document.getElementById('preloader').hidden,
                total: heroReveals.length,
                visibleCount: heroReveals.filter((el) => el.classList.contains('is-visible')).length
            };
        })()""",
        await_promise=False,
    )
    assert hero_state["preloaderHidden"] is True and hero_state["total"] > 0 and hero_state["visibleCount"] == hero_state["total"], (
        f"Hero reveals did not complete after preloader curtain lift: {hero_state}"
    )

    tilt_result = cdp.eval_js(
        """(() => {
            const card = document.querySelector('#projects-grid .project-card');
            if (!card) return { missing: true };
            card.scrollIntoView({ behavior: 'instant', block: 'center' });
            card.classList.add('is-visible');
            const r = card.getBoundingClientRect();
            card.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, pointerType: 'mouse',
                clientX: r.left + r.width * 0.8, clientY: r.top + r.height * 0.2
            }));
            const duringTransform = card.style.transform;
            const duringClass = card.classList.contains('is-tilting');
            card.dispatchEvent(new PointerEvent('pointerout', {
                bubbles: true, pointerType: 'mouse', relatedTarget: document.body
            }));
            return {
                duringTransform,
                duringClass,
                afterTransform: card.style.transform,
                afterClass: card.classList.contains('is-tilting')
            };
        })()""",
        await_promise=False,
    )
    assert (
        tilt_result.get("duringClass") is True
        and "rotateX" in tilt_result.get("duringTransform", "")
        and tilt_result.get("afterTransform") == ""
        and tilt_result.get("afterClass") is False
    ), f"Card tilt lifecycle failed: {tilt_result}"


def main() -> int:
    port = vp.find_free_port()
    server = vp.ThreadingHTTPServer(("127.0.0.1", port), vp.QuietHTTPHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"

    user_data_dir = tempfile.mkdtemp(prefix="portfolio_adv_")
    cdp_port = vp.find_free_port()
    browser_exe = vp.find_browser_executable()
    cmd = [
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
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    cdp = None

    tests = [
        ("mobile_overflow_and_lanyard_drag", test_mobile_overflow_and_lanyard_drag),
        ("lanyard_drag_under_reduced_motion", test_lanyard_drag_under_reduced_motion),
        ("hash_routing_and_focus_trap", test_hash_routing_and_focus_trap),
        ("xss_and_corrupted_storage", test_xss_and_corrupted_storage),
        ("audio_timer_and_dynamic_reduced_motion", test_audio_timer_and_dynamic_reduced_motion),
        ("curtain_reveal_and_card_tilt_reset", test_curtain_reveal_and_card_tilt_reset),
    ]

    failures = 0
    try:
        ws_url = vp.wait_for_cdp_target(cdp_port)
        cdp = vp.CDPWebSocketClient(ws_url)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Network.enable")

        for name, fn in tests:
            try:
                fn(cdp, base_url)
                print(f"[PASS] {name}")
            except AssertionError as exc:
                failures += 1
                print(f"[FAIL] {name}: {exc}")

        errors, external = vp.collect_runtime_errors(cdp, base_url)
        if errors or external:
            failures += 1
            print(f"[FAIL] runtime_hygiene: errors={errors}, external={external}")
        else:
            print("[PASS] runtime_hygiene")

        return 1 if failures else 0
    finally:
        if cdp is not None:
            cdp.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        server.shutdown()
        server.server_close()
        shutil.rmtree(user_data_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
