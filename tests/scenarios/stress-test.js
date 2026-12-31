// Stress test: gradually increase virtual users until the target degrades, to
// find the breaking point and identify bottlenecks.
//
// Defaults: ramp to 100 VUs over 4 minutes, hold for 2 minutes, cooldown.
// Overrides: STRESS_MAX_VUS (safety cap 500), STRESS_RAMP_DURATION,
//            STRESS_HOLD_DURATION.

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

const SCENARIO = 'stress';
const baseUrl = getBaseUrl();

// Absolute safety cap: a stress test must never exceed 500 VUs.
const maxVus = capInt(__ENV.STRESS_MAX_VUS, 100, 500);
const rampDuration = clampDuration(__ENV.STRESS_RAMP_DURATION, 240, 30, 900);
const holdDuration = clampDuration(__ENV.STRESS_HOLD_DURATION, 120, 30, 900);

const stages = [
  { duration: '30s', target: Math.max(1, Math.round(maxVus * 0.1)) }, // warm-up
  { duration: rampDuration, target: maxVus }, // gradual increase
  { duration: holdDuration, target: maxVus }, // hold at peak
  { duration: '30s', target: 0 }, // cooldown
];

export const options = {
  stages,
  thresholds: getThresholds(),
  summaryTrendStats,
};

export default function () {
  requestHomepage(http, baseUrl);
}

export function handleSummary(data) {
  return buildHandleSummary(SCENARIO, baseUrl)(data);
}
