# Наблюдаемость (Observability) — AtelierFlow

Руководство по локальному стеку мониторинга: **Prometheus + Grafana + cAdvisor + Blackbox Exporter + Node Exporter** (опционально) вместе с уже существующим **Uptime Kuma**.

---

## 1. Состав стека и порты

| Сервис | Образ | Host-порт → Container | Роль | Статус |
| :--- | :--- | :---: | :--- | :--- |
| AtelierFlow Web | `ecomerce-project-atelierflow-web` (сборка из `DockerFile`) | `3000 → 3000` | Next.js приложение (Home/Login/Admin) | **Implemented** |
| Uptime Kuma | `louislam/uptime-kuma:1` | `3001 → 3001` | Внешний SLA-мониторинг доступности (ЛЗ 11, NFR-03) | **Implemented** (существовал) |
| Grafana | `grafana/grafana:11.2.0` | `3002 → 3000` | Дашборды (провижининг datasource + dashboard) | **Implemented** |
| Prometheus | `prom/prometheus:v2.54.1` | `9090 → 9090` | Сбор метрик, TSDB (retention 15d) | **Implemented** |
| cAdvisor | `gcr.io/cadvisor/cadvisor:v0.49.1` | `8080 → 8080` | Контейнерные метрики CPU/память/рестарты | **Implemented** |
| Blackbox Exporter | `prom/blackbox-exporter:v0.25.0` | `9115 → 9115` | HTTP-пробы `/`, `/login`, `/admin` | **Implemented** |
| Node Exporter | `prom/node-exporter:v1.8.2` | `9100 → 9100` | Метрики хоста (профиль `node-exporter`) | **Implemented (опциональный профиль)** |

> **Node Exporter** вынесен в отдельный профиль, так как под Windows/Docker Desktop сбор хостовых метрик ограничен. По умолчанию он выключен — target `node-exporter` в Prometheus будет в состоянии `DOWN`, это ожидаемо.

---

## 2. Запуск и остановка

```bash
# Поднять весь стек (сборка образа приложения + мониторинг)
docker compose up -d --build

# С Node Exporter (необязательно)
docker compose --profile node-exporter up -d

# Статус контейнеров
docker compose ps

# Логи конкретного сервиса
docker compose logs -f prometheus

# Остановить
docker compose down

# Остановить и удалить тома (сброс данных Prometheus/Grafana)
docker compose down -v
```

После `up -d --build`:
* Приложение — http://localhost:3000
* Uptime Kuma — http://localhost:3001
* Grafana — http://localhost:3002 (логин/пароль из `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD`)
* Prometheus — http://localhost:9090

---

## 3. Переменные окружения

Скопируйте `.env.example` в `.env` и задайте значения (`.env` в Git не попадает):

```
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=<надёжный пароль>
METRICS_ENABLED=true
```

| Переменная | Назначение | Значение по умолчанию |
| :--- | :--- | :--- |
| `GRAFANA_ADMIN_USER` | Логин администратора Grafana | `admin` |
| `GRAFANA_ADMIN_PASSWORD` | Пароль администратора Grafana | `admin` |
| `METRICS_ENABLED` | Включает endpoint `/api/metrics` приложения | `true` в compose |

---

## 4. Метрики приложения `/api/metrics`

Минимальная инструментализация через Next.js Route Handler: [`ITProjects/app/api/metrics/route.ts`](../ITProjects/app/api/metrics/route.ts).

* Включается только при `METRICS_ENABLED=true`, иначе отдаёт `404`.
* Формат — Prometheus exposition text (без внешних зависимостей).
* Endpoint **не публикуется** наружу напрямую: Prometheus обращается к нему по внутренней Docker-сети (`atelierflow-web:3000`).

Отдаваемые метрики: `atelierflow_up`, `atelierflow_build_info`, `process_start_time_seconds`, `process_cpu_seconds_total`, `process_resident_memory_bytes`, `nodejs_heap_size_used_bytes` и др.

---

## 5. Конфигурация Prometheus

[`monitoring/prometheus/prometheus.yml`](../monitoring/prometheus/prometheus.yml) — jobs:

