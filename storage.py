from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path


class Storage:
    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self._connection = sqlite3.connect(path)
        self._connection.row_factory = sqlite3.Row
        self._connection.execute("PRAGMA foreign_keys = ON")
        self._connection.execute("PRAGMA journal_mode = WAL")
        self._connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                telegram_id INTEGER PRIMARY KEY,
                consented_at TEXT,
                points INTEGER NOT NULL DEFAULT 0,
                last_request_at REAL NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS submissions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                telegram_id INTEGER NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
                image_sha256 TEXT NOT NULL UNIQUE,
                material TEXT NOT NULL,
                recyclable INTEGER NOT NULL,
                clean INTEGER NOT NULL,
                confidence REAL NOT NULL,
                awarded_points INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS daily_usage (
                usage_date TEXT PRIMARY KEY,
                attempts INTEGER NOT NULL DEFAULT 0
            );
            """
        )
        self._connection.commit()

    def close(self) -> None:
        self._connection.close()

    def has_consent(self, telegram_id: int) -> bool:
        row = self._connection.execute(
            "SELECT consented_at FROM users WHERE telegram_id = ?",
            (telegram_id,),
        ).fetchone()
        return row is not None and row["consented_at"] is not None

    def grant_consent(self, telegram_id: int) -> None:
        consented_at = datetime.now(timezone.utc).isoformat()
        self._connection.execute(
            """
            INSERT INTO users (telegram_id, consented_at)
            VALUES (?, ?)
            ON CONFLICT(telegram_id) DO UPDATE SET consented_at = excluded.consented_at
            """,
            (telegram_id, consented_at),
        )
        self._connection.commit()

    def reserve_attempt(
        self,
        telegram_id: int,
        now: float,
        cooldown: float,
        daily_limit: int,
    ) -> str:
        self._connection.execute("BEGIN IMMEDIATE")
        try:
            row = self._connection.execute(
                "SELECT consented_at, last_request_at FROM users WHERE telegram_id = ?",
                (telegram_id,),
            ).fetchone()
            if row is None or row["consented_at"] is None:
                self._connection.rollback()
                return "consent_required"
            if now - row["last_request_at"] < cooldown:
                self._connection.rollback()
                return "cooldown"
            usage_date = datetime.fromtimestamp(now, timezone.utc).date().isoformat()
            usage = self._connection.execute(
                "SELECT attempts FROM daily_usage WHERE usage_date = ?",
                (usage_date,),
            ).fetchone()
            if usage is not None and usage["attempts"] >= daily_limit:
                self._connection.rollback()
                return "daily_limit"
            self._connection.execute(
                "UPDATE users SET last_request_at = ? WHERE telegram_id = ?",
                (now, telegram_id),
            )
            self._connection.execute(
                """
                INSERT INTO daily_usage (usage_date, attempts) VALUES (?, 1)
                ON CONFLICT(usage_date) DO UPDATE SET attempts = attempts + 1
                """,
                (usage_date,),
            )
            self._connection.commit()
            return "reserved"
        except sqlite3.Error:
            self._connection.rollback()
            raise

    def has_photo(self, image_sha256: str) -> bool:
        row = self._connection.execute(
            "SELECT 1 FROM submissions WHERE image_sha256 = ?",
            (image_sha256,),
        ).fetchone()
        return row is not None

    def save_submission(
        self,
        telegram_id: int,
        image_sha256: str,
        material: str,
        recyclable: bool,
        clean: bool,
        confidence: float,
        approved: bool,
    ) -> int | None:
        awarded_points = 10 if approved else 0
        created_at = datetime.now(timezone.utc).isoformat()
        self._connection.execute("BEGIN IMMEDIATE")
        try:
            if self.has_photo(image_sha256):
                self._connection.rollback()
                return None
            self._connection.execute(
                """
                INSERT INTO submissions (
                    telegram_id, image_sha256, material, recyclable, clean,
                    confidence, awarded_points, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    telegram_id,
                    image_sha256,
                    material,
                    int(recyclable),
                    int(clean),
                    confidence,
                    awarded_points,
                    created_at,
                ),
            )
            self._connection.execute(
                "UPDATE users SET points = points + ? WHERE telegram_id = ?",
                (awarded_points, telegram_id),
            )
            row = self._connection.execute(
                "SELECT points FROM users WHERE telegram_id = ?",
                (telegram_id,),
            ).fetchone()
            self._connection.commit()
            return int(row["points"])
        except sqlite3.Error:
            self._connection.rollback()
            raise

    def points_for(self, telegram_id: int) -> int:
        row = self._connection.execute(
            "SELECT points FROM users WHERE telegram_id = ?",
            (telegram_id,),
        ).fetchone()
        return int(row["points"]) if row is not None else 0

    def profile_stats_for(self, telegram_id: int) -> dict[str, int]:
        row = self._connection.execute(
            """
            SELECT
                u.points,
                COUNT(s.id) AS checked_photos,
                COALESCE(SUM(CASE WHEN s.awarded_points > 0 THEN 1 ELSE 0 END), 0)
                    AS completed_tasks
            FROM users AS u
            LEFT JOIN submissions AS s ON s.telegram_id = u.telegram_id
            WHERE u.telegram_id = ?
            GROUP BY u.telegram_id, u.points
            """,
            (telegram_id,),
        ).fetchone()
        if row is None:
            return {"points": 0, "checked_photos": 0, "completed_tasks": 0}
        return {
            "points": int(row["points"]),
            "checked_photos": int(row["checked_photos"]),
            "completed_tasks": int(row["completed_tasks"]),
        }

    def completed_tasks_for(
        self,
        telegram_id: int,
        limit: int = 10,
    ) -> list[tuple[str, int, str]]:
        if limit < 1:
            raise ValueError("limit must be positive")
        rows = self._connection.execute(
            """
            SELECT material, awarded_points, created_at
            FROM submissions
            WHERE telegram_id = ? AND awarded_points > 0
            ORDER BY created_at DESC, id DESC
            LIMIT ?
            """,
            (telegram_id, limit),
        ).fetchall()
        return [
            (str(row["material"]), int(row["awarded_points"]), str(row["created_at"]))
            for row in rows
        ]

    def delete_user(self, telegram_id: int) -> None:
        self._connection.execute("DELETE FROM users WHERE telegram_id = ?", (telegram_id,))
        self._connection.commit()
