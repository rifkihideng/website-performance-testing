#!/usr/bin/env node
// Generates a self-contained HTML performance report and a normalized JSON
// report from a raw k6 summary JSON produced by the scenario handleSummary().
//
// Usage:
//   node scripts/generate-report.js --json reports/raw/smoke-20261231-120000.json
//   node scripts/generate-report.js reports/raw/smoke-20261231-120000.json
//
// Output:
//   reports/<scenario>-<timestamp>.html
//   reports/<scenario>-<timestamp>.json

import fs from 'node:fs';
import path from 'node:path';

const SCENARIO_LABELS = {
  smoke: 'Smoke Test',
  load: 'Load Test',
  stress: 'Stress Test',
  spike: 'Spike Test',
  soak: 'Soak Test',
};

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtMs(v) {
  return v == null ? 'n/a' : `${Number(v).toFixed(2)} ms`;
}

function fmtInt(v) {
  return v == null ? 'n/a' : String(Math.round(Number(v)));
}

function fmtRate(v) {
  return v == null ? 'n/a' : `${(Number(v) * 100).toFixed(2)} %`;
}

function fmtRps(v) {
  return v == null ? 'n/a' : `${Number(v).toFixed(2)} req/s`;
}

function fmtDateTime(iso) {
  if (!iso) return 'n/a';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'n/a';
  return d.toISOString();
}

