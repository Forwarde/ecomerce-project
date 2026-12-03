import http from 'k6/http';
import { check, sleep } from 'k6';

// k6 STRESS TEST — поиск точки деградации при нагрузке выше нормальной.
// Сценарий намеренно выводит систему за пределы целевой нагрузки, поэтому
// пороги здесь мягче SLA (p95 < 1500 мс, ошибки < 10%) — это исследовательский прогон,
// а не приёмочный. Базовые SLA (p95 < 1000 мс, < 5%) проверяются в k6/load-test.js.
//
// Запуск: k6 run k6/stress-test.js

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 100 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.10'],
  },
};

export default function () {
  const home = http.get(`${BASE_URL}/`);
  check(home, { 'home status is 200': (r) => r.status === 200 });

  const login = http.get(`${BASE_URL}/login`);
  check(login, { 'login status is 200': (r) => r.status === 200 });

  sleep(1);
}
