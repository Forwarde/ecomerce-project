# AtelierFlow — Автоматизированная система учета для швейного ателье

Сквозной проект по курсу **«Управление ИТ-проектами» (15 недель, 2026/2027)**.
Система цифровизации учета заказов, индивидуальных мерок клиентов и складских остатков тканей для реального швейного ателье.

**Команда (4 чел.):** Kazbek Begendyk (PM), Galim Nurym (Backend), Galim Nurly (Frontend), Taberkhan Ali (DevOps).

---

## ⏱️ Что посмотреть за 5 минут (маршрут для проверяющего)

1. **Работающий инкремент** — поднять стек `docker compose up -d --build` и открыть `http://localhost:3000` (каталог), `/login` (вход), `/admin` (закрыт без авторизации) — см. [Быстрый запуск](#-быстрый-запуск-локально).
2. **Защита и итоги** — [ЛЗ 15: Защита, уроки, резюме](./docs/lab15-defense-lessons-resume.md): таблица «прогноз против факта», уроки «событие → вывод → изменение», резюме «было → стало».
3. **Реальные прогоны** — [Отчёт финальной верификации](./docs/FINAL-VERIFICATION-REPORT.md): `npm ci`, lint, тесты, build, `k6` (p95 ≈ 16 мс), `Trivy`.
4. **Экономика проекта** — [ЛЗ 3: Бизнес-кейс и TCO/ROI](./docs/lab03-business-case-charter.md): TCO 2.52 млн ₸, ROI 500%, окупаемость 6 мес.
5. **Всё портфолио** — [оглавление из 15 артефактов](./docs/PORTFOLIO-INDEX.md).

---

## 📂 Итоговое портфолио PM-артефактов (Недели 1–15)

👉 **Полное оглавление портфолио со всеми 15 обязательными артефактами:** [`docs/PORTFOLIO-INDEX.md`](./docs/PORTFOLIO-INDEX.md)

| Блок курса | Ключевые артефакты в репозитории |
| :--- | :--- |
| **Инициация и экономика (Нед. 1–4)** | [ЛЗ 1: Рынок и кейс](./docs/lab01-market-and-case.md) · [ЛЗ 2: Модели и ADR](./docs/lab02-delivery-models.md) · [ЛЗ 3: Бизнес-кейс, Устав, TCO/ROI](./docs/lab03-business-case-charter.md) ([CSV](./docs/lab03-tco-roi.csv)) · [ЛЗ 4: Story Map и 14 НФТ](./docs/lab04-stakeholders-storymap-nfr.md) |
| **Планирование, риски, FinOps (Нед. 5–8)** | [ЛЗ 5: WBS, релизы, RACI](./docs/lab05-wbs-releases-raci.md) · [ЛЗ 6: Монте-Карло](./docs/lab06-monte-carlo.md) ([код](./scripts/monte_carlo.py)) · [ЛЗ 7: RAID (20 рисков) и STRIDE](./docs/lab07-raid-stride-compliance.md) · [ЛЗ 8: SoW, SLA/SLO, FinOps](./docs/lab08-sow-sla-budget-finops.md) |
| **Поставка, DORA, k6 и UAT (Нед. 9–11)** | [ЛЗ 9: Поток и CFD](./docs/lab09-sprints-flow-metrics.md) · [ЛЗ 10: DORA и релизный план](./docs/lab10-dora-release-plan.md) ([код](./scripts/dora_metrics.py)) · [ЛЗ 11: k6, UAT, Postmortem, Runbook](./docs/lab11-testing-uat-postmortem-runbook.md) |
| **ИИ, портфель и защита (Нед. 12–15)** | [ЛЗ 12: ИИ-функция и Evals](./docs/lab12-ai-feature-evals-cost.md) ([30 примеров CSV](./docs/lab12-eval-dataset.csv)) · [ЛЗ 13: ИИ-ассистент PM](./docs/lab13-pm-ai-assistant.md) ([код](./scripts/pm_ai_assistant.py)) · [ЛЗ 14: WSJF и Дашборд](./docs/lab14-wsjf-dashboard-status-change.md) ([код](./scripts/executive_dashboard.py)) · [ЛЗ 15: Защита, Уроки, Резюме](./docs/lab15-defense-lessons-resume.md) |
| **Архитектурные решения (ADR-лог)** | [`ADR-001` (Модель поставки)](./docs/adr/ADR-001-delivery-model.md) · [`ADR-002` (ИИ-парсер заявок)](./docs/adr/ADR-002-ai-feature-decision.md) · [`ADR-003` (Open Source стек и CI/CD)](./docs/adr/ADR-003-hosting-and-cicd.md) |

---

## 🛠️ Реальный технологический стек (100% Open Source)

* **Веб-приложение (`./ITProjects/`):** **Next.js 14 (App Router) + TypeScript + Tailwind CSS** — публичный каталог (`/`), авторизация (`/login`), защищенная панель управления заказами, мерками и тканями (`/admin` через `middleware.ts`), endpoint метрик `/api/metrics`.
* **Контейнеризация и наблюдаемость:** [`DockerFile`](./DockerFile) + [`docker-compose.yml`](./docker-compose.yml) — приложение (`3000`), **Uptime Kuma** (`3001`), **Grafana** (`3002`), **Prometheus** (`9090`), **cAdvisor** (`8080`), **Blackbox Exporter** (`9115`), **Node Exporter** (`9100`, опциональный профиль).
  - Grafana поднимается с авто-провижинингом datasource и дашборда «AtelierFlow — Observability Overview» (8 панелей). Подробности — [docs/observability-guide.md](./docs/observability-guide.md).
* **CI/CD, безопасность и автотесты:**
  - [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) — `npm ci`, ESLint, node-тесты, проверка `monte_carlo.py`, unit-тесты DORA, сборка Next.js, скан **Trivy** (версия зафиксирована), загрузка артефакта `.next`.
  - [`.github/workflows/k6.yml`](./.github/workflows/k6.yml) — нагрузочное тестирование **Grafana k6**: smoke, load и stress ([`k6/`](./k6), порог `p95 < 1000ms`, ошибки `< 5%`).
  - [`.github/workflows/dora.yml`](./.github/workflows/dora.yml) — честный расчет 4 метрик **DORA** ([методика](./docs/dora-methodology.md)) → `reports/dora-latest.{json,md}`.
  - [`.github/workflows/pm-assistant.yml`](./.github/workflows/pm-assistant.yml) — еженедельный ИИ-ассистент PM по расписанию (`cron`).
* **Целевая дорожная карта бэкенда (Release 3.1+):** Выделение REST API на FastAPI + PostgreSQL (зафиксировано в `docs/project-overview.md` и `for_future_tasks`).

---

## 🚀 Быстрый запуск локально

### Вариант 1: Через Docker Compose (с полным стеком мониторинга)
```bash
cp .env.example .env            # при необходимости измените GRAFANA_ADMIN_PASSWORD
docker compose up -d --build    # сборка приложения + запуск мониторинга

# Приложение:   http://localhost:3000
# Uptime Kuma:  http://localhost:3001
# Grafana:      http://localhost:3002
# Prometheus:   http://localhost:9090

docker compose --profile node-exporter up -d   # + Node Exporter (опционально)
docker compose down                            # остановить
```

### Вариант 2: Локально (Node.js 20+)
```bash
cd ITProjects
npm ci
node --test tests/smoke.test.mjs
npm run dev
```

### Вариант 3: Панель руководителя (Streamlit)
```bash
py scripts/executive_dashboard.py            # CLI-вывод (7 разделов)
py -m streamlit run scripts/executive_dashboard.py   # веб-панель
```

---

## 📊 Отчёты и метрики

* **DORA:** `py scripts/dora_dashboard.py --window-days 30 --output-dir reports` → [`reports/`](./reports)
* **Финальная верификация:** [docs/FINAL-VERIFICATION-REPORT.md](./docs/FINAL-VERIFICATION-REPORT.md)

## 📚 Ключевая документация финального апгрейда

* [Observability Guide](./docs/observability-guide.md) — стек, порты, метрики, проверки
* [DORA Methodology](./docs/dora-methodology.md) — формулы и уровни
* [Final Project Architecture](./docs/final-project-architecture.md) — архитектурная схема
* [Final Release Checklist](./docs/final-release-checklist.md) — релиз и rollback
