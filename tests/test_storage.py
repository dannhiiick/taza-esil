from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from storage import Storage


class StorageTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.storage = Storage(Path(self.temp_dir.name) / "test.sqlite3")

    def tearDown(self) -> None:
        self.storage.close()
        self.temp_dir.cleanup()

    def test_consent_rate_limit_duplicate_and_points(self) -> None:
        user_id = 123
        self.assertFalse(self.storage.has_consent(user_id))
        self.storage.grant_consent(user_id)
        self.assertTrue(self.storage.has_consent(user_id))

        self.assertEqual(self.storage.reserve_attempt(user_id, 1000, 45, 1), "reserved")
        self.assertEqual(self.storage.reserve_attempt(user_id, 1010, 45, 1), "cooldown")
        self.storage.grant_consent(456)
        self.assertEqual(self.storage.reserve_attempt(456, 1100, 45, 1), "daily_limit")

        points = self.storage.save_submission(
            telegram_id=user_id,
            image_sha256="unique-photo-hash",
            material="pet",
            recyclable=True,
            clean=True,
            confidence=0.95,
            approved=True,
        )
        self.assertEqual(points, 10)
        self.assertTrue(self.storage.has_photo("unique-photo-hash"))
        self.assertIsNone(
            self.storage.save_submission(
                telegram_id=user_id,
                image_sha256="unique-photo-hash",
                material="pet",
                recyclable=True,
                clean=True,
                confidence=0.95,
                approved=True,
            )
        )
        self.assertEqual(self.storage.points_for(user_id), 10)

    def test_delete_removes_consent_and_balance(self) -> None:
        self.storage.grant_consent(321)
        self.storage.delete_user(321)

        self.assertFalse(self.storage.has_consent(321))
        self.assertEqual(self.storage.points_for(321), 0)


if __name__ == "__main__":
    unittest.main()
