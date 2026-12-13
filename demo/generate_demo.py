#!/usr/bin/env python3
"""Generate the live-motion 1080p30 narrated demo video for ContextWeave Forge v2.0.

Captures real headless Chromium against `src/sandbox_server.js`, showing interactive
Tarjan SCC cycle breaking, Confluence ADF AST spec drift, 2,000-trial Monte Carlo
rebalancing, SHA-256 tamper & rollback sealing, and 5-workload benchmarks muxed
with Kokoro TTS AAC audio.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import wave
from pathlib import Path
from typing import Any
from urllib.request import urlopen

from playwright.sync_api import Page, sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent

CHAPTERS: list[dict[str, str]] = [
    {
        "id": "01_tarjan_dag",
        "badge": "01 // TARJAN SCC CYCLE BREAKER & CRITICAL-PATH DAG",
        "text": (
            "Cross-project Jira sprints stall when circular blockers hide critical path "
            "risk and overload key engineers. ContextWeave Forge resolves this inside "
            "Atlassian Forge and Rovo. Running the Auth Mobile Gateway workspace invokes "
            "Tarjan strongly connected components to isolate and break the circular "
            "dependency between auth and edge teams, restoring clean topological waves."
        ),
    },
    {
        "id": "02_adf_spec_drift",
        "badge": "02 // CONFLUENCE ADF AST SPEC DRIFT & MULTI-WORKSPACE",
        "text": (
            "Silent Confluence edits create expensive release defects. ContextWeave parses "
            "Atlassian Document Format AST trees directly, detecting breaking SLA shifts "
            "from twenty-five to fifteen milliseconds and ninety-second key rotation rules "
            "before tickets drift. Switching live to PCI Ledger Settlement recomputes "
            "multi-project critical paths and spec diffs in under one millisecond."
        ),
    },
    {
        "id": "03_montecarlo_gini",
        "badge": "03 // 2,000-TRIAL MONTE CARLO & GINI BURNOUT REBALANCE",
        "text": (
            "Returning to Auth Mobile Gateway, ContextWeave runs two thousand deterministic "
            "Monte Carlo trials conditioned on critical path slack, review delays, and "
            "team Gini inequality. Reassigning two pull request reviews and one queued "
            "blocker cuts team Gini load from zero point four five to zero point one six, "
            "pulling eighty-fifth percentile delivery from twenty-six days down to sixteen."
        ),
    },
    {
        "id": "04_audit_benchmarks",
        "badge": "04 // SHA-256 MERKLE SEAL, ROLLBACK & 5-WORKLOAD BENCHMARKS",
        "text": (
            "Every Rovo recommendation is sealed into a canonical SHA-256 Merkle envelope. "
            "Simulating a single field tamper immediately triggers tamper detection, "
            "restoring verifies the seal, and compensating rollback reverts reassignments "
            "cleanly. Across five enterprise workloads and ten thousand simulated trials, "
            "ContextWeave cuts Gini inequality by seventy-five percent with one hundred "
            "percent tamper recall."
        ),
    },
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
    raise RuntimeError(f"Server did not become ready at {base_url}")


def _wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def _synthesize_kokoro_batch(
    chapters: list[dict[str, str]],
    out_dir: Path,
    tts_python: str,
    model_path: str,
    voices_path: str,
    voice: str,
    speed: float,
) -> dict[str, Path]:
    script = """
import json, sys, soundfile as sf, kokoro_onnx
from pathlib import Path
cfg = json.loads(sys.argv[1])
k = kokoro_onnx.Kokoro(cfg["model"], cfg["voices"])
out = {}
for item in cfg["chapters"]:
    samples, sr = k.create(item["text"], voice=cfg["voice"], speed=cfg["speed"], lang="en-us")
    wav_path = str(Path(cfg["out_dir"]) / f"{item['id']}.wav")
    sf.write(wav_path, samples, sr)
    out[item["id"]] = wav_path
