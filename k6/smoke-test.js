import http from 'k6/http';
import { check, group, sleep } from 'k6';

// k6 SMOKE TEST — быстрая проверка, что стенд жив и ключевые страницы отдают 200.
// Запуск локально:  k6 run k6/smoke-test.js
// Запуск с другим адресом: k6 run -e BASE_URL=http://localhost:3000 k6/smoke-test.js

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
// Значение cookie auth-token для проверки авторизованных страниц (необязательно).
// Само значение — не пароль, а маркер сессии; при отсутствии проверяется redirect NFR-04.
const SESSION_COOKIE = __ENV.ATELIERFLOW_SESSION || '';

export const options = {
  vus: 1,
  duration: '10s',
  thresholds: {
    http_req_duration: ['p(95)<1000'], // 95% запросов быстрее 1000 мс
    http_req_failed: ['rate<0.05'],    // менее 5% ошибок
  },
};

export function setup() {
  if (SESSION_COOKIE) {
    http.cookieJar().set(BASE_URL, 'auth-token', SESSION_COOKIE);
  }
  return { authenticated: Boolean(SESSION_COOKIE) };
}

export default function (data) {
  group('Smoke: public pages', () => {
    const home = http.get(`${BASE_URL}/`);
    check(home, {
      'home reachable (200)': (r) => r.status === 200,
    });

    const login = http.get(`${BASE_URL}/login`);
    check(login, {
      'login reachable (200)': (r) => r.status === 200,
    });
  });

  group('Smoke: admin access', () => {
    if (data.authenticated) {
      const admin = http.get(`${BASE_URL}/admin`);
      check(admin, { 'admin reachable (200)': (r) => r.status === 200 });
    } else {
      const guarded = http.get(`${BASE_URL}/admin`, { redirects: 0 });
      check(guarded, {
        'admin guarded (307 -> /login)': (r) => r.status === 307 || r.status === 302,
      });
    }
  });

  sleep(1);
}
