#!/usr/bin/env python3
"""Deterministic depth experiment for codegeist-2026 (ContextWeave Forge).

Runs the real `node --test` suite, then recomputes headline aggregates from the
per-workload rows of benchmarks/benchmark_results.json and cross-checks them
against the file's own summary and the Playwright E2E receipt. Writes an honest
receipt to artifacts/depth_eval_receipt.json. Existing assets are only read.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def _load(rel: str) -> dict:
    p = ROOT / rel
    return json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {}


def run_tests(timeout: int) -> dict:
    try:
        proc = subprocess.run(["node", "--test", "tests/contextweave.test.js"], cwd=str(ROOT),
                              capture_output=True, text=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as exc:
        return {"ran": False, "error": str(exc)[:200], "pass": 0, "fail": 0}
    out = proc.stdout + proc.stderr
    def grab(k: str) -> int:
        m = re.search(rf"^# {k} (\d+)", out, re.M)
        return int(m.group(1)) if m else 0
    return {"ran": True, "returncode": proc.returncode, "pass": grab("pass"), "fail": grab("fail"), "tests": grab("tests")}


def audit_benchmarks() -> dict:
    bench = _load("benchmarks/benchmark_results.json")
    rows = bench.get("workloads", [])
    if not rows:
        return {"present": False}
    n = len(rows)
    gb = sum(r["giniBefore"] for r in rows) / n
    ga = sum(r["giniAfter"] for r in rows) / n
    ob = sum(r["onTimeProbBeforePct"] for r in rows) / n
    oa = sum(r["onTimeProbAfterPct"] for r in rows) / n
    s = bench.get("summary", {})
    consistent = (abs(gb - s.get("avg_gini_before", -1)) < 0.002 and abs(ga - s.get("avg_gini_after", -1)) < 0.002
                  and abs(oa - s.get("avg_ontime_after_pct", -1)) < 0.2 and n == s.get("workloads_evaluated"))
    return {"present": True, "workloads": n, "avg_gini_before": round(gb, 4), "avg_gini_after": round(ga, 4),
            "gini_reduction_pct": round(100.0 * (gb - ga) / gb, 2), "avg_ontime_before_pct": round(ob, 2),
            "avg_ontime_after_pct": round(oa, 2), "summary_consistent": bool(consistent),
            "all_seals_verified": all(r.get("intactSealVerified") and r.get("rollbackVerified") for r in rows)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--budget-sec", type=int, default=30)
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    t0 = time.perf_counter()
    tests = run_tests(max(10, args.budget_sec))
    bench = audit_benchmarks()
    e2e = _load("artifacts/playwright_e2e_receipt.json")
    passed = bool(tests.get("ran") and tests.get("fail") == 0 and tests.get("pass", 0) > 0
                  and bench.get("summary_consistent") and bench.get("all_seals_verified"))
    score = tests["pass"] / tests["tests"] if tests.get("tests") else 0.0
    res = {"schema_version": "1.0.0", "competition_id": "codegeist-2026", "direction": "max", "passed": passed,
           "kept": False, "kind": "unit_tests_plus_benchmark_consistency", "before_score": 0.0,
           "after_score": round(score, 6), "unit_tests": tests, "benchmarks": bench,
           "playwright_e2e_passed": bool(e2e.get("passed")), "sota_deconstruction_present": (ROOT / "SOTA_DECONSTRUCTION.md").is_file(),
           "measured_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
           "elapsed_sec": round(time.perf_counter() - t0, 3)}
    (ROOT / "artifacts").mkdir(exist_ok=True)
    (ROOT / "artifacts" / "depth_eval_receipt.json").write_text(json.dumps(res, indent=2, sort_keys=True), encoding="utf-8")
    print(json.dumps(res, sort_keys=True))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
