import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from api.index import app
from mosaic.workspaces import Budget


class Accounts(TestCase):
    def test_budget(self):
        b = Budget(2)
        self.assertEqual([b.allow("a") for _ in range(3)], [True, True, False])
        self.assertTrue(b.allow("b"))

    def test_roles(self):
        c = TestClient(app)
        users = {
            k: dict(token=k * 32, role=v)
            for k, v in [("a", "analyst"), ("b", "viewer"), ("c", "admin")]
        }

        def h(name):
            return {"Authorization": "Bearer " + name * 32}

        url = "/api/v1/workspaces"
        with (
            TemporaryDirectory() as d,
            patch.dict(
                os.environ,
                ATLAS_VIEW_DB=str(Path(d) / "bookmarks.db"),
                ATLAS_ACCOUNTS=json.dumps(users),
                VERCEL="",
            ),
        ):
            self.assertEqual(c.get(url).status_code, 401)
            data = {"views": ["/workspace?city=chi&month=2024-05"]}
            self.assertEqual(c.put(url, json=data, headers=h("a")).status_code, 200)
            self.assertEqual(c.get(url, headers=h("a")).json()["views"], data["views"])
            self.assertEqual(c.get(url, headers=h("b")).json()["views"], [])
            self.assertEqual(c.put(url, json=data, headers=h("b")).status_code, 403)
            self.assertEqual(
                c.put(
                    url, json={"views": ["https://example.org/"]}, headers=h("a")
                ).status_code,
                422,
            )
            self.assertEqual(
                c.get("/api/v1/admin/usage", headers=h("a")).status_code, 403
            )
            self.assertEqual(
                c.get("/api/v1/admin/usage", headers=h("c")).json()[
                    "accountsWithBookmarks"
                ],
                1,
            )
            self.assertEqual(
                c.put(url, json={"views": []}, headers=h("a")).status_code, 200
            )
            self.assertEqual(c.get(url, headers=h("a")).json()["views"], [])
