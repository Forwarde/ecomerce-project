"""
Загрузчик данных для Executive Dashboard (ЛЗ 14).

Убирает hardcoded-значения из dashboard-кода: все показатели загружаются из
подготовленных JSON/CSV-файлов и GitHub API. У каждого набора данных есть
источник (source) и дата актуализации (as_of). Если источника нет, возвращается
честный статус «данные недоступны» вместо вымышленного числа.
"""

from __future__ import annotations

import csv
import json
import os
import sys
from datetime import datetime, timezone
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dora_metrics import GitHubAPIError, GitHubClient, RateLimitError, resolve_token  # noqa: E402

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UNAVAILABLE_TEXT = "Data unavailable / Деректер жеткіліксіз"


def _dataset(
    available: bool,
    source: str,
    as_of: str,
    data: Any = None,
    note: str = "",
) -> dict[str, Any]:
    return {
        "available": available,
        "source": source,
        "as_of": as_of,
        "data": data,
        "note": note,
    }


def _unavailable(source: str, note: str) -> dict[str, Any]:
    return _dataset(False, source, "-", None, note)


# --------------------------------------------------------------------------- #
# Загрузка подготовленных данных
# --------------------------------------------------------------------------- #
def load_json_file(rel_path: str) -> dict[str, Any] | None:
    path = os.path.join(REPO_ROOT, rel_path)
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as handle:
        return json.load(handle)


def load_pm_dataset(name: str, rel_path: str) -> dict[str, Any]:
    payload = load_json_file(rel_path)
    if not payload:
        return _unavailable(f"{rel_path} (отсутствует)", "Файл подготовленных данных не найден.")
    return _dataset(
        True,
        payload.get("source", rel_path),
        payload.get("as_of", "-"),
        payload,
    )


def load_dora(rel_path: str = "reports/dora-latest.json") -> dict[str, Any]:
    payload = load_json_file(rel_path)
    if not payload:
        return _unavailable(
            rel_path,
            "Сначала выполните: python scripts/dora_dashboard.py --output-dir reports",
        )
    return _dataset(
        True,
        f"GitHub Deployments API (+ {rel_path})",
        payload.get("generated_at", "-"),
        payload,
    )


def load_budget(rel_path: str = "docs/lab03-tco-roi.csv") -> dict[str, Any]:
    path = os.path.join(REPO_ROOT, rel_path)
    if not os.path.exists(path):
        return _unavailable(rel_path, "CSV бюджета не найден.")

    with open(path, "r", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))

    def num(value: str) -> int:
        try:
            return int(float(value))
        except (TypeError, ValueError):
            return 0

    capex_total = sum(num(r["Year_0_CAPEX_KZT"]) for r in rows if r["Category"] == "CAPEX")
    opex_y1 = sum(num(r["Year_1_OPEX_KZT"]) for r in rows if r["Category"] == "OPEX")
    tco_row = next((r for r in rows if r["Category"] == "TOTAL_TCO"), None)
    roi_row = next(
        (r for r in rows if r["Category"] == "METRICS" and "ROI_Percent" in r["Item"]), None
    )
    vps_row = next((r for r in rows if "Cloud VPS" in r.get("Item", "")), None)
    licenses_row = next((r for r in rows if "Licenses" in r.get("Item", "")), None)

    data = {
        "capex_kzt": capex_total,
        "opex_year1_kzt": opex_y1,
        "opex_monthly_kzt": round(opex_y1 / 12, 2) if opex_y1 else 0,
        "tco_3yr_kzt": num(tco_row["Total_3Yr_KZT"]) if tco_row else None,
        "roi_percent": float(roi_row["Total_3Yr_KZT"]) if roi_row else None,
        "monthly_vps_kzt": num(vps_row["Year_1_OPEX_KZT"]) // 12 if vps_row else None,
        "licenses_3yr_kzt": num(licenses_row["Total_3Yr_KZT"]) if licenses_row else 0,
        "currency": "KZT",
    }
    return _dataset(True, rel_path, "Статический бизнес-кейс (ЛЗ 3)", data)


