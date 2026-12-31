// Shared helpers for all k6 performance test scenarios.
//
// Safety note: only read-only HTTP GET requests are issued. These scenarios
// never create, update, or delete data on the target website.

import { check } from 'k6';
import { thresholds } from '../config/thresholds.js';

// Trend statistics k6 must compute so the report can show min/max/percentiles.
export const summaryTrendStats = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'];

export function getBaseUrl() {
  const raw = String(__ENV.BASE_URL || '').trim();
  if (!raw) {
    throw new Error(
      'BASE_URL is not set. Configure it via the BASE_URL repository secret or the workflow input.'
    );
  }
  if (!/^https?:\/\/[^\s]+$/i.test(raw)) {
    throw new Error('BASE_URL must be a valid absolute http:// or https:// URL.');
  }
  // Safety: refuse URLs that embed credentials so secrets never leak into logs.
  if (/:\/\/[^/@\s]+@/i.test(raw)) {
    throw new Error('BASE_URL must not contain embedded credentials.');
  }
  return raw.replace(/\/+$/, '');
}

export function getThresholds() {
  return thresholds;
}

export function toNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// Clamp an integer value into [min, max]; fall back when unset/invalid.
export function clampInt(value, min, max, fallback) {
  const v = toNumber(value, fallback);
  return Math.min(Math.max(Math.floor(v), min), max);
}

// Cap an integer value to a hard safety maximum (minimum 1).
export function capInt(value, fallback, hardMax) {
  const v = toNumber(value, fallback);
  return Math.min(Math.max(Math.floor(v), 1), hardMax);
}

// Parse a duration string such as "30s", "3m", "1h", "500ms" into seconds.
export function durationSeconds(value, fallbackSeconds) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m|h)\s*$/i.exec(String(value || ''));
  if (!m) return fallbackSeconds;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const multiplier = unit === 'ms' ? 0.001 : unit === 's' ? 1 : unit === 'm' ? 60 : 3600;
  return n * multiplier;
}

// Clamp a duration (returned as a k6 duration string) into [min, max] seconds.
export function clampDuration(value, fallbackSeconds, minSeconds, maxSeconds) {
  const secs = durationSeconds(value, fallbackSeconds);
  return `${Math.round(Math.min(Math.max(secs, minSeconds), maxSeconds))}s`;
}

// Perform a single read-only request to the homepage and verify basic health.
export function requestHomepage(http, baseUrl) {
  const res = http.get(baseUrl, {
    timeout: '10s',
    tags: { name: 'homepage' },
  });
  check(res, {
    'homepage status is 2xx or 3xx': (r) => r.status >= 200 && r.status < 400,
    'homepage response time < 5000 ms': (r) => r.timings.duration < 5000,
  });
  return res;
}

function round(value, digits = 2) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Number(n.toFixed(digits)) : null;
}

function collectThresholdResults(data) {
  const results = [];
  for (const [metricName, metric] of Object.entries(data.metrics || {})) {
    if (!metric || !metric.thresholds) continue;
    for (const [expression, result] of Object.entries(metric.thresholds)) {
      results.push({
        metric: metricName,
        expression,
        passed: Boolean(result && result.ok),
      });
    }
  }
  return results;
}

