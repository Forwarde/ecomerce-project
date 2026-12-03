# Правила работы с репозиторием (Contributing Guide)

Проект: **AtelierFlow** — автоматизированная система учёта заказов, мерок и складских остатков тканей для швейного ателье.

Репозиторий: https://github.com/Forwarde/ecomerce-project

---

## 1. Ветки

Все изменения вносятся через отдельные ветки. Прямой push в `main` запрещён правилами репозитория.

| Тип ветки | Назначение | Пример |
| :--- | :--- | :--- |
| `feature/<название>` | Новая функциональность | `feature/issue-4-cart-total-fix` |
| `bugfix/<название>` | Исправление дефекта | `bugfix/issue-7-login-redirect` |
| `hotfix/<название>` | Срочное исправление | `hotfix/security-admin-guard` |
| `docs/<название>` | Только документация | `docs/observability-guide` |
| `chore/<название>` | Инфраструктура / CI | `chore/ci-npm-ci` |

## 2. Коммиты

* Формат: `<type>(<scope>): <краткое описание>` (Conventional Commits).
* Типы: `feat`, `fix`, `docs`, `chore`, `ci`, `refactor`, `test`, `perf`.
* Пример: `feat(observability): add Grafana monitoring and accurate DORA metrics`.
* Сообщение описывает **зачем** изменение, а не только **что**.

## 3. Pull Request (обязательно)

1. Создайте ветку от актуального `main`.
2. Внесите изменения и запушьте ветку.
3. Откройте Pull Request в `main` (используйте шаблон `.github/PULL_REQUEST_TEMPLATE.md`).
4. Дождитесь зелёного CI: `AtelierFlow CI Pipeline` и `k6 Load Testing`.
5. Получите **минимум 1 review** от code owner (см. `.github/CODEOWNERS`).
6. Слейте через **Squash and merge** или **Rebase and merge**. Delete branch после merge.

## 4. Требования качества перед merge

* `npm ci` + `npm run lint` + `node --test` + `npm run build` — проходят.
* Python unit-тесты DORA (`python -m unittest discover -s tests`) — проходят.
* Trivy (CRITICAL/HIGH) — без новых уязвимостей.
* k6 smoke + load — пороги SLA соблюдены (p95 < 1000 мс, ошибки < 5%).
* Секреты, `.env` и временные файлы не попадают в коммит.

## 5. Защита ветки `main` (Branch protection)

> Рекомендуемая настройка. **Не считается включённой**, пока владелец репозитория не настроит её вручную — это подтверждается только интерфейсом GitHub.

Владельцу репозитория (`@Forwarde`) необходимо выполнить:

**Settings → Rules → Rulesets → New ruleset → New branch ruleset**

* **Name:** `protect-main`
* **Enforcement status:** `Active`
* **Target branches:** `Default branch` (`main`)
* **Rules:**
  * [x] Restrict deletions
  * [x] Block force pushes
  * [x] Require a pull request before merging
    * Required approvals: **1**
    * [x] Dismiss stale approvals when new commits are pushed
    * [x] Require review from Code Owners
    * [x] Require conversation resolution before merging
  * [x] Require status checks to pass
    * Required checks: **`build-and-test`**, **`k6-tests`**
    * [x] Require branches to be up to date before merging

Альтернативно (классический путь): **Settings → Branches → Branch protection rules → Add rule** для `main`.

Проверка через CLI (если установлен `gh` и есть права admin):

```bash
gh api repos/Forwarde/ecomerce-project/branches/main/protection
```

## 6. Безопасность и секреты

* Никогда не коммитьте `.env`, токены, пароли, ключи.
* Все секреты — в **GitHub → Settings → Secrets and variables → Actions**.
* Используемые секреты: `GITHUB_TOKEN` (автоматически), `ATELIERFLOW_SESSION` (cookie для k6 admin-сценариев).
* Зависимости фиксируются в `ITProjects/package-lock.json`, сканируются Trivy.

## 7. Не удалять и не перезаписывать артефакты ЛЗ

В репозитории хранятся результаты лабораторных работ 1–15 (`docs/lab*`, `reports/`, `data/`). Они не удаляются и не перезаписываются без отдельной необходимости.
