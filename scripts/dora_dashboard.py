"""
ЛЗ 10. CLI-обёртка над корректным расчётом метрик DORA (см. scripts/dora_metrics.py).

Было: коммиты считались «поставками», fix-коммиты — сбоями, а закрытые Issues — MTTR,
с фиктивными fallback-значениями 4.5 и 1.2 часа.

Стало: четыре метрики считаются по методике DORA (Accelerate) с честным N/A при
отсутствии данных. Подробности — docs/dora-methodology.md.

Запуск:
    python scripts/dora_dashboard.py --window-days 30
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dora_metrics import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