function thresholdsPassed(data) {
  return collectThresholdResults(data).every((t) => t.passed);
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function buildTextSummary(summary) {
  const lines = [];
  lines.push('');
  lines.push('====================================================');
  lines.push(` PERFORMANCE TEST SUMMARY  [${summary.scenario}]`);
  lines.push('====================================================');
  lines.push(` Target             : ${summary.target}`);
  lines.push(` Status             : ${summary.passed ? 'PASS' : 'FAIL'}`);
  lines.push(` Duration           : ${(summary.duration_ms / 1000).toFixed(1)} s`);
  lines.push('');
  lines.push(' Metrics');
  lines.push(' -------');
  lines.push(` Total requests     : ${summary.metrics.total_requests ?? 'n/a'}`);
  lines.push(` Failed requests    : ${summary.metrics.failed_requests ?? 'n/a'}`);
  lines.push(
    ` HTTP error rate    : ${
      summary.metrics.http_error_rate == null
        ? 'n/a'
        : `${(summary.metrics.http_error_rate * 100).toFixed(2)} %`
    }`
  );
  lines.push(` Requests/second    : ${summary.metrics.requests_per_second ?? 'n/a'}`);
  lines.push(` Virtual users (max): ${summary.metrics.virtual_users ?? 'n/a'}`);
  lines.push(` Avg response time  : ${summary.metrics.average_response_time_ms ?? 'n/a'} ms`);
  lines.push(` Min response time  : ${summary.metrics.minimum_response_time_ms ?? 'n/a'} ms`);
  lines.push(` Max response time  : ${summary.metrics.maximum_response_time_ms ?? 'n/a'} ms`);
  lines.push(` P90 latency        : ${summary.metrics.p90_latency_ms ?? 'n/a'} ms`);
  lines.push(` P95 latency        : ${summary.metrics.p95_latency_ms ?? 'n/a'} ms`);
  lines.push(` P99 latency        : ${summary.metrics.p99_latency_ms ?? 'n/a'} ms`);
  lines.push('');
  lines.push(' Thresholds');
  lines.push(' ----------');
  for (const t of summary.thresholds) {
    lines.push(` ${t.passed ? '[PASS]' : '[FAIL]'} ${t.metric} ${t.expression}`);
  }
  lines.push('');
  lines.push(` RESULT: ${summary.passed ? 'PASS' : 'FAIL'}`);
  lines.push('====================================================');
  return lines.join('\n');
}

// Build the k6 handleSummary function for a scenario. It writes a raw JSON
// summary (with a scenario + timestamp file name) and prints a text summary.
export function buildHandleSummary(scenario, baseUrl) {
  return function handleSummary(data) {
    const m = data.metrics || {};
    const dur = m.http_req_duration ? m.http_req_duration.values : null;
    const failed = m.http_req_failed ? m.http_req_failed.values : null;
    const reqs = m.http_reqs ? m.http_reqs.values : null;
    const vus = m.vus ? m.vus.values : null;
    const runMs = Number((data.state && data.state.testRunDurationMs) || 0);

    // The k6 rate metric exposes "passes"/"fails" with inconsistent naming
    // across versions, so derive the failed request count from the failure
    // rate instead of trusting either field directly.
    const totalRequests = reqs && reqs.count != null ? Number(reqs.count) : null;
    const errorRate = failed && failed.rate != null ? Number(failed.rate) : null;

    const metrics = {
      average_response_time_ms: round(dur && dur.avg),
      minimum_response_time_ms: round(dur && dur.min),
      maximum_response_time_ms: round(dur && dur.max),
      p90_latency_ms: round(dur && dur['p(90)']),
      p95_latency_ms: round(dur && dur['p(95)']),
      p99_latency_ms: round(dur && dur['p(99)']),
      requests_per_second: round(reqs && reqs.rate),
      total_requests: round(totalRequests, 0),
      failed_requests:
        totalRequests != null && errorRate != null
          ? round(totalRequests * errorRate, 0)
          : null,
      http_error_rate: round(errorRate, 4),
      virtual_users: round(vus && vus.max, 0),
    };

    const summary = {
      target: baseUrl,
      scenario,
      started_at: new Date(Date.now() - runMs).toISOString(),
      finished_at: new Date().toISOString(),
      duration_ms: runMs,
      metrics,
      thresholds: collectThresholdResults(data),
      passed: thresholdsPassed(data),
    };

    const runTs =
      String(__ENV.RUN_TS || '').replace(/[^0-9A-Za-z._-]/g, '') || timestamp();
    const outputs = { stdout: buildTextSummary(summary) };
    outputs[`reports/raw/${scenario}-${runTs}.json`] = JSON.stringify(summary, null, 2);
    return outputs;
  };
}