# --------------------------------------------------------------------------- #
# Живые данные GitHub API (backlog, CI/CD)
# --------------------------------------------------------------------------- #
def fetch_github_live(
    repo: str, token: str | None = None, max_issues: int = 500
) -> dict[str, Any]:
    source = f"GitHub API ({repo})"
    try:
        client = GitHubClient(repo, token)
        open_issues = [
            i
            for i in client.paginate(
                f"/repos/{repo}/issues", {"state": "open"}, max_items=max_issues
            )
            if "pull_request" not in i
        ]
        closed_issues = [
            i
            for i in client.paginate(
                f"/repos/{repo}/issues", {"state": "closed"}, max_items=max_issues
            )
            if "pull_request" not in i
        ]
        runs_payload, _ = client._request(  # noqa: SLF001
            f"/repos/{repo}/actions/runs", {"per_page": 50}
        )
        runs = (runs_payload or {}).get("workflow_runs", [])
        completed = [r for r in runs if r.get("status") == "completed"]
        successful = [r for r in completed if r.get("conclusion") == "success"]
        ci_success_rate = round(len(successful) / len(completed) * 100, 1) if completed else None

        data = {
            "open_issues": len(open_issues),
            "closed_issues": len(closed_issues),
            "recent_workflow_runs": len(runs),
            "recent_completed_runs": len(completed),
            "ci_success_rate_percent": ci_success_rate,
        }
        return _dataset(
            True,
            source,
            datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            data,
        )
    except (GitHubAPIError, RateLimitError) as error:
        return _unavailable(source, f"GitHub API недоступен: {error}")
    except OSError as error:
        return _unavailable(source, f"Нет сетевого доступа к GitHub API: {error}")


# --------------------------------------------------------------------------- #
# Сборка всех секций
# --------------------------------------------------------------------------- #
def build_all(repo: str | None = None, token: str | None = None) -> dict[str, Any]:
    repo = repo or os.environ.get("GITHUB_REPOSITORY", "Forwarde/ecomerce-project")
    token = token or resolve_token()
    return {
        "repo": repo,
        "overview": load_pm_dataset(
            "overview", "data/pm/project-overview.json"
        ),
        "dora": load_dora(),
        "flow": load_pm_dataset("flow", "data/pm/flow-metrics.json"),
        "quality": load_pm_dataset("quality", "data/pm/quality.json"),
        "budget": load_budget(),
        "risks": load_pm_dataset("risks", "data/pm/risks.json"),
        "wsjf": load_pm_dataset("wsjf", "data/pm/wsjf.json"),
        "backlog": fetch_github_live(repo, token),
    }


# --------------------------------------------------------------------------- #
# Помощники вычислений
# --------------------------------------------------------------------------- #
def top_risks(risks_dataset: dict[str, Any], limit: int = 5) -> list[dict[str, Any]]:
    if not risks_dataset["available"]:
        return []
    risks = sorted(risks_dataset["data"]["risks"], key=lambda r: r["score"], reverse=True)
    return risks[:limit]


def open_critical_risks(risks_dataset: dict[str, Any]) -> int | None:
    if not risks_dataset["available"]:
        return None
    threshold = risks_dataset["data"].get("critical_threshold", 15)
    return sum(1 for r in risks_dataset["data"]["risks"] if r["score"] >= threshold)


def overall_progress(overview_dataset: dict[str, Any]) -> float | None:
    if not overview_dataset["available"]:
        return None
    milestones = overview_dataset["data"]["milestones"]
    if not milestones:
        return None
    return round(sum(m["fact"] for m in milestones) / len(milestones), 1)


def top_wsjf(wsjf_dataset: dict[str, Any], limit: int = 5) -> list[dict[str, Any]]:
    if not wsjf_dataset["available"]:
        return []
    initiatives = sorted(
        wsjf_dataset["data"]["initiatives"], key=lambda i: i["wsjf"], reverse=True
    )
    return initiatives[:limit]
