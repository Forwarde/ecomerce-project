import http from 'k6/http';
import { check, group, sleep } from 'k6';

// k6 LOAD TEST — проверка НФТ при нормальной нагрузке.
// Покрывает реально существующие маршруты AtelierFlow:
//   Home           -> /
//   Login          -> /login
//   Admin          -> /admin
//   Orders         -> /admin/orders
//   Customers      -> /admin/clients
//   Fabric         -> /admin/inventory
//
// Пороги SLA (НФТ-01/02): p95 < 1000 мс и доля ошибок < 5%.
//
// Авторизованные страницы тестируются, если задан ATELIERFLOW_SESSION
// (значение cookie auth-token). Пароли в репозиторий не добавляются —
// секрет передаётся через GitHub Secrets / локальную переменную окружения.
// Если секрет не задан, проверяется guard /admin (NFR-04): редирект 307 -> /login.
//
// Запуск: k6 run k6/load-test.js

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const SESSION_COOKIE = __ENV.ATELIERFLOW_SESSION || '';

const ADMIN_PAGES = [
  '/admin',            // Admin dashboard
  '/admin/orders',     // Orders
  '/admin/clients',    // Customers / Measurements
  '/admin/inventory',  // Fabric Inventory
];

export const options = {
  stages: [
    { duration: '10s', target: 5 },  // ramp-up до 5 VU
    { duration: '20s', target: 10 }, // плато 10 VU
    { duration: '10s', target: 0 },  // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000'], // SLA: p95 < 1000 мс
    http_req_failed: ['rate<0.05'],    // SLA: ошибки < 5%
  },
};

export function setup() {
  if (SESSION_COOKIE) {
    http.cookieJar().set(BASE_URL, 'auth-token', SESSION_COOKIE);
  }
  return { authenticated: Boolean(SESSION_COOKIE) };
}

export default function (data) {
  group('Public: Home & Login', () => {
    const home = http.get(`${BASE_URL}/`);
    check(home, {
      'home status is 200': (r) => r.status === 200,
      'home response time < 1000ms': (r) => r.timings.duration < 1000,
    });
    sleep(1);

    const login = http.get(`${BASE_URL}/login`);
    check(login, {
      'login status is 200': (r) => r.status === 200,
    });
    sleep(1);
  });

  if (data.authenticated) {
    group('Admin: Dashboard / Orders / Customers / Fabric', () => {
      for (const path of ADMIN_PAGES) {
        const res = http.get(`${BASE_URL}${path}`);
        check(res, {
          [`${path} status is 200`]: (r) => r.status === 200,
        });
        sleep(0.5);
      }
    });
  } else {
    group('Admin guard (NFR-04)', () => {
      const res = http.get(`${BASE_URL}/admin`, { redirects: 0 });
      check(res, {
        'admin redirects unauthenticated user (307)': (r) => r.status === 307 || r.status === 302,
      });
    });
  }
}
