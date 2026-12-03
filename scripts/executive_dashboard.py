"""
ЛЗ 14. Дашборд руководителя проекта AtelierFlow (Executive Dashboard).

Полностью динамическая версия: показатели загружаются из подготовленных
JSON/CSV и GitHub API (см. scripts/dashboard_data.py). Hardcoded-значения,
выдававшиеся за реальные метрики, удалены. Для каждого блока выводится
источник данных и дата актуализации; при отсутствии источника — честная
пометка «Data unavailable / Деректер жеткіліксіз».

Два бесплатных режима запуска:
  1. Веб-дашборд (Streamlit): streamlit run scripts/executive_dashboard.py
  2. Консольный режим (без зависимостей): python scripts/executive_dashboard.py
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import dashboard_data as dd  # noqa: E402


def _fmt_int(value: int | None) -> str:
    return f"{value:,}".replace(",", " ") if isinstance(value, int) else "—"


def _source_line(dataset: dict) -> str:
    return f"    (источник: {dataset['source']}; обновлено: {dataset['as_of']})"


# --------------------------------------------------------------------------- #
# Консольный рендер
# --------------------------------------------------------------------------- #
def render_cli(dataset: dict) -> None:
    line = "=" * 72
    print(line)
    overview = dataset["overview"]
    title = overview["data"]["project"] if overview["available"] else "AtelierFlow"
    status = overview["data"]["status"] if overview["available"] else dd.UNAVAILABLE_TEXT
    print(f"EXECUTIVE DASHBOARD: {title}")
    print(f"Общий статус: {status}")
    if overview["available"]:
        print(f"Достижимость вех: {dd.overall_progress(overview)}%")
        print(_source_line(overview))
    print(line)

    # 1. Обзор проекта
    print("\n1. PROJECT OVERVIEW")
    if overview["available"]:
        for milestone in overview["data"]["milestones"]:
            print(f"    - {milestone['name']:<46} факт {milestone['fact']}%")
    else:
        print(f"    {dd.UNAVAILABLE_TEXT}")

    # 2. DORA
    print("\n2. DORA METRICS")
    dora = dataset["dora"]
    if dora["available"]:
        for key, label in [
            ("deployment_frequency", "Deployment Frequency"),
            ("lead_time_for_changes", "Lead Time for Changes"),
            ("change_failure_rate", "Change Failure Rate"),
            ("mean_time_to_restore", "MTTR"),
        ]:
            metric = dora["data"]["metrics"][key]
            print(f"    - {label:<24}: {metric['display']:<14} (уровень: {metric['level']})")
        print(_source_line(dora))
    else:
        print(f"    {dd.UNAVAILABLE_TEXT} — {dora['note']}")

    # 3. Поток
    print("\n3. FLOW METRICS")
    flow = dataset["flow"]
    if flow["available"]:
        s1, s2 = flow["data"]["sprint1"], flow["data"]["sprint2"]
        print(f"    - Throughput:      {s1['throughput_per_week']} → {s2['throughput_per_week']} зад./нед.")
        print(f"    - Avg Cycle Time:  {s1['avg_cycle_time_hours']} → {s2['avg_cycle_time_hours']} ч")
        print(f"    - p85 Cycle Time:  {s1['p85_cycle_time_hours']} → {s2['p85_cycle_time_hours']} ч")
        print(f"    - WIP:             {s1['wip_current']} → {s2['wip_current']} задач")
        print(f"    - CFD (накопл. Done): {flow['data']['cfd_cumulative_done']}")
        print(_source_line(flow))
    else:
        print(f"    {dd.UNAVAILABLE_TEXT}")

    # 4. Качество
    print("\n4. QUALITY METRICS")
    quality = dataset["quality"]
    backlog = dataset["backlog"]
    if quality["available"]:
        q = quality["data"]
        print(f"    - UAT сценарии:    {q['uat_scenarios_passed']}/{q['uat_scenarios_total']} PASSED")
        print(f"    - k6 порог p95:    < {q['k6_p95_threshold_ms']} мс (измерение — в CI)")
        print(f"    - k6 error rate:   < {q['k6_error_rate_threshold_pct']}%")
        print(f"    - Trivy CRITICAL:  {q['trivy_critical_findings']}")
        print(_source_line(quality))
    else:
        print(f"    {dd.UNAVAILABLE_TEXT}")
    if backlog["available"]:
        rate = backlog["data"]["ci_success_rate_percent"]
        print(f"    - CI success rate: {rate if rate is not None else 'N/A'}% "
              f"(из {backlog['data']['recent_completed_runs']} завершённых runs)")
        print(_source_line(backlog))
    else:
        print(f"    - CI success rate: {dd.UNAVAILABLE_TEXT}")

    # 5. Бюджет и FinOps
    print("\n5. BUDGET & FINOPS")
    budget = dataset["budget"]
    if budget["available"]:
        b = budget["data"]
        print(f"    - CAPEX:           {_fmt_int(b['capex_kzt'])} ₸")
        print(f"    - OPEX (год 1):    {_fmt_int(b['opex_year1_kzt'])} ₸ (~{_fmt_int(int(b['opex_monthly_kzt']))} ₸/мес.)")
        print(f"    - TCO 3 года:      {_fmt_int(b['tco_3yr_kzt'])} ₸")
        print(f"    - ROI (базовый):   {b['roi_percent']}%")
        print(f"    - Лицензии (3 г.): {_fmt_int(b['licenses_3yr_kzt'])} ₸")
        print(_source_line(budget))
    else:
        print(f"    {dd.UNAVAILABLE_TEXT}")

    # 6. Риски
    print("\n6. RISK MANAGEMENT")
    risks = dataset["risks"]
    if risks["available"]:
        print(f"    - Всего рисков:    {len(risks['data']['risks'])}")
        print(f"    - Открытых крит. (score ≥ {risks['data']['critical_threshold']}): {dd.open_critical_risks(risks)}")
        for risk in dd.top_risks(risks):
            print(f"      • {risk['id']} (score {risk['score']}): {risk['description'][:60]}")
        print(_source_line(risks))
    else:
        print(f"    {dd.UNAVAILABLE_TEXT}")

    # 7. Бэклог и WSJF
    print("\n7. BACKLOG & WSJF")
    wsjf = dataset["wsjf"]
    if wsjf["available"]:
        for initiative in dd.top_wsjf(wsjf):
            print(f"    - {initiative['id']} (WSJF {initiative['wsjf']}): {initiative['name'][:52]}")
        print(_source_line(wsjf))
    else:
        print(f"    {dd.UNAVAILABLE_TEXT}")
    if backlog["available"]:
        print(f"    - Open issues:     {backlog['data']['open_issues']}")
        print(f"    - Closed issues:   {backlog['data']['closed_issues']}")
        print(_source_line(backlog))
    else:
        print(f"    - Issues: {dd.UNAVAILABLE_TEXT}")
    print("=" * 72)


# --------------------------------------------------------------------------- #
# Streamlit рендер
# --------------------------------------------------------------------------- #
def render_streamlit() -> None:
    import streamlit as st

    st.set_page_config(page_title="AtelierFlow Executive Dashboard", layout="wide")

    dataset = dd.build_all()
    overview = dataset["overview"]

    st.title("AtelierFlow — Executive Dashboard")
    subtitle = overview["data"]["project"] if overview["available"] else "Данные проекта"
    st.caption(subtitle)

    # Плашка общего статуса
    if overview["available"]:
        st.success(f"Общий статус: {overview['data']['status']} — {overview['data'].get('status_note', '')}")
    else:
        st.warning(dd.UNAVAILABLE_TEXT)

    # 1. Project Overview
    st.header("1. Project Overview")
    if overview["available"]:
        progress = dd.overall_progress(overview)
        col_a, col_b = st.columns([1, 3])
        col_a.metric("Общий прогресс", f"{progress}%")
        with col_b:
            for milestone in overview["data"]["milestones"]:
                st.write(f"**{milestone['name']}** — {milestone['fact']}%")
                st.progress(milestone["fact"] / 100)
        st.caption(f"Источник: {overview['source']} · обновлено: {overview['as_of']}")
    else:
        st.info(dd.UNAVAILABLE_TEXT)

    # 2. DORA
    st.header("2. DORA Metrics")
    dora = dataset["dora"]
    if dora["available"]:
        metrics = dora["data"]["metrics"]
        columns = st.columns(4)
        columns[0].metric("Deployment Frequency", metrics["deployment_frequency"]["display"])
        columns[1].metric("Lead Time", metrics["lead_time_for_changes"]["display"])
        columns[2].metric("Change Failure Rate", metrics["change_failure_rate"]["display"])
        columns[3].metric("MTTR", metrics["mean_time_to_restore"]["display"])
        st.caption(f"Источник: {dora['source']} · обновлено: {dora['as_of']}")
        st.caption("Значение N/A означает отсутствие данных, а не ноль.")
    else:
        st.info(f"{dd.UNAVAILABLE_TEXT} — {dora['note']}")

    # 3. Flow Metrics
    st.header("3. Flow Metrics")
    flow = dataset["flow"]
    if flow["available"]:
        s1, s2 = flow["data"]["sprint1"], flow["data"]["sprint2"]
        columns = st.columns(4)
        columns[0].metric("Throughput /нед.", f"{s2['throughput_per_week']}", f"{s2['throughput_per_week'] - s1['throughput_per_week']:+.1f}")
        columns[1].metric("Avg Cycle Time", f"{s2['avg_cycle_time_hours']} ч", f"{s2['avg_cycle_time_hours'] - s1['avg_cycle_time_hours']:+.1f} ч")
        columns[2].metric("p85 Cycle Time", f"{s2['p85_cycle_time_hours']} ч", f"{s2['p85_cycle_time_hours'] - s1['p85_cycle_time_hours']:+.1f} ч")
        columns[3].metric("WIP", f"{s2['wip_current']}", f"{s2['wip_current'] - s1['wip_current']:+.1f}")
        st.line_chart(flow["data"]["cfd_cumulative_done"])
        st.caption("CFD (накопленное число задач в Done, 2 спринта) · источник: "
                   f"{flow['source']} · обновлено: {flow['as_of']}")
    else:
        st.info(dd.UNAVAILABLE_TEXT)

    # 4. Quality Metrics
    st.header("4. Quality Metrics")
    quality = dataset["quality"]
    backlog = dataset["backlog"]
    if quality["available"]:
        q = quality["data"]
        columns = st.columns(4)
        columns[0].metric("UAT PASSED", f"{q['uat_scenarios_passed']}/{q['uat_scenarios_total']}")
        columns[1].metric("k6 p95 порог", f"< {q['k6_p95_threshold_ms']} мс")
        columns[2].metric("k6 error rate", f"< {q['k6_error_rate_threshold_pct']}%")
        columns[3].metric("Trivy CRITICAL", f"{q['trivy_critical_findings']}")
        st.caption(f"Источник: {quality['source']} · обновлено: {quality['as_of']}")
    else:
        st.info(dd.UNAVAILABLE_TEXT)
    if backlog["available"]:
        rate = backlog["data"]["ci_success_rate_percent"]
        st.metric("CI success rate", f"{rate if rate is not None else 'N/A'}%")
        st.caption(f"Источник: {backlog['source']} · обновлено: {backlog['as_of']}")
    else:
        st.info(f"CI success rate: {dd.UNAVAILABLE_TEXT} — {backlog['note']}")

    # 5. Budget & FinOps
    st.header("5. Budget & FinOps")
    budget = dataset["budget"]
    if budget["available"]:
        b = budget["data"]
        columns = st.columns(4)
        columns[0].metric("CAPEX", f"{_fmt_int(b['capex_kzt'])} ₸")
        columns[1].metric("OPEX (год 1)", f"{_fmt_int(b['opex_year1_kzt'])} ₸")
        columns[2].metric("TCO 3 года", f"{_fmt_int(b['tco_3yr_kzt'])} ₸")
        columns[3].metric("ROI", f"{b['roi_percent']}%")
        st.caption(f"Источник: {budget['source']} · обновлено: {budget['as_of']}")
    else:
        st.info(dd.UNAVAILABLE_TEXT)

    # 6. Risk Management
    st.header("6. Risk Management")
    risks = dataset["risks"]
    if risks["available"]:
        columns = st.columns(3)
        columns[0].metric("Всего рисков", f"{len(risks['data']['risks'])}")
        columns[1].metric("Критических (score ≥ threshold)", f"{dd.open_critical_risks(risks)}")
        columns[2].metric("Порог критичности", f"{risks['data']['critical_threshold']}")
        st.dataframe(
            [{"ID": r["id"], "Категория": r["category"], "Score": r["score"],
              "Описание": r["description"], "Владелец": r["owner"]}
             for r in dd.top_risks(risks, limit=10)],
            use_container_width=True,
        )
        st.caption(f"Источник: {risks['source']} · обновлено: {risks['as_of']}")
    else:
        st.info(dd.UNAVAILABLE_TEXT)

    # 7. Backlog & WSJF
    st.header("7. Backlog & WSJF")
    wsjf = dataset["wsjf"]
    if wsjf["available"]:
        st.dataframe(
            [{"ID": i["id"], "Инициатива": i["name"], "WSJF": i["wsjf"],
              "Job Size": i["job_size"], "Решение": i["decision"]}
             for i in dd.top_wsjf(wsjf, limit=10)],
            use_container_width=True,
        )
        st.caption(f"Источник: {wsjf['source']} · обновлено: {wsjf['as_of']}")
    else:
        st.info(dd.UNAVAILABLE_TEXT)
    if backlog["available"]:
        columns = st.columns(3)
        columns[0].metric("Open issues", f"{backlog['data']['open_issues']}")
        columns[1].metric("Closed issues", f"{backlog['data']['closed_issues']}")
        columns[2].metric("CI runs (последние)", f"{backlog['data']['recent_workflow_runs']}")
        st.caption(f"Источник: {backlog['source']} · обновлено: {backlog['as_of']}")
    else:
        st.info(f"Backlog: {dd.UNAVAILABLE_TEXT} — {backlog['note']}")


def main() -> None:
    try:
        import streamlit.runtime.scriptrunner as script_runner

        if script_runner.get_script_run_ctx() is not None:
            render_streamlit()
            return
    except Exception:
        pass
    render_cli(dd.build_all())


if __name__ == "__main__":
    main()