print(json.dumps(out))
"""
    payload = json.dumps(
        {
            "model": model_path,
            "voices": voices_path,
            "voice": voice,
            "speed": speed,
            "out_dir": str(out_dir),
            "chapters": chapters,
        }
    )
    res = subprocess.run([tts_python, "-c", script, payload], capture_output=True, text=True, check=True)
    raw = json.loads(res.stdout.strip().splitlines()[-1])
    return {k: Path(v) for k, v in raw.items()}


def _synthesize_fallback_wavs(chapters: list[dict[str, str]], out_dir: Path) -> dict[str, Path]:
    out: dict[str, Path] = {}
    for ch in chapters:
        wav_path = out_dir / f"{ch['id']}.wav"
        if shutil.which("espeak-ng"):
            subprocess.run(["espeak-ng", "-w", str(wav_path), ch["text"]], check=True)
            out[ch["id"]] = wav_path
        else:
            raise RuntimeError("No TTS backend available (pass --tts-python, --kokoro-model, --kokoro-voices)")
    return out


def synthesize_narration(
    out_dir: Path,
    tts_python: str | None,
    kokoro_model: str | None,
    kokoro_voices: str | None,
    voice: str,
    speed: float,
) -> tuple[list[dict[str, Any]], Path]:
    if kokoro_model and kokoro_voices and Path(kokoro_model).is_file() and Path(kokoro_voices).is_file():
        py_bin = tts_python or sys.executable
        wav_map = _synthesize_kokoro_batch(
            CHAPTERS, out_dir, py_bin, kokoro_model, kokoro_voices, voice, speed
        )
    else:
        wav_map = _synthesize_fallback_wavs(CHAPTERS, out_dir)

    lead_in = 0.45
    gap_between = 0.45
    tail_pad = 1.20

    lead_wav = out_dir / "silence_lead.wav"
    gap_wav = out_dir / "silence_gap.wav"
    tail_wav = out_dir / "silence_tail.wav"
    for p, dur in ((lead_wav, lead_in), (gap_wav, gap_between), (tail_wav, tail_pad)):
        subprocess.run(
            ["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", str(dur), str(p)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    concat_list = out_dir / "audio_concat.txt"
    concat_lines = [f"file '{lead_wav}'"]
    timeline: list[dict[str, Any]] = []
    cursor = lead_in

    for idx, ch in enumerate(CHAPTERS):
        wp = wav_map[ch["id"]]
        dur = _wav_duration(wp)
        pad_after = tail_pad if idx == len(CHAPTERS) - 1 else gap_between
        timeline.append(
            {
                "id": ch["id"],
                "badge": ch["badge"],
                "speech_start": cursor,
                "speech_dur": dur,
                "scene_dur": dur + pad_after + (lead_in if idx == 0 else 0.0),
            }
        )
        concat_lines.append(f"file '{wp}'")
        concat_lines.append(f"file '{tail_wav if idx == len(CHAPTERS) - 1 else gap_wav}'")
        cursor += dur + pad_after

    concat_list.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")
    raw_audio = out_dir / "narration_raw.wav"
    norm_audio = out_dir / "narration_norm.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(raw_audio)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(raw_audio),
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo",
            str(norm_audio),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return timeline, norm_audio


def _install_demo_overlay(page: Page) -> None:
    page.evaluate(
        """() => {
          if (document.getElementById('__demoOverlayStyle')) return;
          const style = document.createElement('style');
          style.id = '__demoOverlayStyle';
          style.textContent = `
            #__demoCursor {
              position: fixed; left: 960px; top: 540px; width: 22px; height: 22px;
              border-radius: 50%; border: 2.5px solid #4338CA;
              background: rgba(67, 56, 202, 0.22);
              box-shadow: 0 3px 12px rgba(24, 24, 27, 0.22);
              transform: translate(-50%, -50%);
              pointer-events: none; z-index: 99999;
              transition: transform 140ms ease, background-color 140ms ease;
            }
            #__demoCursor.clicking {
              transform: translate(-50%, -50%) scale(1.55);
              background: rgba(180, 83, 9, 0.35);
            }
            #__demoChapterPill {
              position: fixed; left: 21px; bottom: 16px; z-index: 99998;
              padding: 8px 14px; border-radius: 999px;
              background: rgba(24, 24, 27, 0.92); color: #FAF8F5;
              border: 1px solid rgba(255, 255, 255, 0.18);
              font-family: 'IBM Plex Mono', monospace; font-size: 12px; font-weight: 600;
              letter-spacing: 0.04em; pointer-events: none;
              box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
            }
          `;
          document.head.appendChild(style);
          const cur = document.createElement('div');
          cur.id = '__demoCursor';
          const pill = document.createElement('div');
          pill.id = '__demoChapterPill';
          pill.textContent = '01 // TARJAN SCC CYCLE BREAKER & CRITICAL-PATH DAG';
          document.body.appendChild(cur);
          document.body.appendChild(pill);
        }"""
    )


def _set_chapter_badge(page: Page, text: str) -> None:
    page.evaluate(
        "(txt) => { const p = document.getElementById('__demoChapterPill'); if (p) p.textContent = txt; }",
        text,
    )


class DemoRecorder:
    """Real-time Playwright frame sampler synchronized 1:1 with audio timeline."""

    def __init__(self, page: Page, frames_dir: Path) -> None:
        self.page = page
        self.frames_dir = frames_dir
        self.frames: list[tuple[Path, float]] = []
        self.sim_time = 0.0
        self.last_x = 960.0
        self.last_y = 540.0

    def capture_step(self) -> float:
        t_start = time.perf_counter()
        idx = len(self.frames)
        fp = self.frames_dir / f"frame_{idx:05d}.jpg"
        self.page.screenshot(path=str(fp), type="jpeg", quality=93)
        dt = max(0.033, time.perf_counter() - t_start)
        self.frames.append((fp, dt))
        self.sim_time += dt
        return dt

    def capture_for(self, seconds: float) -> None:
        target = self.sim_time + max(0.04, seconds)
        while self.sim_time < target:
            self.capture_step()

    def capture_until(self, target_time: float) -> None:
        while self.sim_time < target_time:
            self.capture_step()

    def glide_to(self, tx: float, ty: float, glide_sec: float = 0.55) -> None:
        steps = max(4, int(glide_sec / 0.06))
        sx, sy = self.last_x, self.last_y
        for s in range(1, steps + 1):
            u = s / steps
            ease = 3 * u * u - 2 * u * u * u
            cx = sx + (tx - sx) * ease
            cy = sy + (ty - sy) * ease
            self.page.evaluate(
                """([x, y]) => {
                  const c = document.getElementById('__demoCursor');
                  if (c) { c.style.left = x + 'px'; c.style.top = y + 'px'; }
                }""",
                [cx, cy],
            )
            self.page.mouse.move(cx, cy)
            self.capture_step()
        self.last_x, self.last_y = tx, ty

    def glide_to_and_click(self, selector: str, glide_sec: float = 0.55) -> None:
        loc = self.page.locator(selector).first
        box = loc.bounding_box()
        if not box:
            loc.click()
            return
        tx = box["x"] + box["width"] / 2.0
        ty = box["y"] + box["height"] / 2.0
        self.glide_to(tx, ty, glide_sec=glide_sec)
        self.page.evaluate(
            "() => { const c = document.getElementById('__demoCursor'); if (c) c.classList.add('clicking'); }"
        )
        loc.click()
        self.capture_for(0.18)
        self.page.evaluate(
            "() => { const c = document.getElementById('__demoCursor'); if (c) c.classList.remove('clicking'); }"
        )

    def write_concat_manifest(self, manifest_path: Path, total_audio_sec: float) -> None:
        raw_total = sum(d for _, d in self.frames)
        scale = total_audio_sec / max(0.001, raw_total)
        lines: list[str] = []
        for fp, dt in self.frames:
            lines.append(f"file '{fp}'")
            lines.append(f"duration {dt * scale:.6f}")
        lines.append(f"file '{self.frames[-1][0]}'")
        manifest_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def generate_demo_video(
    output_path: Path,
    tts_python: str | None = None,
    kokoro_model: str | None = None,
    kokoro_voices: str | None = None,
    voice: str = "am_adam",
    speed: float = 1.08,
) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        ["node", "src/sandbox_server.js", "--host", "127.0.0.1", "--port", str(port)],
        cwd=str(REPO_ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        _wait_for_server(base_url)
        with tempfile.TemporaryDirectory(prefix="cw_demo_") as tmp:
            tmp_dir = Path(tmp)
            frames_dir = tmp_dir / "frames"
            frames_dir.mkdir(parents=True, exist_ok=True)

            timeline, norm_audio = synthesize_narration(
                tmp_dir, tts_python, kokoro_model, kokoro_voices, voice, speed
            )
            total_audio_sec = _wav_duration(norm_audio)

            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                ctx = browser.new_context(viewport={"width": 1920, "height": 1080})
                page = ctx.new_page()
                page.goto(f"{base_url}/web/index.html", wait_until="domcontentloaded")
                page.wait_for_selector("#cw-run-btn")
                page.wait_for_timeout(350)
                _install_demo_overlay(page)

                rec = DemoRecorder(page, frames_dir)

                # Scene 1: Clean Studio -> Run Auth Mobile Gateway -> Toggle Tarjan Cycle View
                s1_end = timeline[0]["scene_dur"]
                _set_chapter_badge(page, timeline[0]["badge"])
                rec.capture_for(1.8)
                rec.glide_to_and_click("#cw-run-btn", 0.65)
                rec.capture_for(3.0)
                rec.glide_to_and_click("#cw-toggle-cycle-btn", 0.55)
                rec.capture_for(2.5)
                rec.glide_to_and_click("#cw-toggle-cycle-btn", 0.55)
                rec.capture_until(s1_end)

                # Scene 2: ADF Spec Drift -> Switch Preset PCI Ledger -> Return to Auth Gateway
                s2_start = rec.sim_time
                s2_end = s2_start + timeline[1]["scene_dur"]
                _set_chapter_badge(page, timeline[1]["badge"])
                rec.glide_to_and_click('[data-tab="adf"]', 0.60)
                rec.capture_for(4.2)
                page.select_option("#cw-preset-select", "pciLedgerSettlement")
                rec.capture_for(3.5)
                page.select_option("#cw-preset-select", "authMobileGateway")
                rec.capture_until(s2_end)

                # Scene 3: Monte Carlo & Gini -> Toggle Baseline vs Rebalanced -> Hover Canvas Node
                s3_start = rec.sim_time
                s3_end = s3_start + timeline[2]["scene_dur"]
                _set_chapter_badge(page, timeline[2]["badge"])
                rec.glide_to_and_click('[data-tab="montecarlo"]', 0.60)
                rec.capture_for(2.5)
                rec.glide_to_and_click("#cw-toggle-rebal-btn", 0.55)
                rec.capture_for(3.2)
                rec.glide_to_and_click("#cw-toggle-rebal-btn", 0.55)
                canvas_box = page.locator("#cw-dag-canvas").bounding_box()
                if canvas_box:
                    rec.glide_to(
                        canvas_box["x"] + canvas_box["width"] * 0.42,
                        canvas_box["y"] + canvas_box["height"] * 0.52,
                        glide_sec=0.70,
                    )
                rec.capture_until(s3_end)

                # Scene 4: Audit Seal -> Tamper -> Restore -> Rollback -> Benchmarks Drawer
                s4_start = rec.sim_time
                _set_chapter_badge(page, timeline[3]["badge"])
                rec.glide_to_and_click('[data-tab="audit"]', 0.55)
                rec.capture_for(1.5)
                rec.glide_to_and_click("#cw-tamper-btn", 0.55)
                rec.capture_for(2.0)
                rec.glide_to_and_click("#cw-restore-btn", 0.55)
                rec.capture_for(1.5)
                rec.glide_to_and_click("#cw-rollback-btn", 0.55)
                rec.capture_for(1.5)
                rec.glide_to_and_click("#cw-bench-btn", 0.55)
                rec.capture_until(max(s4_start + 13.0, total_audio_sec - 2.0))
                rec.glide_to_and_click("#cw-close-drawer", 0.45)
                rec.capture_until(total_audio_sec)

                manifest = tmp_dir / "frames_concat.txt"
                rec.write_concat_manifest(manifest, total_audio_sec)
                ctx.close()
                browser.close()

            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-f",
                    "concat",
                    "-safe",
                    "0",
                    "-i",
                    str(manifest),
                    "-i",
                    str(norm_audio),
                    "-vf",
                    "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "medium",
                    "-b:v",
                    "850k",
                    "-minrate",
                    "850k",
                    "-maxrate",
                    "850k",
                    "-bufsize",
                    "1700k",
                    "-x264-params",
                    "nal-hrd=cbr",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "128k",
                    "-ar",
                    "44100",
                    "-ac",
                    "2",
                    "-movflags",
                    "+faststart",
                    "-shortest",
                    str(output_path),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    return output_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate ContextWeave Forge 1080p30 narrated demo MP4")
    parser.add_argument("--output", default=str(REPO_ROOT / "demo" / "contextweave_demo.mp4"))
    parser.add_argument("--tts-python", default=os.environ.get("CONTEXTWEAVE_TTS_PYTHON"))
    parser.add_argument("--kokoro-model", default=os.environ.get("CONTEXTWEAVE_KOKORO_MODEL"))
    parser.add_argument("--kokoro-voices", default=os.environ.get("CONTEXTWEAVE_KOKORO_VOICES"))
    parser.add_argument("--voice", default="am_adam")
    parser.add_argument("--speed", type=float, default=1.08)
    args = parser.parse_args()

    out = generate_demo_video(
        Path(args.output),
        tts_python=args.tts_python,
        kokoro_model=args.kokoro_model,
        kokoro_voices=args.kokoro_voices,
        voice=args.voice,
        speed=args.speed,
    )
    print(f"Generated demo video: {out} ({out.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
