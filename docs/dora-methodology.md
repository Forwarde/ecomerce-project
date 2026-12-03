# Методология расчёта метрик DORA — AtelierFlow

Документ описывает, **как именно** в проекте считаются четыре метрики DORA (по методологии [Accelerate / DORA](https://dora.dev/)) и почему предыдущая реализация была методически некорректной.

Реализация: [`scripts/dora_metrics.py`](../scripts/dora_metrics.py) · CLI-обёртка: [`scripts/dora_dashboard.py`](../scripts/dora_dashboard.py) · CI: [`.github/workflows/dora.yml`](../.github/workflows/dora.yml) · Тесты: [`tests/test_dora_metrics.py`](../tests/test_dora_metrics.py)

---

## 1. Что было не так (аудит)

| Прежнее поведение | Проблема | Как исправлено |
| :--- | :--- | :--- |
| Коммиты в `main` считались «развёртываниями» | Merge ≠ production deployment | Deployment Frequency считается только по GitHub Deployments API |
| Fix-коммиты считались сбоями | Ложный CFR | CFR = Failed Deployments / Total Deployments |
| Закрытие любых Issues = «восстановление» | Ложный MTTR | MTTR только по Issues с меткой `incident` |
| Фиктивные fallback `4.5 ч` и `1.2 ч` | Выдуманные данные | Убраны; при отсутствии данных — `N/A` |
| Lead Time = время PR→merge | Неверная метрика | От первого коммита изменения до успешного deployment |

---

## 2. Определения и формулы

### 2.1 Deployment Frequency (частота развёртываний)

* **Источник:** GitHub Deployments API `/repos/{repo}/deployments` + статусы `/deployments/{id}/statuses`.
* **Считаются только успешные deployment-события** (`state == "success"`) за выбранное окно.
* Формула: `per_week = (число успешных deployment за окно) / window_days × 7`.
* Если deployment-событий нет → **`N/A`** (не 0, не выдуманное число).
* Обычные коммиты и merge в `main` развёртываниями **не считаются**.

### 2.2 Lead Time for Changes (время до изменения)

* Измеряется от **первого коммита конкретного изменения** до **успешного deployment**.
* Связь `commit → deployment`: через Pull Request, связанный с `sha` deployment (`/commits/{sha}/pulls` → `/pulls/{n}/commits`).
* Если достоверной связи нет → **`N/A`** (не подменяется временем «PR открыт → merge»).

### 2.3 Change Failure Rate (доля неуспешных развёртываний)

* Формула: `CFR = Failed Deployments / Total Deployments × 100%`.
* Неуспешные — только deployment-статусы `failure` / `error`.
* Не считаются все fix-коммиты как неуспешные развёртывания.
* Нет deployment-событий → **`N/A`**.

### 2.4 Mean Time to Restore (среднее время восстановления)

* Источник — Issues с меткой **`incident`**.
* Время: от `created_at` (начало инцидента) до `closed_at` (подтверждённое восстановление).
* Открытые инциденты не учитываются.
* Нет закрытых инцидентов → **`N/A`**.

---

## 3. Уровни (benchmarks DORA 2024)

| Метрика | Elite | High | Medium | Low |
| :--- | :--- | :--- | :--- | :--- |
| Deployment Frequency | ≥ 7/нед. | ≥ 1/нед. | ≥ 0.25/нед. (≈ раз в мес.) | < 0.25/нед. |
| Lead Time for Changes | < 24 ч | < 1 нед. | < 1 мес. | ≥ 1 мес. |
| Change Failure Rate | ≤ 15% (Elite/High) | ≤ 15% | ≤ 30% | > 30% |
| MTTR | < 1 ч | < 24 ч | < 1 нед. | ≥ 1 нед. |

Функции классификации: `classify_deployment_frequency`, `classify_lead_time`, `classify_change_failure_rate`, `classify_mttr`.

---

## 4. Общие правила реализации

* **UTC** во всех временных вычислениях.
* **Pagination** GitHub API (`per_page=100`, обход страниц до 1000 элементов).
* **Обработка ошибок:** 404 → `GitHubAPIError`; rate limit (403/429 + `rate limit`) → `RateLimitError`.
* **Токен только из окружения** (`GITHUB_TOKEN` / `GH_TOKEN`) — в коде не хранится.
* **Минимальные права:** в workflow заданы `contents: read`, `deployments: read`, `issues: read`.
* **Mock-данные — только для unit-тестов**, не для отчёта о реальных результатах.

---

## 5. Артефакты отчёта

Workflow и скрипт формируют:

* `reports/dora-latest.json` — машиночитаемый отчёт (метрики, уровни, raw_counts, источники).
* `reports/dora-latest.md` — таблица для человека, добавляется в GitHub Actions Summary.

Запуск локально:

```bash
# Windows (py launcher)
py scripts/dora_dashboard.py --window-days 30 --output-dir reports
# Linux/macOS
python scripts/dora_dashboard.py --window-days 30 --output-dir reports
```

---

## 6. Фактический результат (реальный прогон)

Прогон за окно **30 дней** по репозиторию `Forwarde/ecomerce-project`:

| Метрика | Значение | Причина |
| :--- | :--- | :--- |
| Deployment Frequency | `N/A` | Deployments API пуст — deployment-события отсутствуют |
| Lead Time for Changes | `N/A` | Нет пар commit → deployment |
| Change Failure Rate | `N/A` | Нет deployment-событий |
| MTTR | `N/A` | Нет закрытых Issues с меткой `incident` |

Raw counts: deployments в окне `0`, связанных пар `0`, закрытых incident-issues `0`.

> Это **ожидаемый и честный** результат: в учебном репозитории не настроен deployment target, а инциденты не заводились. Методика намеренно **не подставляет** коммиты, merge и закрытие обычных задач вместо реальных данных. При появлении реальных deployment-событий и инцидентов значения появятся автоматически.

---

## 7. Unit-тесты

[`tests/test_dora_metrics.py`](../tests/test_dora_metrics.py) — **15 тестов**, проверяют чистые функции всех четырёх формул, классификацию и рендер Markdown (тестовые mock-данные).

```bash
py -m unittest discover -s tests -v      # Windows
python -m unittest discover -s tests -v  # Linux/macOS
```

Результат: **Ran 15 tests — OK**.
