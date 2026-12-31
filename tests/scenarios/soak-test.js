// Soak test: run a steady load over a long period to identify gradual
// performance degradation (memory leaks, connection exhaustion, etc.).
//
// Defaults: 20 virtual users for 30 minutes.
// Overrides: SOAK_VUS (safety cap 100), SOAK_DURATION (300s-3600s).

import http from 'k6/http';
import {
  getBaseUrl,
  getThresholds,
  capInt,
  clampDuration,
  requestHomepage,
  buildHandleSummary,
  summaryTrendStats,
} from '../helpers.js';

const SCENARIO = 'soak';
const baseUrl = getBaseUrl();

// Safety caps: a soak test must never exceed 100 VUs or 60 minutes.
const vus = capInt(__ENV.SOAK_VUS, 20, 100);
const duration = clampDuration(__ENV.SOAK_DURATION, 1800, 300, 3600);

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
