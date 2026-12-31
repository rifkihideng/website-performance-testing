// Spike test: simulate a sudden surge in traffic and measure how well the
// target handles an abrupt increase in requests.
//
// Defaults: baseline 10 VUs, spike to 200 VUs for 1 minute.
// Overrides: SPIKE_BASELINE_VUS, SPIKE_PEAK_VUS (safety cap 500),
//            SPIKE_PEAK_DURATION.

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

const SCENARIO = 'spike';
const baseUrl = getBaseUrl();

// Absolute safety cap: a spike test must never exceed 500 VUs.
const baseline = capInt(__ENV.SPIKE_BASELINE_VUS, 10, 100);
const peak = capInt(__ENV.SPIKE_PEAK_VUS, 200, 500);
const peakDuration = clampDuration(__ENV.SPIKE_PEAK_DURATION, 60, 10, 600);

const stages = [
  { duration: '1m', target: baseline }, // steady baseline
  { duration: '10s', target: peak }, // sudden surge
  { duration: peakDuration, target: peak }, // hold the spike
  { duration: '10s', target: baseline }, // drop back
  { duration: '1m', target: baseline }, // recovery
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