| Job | Target | Назначение |
| :--- | :--- | :--- |
| `prometheus` | `localhost:9090` | Self-scrape |
| `atelierflow-app` | `atelierflow-web:3000/api/metrics` | Метрики процесса Next.js |
| `cadvisor` | `cadvisor:8080` | CPU / память / рестарты контейнеров |
| `blackbox-http` | `/`, `/login`, `/admin` через `blackbox-exporter:9115` | Доступность и время ответа HTTP |
| `node-exporter` | `node-exporter:9100` | Метрики хоста (профиль) |

---

## 6. Blackbox и корректный учёт 307-redirect

[`monitoring/blackbox/blackbox.yml`](../monitoring/blackbox/blackbox.yml), модуль `http_2xx`:

```yaml
follow_redirects: true
valid_status_codes: [200]
preferred_ip_protocol: ip4
```

Защищённый `/admin` защищён `middleware.ts` и отвечает **307** на `/login`. Благодаря `follow_redirects: true` Blackbox проходит по редиректу и получает финальный `200 OK`, поэтому ожидаемый redirect **не считается сбоем доступности**. Проверено: `probe_success{instance="http://atelierflow-web:3000/admin"} = 1`.

---

## 7. Grafana: авто-провижининг

При первом старте Grafana автоматически создаются:

* **Datasource** `Prometheus` (uid `prometheus`, default) → `http://prometheus:9090` — [`monitoring/grafana/provisioning/datasources/prometheus.yml`](../monitoring/grafana/provisioning/datasources/prometheus.yml)
* **Dashboard provider** — [`monitoring/grafana/provisioning/dashboards/dashboards.yml`](../monitoring/grafana/provisioning/dashboards/dashboards.yml)
* **Dashboard** «AtelierFlow — Observability Overview» (uid `atelierflow-overview`) из [`monitoring/grafana/dashboards/atelierflow-overview.json`](../monitoring/grafana/dashboards/atelierflow-overview.json)

### Панели дашборда (8)

1. Application Availability — `up{job="atelierflow-app"}`
2. HTTP Probe Success — `probe_success`
3. HTTP Response Time — `probe_duration_seconds`
4. Container CPU Usage — `container_cpu_usage_seconds_total`
5. Container Memory Usage — `container_memory_working_set_bytes`
6. Container Restart Count — `changes(container_start_time_seconds[...])`
7. Prometheus Target Health — `up`
8. HTTP Availability Trend — `probe_success` во времени

Все панели используют реальные метрики Prometheus — синтетические значения не создаются.

---

## 8. Проверка работоспособности (реально выполнено)

| Проверка | Команда | Результат |
| :--- | :--- | :--- |
| Compose валиден | `docker compose config --quiet` | exit 0 |
| Контейнеры | `docker ps` | app, uptime-kuma, grafana, prometheus, cadvisor, blackbox — Up |
| Приложение | `GET http://localhost:3000/` | `200` |
| Метрики | `GET http://localhost:3000/api/metrics` | Prometheus exposition text |
| Grafana health | `GET http://localhost:3002/api/health` | `{"database":"ok","version":"11.2.0"}` |
| Prometheus targets | `GET http://localhost:9090/api/v1/targets` | app/cadvisor/blackbox/prometheus — `up` |
| Blackbox /admin | `probe_success` | `1` (307 учтён корректно) |
| Uptime Kuma | `GET http://localhost:3001/` | `200` |

---

## 9. Ограничения (Not verified / ограничения стенда)

* **Node Exporter** на Windows/Docker Desktop может отдавать неполный набор хостовых метрик — включён как опциональный профиль (**Partially implemented**).
* Метрики приложения — минимальные process/build-метрики, без бизнес-счётчиков (заказы/клиенты) — **Planned** на этапе выделения API.
* Стек предназначен для локальной демонстрации и не является production-развёртыванием (нет TLS, внешнего хранилища, алертинга Alertmanager) — **ограничение учебного проекта**.
* Если host-порт `3000` занят другим процессом, контейнер приложения не стартует. Освободите порт или измените публикацию порта в `docker-compose.yml`.
