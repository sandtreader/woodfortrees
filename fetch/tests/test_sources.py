"""That sources.json makes sense, and covers everything the old site had."""
import json
import unittest
from pathlib import Path

SOURCES = json.loads((Path(__file__).parent.parent / "sources.json").read_text(encoding="utf-8"))
DATASETS = {d["id"]: {**SOURCES["families"][d["family"]], **d} for d in SOURCES["datasets"]}

# Every dataset name in the old site's generate.php, apart from Covid
OLD_TAGS = """
wti hadcrut3vgl hadcrut3vnh hadcrut3vsh hadcrut3gl hadcrut3nh hadcrut3sh hadsst2gl hadsst2nh hadsst2sh hadsst3gl
hadsst3nh hadsst3sh crutem3vgl crutem3vnh crutem3vsh crutem4vgl crutem4vnh crutem4vsh hadcrut4gl hadcrut4nh hadcrut4sh
hadcrut4tr gistemp gistemp-dts gistemp-land uah5 uah uah6 uah-land uah5-land uah6-land rss rss-land best best-upper
best-lower sidc-ssn pmod esrl-co2 jisao-pdo esrl-amo nsidc-seaice-n nsidc-seaice-s
""".split()


class Sources(unittest.TestCase):
    def test_every_old_tag_leads_somewhere(self):
        known = {*DATASETS, *(t for d in DATASETS.values() for t in d.get("tags", [])), *(u["id"] for u in SOURCES["unsupported"])}
        self.assertEqual([t for t in OLD_TAGS if t not in known], [])

    def test_no_name_means_two_things(self):
        names = [d["id"] for d in SOURCES["datasets"]] + [t for d in SOURCES["datasets"] for t in d.get("tags", [])]
        names += [u["id"] for u in SOURCES["unsupported"]]
        self.assertEqual(len(names), len(set(names)))

    def test_successors_are_current(self):
        for d in [*DATASETS.values(), *SOURCES["unsupported"]]:
            if "successor" in d:
                with self.subTest(d["id"]):
                    self.assertNotIn("retired", DATASETS[d["successor"]])

    def test_unversioned_tags_follow_the_newest(self):
        for tag, wanted in (("uah", "uah6.1"), ("uah-land", "uah6.1-land"), ("gistemp-land", "gistemp-dts")):
            self.assertIn(tag, DATASETS[wanted]["tags"])

    def test_each_has_what_the_app_and_references_need(self):
        for d in DATASETS.values():
            with self.subTest(d["id"]):
                for field in ("name", "group", "description", "provider", "page"):
                    self.assertTrue(d.get(field), field)
                self.assertTrue("mean" in d or ("url" in d and "format" in d))
                self.assertTrue(all(s in DATASETS for s in d.get("mean", [])))
                self.assertEqual("{version}" in d.get("url", ""), "version" in d)


if __name__ == "__main__":
    unittest.main()
