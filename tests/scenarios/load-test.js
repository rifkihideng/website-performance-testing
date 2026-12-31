// Load test: measure performance under normal expected load.
//
// Defaults: 25 virtual users for 3 minutes.
// Overrides: LOAD_VUS (10-50), LOAD_DURATION (120s-300s).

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

const SCENARIO = 'load';
const baseUrl = getBaseUrl();

const vus = clampInt(__ENV.LOAD_VUS, 10, 50, 25);
const duration = clampDuration(__ENV.LOAD_DURATION, 180, 120, 300);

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
