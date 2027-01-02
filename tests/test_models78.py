import json
import unittest
from pathlib import Path

from mosaic.analysis import dbscan, kmeans
from scripts.check_models import score


class Validation(unittest.TestCase):
    def test_radius_inclusive_across_negative_buckets(self):
        self.assertEqual(dbscan([(-3, -4), (0, 0), (6, 0)], 5, 2), [0, 0, -1])

    def test_repeated_fit(self):
        pts = [(0, 1), (1, 1), (70, 21), (71, 22)]
        result = kmeans(pts, [5, 200, 5, 10], 2)
        self.assertEqual(result, kmeans(pts, [5, 200, 5, 10], 2))
        self.assertEqual(result[0], result[1])
        self.assertNotEqual(result[0], result[2])

    def test_holdout(self):
        for data in json.loads(Path("public/recent.json").read_text()).values():
            runs = list(score(data))
            self.assertEqual(len(runs), 4)
            for run in runs:
                self.assertLess(run["train"], run["test"])
                self.assertGreater(run["hits"] + run["missed"], 0)
