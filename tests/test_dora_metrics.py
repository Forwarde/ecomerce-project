"""
Unit-тесты формул DORA (scripts/dora_metrics.py).

Данные полностью синтетические (mock) и используются ТОЛЬКО для проверки формул,
а не для отчёта о реальных результатах проекта.

Запуск:
    python -m unittest discover -s tests -v
"""

from __future__ import annotations

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))

import dora_metrics as dora  # noqa: E402


class DeploymentFrequencyTests(unittest.TestCase):
    def test_no_deployments_returns_na(self) -> None:
        result = dora.compute_deployment_frequency([], 30)
        self.assertIsNone(result["value"])
        self.assertEqual(result["display"], dora.NA)

    def test_counts_only_successful_deployments(self) -> None:
        deployments = [
            {"state": "success"},
            {"state": "success"},
            {"state": "failure"},
            {"state": "pending"},
        ]
        result = dora.compute_deployment_frequency(deployments, 7)
        # 2 успешных за 7 дней => 2/7*7 = 2.0 в неделю
        self.assertAlmostEqual(result["value"], 2.0, places=2)
        self.assertEqual(result["successful"], 2)
        self.assertEqual(result["total"], 4)
        self.assertEqual(result["level"], "High")

    def test_elite_level_for_daily_deploys(self) -> None:
        deployments = [{"state": "success"} for _ in range(21)]
        result = dora.compute_deployment_frequency(deployments, 7)
        self.assertGreaterEqual(result["value"], 7)
        self.assertEqual(result["level"], "Elite")

    def test_invalid_window_raises(self) -> None:
        with self.assertRaises(ValueError):
            dora.compute_deployment_frequency([{"state": "success"}], 0)


class ChangeFailureRateTests(unittest.TestCase):
    def test_no_deployments_returns_na(self) -> None:
        result = dora.compute_change_failure_rate([])
        self.assertIsNone(result["value"])
        self.assertEqual(result["display"], dora.NA)

    def test_formula_failed_over_total(self) -> None:
        deployments = [
            {"state": "success"},
            {"state": "success"},
            {"state": "success"},
            {"state": "failure"},
        ]
        result = dora.compute_change_failure_rate(deployments)
        # 1 / 4 * 100 = 25.0%
        self.assertAlmostEqual(result["value"], 25.0, places=1)
        self.assertEqual(result["failed"], 1)
        self.assertEqual(result["total"], 4)
        self.assertEqual(result["level"], "Medium")

    def test_error_state_counts_as_failure(self) -> None:
        deployments = [{"state": "success"}, {"state": "error"}]
        result = dora.compute_change_failure_rate(deployments)
        self.assertAlmostEqual(result["value"], 50.0, places=1)
        self.assertEqual(result["failed"], 1)


class LeadTimeTests(unittest.TestCase):
    def test_no_linkage_returns_na(self) -> None:
        result = dora.compute_lead_time_for_changes([])
        self.assertIsNone(result["value"])
        self.assertEqual(result["display"], dora.NA)

    def test_average_lead_time_hours(self) -> None:
        linked = [
            {
                "first_commit_at": "2026-01-01T00:00:00Z",
                "deployed_at": "2026-01-01T06:00:00Z",
            },
            {
                "first_commit_at": "2026-01-02T00:00:00Z",
                "deployed_at": "2026-01-02T12:00:00Z",
            },
        ]
        result = dora.compute_lead_time_for_changes(linked)
        # (6 + 12) / 2 = 9 часов
        self.assertAlmostEqual(result["value"], 9.0, places=2)
        self.assertEqual(result["samples"], 2)
        self.assertEqual(result["level"], "Elite")


class MttrTests(unittest.TestCase):
    def test_no_incidents_returns_na(self) -> None:
        result = dora.compute_mean_time_to_restore([])
        self.assertIsNone(result["value"])
        self.assertEqual(result["display"], dora.NA)

    def test_average_recovery_hours(self) -> None:
        incidents = [
            {"started_at": "2026-01-01T00:00:00Z", "recovered_at": "2026-01-01T02:00:00Z"},
            {"started_at": "2026-01-02T00:00:00Z", "recovered_at": "2026-01-02T04:00:00Z"},
        ]
        result = dora.compute_mean_time_to_restore(incidents)
        # (2 + 4) / 2 = 3 часа
        self.assertAlmostEqual(result["value"], 3.0, places=2)
        self.assertEqual(result["samples"], 2)
        self.assertEqual(result["level"], "High")

    def test_open_incident_ignored(self) -> None:
        incidents = [{"started_at": "2026-01-01T00:00:00Z", "recovered_at": None}]
        result = dora.compute_mean_time_to_restore(incidents)
        self.assertEqual(result["display"], dora.NA)


class ClassificationTests(unittest.TestCase):
    def test_lead_time_classification(self) -> None:
        self.assertEqual(dora.classify_lead_time(10), "Elite")
        self.assertEqual(dora.classify_lead_time(48), "High")
        self.assertEqual(dora.classify_lead_time(24 * 10), "Medium")
        self.assertEqual(dora.classify_lead_time(24 * 40), "Low")

    def test_cfr_classification(self) -> None:
        self.assertEqual(dora.classify_change_failure_rate(5), "Elite/High")
        self.assertEqual(dora.classify_change_failure_rate(20), "Medium")
        self.assertEqual(dora.classify_change_failure_rate(40), "Low")


class MarkdownRenderTests(unittest.TestCase):
    def test_render_markdown_contains_all_metrics(self) -> None:
        report = {
            "repository": "owner/repo",
            "generated_at": "2026-01-01 00:00 UTC",
            "window_days": 30,
            "window_from": "2025-12-02T00:00:00Z",
            "window_to": "2026-01-01T00:00:00Z",
            "methodology": "test",
            "data_sources": {},
            "raw_counts": {
                "deployments_in_window": 0,
                "by_environment": {},
                "incident_issues_closed": 0,
                "linked_commit_deployment_pairs": 0,
            },
            "metrics": {
                "deployment_frequency": dora.compute_deployment_frequency([], 30),
                "lead_time_for_changes": dora.compute_lead_time_for_changes([]),
                "change_failure_rate": dora.compute_change_failure_rate([]),
                "mean_time_to_restore": dora.compute_mean_time_to_restore([]),
            },
        }
        markdown = dora.render_markdown(report)
        self.assertIn("Deployment Frequency", markdown)
        self.assertIn("Change Failure Rate", markdown)
        self.assertIn(dora.NA, markdown)


if __name__ == "__main__":
    unittest.main()