// Reuse the scenario + timestamp from the raw file name so HTML and JSON
// report names always match their source summary.
function stampFromFileName(filePath) {
  const base = path.basename(filePath, '.json');
  const m = /-(\d{8}-\d{6})$/.exec(base);
  if (m) return m[1];
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function renderHtml(summary) {
  const label = SCENARIO_LABELS[summary.scenario] || String(summary.scenario);
  const passed = Boolean(summary.passed);
  const m = summary.metrics || {};

  const metricRows = [
    ['Average response time', fmtMs(m.average_response_time_ms)],
    ['Minimum response time', fmtMs(m.minimum_response_time_ms)],
    ['Maximum response time', fmtMs(m.maximum_response_time_ms)],
    ['P90 latency', fmtMs(m.p90_latency_ms)],
    ['P95 latency', fmtMs(m.p95_latency_ms)],
    ['P99 latency', fmtMs(m.p99_latency_ms)],
    ['Requests per second (throughput)', fmtRps(m.requests_per_second)],
    ['Total requests', fmtInt(m.total_requests)],
    ['Failed requests', fmtInt(m.failed_requests)],
    ['HTTP error rate', fmtRate(m.http_error_rate)],
    ['Virtual users (max)', fmtInt(m.virtual_users)],
  ]
    .map(([k, v]) => `<tr><td>${k}</td><td class="value">${v}</td></tr>`)
    .join('');

  const thresholdRows = (summary.thresholds || [])
    .map(
      (t) => `<tr class="${t.passed ? 'pass' : 'fail'}">
        <td><code>${escapeHtml(t.metric)}</code></td>
        <td><code>${escapeHtml(t.expression)}</code></td>
        <td><span class="pill ${t.passed ? 'pass' : 'fail'}">${t.passed ? 'PASS' : 'FAIL'}</span></td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Performance Report &middot; ${escapeHtml(label)}</title>
<style>
  :root {
    --bg: #f5f7fa;
    --card: #ffffff;
    --ink: #1f2937;
    --muted: #6b7280;
    --line: #e5e7eb;
    --pass: #16a34a;
    --pass-bg: #ecfdf5;
    --fail: #dc2626;
    --fail-bg: #fef2f2;
    --accent: #4f46e5;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    background: var(--bg);
    color: var(--ink);
    line-height: 1.5;
  }
  .container { max-width: 900px; margin: 0 auto; padding: 32px 20px 64px; }
  header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; }
  h1 { font-size: 1.5rem; margin: 0; }
  .subtitle { color: var(--muted); margin: 4px 0 0; }
  .status {
    font-size: 1.15rem; font-weight: 700; letter-spacing: 0.04em;
    padding: 8px 18px; border-radius: 999px;
  }
  .status.pass { background: var(--pass-bg); color: var(--pass); border: 1px solid var(--pass); }
  .status.fail { background: var(--fail-bg); color: var(--fail); border: 1px solid var(--fail); }
  .card {
    background: var(--card); border: 1px solid var(--line); border-radius: 12px;
    padding: 20px 24px; margin-bottom: 20px; box-shadow: 0 1px 2px rgba(0,0,0,0.04);
  }
  .card h2 { font-size: 1.05rem; margin: 0 0 16px; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
  .fact { background: #fafafa; border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; }
  .fact .k { display: block; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
  .fact .v { font-weight: 600; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); font-size: 0.92rem; }
  th { color: var(--muted); font-weight: 600; text-transform: uppercase; font-size: 0.75rem; letter-spacing: 0.04em; }
  tr:last-child td { border-bottom: none; }
  td.value { font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
  .pill { padding: 3px 10px; border-radius: 999px; font-weight: 700; font-size: 0.78rem; }
  .pill.pass { background: var(--pass-bg); color: var(--pass); }
  .pill.fail { background: var(--fail-bg); color: var(--fail); }
  tr.pass td:first-child { border-left: 3px solid var(--pass); }
  tr.fail td:first-child { border-left: 3px solid var(--fail); }
  code { font-family: "Cascadia Code", Consolas, monospace; font-size: 0.85rem; }
  footer { color: var(--muted); font-size: 0.8rem; margin-top: 24px; text-align: center; }
</style>
</head>
<body>
<div class="container">
  <header>
    <div>
      <h1>Website Performance Test Report</h1>
      <p class="subtitle">${escapeHtml(label)} &middot; generated ${fmtDateTime(summary.finished_at)}</p>
    </div>
    <span class="status ${passed ? 'pass' : 'fail'}">${passed ? 'PASS' : 'FAIL'}</span>
  </header>

  <section class="card">
    <h2>Test Information</h2>
    <div class="facts">
      <div class="fact"><span class="k">Target website</span><span class="v">${escapeHtml(summary.target)}</span></div>
      <div class="fact"><span class="k">Test type</span><span class="v">${escapeHtml(label)}</span></div>
      <div class="fact"><span class="k">Started (UTC)</span><span class="v">${fmtDateTime(summary.started_at)}</span></div>
      <div class="fact"><span class="k">Finished (UTC)</span><span class="v">${fmtDateTime(summary.finished_at)}</span></div>
      <div class="fact"><span class="k">Duration</span><span class="v">${summary.duration_ms == null ? 'n/a' : `${(Number(summary.duration_ms) / 1000).toFixed(1)} s`}</span></div>
      <div class="fact"><span class="k">Quality gate</span><span class="v">${passed ? 'PASS' : 'FAIL'}</span></div>
    </div>
  </section>

  <section class="card">
    <h2>Performance Metrics</h2>
    <table>
      <thead><tr><th>Metric</th><th>Value</th></tr></thead>
      <tbody>${metricRows}</tbody>
    </table>
  </section>

  <section class="card">
    <h2>Threshold Evaluation</h2>
    <table>
      <thead><tr><th>Metric</th><th>Expression</th><th>Result</th></tr></thead>
      <tbody>${thresholdRows || '<tr><td colspan="3">No thresholds configured.</td></tr>'}</tbody>
    </table>
  </section>

  <footer>Generated by scripts/generate-report.js from raw k6 results.</footer>
</div>
</body>
</html>`;
}

function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2));
  const input = flags.json || flags.input || positional[0];
  if (!input) {
    console.error('Usage: node scripts/generate-report.js --json <path-to-k6-summary.json>');
    process.exit(2);
  }

  const inputPath = path.resolve(input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Summary file not found: ${inputPath}`);
    process.exit(1);
  }

  const summary = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const scenario = summary.scenario || 'unknown';
  const stamp = stampFromFileName(inputPath);
  const reportsDir = path.resolve('reports');
  fs.mkdirSync(reportsDir, { recursive: true });

  const jsonOut = path.join(reportsDir, `${scenario}-${stamp}.json`);
  const htmlOut = path.join(reportsDir, `${scenario}-${stamp}.html`);

  fs.writeFileSync(jsonOut, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  fs.writeFileSync(htmlOut, renderHtml(summary), 'utf8');

  console.log(`JSON report  : ${jsonOut}`);
  console.log(`HTML report  : ${htmlOut}`);
  console.log(`Quality gate : ${summary.passed ? 'PASS' : 'FAIL'}`);
}

main();
