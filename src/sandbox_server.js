/**
 * ContextWeave Forge Standalone Judge & JSON-RPC 2.0 Sandbox Server
 * Zero-dependency Node HTTP server hosting the Editorial Graph Studio cockpit,
 * REST solver APIs, and JSON-RPC 2.0 Rovo/Forge endpoints for local evaluation.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { computeSprintBriefing } from "./index.js";
import { solveJiraDependencyDag } from "./jira_dag_solver.js";
import { diffConfluenceAdfTrees, reconcileSpecAndJiraAc } from "./confluence_adf_diff.js";
import { optimizeSprintReassignments, runSprintMonteCarlo } from "./sprint_monte_carlo.js";
import {
  AuditReceiptStore,
  ROVO_ACTION_SCHEMAS,
  rollbackActionReceipt,
  routeRovoAction,
  verifyAuditContextReceipt
} from "./rovo_action_router.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const MIME_TYPES = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
});

export const ENTERPRISE_SCENARIOS = {
  authMobileGateway: {
    id: "authMobileGateway",
    label: "Auth Mobile Gateway",
    sprintId: "SPRINT-42-MOBILE-AUTH",
    sprintDays: 18,
    startDate: "2026-12-14T09:00:00Z",
    issues: [
      {
        key: "AUTH-101",
        project: "AUTH",
        summary: "OAuth PKCE token refresh deadlock in mobile gateway",
        priority: "critical",
        status: "Blocked",
        storyPoints: 5,
        assignee: "Maya",
        blockedBy: ["AUTH-102", "EDGE-204"],
        updatedAt: "2026-12-01T09:00:00Z",
        syncedSpecVersion: 2,
        acceptanceCriteria:
          "Enforce 25ms p95 gateway handshake, keyboard tab order, focus-visible ring, 4.5:1 contrast, aria-live error alert."
      },
      {
        key: "AUTH-102",
        project: "AUTH",
        summary: "Rotate signing key cache across edge regions",
        priority: "high",
        status: "In Progress",
        storyPoints: 3,
        assignee: "Maya",
        blockedBy: ["EDGE-204", "AUTH-103"],
        updatedAt: "2026-12-02T10:00:00Z",
        syncedSpecVersion: 3,
        acceptanceCriteria: "Document key rollover error states and 300s cache TTL."
      },
      {
        key: "EDGE-204",
        project: "EDGE",
        summary: "Synchronize edge JWKS revocation broadcast",
        priority: "high",
        status: "Blocked",
        storyPoints: 3,
        assignee: "Maya",
        blockedBy: ["AUTH-101"],
        updatedAt: "2026-12-02T11:00:00Z",
        syncedSpecVersion: 2,
        acceptanceCriteria: "Broadcast revocation events across edge POPs with retry."
      },
      {
        key: "AUTH-103",
        project: "AUTH",
        summary: "Provision KMS audit event stream",
        priority: "medium",
        status: "Done",
        storyPoints: 2,
        assignee: "Devon",
        blockedBy: [],
        updatedAt: "2026-12-03T12:00:00Z",
        syncedSpecVersion: 4,
        acceptanceCriteria:
          "Include 44x44px touch target, keyboard shortcut, focus state, aria label, and 4.5:1 contrast."
      },
      {
        key: "MOB-309",
        project: "MOB",
        summary: "Biometric fallback prompt on expired refresh token",
        priority: "high",
        status: "To Do",
        storyPoints: 3,
        assignee: "Priya",
        blockedBy: ["AUTH-101"],
        updatedAt: "2026-12-03T15:00:00Z",
        syncedSpecVersion: 4,
        acceptanceCriteria:
          "Must support keyboard tab order, focus-visible ring, 4.5:1 contrast, aria-live prompt, and 44x44px touch target."
      },
      {
        key: "SEC-412",
        project: "SEC",
        summary: "Replay protection nonce window verification",
        priority: "medium",
        status: "To Do",
        storyPoints: 2,
        assignee: "Elena",
        blockedBy: ["AUTH-102"],
        updatedAt: "2026-12-03T16:00:00Z",
        syncedSpecVersion: 3,
        acceptanceCriteria: "Reject expired nonce replay within 15ms p95."
      }
    ],
    pullRequests: [
      {
        id: "PR-481",
        title: "Fix token refresh mutex",
        issueKey: "AUTH-101",
        author: "Maya",
        reviewers: ["Maya", "Devon"],
        ageHours: 54,
        approvals: 0,
        requiredApprovals: 2,
        ciFailing: true
      },
      {
        id: "PR-486",
        title: "Key cache TTL backoff",
        issueKey: "AUTH-102",
        author: "Maya",
        reviewers: ["Maya"],
        ageHours: 29,
        approvals: 0,
        requiredApprovals: 1,
        ciFailing: false
      }
    ],
    specs: [
      {
        pageId: "CONF-88",
        title: "Mobile Session Security & Auth Architecture",
        version: 4,
        updatedAt: "2026-12-09T16:00:00Z",
        linkedIssues: ["AUTH-101", "AUTH-102"],
        previousAdf: {
          type: "doc",
          version: 1,
          content: [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Gateway Latency SLA" }] },
            {
              type: "paragraph",
              content: [{ type: "text", text: "OAuth refresh gateway MUST complete within 25ms p95 under 500 rps." }]
            },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Key cache TTL is 300s " },
                { type: "status", attrs: { text: "STABLE", color: "green" } }
              ]
            }
          ]
        },
        adf: {
          type: "doc",
          version: 1,
          content: [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Gateway Latency SLA" }] },
            {
              type: "paragraph",
              content: [{ type: "text", text: "OAuth refresh gateway MUST complete within 15ms p95 under 1200 rps." }]
            },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Key cache TTL MUST rotate every 90s with KMS audit proof " },
                { type: "status", attrs: { text: "BREAKING", color: "red" } }
              ]
            },
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "PKCE verifier MUST enforce 44x44px touch targets and focus-visible states." }]
                    }
                  ]
                }
              ]
            }
          ]
        }
      }
    ],
    team: [
      { name: "Maya", role: "Staff Auth Eng", openIssues: 5, pendingReviews: 4, contextSwitches: 6, afterHoursCommits: 3 },
      { name: "Devon", role: "Platform Eng", openIssues: 1, pendingReviews: 1, contextSwitches: 1, afterHoursCommits: 0 },
      { name: "Priya", role: "Mobile UI Eng", openIssues: 2, pendingReviews: 1, contextSwitches: 2, afterHoursCommits: 0 },
      { name: "Elena", role: "Security Eng", openIssues: 1, pendingReviews: 0, contextSwitches: 1, afterHoursCommits: 0 }
    ]
  },
  pciLedgerSettlement: {
    id: "pciLedgerSettlement",
    label: "PCI Ledger Settlement",
    sprintId: "SPRINT-43-PCI-LEDGER",
    sprintDays: 14,
    startDate: "2026-12-14T09:00:00Z",
    issues: [
      {
        key: "FIN-201",
        project: "FIN",
        summary: "Idempotent double-entry settlement commit",
        priority: "critical",
        status: "Blocked",
        storyPoints: 5,
        assignee: "Liam",
        blockedBy: ["FIN-202", "KMS-110"],
        updatedAt: "2026-12-05T10:00:00Z",
        syncedSpecVersion: 2,
        acceptanceCriteria: "Enforce idempotency key within 40ms p95, keyboard shortcuts, and aria-live ledger status."
      },
      {
        key: "FIN-202",
        project: "FIN",
        summary: "Escrow hold release reconciliation worker",
        priority: "high",
        status: "In Progress",
        storyPoints: 3,
        assignee: "Liam",
        blockedBy: ["KMS-110"],
        updatedAt: "2026-12-06T09:00:00Z",
        syncedSpecVersion: 3,
        acceptanceCriteria: "Verify settlement batch hash before commit."
      },
      {
        key: "KMS-110",
        project: "KMS",
        summary: "HSM envelope signature rotation hook",
        priority: "high",
        status: "In Progress",
        storyPoints: 2,
        assignee: "Nadia",
        blockedBy: [],
        updatedAt: "2026-12-06T11:00:00Z",
        syncedSpecVersion: 3,
        acceptanceCriteria: "Support keyboard access, focus ring, 4.5:1 contrast, aria label, and 44x44px trigger."
      },
      {
        key: "AUD-304",
        project: "AUD",
        summary: "Immutable GL snapshot export for compliance",
        priority: "medium",
        status: "To Do",
        storyPoints: 3,
        assignee: "Tariq",
        blockedBy: ["FIN-201"],
        updatedAt: "2026-12-07T08:00:00Z",
        syncedSpecVersion: 3,
        acceptanceCriteria: "Export signed JSON bundle with keyboard navigation and 4.5:1 contrast."
      }
    ],
    pullRequests: [
      {
        id: "PR-612",
        title: "Escrow two-phase release guard",
        issueKey: "FIN-201",
        author: "Liam",
        reviewers: ["Liam", "Nadia"],
        ageHours: 42,
        approvals: 1,
        requiredApprovals: 2,
        ciFailing: false
      }
    ],
    specs: [
      {
        pageId: "CONF-142",
        title: "PCI Settlement & Escrow Ledger Specification",
        version: 3,
        updatedAt: "2026-12-10T14:00:00Z",
        linkedIssues: ["FIN-201", "FIN-202"],
        previousAdf: {
          type: "doc",
          version: 1,
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Idempotent settlement MUST commit within 40ms p95." }]
            }
          ]
        },
        adf: {
          type: "doc",
          version: 1,
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Idempotent settlement MUST commit within 20ms p95 with SHA-256 receipt." }]
            }
          ]
        }
      }
    ],
    team: [
      { name: "Liam", role: "Payments Lead", openIssues: 5, pendingReviews: 3, contextSwitches: 5, afterHoursCommits: 2 },
      { name: "Nadia", role: "Crypto Infra", openIssues: 2, pendingReviews: 1, contextSwitches: 1, afterHoursCommits: 0 },
      { name: "Tariq", role: "Compliance Eng", openIssues: 1, pendingReviews: 0, contextSwitches: 1, afterHoursCommits: 0 }
    ]
  },
  wcagDesignRollout: {
    id: "wcagDesignRollout",
    label: "WCAG Design Rollout",
    sprintId: "SPRINT-44-DESIGN-WCAG",
    sprintDays: 10,
    startDate: "2026-12-14T09:00:00Z",
    issues: [
      {
        key: "DS-501",
        project: "DS",
        summary: "Accessible combobox drawer with roving tabindex",
        priority: "high",
        status: "In Progress",
        storyPoints: 3,
        assignee: "Sora",
        blockedBy: ["DS-502"],
        updatedAt: "2026-12-08T10:00:00Z",
        syncedSpecVersion: 2,
        acceptanceCriteria: "Support keyboard escape, focus-visible ring, 4.5:1 contrast, aria-live region, and 44x44px hit targets."
      },
      {
        key: "DS-502",
        project: "DS",
        summary: "Tokenize high-contrast ink & hairline borders",
        priority: "medium",
        status: "Done",
        storyPoints: 2,
        assignee: "Mina",
        blockedBy: [],
        updatedAt: "2026-12-08T12:00:00Z",
        syncedSpecVersion: 2,
        acceptanceCriteria: "Validate 4.5:1 contrast, focus state, aria labels, keyboard tab order, and 44x44px controls."
      },
      {
        key: "APP-812",
        project: "APP",
        summary: "Migrate Jira issue panel tabs to new combobox",
        priority: "high",
        status: "To Do",
        storyPoints: 3,
        assignee: "Kenji",
        blockedBy: ["DS-501"],
        updatedAt: "2026-12-09T09:00:00Z",
        syncedSpecVersion: 1,
        acceptanceCriteria: "Display tabs inside issue panel."
      }
    ],
    pullRequests: [
      {
        id: "PR-705",
        title: "Combobox ARIA live region updates",
        issueKey: "DS-501",
        author: "Sora",
        reviewers: ["Mina"],
        ageHours: 14,
        approvals: 1,
        requiredApprovals: 1,
        ciFailing: false
      }
    ],
    specs: [
      {
        pageId: "CONF-219",
        title: "Atlassian Custom UI WCAG 2.2 AA Standards",
        version: 2,
        updatedAt: "2026-12-10T10:00:00Z",
        linkedIssues: ["DS-501", "APP-812"],
        adf: {
          type: "doc",
          version: 1,
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "All Custom UI panels MUST enforce 44x44px touch targets and 4.5:1 contrast." }]
            }
          ]
        }
      }
    ],
    team: [
      { name: "Sora", role: "Design Systems", openIssues: 2, pendingReviews: 1, contextSwitches: 2, afterHoursCommits: 0 },
      { name: "Mina", role: "A11y Specialist", openIssues: 1, pendingReviews: 2, contextSwitches: 1, afterHoursCommits: 0 },
      { name: "Kenji", role: "Forge Frontend", openIssues: 2, pendingReviews: 1, contextSwitches: 2, afterHoursCommits: 0 }
    ]
  }
};

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 2 * 1024 * 1024) {
        reject(new Error("Payload exceeds 2MB limit"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on("error", reject);
  });
}

function serveStaticFile(res, urlPath) {
  const cleanPath = urlPath.split("?")[0];
  let rel = cleanPath === "/" ? "index.html" : cleanPath.replace(/^\/+/, "");
  if (rel === "web" || rel === "web/") {
    rel = "web/index.html";
  }
  const resolved = path.resolve(REPO_ROOT, rel);
  if (!resolved.startsWith(REPO_ROOT)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    sendJson(res, 404, { error: `Not found: ${cleanPath}` });
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": contentType });
  fs.createReadStream(resolved).pipe(res);
}

export function createSandboxServer() {
  const auditStore = new AuditReceiptStore();

  const server = http.createServer(async (req, res) => {
    const method = req.method || "GET";
    const urlPath = (req.url || "/").split("?")[0];

    try {
      if (method === "GET" && urlPath === "/healthz") {
        sendJson(res, 200, {
          ok: true,
          service: "contextweave-forge",
          version: "2.0.0",
          runtime: process.version,
          actions: Object.keys(ROVO_ACTION_SCHEMAS),
          sealedReceipts: auditStore.list().length
        });
        return;
      }

      if (method === "GET" && urlPath === "/api/presets") {
        sendJson(res, 200, {
          ok: true,
          presets: Object.values(ENTERPRISE_SCENARIOS)
        });
        return;
      }

      if (method === "GET" && urlPath === "/api/benchmarks") {
        const benchPath = path.join(REPO_ROOT, "artifacts", "benchmark_results.json");
        if (fs.existsSync(benchPath)) {
          const parsed = JSON.parse(fs.readFileSync(benchPath, "utf8"));
          sendJson(res, 200, parsed);
          return;
        }
        sendJson(res, 404, { error: "Benchmark results not yet generated." });
        return;
      }

      if (method === "POST" && urlPath === "/api/briefing") {
        const body = await readJsonBody(req);
        const briefing = await computeSprintBriefing(body);
        auditStore.record(briefing.auditSeal);
        sendJson(res, 200, briefing);
        return;
      }

      if (method === "POST" && urlPath === "/api/dag/solve") {
        const body = await readJsonBody(req);
        sendJson(res, 200, solveJiraDependencyDag(body));
        return;
      }

      if (method === "POST" && urlPath === "/api/adf/diff") {
        const body = await readJsonBody(req);
        if (body.baseAdf && body.targetAdf) {
          sendJson(res, 200, diffConfluenceAdfTrees(body.baseAdf, body.targetAdf));
          return;
        }
        sendJson(res, 200, reconcileSpecAndJiraAc(body.spec || body, body.issues || []));
        return;
      }

      if (method === "POST" && urlPath === "/api/montecarlo") {
        const body = await readJsonBody(req);
        const mc = runSprintMonteCarlo(body, { trials: Number(body.trials || 2000), seed: Number(body.seed || 20261222) });
        const rebal = optimizeSprintReassignments(body, { trials: Number(body.trials || 2000), seed: Number(body.seed || 20261222) });
        sendJson(res, 200, { simulation: mc, optimization: rebal });
        return;
      }

      if (method === "POST" && urlPath === "/api/rovo/action") {
        const body = await readJsonBody(req);
        const out = await routeRovoAction(body.action, body.payload || body, { store: auditStore });
        sendJson(res, out.ok ? 200 : 400, out);
        return;
      }

      if (method === "POST" && urlPath === "/api/audit/verify") {
        const body = await readJsonBody(req);
        sendJson(res, 200, verifyAuditContextReceipt(body.receipt || body));
        return;
      }

      if (method === "POST" && urlPath === "/api/audit/rollback") {
        const body = await readJsonBody(req);
        const receipt = rollbackActionReceipt(body.receipt || body.receiptId, auditStore);
        sendJson(res, 200, receipt);
        return;
      }

      if (method === "POST" && urlPath === "/rpc") {
        const rpc = await readJsonBody(req);
        const id = rpc.id ?? null;
        const rpcMethod = String(rpc.method || "");
        const params = rpc.params || {};

        if (rpcMethod === "initialize") {
          sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: {
              protocolVersion: "2025-03-26",
              serverInfo: { name: "contextweave-forge", version: "2.0.0" },
              actions: Object.values(ROVO_ACTION_SCHEMAS)
            }
          });
          return;
        }

        if (rpcMethod === "rovo/call") {
          const out = await routeRovoAction(params.action, params.input || {}, { store: auditStore });
          sendJson(res, 200, { jsonrpc: "2.0", id, result: out });
          return;
        }

        if (rpcMethod === "audit/verify") {
          sendJson(res, 200, { jsonrpc: "2.0", id, result: verifyAuditContextReceipt(params.receipt) });
          return;
        }

        sendJson(res, 200, {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown JSON-RPC method: ${rpcMethod}` }
        });
        return;
      }

      if (method === "GET") {
        serveStaticFile(res, urlPath);
        return;
      }

      sendJson(res, 405, { error: `Method not allowed: ${method}` });
    } catch (err) {
      sendJson(res, 500, { error: err?.message || "Internal server error" });
    }
  });

  return { server, auditStore };
}

export async function startSandboxServer({ host = "127.0.0.1", port = 8787 } = {}) {
  const { server, auditStore } = createSandboxServer();
  await new Promise((resolve) => server.listen(port, host, resolve));
  const address = server.address();
  return { server, auditStore, host: address.address, port: address.port };
}

async function runCli() {
  const args = process.argv.slice(2);
  if (args.includes("--selftest")) {
    const started = await startSandboxServer({ host: "127.0.0.1", port: 0 });
    try {
      const base = `http://127.0.0.1:${started.port}`;
      const hz = await fetch(`${base}/healthz`).then((r) => r.json());
      const brief = await fetch(`${base}/api/briefing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ENTERPRISE_SCENARIOS.authMobileGateway)
      }).then((r) => r.json());
      if (!hz.ok || !brief.auditSeal?.merkleRoot) {
        throw new Error("Self-test failed health or briefing verification");
      }
      console.log(
        JSON.stringify({
          selftest: "PASS",
          port: started.port,
          cycleBreaks: brief.contextGraph.cycleBreaks.length,
          p85Days: brief.monteCarlo.p85Days,
          merkleRoot: brief.auditSeal.merkleRoot
        })
      );
      return;
    } finally {
      await new Promise((r) => started.server.close(r));
    }
  }

  let port = Number(process.env.PORT || 8787);
  let host = "127.0.0.1";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--port" && args[i + 1]) port = Number(args[i + 1]);
    if (args[i] === "--host" && args[i + 1]) host = args[i + 1];
  }

  const started = await startSandboxServer({ host, port });
  console.log(`ContextWeave Forge Judge Server listening at http://${started.host}:${started.port}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
