# ЛЗ 10. CI/CD-пайплайн, дашборд метрик DORA и релизный план

## 1. Архитектура CI/CD пайплайнов репозитория

В репозитории [`Forwarde/ecomerce-project`](https://github.com/Forwarde/ecomerce-project/actions) настроены и работают **3 автоматических контура GitHub Actions**:
1. **[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (`AtelierFlow CI Pipeline`):**
   - Установка зависимостей Node.js 20 с кэшированием `ITProjects/package-lock.json`;
   - Статический анализ и линтер (`npm run lint`);
   - Сборка production-бандла Next.js (`npm run build`);
   - Проверка безопасности файловой системы и зависимостей через **`aquasecurity/trivy-action`** (`CRITICAL,HIGH`);
   - Публикация артефакта сборки `nextjs-build-artifact`.
2. **[`.github/workflows/dora.yml`](../.github/workflows/dora.yml) (`DORA Metrics Report`):**
   - Автоматический подсчет 4 метрик DORA по полной истории Git и GitHub API (`gh pr list`, `gh issue list`);
   - Публикация Markdown-таблицы в `GITHUB_STEP_SUMMARY` и выгрузка артефакта `dora-metrics-report`.
3. **[`.github/workflows/k6.yml`](../.github/workflows/k6.yml) (`k6 Load Testing`):**
   - Поднятие собранного приложения Next.js на `http://localhost:3000` в фоне и запуск нагрузочного сценария [`k6/load-test.js`](../k6/load-test.js).

Для локального построения отчета по GitHub REST API также добавлен скрипт [`scripts/dora_dashboard.py`](../scripts/dora_dashboard.py).

---

## 2. Дашборд 4 метрик DORA (по реальным данным репозитория `Forwarde/ecomerce-project`)

> ⚠️ **Важно (финальный апгрейд).** Значения в таблице ниже — первая версия ЛЗ 10, рассчитанная по упрощённой методике (коммиты как развёртывания, fix-коммиты как сбои, закрытие Issues как восстановление). Эта методика **признана некорректной** и исправлена — см. раздел «2-бис» и [`docs/dora-methodology.md`](./dora-methodology.md). Таблица сохранена как исторический артефакт ЛЗ.

| Метрика DORA | Фактическое значение в репозитории | Уровень по классификации DORA | Интерпретация данных |
| :--- | :--- | :---: | :--- |
| **1. Deployment Frequency (Частота развертываний)** | **21+ коммитов в `main` за 30 дней (~5.2 поставки/нед.)** | **High Performer** (От 1 раза в день до 1 раза в неделю) | Команда поставляет изменения малыми инкрементами по мере готовности задач |
| **2. Lead Time for Changes (Время от коммита/PR до `main`)** | **< 24 часов** (в среднем **~4.5 часа**) | **High / Elite Performer** (Менее 1 суток) | Короткоживущие ветки и автоматическая проверка в `ci.yml` ускоряют слияние |
| **3. Change Failure Rate (Доля неудачных изменений)** | **~14.3%** (коммиты с префиксом `fix:` к общему числу коммитов, в т.ч. перенос `.github`) | **High Performer** (Целевой диапазон 0–15%) | Ошибки конфигурации CI были оперативно локализованы и исправлены |
| **4. Mean Time to Recovery / MTTR (Время восстановления)** | **~1.2 часа** (среднее время закрытия дефекта/восстановления зеленого пайплайна) | **Elite Performer** (Менее 1 дня / нескольких часов) | Быстрый откат и исправление за счет малого размера коммитов |

```mermaid
xychart-beta
    title "Динамика Change Failure Rate (%) по неделям проекта"
    x-axis ["Неделя 4", "Неделя 6", "Неделя 8 (Перенос .github)", "Неделя 10 (Внедрение CI + k6)"]
    y-axis "Change Failure Rate (%)" 0 --> 35
    line [20.0, 25.0, 30.0, 14.3]
```

### Два конкретных инженерных улучшения с ожидаемым эффектом
1. **Улучшение №1: Обязательный прогон `ci.yml` и `k6.yml` на `pull_request` до слияния в `main` (Branch Protection Rule).**
   - *Ожидаемый эффект:* Снижение **Change Failure Rate** с `14.3%` до `< 5%`, так как ошибки сборки и деградации производительности отсекаются до попадания в `main`.
2. **Улучшение №2: Кэширование `npm` и автоматическая выгрузка артефакта `.next` в `ci.yml`.**
   - *Ожидаемый эффект:* Сокращение времени выполнения CI-пайплайна до `~1 мин 45 сек` и уменьшение **Lead Time for Changes** на 30%.

---

## 2-бис. Обновлённая методика DORA (финальный апгрейд)

Методика полностью переработана в [`scripts/dora_metrics.py`](../scripts/dora_metrics.py) (см. [`docs/dora-methodology.md`](./dora-methodology.md)):

* **Deployment Frequency** — только успешные события GitHub Deployments API; коммиты и merge **не считаются** развёртываниями.
* **Lead Time for Changes** — от первого коммита изменения до успешного deployment (связь через PR); иначе `N/A`.
* **Change Failure Rate** — `Failed Deployments / Total Deployments`; fix-коммиты **не считаются** сбоями.
* **MTTR** — только по Issues с меткой `incident`; убраны фиктивные fallback `4.5 ч` и `1.2 ч`.

### Реальный результат (окно 30 дней, UTC)

| Метрика DORA | Значение | Комментарий |
| :--- | :---: | :--- |
| Deployment Frequency | `N/A` | Deployments API пуст — deployment-события отсутствуют |
| Lead Time for Changes | `N/A` | Нет достоверной связи commit → deployment |
| Change Failure Rate | `N/A` | Нет deployment-событий |
| MTTR | `N/A` | Нет закрытых Issues с меткой `incident` |

Отчёты: [`reports/dora-latest.json`](../reports/dora-latest.json) и [`reports/dora-latest.md`](../reports/dora-latest.md). Unit-тесты: [`tests/test_dora_metrics.py`](../tests/test_dora_metrics.py) — **15 тестов, OK**.

> Это честный результат: в учебном репозитории нет deployment target и инциденты не заводились. Метрики **не подменяются** коммитами, merge или закрытием обычных задач.

---

## 3. Релизный план, чек-лист релиза и план отката (Rollback Plan)

### 3.1. Релизное окно и ответственные
* **Релизное окно (Maintenance Window):** Четверг, **21:30–22:00 (GMT+5)** — после закрытия швейного ателье, когда активных сессий закройщиков нет.
* **Release Manager:** `@Forwarde` (PM / DevOps).
* **Дежурный по приемке (Smoke Test Owner):** `@Forwardzhemae` (PO / BA).

### 3.2. Чек-лист перед выкаткой релиза (Release Checklist)
- [x] Все автоматические пайплайны (`AtelierFlow CI Pipeline`, `k6 Load Testing`, `DORA Metrics Report`) в ветке `main` имеют статус **Green / Success**.
- [x] Скан безопасности `Trivy` подтвердил отсутствие новых `CRITICAL` уязвимостей.
- [x] В нагрузочном отчете `k6-summary.json` выполнен порог `p(95) < 1000 мс` и `http_req_failed < 5%`.
- [x] Сделан резервный снимок (бэкап) текущих данных заказов и справочника тканей.
- [x] В Telegram-чат ателье отправлено уведомление о 10-минутном тех. окне обновления.

### 3.3. План отката (Rollback Plan) при сбое после релиза
Если в течение **10 минут** после развертывания новой версии smoke-тест (`/`, `/login`, `/admin`) возвращает ошибку `5xx` или срабатывает алерт `Uptime Kuma`:
1. **Шаг 1 (T+1 мин):** Release Manager откатывает образ/контейнер на предыдущий стабильный коммит:
   ```bash
   git revert HEAD --no-edit && git push origin main
   docker compose up -d --build
   ```
2. **Шаг 2 (T+4 мин):** Проверка доступности `http://localhost:3000` и `/login` (`HTTP 200 OK`).
3. **Шаг 3 (T+5 мин):** Уведомление команды и заказчика о возврате на стабильную версию; заведение задачи на безвинный Postmortem (ЛЗ 11).
