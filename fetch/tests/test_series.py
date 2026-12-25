import unittest
from datetime import date

from series import average, is_late, span, to_series, what_is_wrong


def month(year, m):
    return year * 12 + m - 1


def monthly(year, m, values):
    return {"axis": {"kind": "calendar", "start": month(year, m), "step": 1}, "values": values}


class ToSeries(unittest.TestCase):
    def test_puts_months_in_order_with_gaps_in_place(self):
        samples = {month(2000, 4): 4.0, month(2000, 1): 1.0, month(2000, 2): None}
        self.assertEqual(to_series(samples), monthly(2000, 1, [1.0, None, None, 4.0]))

    def test_drops_gaps_at_the_ends(self):
        samples = {month(2000, 1): None, month(2000, 2): 2.0, month(2000, 3): 3.0, month(2000, 4): None}
        self.assertEqual(to_series(samples), monthly(2000, 2, [2.0, 3.0]))

    def test_days(self):
        self.assertEqual(to_series({3242: 2.0, 3241: 1.0}, "days"), {
            "axis": {"kind": "fixed", "start": 3241 * 86_400_000, "step": 86_400_000}, "values": [1.0, 2.0]})

    def test_nothing_but_gaps_is_an_error(self):
        for samples in ({}, {month(2000, 1): None}):
            with self.assertRaises(ValueError):
                to_series(samples)


class Span(unittest.TestCase):
    def test_first_and_last_samples(self):
        self.assertEqual(span(monthly(1999, 11, [1, 2, 3])), ("1999-11", "2000-01"))
        self.assertEqual(span(to_series({3241: 1.0, 3242: 2.0}, "days")), ("1978-11-16", "1978-11-17"))


class Late(unittest.TestCase):
    """Judged by the last sample, because old files are sometimes rewritten."""

    def test_more_than_three_months_after_the_last_sample_ended(self):
        ends_in_september = monthly(2026, 1, [1.0] * 9)
        self.assertFalse(is_late(ends_in_september, date(2026, 10, 1)))
        self.assertFalse(is_late(ends_in_september, date(2027, 1, 31)))
        self.assertTrue(is_late(ends_in_september, date(2027, 2, 1)))

    def test_a_source_that_is_only_updated_yearly(self):
        ends_in_march = to_series({(date(2025, 3, 1) - date(1970, 1, 1)).days: 1361.0}, "days")
        self.assertTrue(is_late(ends_in_march, date(2026, 12, 25)))
        self.assertFalse(is_late(ends_in_march, date(2026, 12, 25), months=24))
        self.assertTrue(is_late(ends_in_march, date(2027, 5, 1), months=24))


class WhatIsWrong(unittest.TestCase):
    old = monthly(2000, 1, [1.0, 2.0, 3.0])

    def test_nothing(self):
        for new in (self.old, monthly(2000, 1, [1.1, 2.1, 3.1, 4.0]), monthly(1999, 12, [0.0, 1.0, 2.0, 3.0])):
            self.assertIsNone(what_is_wrong(new, self.old))
        self.assertIsNone(what_is_wrong(self.old, None))

    def test_shorter(self):
        self.assertIn("starts later", what_is_wrong(monthly(2000, 2, [2.0, 3.0, 4.0]), self.old))

    def test_ends_earlier(self):
        self.assertIn("ends earlier", what_is_wrong(monthly(1999, 1, [1.0] * 13), self.old))

    def test_many_new_gaps(self):
        old = monthly(2000, 1, [1.0] * 100)
        self.assertIsNone(what_is_wrong(monthly(2000, 1, [1.0, None] + [1.0] * 98), old))
        self.assertIn("gaps", what_is_wrong(monthly(2000, 1, [1.0] + [None] * 50 + [1.0] * 49), old))

    def test_a_different_kind_of_axis(self):
        self.assertIn("step", what_is_wrong(to_series({3241: 1.0}, "days"), self.old))


class Average(unittest.TestCase):
    def test_shifts_each_to_average_zero_over_the_baseline_first(self):
        a = monthly(2000, 1, [1.0, 3.0, 5.0])
        b = monthly(2000, 1, [10.0, 10.0, 13.0])
        self.assertEqual(average([a, b], ("2000-01", "2000-02")), monthly(2000, 1, [-0.5, 0.5, 3.0]))

    def test_covers_only_the_months_they_all_have(self):
        a = monthly(2000, 1, [0.0, 0.0, 0.0, 2.0])
        b = monthly(2000, 2, [0.0, 0.0, 4.0, 9.0])
        self.assertEqual(average([a, b], ("2000-02", "2000-03")), monthly(2000, 2, [0.0, 0.0, 3.0]))

    def test_a_gap_in_one_is_a_gap(self):
        a = monthly(2000, 1, [0.0, None, 0.0])
        b = monthly(2000, 1, [0.0, 1.0, -1.0])
        self.assertEqual(average([a, b], ("2000-01", "2000-03")), monthly(2000, 1, [0.0, None, -0.5]))

    def test_a_baseline_with_months_missing_is_an_error(self):
        # Otherwise a source that lost its early years would quietly move the average
        with self.assertRaisesRegex(ValueError, "baseline"):
            average([monthly(2000, 1, [1.0, 2.0])], ("1999-12", "2000-02"))


if __name__ == "__main__":
    unittest.main()
