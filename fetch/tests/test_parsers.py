"""Each format, on saved samples of the real files, with the settings from sources.json."""
import json
import unittest
from pathlib import Path

from parsers import FormatError, parse

FETCH = Path(__file__).parent.parent
SOURCES = json.loads((FETCH / "sources.json").read_text(encoding="utf-8"))


def sample(name):
    return (FETCH / "tests/samples" / name).read_text(encoding="utf-8")


def format_of(dataset_id):
    dataset = next(d for d in SOURCES["datasets"] if d["id"] == dataset_id)
    return {**SOURCES["families"][dataset["family"]], **dataset}["format"]


def month(year, m):
    return year * 12 + m - 1


def read(dataset_id, name):
    return parse(sample(name), format_of(dataset_id))


class YearRows(unittest.TestCase):
    def test_gistemp(self):
        samples = read("gistemp", "gistemp.txt")
        self.assertEqual(samples[month(1880, 1)], -0.19)
        self.assertEqual(samples[month(1880, 12)], -0.18)  # not the annual mean after it
        self.assertEqual(samples[month(2026, 11)], 1.72)
        self.assertIsNone(samples[month(2026, 12)])
        self.assertEqual(len(samples), 6 * 12)

    def test_pdo(self):
        samples = read("ncei-pdo", "pdo.txt")
        self.assertEqual(samples[month(1854, 1)], 0.11)
        self.assertEqual(samples[month(2026, 11)], -1.55)
        self.assertIsNone(samples[month(2026, 12)])

    def test_amo_has_the_years_covered_on_its_first_line(self):
        samples = read("esrl-amo", "amo.txt")
        self.assertEqual(samples[month(1856, 1)], 0.243)
        self.assertEqual(samples[month(2023, 1)], 0.192)
        self.assertIsNone(samples[month(2023, 2)])
        self.assertEqual(len(samples), 5 * 12)

    def test_a_year_with_months_missing_from_the_line_is_an_error(self):
        with self.assertRaisesRegex(FormatError, "1881"):
            parse("1880 1 2 3 4 5 6 7 8 9 10 11 12\n1881 1 2 3\n", {"layout": "years"})


class CruPairs(unittest.TestCase):
    """Two lines a year: the values, then the percentage of the world they cover."""

    def test_no_coverage_and_no_value_is_a_gap(self):
        samples = read("crutem3vsh", "cru-start.txt")
        self.assertIsNone(samples[month(1850, 9)])
        self.assertEqual(samples[month(1850, 10)], 0.513)

    def test_coverage_under_half_a_percent_is_still_a_value(self):
        samples = read("crutem3vsh", "cru-start.txt")
        self.assertEqual(samples[month(1850, 1)], -0.897)
        self.assertEqual(samples[month(1851, 9)], -0.020)

    def test_a_true_zero_is_a_value(self):
        text = " 2000 0.000 " + "0.1 " * 12 + "\n 2000 " + "50 " * 12 + "\n"
        self.assertEqual(parse(text, {"layout": "cru"})[month(2000, 1)], 0)

    def test_the_end_of_the_last_year(self):
        samples = read("hadsst3gl", "cru-end.txt")
        self.assertEqual(samples[month(2021, 11)], 0.578)
        self.assertIsNone(samples[month(2021, 12)])

    def test_lines_that_dont_pair_up_are_an_error(self):
        lines = sample("cru-start.txt").splitlines()
        with self.assertRaises(FormatError):
            parse("\n".join(lines[:1] + lines[2:]), {"layout": "cru"})


