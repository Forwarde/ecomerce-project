"""
ЛЗ 10 / Final upgrade. Корректный расчёт четырёх метрик DORA (Accelerate / DORA 2024).

Ключевые принципы методики:
- Deployment Frequency считается только по фактическим успешным deployment-событиям
  (GitHub Deployments API + успешные deployment statuses). Обычные коммиты и merge
  в main развёртываниями НЕ считаются.
- Lead Time for Changes — от первого коммита конкретного изменения до успешного
  deployment. Если достоверной связи commit -> deployment нет, выводится N/A.
- Change Failure Rate = Failed Deployments / Total Deployments * 100%.
- MTTR считается только по Issues с меткой `incident` и документированным закрытием.

При отсутствии данных метрика возвращает N/A, а не 0 и не выдуманные числа.
Вся работа со временем ведётся в UTC. Токен берётся только из переменных окружения.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any

NA = "N/A"
API_ROOT = "https://api.github.com"
SUCCESS_STATE = "success"
FAILURE_STATES = {"failure", "error"}
INCIDENT_LABEL = "incident"


# --------------------------------------------------------------------------- #
# Утилиты времени
# --------------------------------------------------------------------------- #
def parse_iso(ts: str) -> datetime:
    """Разобрать ISO-8601 timestamp GitHub и привести к UTC."""
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(timezone.utc)


def _hours_between(start: datetime, end: datetime) -> float:
    return (end - start).total_seconds() / 3600.0


# --------------------------------------------------------------------------- #
# Классификация уровней DORA
# --------------------------------------------------------------------------- #
def classify_deployment_frequency(per_week: float) -> str:
    if per_week >= 7:
        return "Elite"
    if per_week >= 1:
        return "High"
    if per_week >= 0.25:  # примерно раз в месяц
        return "Medium"
    return "Low"


def classify_lead_time(hours: float) -> str:
    if hours < 24:
        return "Elite"
    if hours < 24 * 7:
        return "High"
    if hours < 24 * 30:
        return "Medium"
    return "Low"


def classify_change_failure_rate(percent: float) -> str:
    if percent <= 15:
        return "Elite/High"
    if percent <= 30:
        return "Medium"
    return "Low"


def classify_mttr(hours: float) -> str:
    if hours < 1:
        return "Elite"
    if hours < 24:
        return "High"
    if hours < 24 * 7:
        return "Medium"
    return "Low"


# --------------------------------------------------------------------------- #
# Чистые функции расчёта метрик (покрыты unit-тестами)
# --------------------------------------------------------------------------- #
def compute_deployment_frequency(
    deployments: list[dict[str, Any]], window_days: int
) -> dict[str, Any]:
    """Частота развёртываний: только успешные deployment-события за окно."""
    if window_days <= 0:
        raise ValueError("window_days must be positive")

    total = len(deployments)
    successful = [d for d in deployments if d.get("state") == SUCCESS_STATE]

    if total == 0:
        return {
            "value": None,
            "display": NA,
            "per_week": None,
            "per_day": None,
            "successful": 0,
            "total": 0,
            "level": NA,
            "note": "Deployment-события за период не найдены (Deployments API пуст).",
        }

    per_day = len(successful) / window_days
    per_week = per_day * 7
    return {
        "value": round(per_week, 2),
        "display": f"{per_week:.2f} / нед.",
        "per_week": round(per_week, 2),
        "per_day": round(per_day, 4),
        "successful": len(successful),
        "total": total,
        "level": classify_deployment_frequency(per_week),
        "note": "Учитываются только успешные deployment statuses.",
    }


def compute_change_failure_rate(deployments: list[dict[str, Any]]) -> dict[str, Any]:
    """CFR = Failed Deployments / Total Deployments * 100%."""
    total = len(deployments)
    if total == 0:
        return {
            "value": None,
            "display": NA,
            "failed": 0,
            "total": 0,
            "level": NA,
            "note": "Нет deployment-событий для расчёта CFR.",
        }

    failed = sum(1 for d in deployments if d.get("state") in FAILURE_STATES)
    percent = failed / total * 100.0
    return {
        "value": round(percent, 1),
        "display": f"{percent:.1f}%",
        "failed": failed,
        "total": total,
        "level": classify_change_failure_rate(percent),
        "note": "Учитываются только неуспешные deployment statuses, не fix-коммиты.",
    }


def compute_lead_time_for_changes(linked_changes: list[dict[str, Any]]) -> dict[str, Any]:
    """Lead time: среднее время от первого коммита изменения до deployment."""
    durations: list[float] = []
    for item in linked_changes:
        start = item.get("first_commit_at")
        end = item.get("deployed_at")
        if start and end:
            durations.append(_hours_between(parse_iso(start), parse_iso(end)))

    if not durations:
        return {
            "value": None,
            "display": NA,
            "samples": 0,
            "level": NA,
            "note": (
                "Нет достоверной связи commit -> deployment. "
                "Lead Time не подменяется временем PR -> merge."
            ),
        }

    avg = sum(durations) / len(durations)
    return {
        "value": round(avg, 2),
        "display": f"{avg:.2f} ч.",
        "samples": len(durations),
        "level": classify_lead_time(avg),
        "note": "Среднее время от первого коммита изменения до успешного deployment.",
    }


def compute_mean_time_to_restore(incidents: list[dict[str, Any]]) -> dict[str, Any]:
    """MTTR по Issues с меткой incident: от начала до подтверждённого восстановления."""
    durations: list[float] = []
    for issue in incidents:
        started = issue.get("started_at")
        recovered = issue.get("recovered_at")
        if started and recovered:
            durations.append(_hours_between(parse_iso(started), parse_iso(recovered)))

    if not durations:
        return {
            "value": None,
            "display": NA,
            "samples": 0,
            "level": NA,
            "note": "Нет закрытых Issues с меткой `incident` за период; MTTR недоступен.",
        }

    avg = sum(durations) / len(durations)
    return {
        "value": round(avg, 2),
        "display": f"{avg:.2f} ч.",
        "samples": len(durations),
        "level": classify_mttr(avg),
        "note": "Среднее время от создания incident-issue до её закрытия (UTC).",
    }


# --------------------------------------------------------------------------- #
# GitHub REST API клиент
# --------------------------------------------------------------------------- #
class GitHubAPIError(RuntimeError):
    pass


class RateLimitError(GitHubAPIError):
    pass


class GitHubClient:
    def __init__(self, repo: str, token: str | None = None, timeout: int = 20) -> None:
        self.repo = repo
        self.token = token
        self.timeout = timeout

    def _request(
        self, path: str, params: dict[str, Any] | None = None
    ) -> tuple[Any, dict[str, str]]:
        url = path if path.startswith("http") else API_ROOT + path
        if params:
            url = f"{url}?{urllib.parse.urlencode(params)}"
        headers = {
            "Accept": "application/vnd.github+json",
            "User-Agent": "AtelierFlow-DORA",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"

        request = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                payload = response.read().decode("utf-8") or "null"
                return json.loads(payload), dict(response.headers)
        except urllib.error.HTTPError as error:  # type: ignore[attr-defined]
            body = error.read().decode("utf-8", "replace")
            remaining = error.headers.get("X-RateLimit-Remaining", "?")
            if error.code in (403, 429) and "rate limit" in body.lower():
                reset = error.headers.get("X-RateLimit-Reset", "?")
                raise RateLimitError(
                    f"GitHub API rate limit exceeded (remaining={remaining}, reset={reset})."
                ) from error
            if error.code == 404:
                raise GitHubAPIError(f"404 Not Found: {url}") from error
            raise GitHubAPIError(f"GitHub API error {error.code} for {url}: {body[:200]}") from error

    def paginate(
        self, path: str, params: dict[str, Any] | None = None, max_items: int = 1000
    ) -> list[Any]:
        """Постраничный сбор всех элементов (per_page=100)."""
        items: list[Any] = []
        page = 1
        while len(items) < max_items:
            query = dict(params or {})
            query.update({"per_page": 100, "page": page})
            data, _ = self._request(path, query)
            if not isinstance(data, list) or not data:
                break
            items.extend(data)
            if len(data) < 100:
                break
            page += 1
        return items[:max_items]

    # --- конкретные операции -------------------------------------------------
    def list_deployments(self, since: datetime) -> list[dict[str, Any]]:
        deployments = self.paginate(f"/repos/{self.repo}/deployments", max_items=500)
        result = []
        for deployment in deployments:
            created = deployment.get("created_at")
            if created and parse_iso(created) >= since:
                result.append(deployment)
        return result

    def latest_deployment_state(self, deployment_id: int) -> tuple[str, str | None]:
        """Вернуть (state, success_at) по последнему статусу deployment."""
        statuses = self.paginate(
            f"/repos/{self.repo}/deployments/{deployment_id}/statuses", max_items=100
        )
        if not statuses:
            return "pending", None
        latest = max(statuses, key=lambda s: s.get("created_at", ""))
        state = latest.get("state", "pending")
        success_at = latest.get("created_at") if state == SUCCESS_STATE else None
        return state, success_at

    def first_commit_date_for_sha(self, sha: str) -> str | None:
        """Первый коммит изменения (через связанный PR) для данного deployment sha."""
        if not sha:
            return None
        try:
            pulls = self._request(f"/repos/{self.repo}/commits/{sha}/pulls")[0]
        except GitHubAPIError:
            return None
        if not isinstance(pulls, list) or not pulls:
            return None
        pull_number = pulls[0].get("number")
        if not pull_number:
            return None
        commits = self.paginate(f"/repos/{self.repo}/pulls/{pull_number}/commits", max_items=100)
        if not commits:
            return None
        return commits[0].get("commit", {}).get("committer", {}).get("date")

    def list_incident_issues(self, since: datetime) -> list[dict[str, Any]]:
        issues = self.paginate(
            f"/repos/{self.repo}/issues",
            params={"state": "all", "labels": INCIDENT_LABEL},
            max_items=200,
        )
        result = []
        for issue in issues:
            if "pull_request" in issue:
                continue
            created = issue.get("created_at")
            if created and parse_iso(created) >= since:
                result.append(issue)
        return result


# --------------------------------------------------------------------------- #
# Сборка итогового отчёта
# --------------------------------------------------------------------------- #
def collect_report(
    repo: str,
    token: str | None = None,
    window_days: int = 30,
    now: datetime | None = None,
) -> dict[str, Any]:
    now = now or datetime.now(timezone.utc)
    since = now - timedelta(days=window_days)
    client = GitHubClient(repo, token)

    normalized_deployments: list[dict[str, Any]] = []
    linked_changes: list[dict[str, Any]] = []
    environments: dict[str, int] = {}

    raw_deployments = client.list_deployments(since)
    for deployment in raw_deployments:
        state, success_at = client.latest_deployment_state(deployment["id"])
        environment = deployment.get("environment") or "unnamed"
        environments[environment] = environments.get(environment, 0) + 1
        normalized_deployments.append(
            {
                "id": deployment["id"],
                "state": state,
                "environment": environment,
                "created_at": deployment.get("created_at"),
                "success_at": success_at,
                "sha": deployment.get("sha"),
            }
        )
        if state == SUCCESS_STATE:
            first_commit_at = client.first_commit_date_for_sha(deployment.get("sha", ""))
            if first_commit_at and success_at:
                linked_changes.append(
                    {"first_commit_at": first_commit_at, "deployed_at": success_at}
                )

    incident_issues = client.list_incident_issues(since)
    incidents = [
        {
            "started_at": issue.get("created_at"),
            "recovered_at": issue.get("closed_at"),
        }
        for issue in incident_issues
        if issue.get("state") == "closed"
    ]

    return {
        "repository": repo,
        "generated_at": now.strftime("%Y-%m-%d %H:%M UTC"),
        "window_days": window_days,
        "window_from": since.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "window_to": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "methodology": "DORA (Accelerate) via GitHub Deployments API and incident-labeled Issues",
        "data_sources": {
            "deployments": f"/repos/{repo}/deployments (+ statuses)",
            "incidents": f"/repos/{repo}/issues?labels={INCIDENT_LABEL}",
        },
        "raw_counts": {
            "deployments_in_window": len(normalized_deployments),
            "by_environment": environments,
            "incident_issues_closed": len(incidents),
            "linked_commit_deployment_pairs": len(linked_changes),
        },
        "metrics": {
            "deployment_frequency": compute_deployment_frequency(
                normalized_deployments, window_days
            ),
            "lead_time_for_changes": compute_lead_time_for_changes(linked_changes),
            "change_failure_rate": compute_change_failure_rate(normalized_deployments),
            "mean_time_to_restore": compute_mean_time_to_restore(incidents),
        },
    }


def render_markdown(report: dict[str, Any]) -> str:
    metrics = report["metrics"]
    lines = [
        "# Метрики DORA — AtelierFlow",
        "",
        f"- Репозиторий: `{report['repository']}`",
        f"- Период: последние **{report['window_days']} дн.** "
        f"(`{report['window_from']}` → `{report['window_to']}`, UTC)",
        f"- Сформировано: {report['generated_at']}",
        f"- Методика: {report['methodology']}",
        "",
        "| Метрика DORA | Значение | Уровень | Комментарий |",
        "| :--- | :--- | :---: | :--- |",
    ]
    order = [
        ("deployment_frequency", "Deployment Frequency"),
        ("lead_time_for_changes", "Lead Time for Changes"),
        ("change_failure_rate", "Change Failure Rate"),
        ("mean_time_to_restore", "MTTR"),
    ]
    for key, title in order:
        metric = metrics[key]
        lines.append(
            f"| **{title}** | **{metric['display']}** | {metric['level']} | {metric['note']} |"
        )

    lines += [
        "",
        "## Источники данных и объёмы",
        "",
        f"- Deployments в окне: **{report['raw_counts']['deployments_in_window']}** "
        f"(по средам: {report['raw_counts']['by_environment']})",
        f"- Связанных пар commit → deployment: **{report['raw_counts']['linked_commit_deployment_pairs']}**",
        f"- Закрытых incident-issues: **{report['raw_counts']['incident_issues_closed']}**",
        "",
        "> При отсутствии deployment-событий и incident-issues метрики честно показывают "
        "`N/A`: методика не подменяет их коммитами, merge или временем закрытия обычных задач.",
    ]
    return "\n".join(lines) + "\n"


def resolve_token() -> str | None:
    return os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")


def main(argv: list[str] | None = None) -> int:
    import argparse

    parser = argparse.ArgumentParser(description="Расчёт метрик DORA для AtelierFlow")
    parser.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY", "Forwarde/ecomerce-project"))
    parser.add_argument("--window-days", type=int, default=30)
    parser.add_argument("--output-dir", default="reports")
    args = parser.parse_args(argv)

    token = resolve_token()
    if not token:
        print("[warn] GITHUB_TOKEN не задан — используется анонимный доступ (низкий rate limit).")

    try:
        report = collect_report(args.repo, token, args.window_days)
    except RateLimitError as error:
        print(f"[error] {error}")
        return 2
    except GitHubAPIError as error:
        print(f"[error] {error}")
        return 1
    except (urllib.error.URLError, OSError) as error:
        print(f"[error] Не удалось обратиться к GitHub API: {error}")
        return 1

    os.makedirs(args.output_dir, exist_ok=True)
    json_path = os.path.join(args.output_dir, "dora-latest.json")
    md_path = os.path.join(args.output_dir, "dora-latest.md")
    with open(json_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)

    markdown = render_markdown(report)
    with open(md_path, "w", encoding="utf-8") as handle:
        handle.write(markdown)

    print(markdown)
    print(f"[ok] Отчёты сохранены: {json_path}, {md_path}")

    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as handle:
            handle.write(markdown + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
