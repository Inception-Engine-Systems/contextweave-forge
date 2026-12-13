#!/usr/bin/env python3
"""Verify ContextWeave Forge v2.0 UI across 7 viewports using headless Chromium."""

from __future__ import annotations

import json
import socket
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent

VIEWPORTS = [
    ("mobile_360x640", 360, 640, "/"),
    ("mobile_390x844", 390, 844, "/web/index.html"),
    ("mobile_landscape_844x390", 844, 390, "/web/index.html"),
    ("tablet_768x1024", 768, 1024, "/web/index.html"),
    ("desktop_1280x800", 1280, 800, "/web/index.html"),
    ("desktop_1920x1080", 1920, 1080, "/web/index.html"),
    ("desktop_4k_3840x2160", 3840, 2160, "/"),
]


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _wait_for_server(base_url: str, timeout_s: float = 15.0) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            with urlopen(f"{base_url}/healthz", timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError(f"Sandbox server failed to respond at {base_url}/healthz")


def run_e2e() -> dict:
    t0 = time.monotonic()
    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        ["node", "src/sandbox_server.js", "--host", "127.0.0.1", "--port", str(port)],
        cwd=str(REPO_ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    console_errors: list[str] = []
    page_errors: list[str] = []
    local_failed_requests: list[str] = []
    viewport_results: list[dict] = []
    assertions: list[dict] = []

    try:
        _wait_for_server(base_url)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            for name, width, height, route in VIEWPORTS:
                ctx = browser.new_context(viewport={"width": width, "height": height})
                page = ctx.new_page()
                vp_console: list[str] = []
                vp_page_err: list[str] = []

                page.on(
                    "console",
                    lambda msg, bucket=vp_console: bucket.append(msg.text)
                    if msg.type == "error"
                    else None,
                )
                page.on("pageerror", lambda err, bucket=vp_page_err: bucket.append(str(err)))
                page.on(
                    "requestfailed",
                    lambda req: local_failed_requests.append(f"{req.url}: {req.failure}")
                    if req.url.startswith(base_url)
                    else None,
                )

                page.goto(f"{base_url}{route}", wait_until="domcontentloaded")
                page.wait_for_selector("#cw-run-btn")
                page.click("#cw-run-btn")
                page.wait_for_function(
                    "() => document.getElementById('cw-metric-health')?.textContent !== 'Awaiting'"
                )
                page.wait_for_timeout(150)

                metrics = page.evaluate(
                    """() => {
                      const header = document.querySelector('.cw-header');
                      const btns = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent !== null);
                      const minTouchBtnH = btns.length ? Math.min(...btns.map(b => b.getBoundingClientRect().height)) : 0;
                      return {
                        innerWidth: window.innerWidth,
                        innerHeight: window.innerHeight,
                        scrollWidth: document.documentElement.scrollWidth,
                        scrollHeight: document.documentElement.scrollHeight,
                        headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
                        minTouchBtnH: Math.round(minTouchBtnH),
                        health: document.getElementById('cw-metric-health')?.textContent || '',
                        p85: document.getElementById('cw-metric-p85')?.textContent || '',
                        gini: document.getElementById('cw-metric-gini')?.textContent || '',
                        seal: document.getElementById('cw-metric-seal')?.textContent || ''
                      };
                    }"""
                )

                passed_vp = (
                    metrics["scrollWidth"] <= metrics["innerWidth"]
                    and metrics["scrollHeight"] <= metrics["innerHeight"]
                    and metrics["minTouchBtnH"] >= 44
                    and len(vp_console) == 0
                    and len(vp_page_err) == 0
                )
                console_errors.extend(vp_console)
                page_errors.extend(vp_page_err)
                viewport_results.append(
                    {
                        "viewport": name,
                        "width": width,
                        "height": height,
                        "url": route,
                        "passed": passed_vp,
                        **metrics,
                        "consoleErrors": vp_console,
                        "pageErrors": vp_page_err,
                    }
                )
                ctx.close()

            # Full functional user-journey assertions at 1280x800
            ctx = browser.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
            page = ctx.new_page()
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            page.goto(f"{base_url}/web/index.html", wait_until="domcontentloaded")
            page.wait_for_selector("#cw-run-btn")
            initial_health = page.locator("#cw-metric-health").inner_text()
            assertions.append({"name": "pristine_first_time_slate", "passed": initial_health == "Awaiting"})

            page.click("#cw-run-btn")
            page.wait_for_function("() => document.getElementById('cw-metric-seal')?.textContent === 'SEALED'")
            p85_val = page.locator("#cw-metric-p85").inner_text()
            assertions.append({"name": "tarjan_dag_and_montecarlo_run", "passed": p85_val.endswith("d")})

            page.click('[data-tab="adf"]')
            adf_text = page.locator("#cw-detail-list").inner_text()
            assertions.append({"name": "adf_spec_drift_tab", "passed": "CONF-88" in adf_text})

            page.click('[data-tab="montecarlo"]')
            mc_text = page.locator("#cw-detail-list").inner_text()
            assertions.append({"name": "monte_carlo_and_gini_tab", "passed": "2,000-Trial Monte Carlo" in mc_text})

            page.click('[data-tab="audit"]')
            page.click("#cw-tamper-btn")
            tamper_seal = page.locator("#cw-metric-seal").inner_text()
            page.click("#cw-restore-btn")
            restored_seal = page.locator("#cw-metric-seal").inner_text()
            page.click("#cw-rollback-btn")
            rb_seal = page.locator("#cw-metric-seal").inner_text()
            assertions.append(
                {
                    "name": "tamper_restore_and_compensating_rollback",
                    "passed": tamper_seal == "TAMPERED" and restored_seal == "SEALED" and rb_seal == "ROLLED BACK",
                }
            )

            page.click("#cw-bench-btn")
            drawer_open = page.locator("#cw-drawer-backdrop.open").count() == 1
            page.click("#cw-close-drawer")
            drawer_closed = page.locator("#cw-drawer-backdrop.open").count() == 0
            assertions.append({"name": "benchmarks_drawer_toggle", "passed": drawer_open and drawer_closed})

            with page.expect_download() as dl_info:
                page.click("#cw-export-btn")
            dl = dl_info.value
            assertions.append(
                {
                    "name": "export_proof_bundle_json",
                    "passed": dl.suggested_filename == "contextweave-sprint-briefing.json",
                }
            )

            page.click("#cw-reset-btn")
            reset_health = page.locator("#cw-metric-health").inner_text()
            assertions.append({"name": "reset_clean_slate", "passed": reset_health == "Awaiting"})

            ctx.close()
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    all_ok = (
        all(v["passed"] for v in viewport_results)
        and all(a["passed"] for a in assertions)
        and len(console_errors) == 0
        and len(page_errors) == 0
        and len(local_failed_requests) == 0
    )

    receipt = {
        "schema_version": "2.0.0",
        "project": "contextweave-forge",
        "contest_id": "codegeist-2026",
        "passed": all_ok,
        "non_synthetic": True,
        "browser": "chromium-headless",
        "measured_at_utc": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "duration_ms": round((time.monotonic() - t0) * 1000.0, 1),
        "console_errors": console_errors,
        "page_errors": page_errors,
        "local_failed_requests": local_failed_requests,
        "viewports_tested": viewport_results,
        "assertions": assertions,
    }
    return receipt


if __name__ == "__main__":
    receipt = run_e2e()
    out_path = REPO_ROOT / "artifacts" / "playwright_e2e_receipt.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(
        json.dumps(
            {
                "passed": receipt["passed"],
                "viewports": len(receipt["viewports_tested"]),
                "assertions_passed": sum(1 for a in receipt["assertions"] if a["passed"]),
                "assertions_total": len(receipt["assertions"]),
                "console_errors": len(receipt["console_errors"]),
            }
        )
    )
    sys.exit(0 if receipt["passed"] else 1)