class Columns(unittest.TestCase):
    def test_met_office(self):
        samples = read("crutem5gl", "metoffice.csv")
        self.assertIsNone(samples[month(1850, 1)])
        self.assertEqual(samples[month(1857, 1)], -1.1653446)
        self.assertEqual(len(read("hadcrut5gl", "hadcrut5.csv")), 3)

    def test_hadsst4(self):
        self.assertEqual(read("hadsst4gl", "hadsst4.csv")[month(1850, 3)], -0.562042)

    def test_hadcrut4(self):
        samples = read("hadcrut4gl", "hadcrut4.txt")
        self.assertEqual(samples, {month(1850, 1): -0.7, month(1850, 2): -0.286, month(1850, 3): -0.732})

    def test_rss(self):
        samples = read("rss", "rss.txt")
        self.assertEqual(samples[month(1979, 1)], -0.225)
        self.assertEqual(len(samples), 5)

    def test_uah_where_missing_values_run_together(self):
        for name in ("uah6.1", "uah6"):
            samples = read(name, "uah-global.txt")
            self.assertIsNone(samples[month(1978, 1)])
            self.assertEqual(samples[month(2026, 11)], 0.768)
            self.assertIsNone(samples[month(2026, 12)])
            self.assertEqual(len(samples), 8)
        self.assertEqual(read("uah5", "uah5-global.txt"), {month(1978, 12): -0.285})

    def test_uah_land(self):
        samples = read("uah6.1-land", "uah-regions.txt")
        self.assertEqual(samples[month(1978, 12)], -0.52)
        self.assertEqual(len(samples), 3)  # and not the Trend or NOTE lines

    def test_sunspots(self):
        samples = read("sidc-ssn", "sidc.txt")
        self.assertEqual(samples[month(1749, 1)], 96.7)
        self.assertEqual(samples[month(2026, 11)], 67)

    def test_sea_ice(self):
        self.assertEqual(read("nsidc-seaice-n", "nsidc-11.csv")[month(1987, 11)], 11.22)
        self.assertIsNone(read("nsidc-seaice-n", "nsidc-12.csv")[month(1987, 12)])

    def test_sea_ice_from_two_sources_has_a_comma_in_quotes(self):
        self.assertEqual(read("nsidc-seaice-s", "nsidc-south-05.csv")[month(2024, 5)], 9.36)

    def test_best_reads_only_the_first_of_its_two_tables(self):
        samples = read("best", "best.txt")
        self.assertEqual(samples[month(1850, 1)], -0.753)
        self.assertEqual(samples[month(2024, 12)], 1.289)
        self.assertAlmostEqual(read("best-upper", "best.txt")[month(1850, 1)], -0.753 + 0.365)
        self.assertAlmostEqual(read("best-lower", "best.txt")[month(1850, 1)], -0.753 - 0.365)

    def test_co2_is_the_monthly_mean(self):
        self.assertEqual(read("esrl-co2", "co2.txt")[month(1958, 3)], 315.71)

    def test_nan_and_blank_are_gaps(self):
        settings = {"layout": "columns", "value": 3}
        self.assertEqual(parse("2000 1 NaN\n2000 2 1.5\n", settings), {month(2000, 1): None, month(2000, 2): 1.5})
        self.assertEqual(parse("2000,1,\n2000,2,1.5\n", settings), {month(2000, 1): None, month(2000, 2): 1.5})

    def test_month_formats(self):
        for text in ("2000-02,1.5", "2000/02 1.5"):
            self.assertEqual(parse(text, {"layout": "columns", "value": 2}), {month(2000, 2): 1.5})


class Days(unittest.TestCase):
    def test_solar(self):
        samples = read("tsi", "tsi.txt")
        # Julian day 2443829 began at noon on 16 November 1978, 3241 days after 1 January 1970
        self.assertEqual(samples[3241], 1361.571)
        self.assertEqual(len(samples), 4)


class WhenTheFormatChanges(unittest.TestCase):
    """Better no update than the wrong numbers."""

    def test_co2_with_its_old_columns(self):
        # NOAA has since changed what is in each column, and the old site drew the wrong one without noticing
        with self.assertRaisesRegex(FormatError, "monthly"):
            read("esrl-co2", "co2-old-columns.txt")

    def test_a_web_page_instead_of_data(self):
        page = "<html><head><title>Service unavailable</title></head><body>Back in 5 minutes</body></html>"
        for dataset in SOURCES["datasets"]:
            if "mean" not in dataset:
                with self.subTest(dataset["id"]), self.assertRaises(FormatError):
                    parse(page, format_of(dataset["id"]))

    def test_a_value_that_isnt_a_number(self):
        with self.assertRaisesRegex(FormatError, "line 2"):
            parse("2000 1 1.5\n2000 2 oops\n", {"layout": "columns", "value": 3})

    def test_a_line_cut_short(self):
        with self.assertRaisesRegex(FormatError, "line 2"):
            parse("2000 1 9 1.5\n2000 2 9\n", {"layout": "columns", "value": 4})

    def test_a_month_twice(self):
        with self.assertRaisesRegex(FormatError, "2000-01"):
            parse("2000 1 1.5\n2000 1 1.6\n", {"layout": "columns", "value": 3})

    def test_a_month_that_doesnt_exist(self):
        with self.assertRaises(FormatError):
            parse("2000 13 1.5\n", {"layout": "columns", "value": 3})


if __name__ == "__main__":
    unittest.main()
