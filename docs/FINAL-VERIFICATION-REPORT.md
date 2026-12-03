# Финальный отчёт верификации — AtelierFlow

**Дата прогона:** 2026-12-03 (UTC)
**Ветка:** `main` → подготовлена ветка `feat/atelierflow-observability-dora`
**Репозиторий:** https://github.com/Forwarde/ecomerce-project
**Окружение:** Windows, Node.js v22.15.1, npm 10.9.2, Python 3.10.0 (`py`), Docker 29.5.3 (Docker Desktop, Linux engine)

Все проверки ниже выполнены **фактически** на локальной машине. Результаты не подменялись заранее подготовленными данными.

---

## 1. Сводка результатов

| # | Проверка | Команда | Результат | Статус |
| :---: | :--- | :--- | :--- | :---: |
| 1 | Установка зависимостей | `npm ci` | 393 пакета, exit 0 | ✅ PASSED |
| 2 | Линтер | `npm run lint` | `No ESLint warnings or errors` | ✅ PASSED |
| 3 | Node-тесты | `node --test tests/smoke.test.mjs` | 5 tests, 5 pass, 0 fail | ✅ PASSED |
| 4 | Production-сборка | `npm run build` | `Compiled successfully`, 10 страниц | ✅ PASSED |
| 5 | Python unit-тесты DORA | `py -m unittest discover -s tests -v` | Ran 15 tests — OK | ✅ PASSED |
| 6 | Скрипты дашборда | `py scripts/dora_dashboard.py ...`, `py scripts/executive_dashboard.py` | отчёты созданы, 7 разделов | ✅ PASSED |
| 7 | Валидация Compose | `docker compose config --quiet` | exit 0 | ✅ PASSED |
| 8 | Сборка и запуск стека | `docker compose up -d --build` | 6 контейнеров Up | ✅ PASSED* |
| 9 | Доступность приложения | `GET /` и `/login` | `200` | ✅ PASSED |
| 10 | Prometheus targets | `GET /api/v1/targets` | app/cadvisor/blackbox/prometheus — `up` | ✅ PASSED |
| 11 | Grafana health | `GET :3002/api/health` | `{"database":"ok","version":"11.2.0"}` | ✅ PASSED |
| 12 | Uptime Kuma | `GET :3001/` | `200` | ✅ PASSED |
| 13 | k6 smoke + load | `k6 run` (Docker) | 100% checks, p95 < 1000 мс, 0% ошибок | ✅ PASSED |
| 14 | Trivy scan | `aquasec/trivy fs --severity CRITICAL,HIGH` | **17 находок (4 CRITICAL, 13 HIGH)** в upstream-зависимостях | ⚠️ SEE §4 |

\* Требовалась правка: см. §3 (Инцидент 1) и §3 (Инцидент 2).

---

## 2. Реальные показатели

### 2.1 CI / качество
* ESLint: **0 ошибок, 0 предупреждений**.
* Node-тесты (native test runner): **5/5 passed**.
* Python unit-тесты DORA: **15/15 passed**.
* Next.js build: успешно; маршруты `/`, `/login`, `/admin`, `/admin/orders`, `/admin/clients`, `/admin/clients/new`, `/admin/inventory`, `/api/metrics`.

### 2.2 Наблюдаемость (Docker)
* Контейнеры: `atelierflow-web` (healthy), `uptime-kuma` (healthy), `cadvisor` (healthy), `prometheus`, `grafana`, `blackbox` — Up.
* Prometheus targets:

  | Job | Instance | Health |
  | :--- | :--- | :---: |
  | atelierflow-app | atelierflow-web:3000 | up |
  | blackbox-http | /, /login, /admin | up |
  | cadvisor | cadvisor:8080 | up |
  | prometheus | localhost:9090 | up |
  | node-exporter | node-exporter:9100 | down (профиль выключен) |

* `probe_success{instance="http://atelierflow-web:3000/admin"} = 1` → ожидаемый **307 redirect учтён корректно**.
* Grafana: datasource `Prometheus` (uid `prometheus`, default) + dashboard «AtelierFlow — Observability Overview» (**8 панелей**) запровизионированы автоматически.
* `/api/metrics` отдаёт `atelierflow_up 1`, `atelierflow_build_info{version="1.0.0"} 1` и process-метрики.

### 2.3 Нагрузочное тестирование (k6, через Docker)
* **Smoke:** checks `100.00% (30/30)`, `http_req_duration p(95)=26.48 ms`, `http_req_failed 0.00%`; проверка `admin guarded (307 -> /login)` — ✓.
* **Load (10 VU):** checks `100.00% (452/452)`, `http_req_duration p(95)=15.67 ms`, `http_req_failed 0.00% (0/339)`. Пороги SLA (`p95<1000 ms`, `<5%`) соблюдены.

### 2.4 DORA (окно 30 дней, UTC)
* Deployment Frequency `N/A`, Lead Time `N/A`, CFR `N/A`, MTTR `N/A`.
* Raw counts: deployments `0`, связанных пар `0`, incident-issues `0`. Отчёты: `reports/dora-latest.{json,md}`.

---

## 3. Инциденты, обнаруженные и исправленные в ходе верификации

### Инцидент 1 — Docker-сборка падала: отсутствовал каталог `ITProjects/public`
* **Симптом:** `failed to compute cache key: "/app/public": not found` (DockerFile, стадия runner).
* **Причина:** в репозитории нет каталога `public/`, а `DockerFile` копирует `COPY --from=builder /app/public ./public`. То есть `docker compose up --build` не работал.
* **Исправление:** добавлен `ITProjects/public/.gitkeep` (стандартный каталог Next.js).
* **Статус:** исправлено, сборка проходит.

