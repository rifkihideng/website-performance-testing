// Central, configurable performance thresholds ("quality gates") shared by
// every k6 scenario.
//
// Default budgets:
//   - P95 latency < 500 ms
//   - P99 latency < 1000 ms
//   - HTTP failure rate < 1% (0.01)
//
// Every value can be overridden at runtime through environment variables so the
// same scenario scripts can be reused for different targets and budgets without
// touching any source code:
//   THRESHOLD_P95_MS       -> P95 latency budget in milliseconds
//   THRESHOLD_P99_MS       -> P99 latency budget in milliseconds
//   THRESHOLD_FAILURE_RATE -> HTTP failure rate budget (fraction, e.g. 0.02)

function toNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

const p95Ms = toNumber(__ENV.THRESHOLD_P95_MS, 500);
const p99Ms = toNumber(__ENV.THRESHOLD_P99_MS, 1000);
const failureRate = toNumber(__ENV.THRESHOLD_FAILURE_RATE, 0.01);

const thresholds = {
  http_req_duration: [`p(95)<${p95Ms}`, `p(99)<${p99Ms}`],
  http_req_failed: [`rate<${failureRate}`],
};

export { thresholds, p95Ms, p99Ms, failureRate };
