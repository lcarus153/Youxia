"""Offline checks for the catalogue report and its dependency graph."""

import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import catalog


def row(*refs, version="2.0", game="1"):
    return dict(requires=list(refs), games=[game], version=version, source="https://example.org/")


class DependencyTests(unittest.TestCase):
    def test_shared_dependency_retains_each_declaration(self):
        report = catalog.dependencies(
            {
                "Game-Mod": row("Helper-2.0", "Shared-1.0"),
                "Shared": row(),
                "Helper": row("Shared-2.0"),
            }
        )
        self.assertEqual(report["order"]["Game-Mod"], ["Shared", "Helper"])
        self.assertEqual(report["declarations"], 3)
        self.assertEqual(report["differences"], 1)
        self.assertEqual(report["edges"][1]["status"], "different")
        self.assertEqual(report["edges"][1]["dependency"], "Shared")
        self.assertEqual(report["edges"][1]["declared"], "1.0")

    def test_unknown_version_does_not_signal_a_version_difference(self):
        report = catalog.dependencies({"Mod": row("Loader", "Site-1.0"),
                                       "Loader": row(), "Site": row(version=None)})
        self.assertEqual(report["unspecified"], 2)
        self.assertEqual(report["differences"], 0)

    def test_invalid_graphs_fail_before_publication(self):
        for data, message in (
            ({"A": row("A")}, "cycle"),
            ({"A": row("B"), "B": row("A-1.0")}, "cycle"),
            ({"A": row("B")}, "Unlisted"),
            ({"A": row("B"), "B": row(game="2")}, "Unrelated"),
            ({"A": row("B", "B-1.1"), "B": row()}, "Repeated"),
            ({"A": row(None)}, "dependency ID"),
            ({"A": dict(requires="B")}, "Expected a list"),
        ):
            with self.subTest(graph=data):
                with self.assertRaisesRegex(ValueError, message):
                    catalog.dependencies(data)

    def test_report_command_matches_generated_document(self):
        report = json.loads(subprocess.check_output(
            [sys.executable, "-B", str(ROOT / "tools" / "catalog.py"), "--check", "--report"],
        ))
        self.assertEqual(report, catalog.dependencies(catalog.mods.CATALOG))
        for name, deps in report["order"].items():
            self.assertEqual(len(set(deps)), len(deps))
            self.assertNotIn(name, deps)
            for i, dep in enumerate(deps):
                self.assertTrue(set(report["order"][dep]).issubset(deps[:i]))
