# Финальный чек-лист релиза AtelierFlow

Чек-лист для выпуска финальной версии проекта: наблюдаемость, DORA, CI/CD, документация и порядок релиза/rollback.

---

## 1. Перед релизом — код и качество

- [ ] `cd ITProjects && npm ci` — установка зависимостей из lock-файла
- [ ] `npm run lint` — 0 ошибок/предупреждений ESLint
- [ ] `node --test tests/smoke.test.mjs` — все тесты проходят
- [ ] `npm run build` — production-сборка без ошибок
- [ ] `py -m unittest discover -s tests -v` — unit-тесты DORA проходят
- [ ] `py scripts/monte_carlo.py` — скрипт Монте-Карло выполняется
- [ ] Trivy: нет `CRITICAL/HIGH` (fixable) уязвимостей

## 2. Наблюдаемость

- [ ] `docker compose config --quiet` — конфигурация валидна
- [ ] `docker compose up -d --build` — все контейнеры `Up`
- [ ] `GET http://localhost:3000/` → `200`
- [ ] `GET http://localhost:9090/api/v1/targets` — targets `up` (кроме отключённого node-exporter)
- [ ] `GET http://localhost:3002/api/health` → `{"database":"ok"}`
- [ ] `probe_success{instance=".../admin"} = 1` (307 учтён)
- [ ] `GET http://localhost:3001/` → `200` (Uptime Kuma)
- [ ] В Grafana виден datasource `Prometheus` и дашборд «AtelierFlow — Observability Overview» (8 панелей)

## 3. DORA и отчёты

- [ ] `py scripts/dora_dashboard.py --window-days 30 --output-dir reports` — создаёт `reports/dora-latest.{json,md}`
- [ ] Метрики не содержат выдуманных fallback-значений (только реальные или `N/A`)
- [ ] `py scripts/executive_dashboard.py` — 7 разделов, у каждого указан источник данных

## 4. Нагрузочное тестирование

- [ ] k6 smoke — 0 ошибок, p95 < 1000 мс
- [ ] k6 load — p95 < 1000 мс, ошибки < 5%
- [ ] k6 stress (по необходимости) — фиксация точки деградации

## 5. Governance и документация

- [ ] `CONTRIBUTING.md` актуален (ветки, PR, branch protection)
- [ ] `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/*`, `.github/CODEOWNERS` на месте
- [ ] Документы `docs/observability-guide.md`, `docs/dora-methodology.md`, `docs/final-project-architecture.md` актуальны
- [ ] `README.md` и `docs/PORTFOLIO-INDEX.md` обновлены
- [ ] Branch protection на `main` настроен владельцем (Settings → Rules → Rulesets)

## 6. Секреты

- [ ] `.env` не в Git (`.gitignore`), есть только `.env.example`
- [ ] Токены/пароли — в GitHub Secrets (`ATELIERFLOW_SESSION` и др.)
- [ ] В `docker-compose.yml` нет захардкоженных паролей

---

## 7. Порядок релиза (Release procedure)

1. Убедиться, что `main` зелёный и все проверки выше пройдены.
2. Создать ветку `feat/<...>` от актуального `main`.
3. Внести изменения, закоммитить по Conventional Commits.
4. Запушить ветку: `git push -u origin feat/<...>`.
5. Открыть Pull Request в `main` (шаблон подставится автоматически).
6. Дождаться зелёного CI (`build-and-test`, `k6-tests`) и 1 review code owner.
7. Слить через **Squash and merge**.
8. Пересобрать и поднять стенд: `docker compose up -d --build`.
9. Проверить доступность приложения и targets в Prometheus.
10. Зафиксировать тег релиза (по необходимости).

## 8. Порядок отката (Rollback)

**Код:**
```bash
git revert <bad-commit-sha>        # приоритетный способ — сохраняет историю
git push origin main               # только через PR, если main защищён
```
> Не использовать `git reset --hard` и `git push --force` на общей ветке.

**Контейнеры:**
```bash
docker compose down
git checkout <previous-good-tag>
docker compose up -d --build
```

**Данные метрик:**
```bash
docker compose down -v   # сбросить тома Prometheus/Grafana (осторожно: удаляет дашборды/историю)
docker compose up -d --build
```

**Проверка после отката:** приложение `200`, targets `up`, Grafana `database: ok`, k6 smoke без ошибок.
