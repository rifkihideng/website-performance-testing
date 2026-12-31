// Smoke test: minimal load to verify the target website is reachable and
// responds within an acceptable time.
//
// Defaults: 2 virtual users for 30 seconds.
// Overrides: SMOKE_VUS (1-2), SMOKE_DURATION (10s-120s).

import http from 'k6/http';
import {
  getBaseUrl,
  getThresholds,
  clampInt,
  clampDuration,
  requestHomepage,
  buildHandleSummary,
  summaryTrendStats,
} from '../helpers.js';

const SCENARIO = 'smoke';
const baseUrl = getBaseUrl();

const vus = clampInt(__ENV.SMOKE_VUS, 1, 2, 2);
const duration = clampDuration(__ENV.SMOKE_DURATION, 30, 10, 120);

export const options = {
  vus,
  duration,
  thresholds: getThresholds(),
  summaryTrendStats,
};

export default function () {
  requestHomepage(http, baseUrl);
}

export function handleSummary(data) {
  return buildHandleSummary(SCENARIO, baseUrl)(data);
}
