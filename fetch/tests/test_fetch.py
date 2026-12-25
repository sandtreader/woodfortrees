"""Whole runs, with a pretend web and a real directory."""
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from fetch import newest_version, run

COLUMNS = {"layout": "columns", "value": 3}
FAMILY = {"group": "Test", "description": "A test", "provider": "Us", "page": "http://x/", "unit": "°C", "format": COLUMNS}


def text(year, values):
    return "".join(f"{year + i // 12} {i % 12 + 1} {v}\n" for i, v in enumerate(values))


class Run(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.out = Path(directory.name) / "datasets"
        self.web = {"http://x/a": text(2026, [1.0] * 11), "http://x/b": text(2026, [2.0] * 11)}
        self.asked = []
        self.sources = {
            "families": {"f": FAMILY},
            "datasets": [
                {"id": "a", "family": "f", "name": "A", "url": "http://x/a", "tags": ["old-a"]},
                {"id": "b", "family": "f", "name": "B", "url": "http://x/b"},
            ],
            "unsupported": [{"id": "gone", "name": "Gone", "successor": "a", "reason": "It went."}],
        }

    def get(self, url):
        self.asked.append(url)
        if url not in self.web:
            raise OSError("no answer")
        return self.web[url]

    def run_on(self, *day, accept=()):
        return run(self.sources, self.out, self.get, date(*day), accept=accept)

    def file(self, name):
        return json.loads((self.out / f"{name}.json").read_text(encoding="utf-8"))

    def entry(self, dataset_id):
        return next(d for d in self.file("catalogue")["datasets"] if d["id"] == dataset_id)

    def test_writes_each_dataset(self):
        self.assertEqual(self.run_on(2026, 12, 25), [])
        self.assertEqual(self.file("a"), {
            "id": "a", "axis": {"kind": "calendar", "start": 2026 * 12, "step": 1}, "values": [1.0] * 11})

    def test_writes_the_catalogue(self):
        self.run_on(2026, 12, 25)
        self.assertEqual(self.entry("a"), {
            "id": "a", "name": "A", "group": "Test", "description": "A test", "provider": "Us", "page": "http://x/",
            "unit": "°C", "url": "http://x/a", "tags": ["old-a"], "status": "live",
            "start": "2026-01", "end": "2026-11", "samples": 11, "fetched": "2026-12-25", "changed": "2026-12-25"})
        catalogue = self.file("catalogue")
        self.assertEqual([d["id"] for d in catalogue["datasets"]], ["a", "b"])
        self.assertEqual(catalogue["unsupported"], self.sources["unsupported"])

    def test_status(self):
        self.sources["datasets"][1]["retired"] = True
        self.run_on(2027, 6, 1)
        self.assertEqual((self.entry("a")["status"], self.entry("b")["status"]), ("late", "retired"))

    def test_changed_is_when_the_values_last_changed(self):
        self.run_on(2026, 12, 25)
        self.web["http://x/b"] = text(2026, [2.0] * 12)
        self.run_on(2026, 12, 26)
        self.assertEqual((self.entry("a")["changed"], self.entry("a")["fetched"]), ("2026-12-25", "2026-12-26"))
        self.assertEqual(self.entry("b")["changed"], "2026-12-26")

    def test_leaves_the_file_alone_if_nothing_changed(self):
        self.run_on(2026, 12, 25)
        before = (self.out / "a.json").stat().st_mtime_ns
        self.run_on(2026, 12, 26)
        self.assertEqual((self.out / "a.json").stat().st_mtime_ns, before)

    def test_a_failed_fetch_keeps_the_last_good_data(self):
        self.run_on(2026, 12, 25)
        del self.web["http://x/a"]
        self.web["http://x/b"] = text(2026, [2.0] * 12)
        problems = self.run_on(2026, 12, 26)
        self.assertEqual(len(problems), 1)
        for expected in ("a:", "no answer", "2026-12-25"):  # which, why, and how old our copy is
            self.assertIn(expected, problems[0])
        self.assertEqual(self.file("a")["values"], [1.0] * 11)
        self.assertEqual((self.entry("a")["fetched"], self.entry("a")["status"]), ("2026-12-25", "live"))
        self.assertEqual(self.entry("b")["samples"], 12)

    def test_shorter_data_keeps_the_last_good_data(self):
        self.run_on(2026, 12, 25)
        self.web["http://x/a"] = text(2026, [1.0] * 10)
        self.assertIn("ends earlier", self.run_on(2026, 12, 26)[0])
        self.assertEqual(self.entry("a")["samples"], 11)

    def test_shorter_data_can_be_accepted(self):
        self.run_on(2026, 12, 25)
        self.web["http://x/a"] = text(2026, [1.0] * 10)
        self.assertEqual(self.run_on(2026, 12, 26, accept=["a"]), [])
        self.assertEqual(self.entry("a")["samples"], 10)

    def test_a_first_fetch_that_fails(self):
        del self.web["http://x/a"]
        self.assertEqual(len(self.run_on(2026, 12, 25)), 1)
        self.assertEqual(self.entry("a")["status"], "unavailable")
        self.assertNotIn("start", self.entry("a"))
        self.assertFalse((self.out / "a.json").exists())
        self.assertEqual(self.entry("b")["status"], "live")

    def test_unreadable_data(self):
        self.web["http://x/a"] = "<html>Back in 5 minutes</html>"
        self.assertEqual(len(self.run_on(2026, 12, 25)), 1)
        self.assertEqual(self.entry("a")["status"], "unavailable")

    def test_a_bug_in_one_doesnt_stop_the_rest(self):
        self.sources["datasets"][0]["format"] = {"layout": "no such thing"}
        self.assertEqual(len(self.run_on(2026, 12, 25)), 1)
        self.assertEqual(self.entry("b")["status"], "live")

    def test_leaves_no_temporary_files(self):
        self.run_on(2026, 12, 25)
        self.assertEqual(sorted(p.name for p in self.out.iterdir()), ["a.json", "b.json", "catalogue.json"])

    def test_the_same_file_is_fetched_once(self):
        self.sources["datasets"][1]["url"] = "http://x/a"
        self.run_on(2026, 12, 25)
        self.assertEqual(self.asked, ["http://x/a"])

    def test_one_file_for_each_month_of_the_year(self):
        self.sources["datasets"][0]["url"] = "http://x/all/m{month}"
        for m in range(1, 13):
            self.web[f"http://x/all/m{m:02}"] = f"2024 {m} {m}\n2025 {m} {m + 12}\n"
        self.assertEqual(self.run_on(2026, 1, 25), [])
        self.assertEqual(self.file("a")["values"], [float(v) for v in range(1, 25)])
        self.assertEqual(self.entry("a")["url"], "http://x/all/")  # a link that works: the directory they are in
        # Without one month the rest would look like data with gaps
        del self.web["http://x/all/m07"]
        self.assertEqual(len(self.run_on(2026, 1, 26)), 1)

    def test_finds_the_current_version(self):
        self.sources["datasets"][0].update(
            url="http://x/T.{version}/{version}.txt", version={"page": "http://x/", "pattern": r"T\.(\d+\.\d+)"})
        self.web["http://x/"] = "was T.4.9, now T.4.10, see also T.4.2"
        self.web["http://x/T.4.10/4.10.txt"] = text(2026, [5.0] * 11)
        self.assertEqual(self.run_on(2026, 12, 25), [])
        self.assertEqual((self.entry("a")["version"], self.entry("a")["url"]), ("4.10", "http://x/T.4.10/4.10.txt"))
        self.assertNotIn("pattern", json.dumps(self.file("catalogue")))

    def test_no_version_on_the_page(self):
        self.sources["datasets"][0].update(url="http://x/{version}", version={"page": "http://x/", "pattern": r"T\.(\d+)"})
        self.web["http://x/"] = "We have moved"
        self.assertIn("version", self.run_on(2026, 12, 25)[0])

    def test_an_average_of_others(self):
        self.sources["datasets"].insert(0, {
            "id": "mean", "family": "f", "name": "Mean", "mean": ["a", "b"], "baseline": ["2026-01", "2026-02"]})
        self.web["http://x/a"] = text(2026, [1.0, 1.0, 3.0])
        self.web["http://x/b"] = text(2026, [2.0, 2.0, 6.0])
        self.assertEqual(self.run_on(2026, 4, 25), [])
        self.assertEqual(self.file("mean")["values"], [0.0, 0.0, 3.0])
        self.assertEqual(self.entry("mean")["sources"], ["a", "b"])
        # When one can't be fetched, the last good copy will do
        del self.web["http://x/a"]
        self.assertEqual(len(self.run_on(2026, 4, 26)), 1)
        self.assertEqual(self.file("mean")["values"], [0.0, 0.0, 3.0])


class NewestVersion(unittest.TestCase):
    """The Met Office's pages mention old versions too."""

    def test_on_the_real_pages(self):
        fetch = Path(__file__).parent.parent
        families = json.loads((fetch / "sources.json").read_text(encoding="utf-8"))["families"]
        for name, version in (("hadcrut5", "5.2.0.0"), ("hadsst4", "4.2.0.0")):
            page = (fetch / f"tests/samples/version-{name}.html").read_text(encoding="utf-8")
            self.assertEqual(newest_version(page, families[name]["version"]["pattern"]), version)


if __name__ == "__main__":
    unittest.main()
