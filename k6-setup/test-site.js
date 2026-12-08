// k6 load test untuk site sendiri (merlynn.web.id / kyuurzy.com)
// Cara guna:
//   k6 run test-site.js                              (default: merlynn.web.id)
//   k6 run -e TARGET=https://kyuurzy.com test-site.js
//   k6 run -e TARGET=https://kyuurzy.com -e VUS=100 -e DUR=60s test-site.js
// Result keluar kat terminal: req/s, latency p50/p95/p99, error rate.
import http from 'k6/http';
import { check, sleep } from 'k6';

const TARGET = __ENV.TARGET || 'https://merlynn.web.id';
const VUS = parseInt(__ENV.VUS || '50', 10);
const DUR = __ENV.DUR || '60s';

export const options = {
  stages: [
    { duration: '10s', target: Math.ceil(VUS * 0.2) }, // warm up
    { duration: DUR, target: VUS },                    // beban penuh
    { duration: '10s', target: 0 },                    // cool down
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],       // error < 1%
    http_req_duration: ['p(95)<800'],     // p95 bawah 800ms
  },
};

export default function () {
  const res = http.get(TARGET, { timeout: '10s' });
  check(res, {
    'status 2xx/3xx': (r) => r.status >= 200 && r.status < 400,
  });
  sleep(0.5);
}

export function handleSummary(data) {
  const m = data.metrics;
  const line = (n) => (m[n] ? m[n].values : {});
  const fails = line('http_req_failed');
  const dur = line('http_req_duration');
  return {
    stdout: `\n===== HASIL LOAD TEST: ${TARGET} =====\n` +
      `Request: ${line('http_reqs').count || 0} | ${(line('http_reqs').rate || 0).toFixed(1)} req/s\n` +
      `Gagal: ${((fails.rate || 0) * 100).toFixed(2)}%\n` +
      `Latency: avg ${(dur.avg || 0).toFixed(0)}ms | p50 ${(dur.med || 0).toFixed(0)}ms | p95 ${(dur['p(95)'] || 0).toFixed(0)}ms | p99 ${(dur['p(99)'] || dur.max || 0).toFixed(0)}ms | max ${(dur.max || 0).toFixed(0)}ms\n` +
      `VUs max: ${line('vus_max').max || 0}\n` +
      `=====================================\n`,
  };
}