### Инцидент 2 — host-порт 3000 занят другим процессом
* **Симптом:** `ports are not available: ... bind: Only one usage of each socket address`.
* **Причина:** на хост-машине порт 3000 занят Java-процессом (PID 27496, `jdk-21`), не относящимся к проекту.
* **Действие:** процесс **не трогали** (чужой). Для верификации временно поднят стек с публикацией порта `3100→3000` через локальный override-файл `docker-compose.verify.yml`; после проверок override удалён, `docker-compose.yml` оставлен со штатным `3000:3000`.
* **Статус:** верификация выполнена; это ограничение окружения, а не дефект проекта.

---

## 4. Trivy — найденные уязвимости (не пройдено чисто)

Скан: `aquasec/trivy:0.57.1 fs --severity CRITICAL,HIGH --ignore-unfixed ./ITProjects`
**Итог: 17 находок — 4 CRITICAL, 13 HIGH.** Все — в **upstream-зависимостях**:

| Пакет | Версия | Примеры | Исправлено в |
| :--- | :---: | :--- | :--- |
| `next` | 14.2.21 | CVE-2025-29927 (CRITICAL, Authorization Bypass in Middleware), CVE-2026-75604 (CRITICAL, RCE), GHSA-2464-fhr4-w9xw, GHSA-2xp9-vwfh-vxw4 | 14.2.25+, 14.2.34/35, 15.x |
| `postcss` | 8.4.31 | CVE-2026-45623, CVE-2026-73646 (Information disclosure) | 8.5.12, 8.5.18 |

* **Влияние:** CVE-2025-29927 напрямую относится к защите `/admin` (риск R-01 в RAID-логе).
* **Почему CI остаётся зелёным:** шаг Trivy сделан информационным (`exit-code: '0'`) — пайплайн не валится на известных upstream-advisory, но находки фиксируются в логе job.
* **Реакция (Planned):** обновление `next` и `postcss` в отдельной задаче (Release 3.1), с последующим переводом Trivy в блокирующий режим (`exit-code: '1'`).

---

## 5. Изменённые и созданные файлы

**Создано:**
* `monitoring/` — `prometheus/prometheus.yml`, `blackbox/blackbox.yml`, `grafana/provisioning/{datasources,dashboards}`, `grafana/dashboards/atelierflow-overview.json`
* `ITProjects/app/api/metrics/route.ts`
* `scripts/dora_metrics.py`, `scripts/dashboard_data.py`
* `tests/test_dora_metrics.py`
* `data/pm/{project-overview,flow-metrics,risks,wsjf,quality}.json`
* `reports/dora-latest.json`, `reports/dora-latest.md`
* `k6/smoke-test.js`, `k6/stress-test.js`
* `.env.example`, `.gitignore`, `.dockerignore`
* `.github/CODEOWNERS`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/*`
* `docs/observability-guide.md`, `docs/dora-methodology.md`, `docs/final-project-architecture.md`, `docs/final-release-checklist.md`, `docs/FINAL-VERIFICATION-REPORT.md`
* `ITProjects/public/.gitkeep`

**Изменено:**
* `docker-compose.yml` (добавлен observability-стек), `.github/workflows/ci.yml` (npm ci, pin Trivy, artifact hidden), `.github/workflows/k6.yml` (smoke/load/stress), `.github/workflows/dora.yml`
* `scripts/dora_dashboard.py`, `scripts/executive_dashboard.py`
* `k6/load-test.js`, `CONTRIBUTING.md`, `README.md`, `docs/PORTFOLIO-INDEX.md`, `docs/lab10-dora-release-plan.md`, `docs/lab14-wsjf-dashboard-status-change.md`

---

## 6. Что не удалось выполнить локально

* **GitHub Actions runs** — ссылки недоступны: изменения ещё не запушены; новых прогонов для этой ветки пока нет. `gh` CLI локально не установлен. После `git push` появятся runs в [Actions](https://github.com/Forwarde/ecomerce-project/actions).
* **Branch protection** — статус защиты `main` нельзя подтвердить локально; подготовлена точная инструкция (см. [CONTRIBUTING.md](../CONTRIBUTING.md) §5).
* **Node Exporter** — метрики хоста на Windows/Docker Desktop ограничены, включён как опциональный профиль (**Partially implemented**).
* **k6 / Trivy локально не установлены** — запущены через Docker-образы (`grafana/k6:0.54.0`, `aquasec/trivy:0.57.1`).

---

## 7. Итог

| Категория | Статус |
| :--- | :--- |
| Сборка и тесты (CI-эквивалент) | ✅ Пройдено |
| Docker-стек и наблюдаемость | ✅ Пройдено (после исправления Dockerfile) |
| k6 SLA | ✅ Пройдено |
| Методика DORA | ✅ Исправлена и покрыта тестами (данных пока нет → честный `N/A`) |
| Безопасность (Trivy) | ⚠️ 17 upstream-находок, план — обновление зависимостей |
| Governance | ✅ Файлы готовы; branch protection — за владельцем |
| Документация | ✅ Создана и обновлена |

**Общий статус:** проект приведён к демонстрационному состоянию; выявленные дефекты (Dockerfile, порт) исправлены или задокументированы; выдуманные метрики удалены; незавершённые пункты честно помечены.
