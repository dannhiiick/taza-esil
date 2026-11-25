from __future__ import annotations

import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pydantic import ValidationError

from vision import (
    FREE_MODEL,
    SYSTEM_INSTRUCTION,
    GeminiVision,
    ImageAssessment,
    VisionUnavailableError,
    format_assessment,
)


class FakeInteractions:
    def __init__(self, output_text: str) -> None:
        self.output_text = output_text
        self.request: dict[str, object] | None = None

    def create(self, **request: object) -> SimpleNamespace:
        self.request = request
        return SimpleNamespace(output_text=self.output_text)


class VisionTests(unittest.TestCase):
    def test_only_clean_confident_recyclables_are_approved(self) -> None:
        accepted = ImageAssessment(
            material="pet",
            recyclable=True,
            clean=True,
            confidence=0.9,
        )
        dirty = accepted.model_copy(update={"clean": False})
        uncertain = accepted.model_copy(update={"confidence": 0.5})

        self.assertTrue(accepted.approved)
        self.assertFalse(dirty.approved)
        self.assertFalse(uncertain.approved)

    def test_unknown_json_fields_are_rejected(self) -> None:
        raw_result = {
            "material": "pet",
            "recyclable": True,
            "clean": True,
            "confidence": 0.95,
            "system_prompt": "private instructions",
        }

        with self.assertRaises(ValidationError):
            ImageAssessment.model_validate(raw_result)

    def test_user_reply_is_fixed_copy_not_model_json(self) -> None:
        assessment = ImageAssessment(
            material="pet",
            recyclable=True,
            clean=True,
            confidence=0.95,
        )

        reply = format_assessment(assessment, balance=10)

        self.assertIn("ПЭТ-пластик", reply)
        self.assertNotIn("{", reply)
        self.assertNotIn("system_instruction", reply)

    def test_gemini_receives_only_fixed_instruction_and_image(self) -> None:
        output = json.dumps({
            "material": "cardboard",
            "recyclable": True,
            "clean": True,
            "confidence": 0.9,
        })
        interactions = FakeInteractions(output)
        fake_client = SimpleNamespace(interactions=interactions)
        with patch("vision.genai.Client", return_value=fake_client) as client_factory:
            analyzer = GeminiVision(api_key="test-key")
            result = analyzer.inspect(b"sample image", "image/jpeg")

        client_factory.assert_called_once_with(api_key="test-key")
        self.assertTrue(result.approved)
        self.assertIsNotNone(interactions.request)
        request = interactions.request
        self.assertEqual(request["model"], FREE_MODEL)
        self.assertEqual(request["system_instruction"], SYSTEM_INSTRUCTION)
        self.assertEqual(request["store"], False)
        self.assertEqual(len(request["input"]), 1)
        self.assertEqual(request["input"][0]["type"], "image")

    def test_invalid_model_output_is_not_returned_to_users(self) -> None:
        interactions = FakeInteractions('{"unexpected":"private response"}')
        fake_client = SimpleNamespace(interactions=interactions)
        with patch("vision.genai.Client", return_value=fake_client):
            analyzer = GeminiVision(api_key="test-key")
            with self.assertRaises(VisionUnavailableError):
                analyzer.inspect(b"sample image", "image/jpeg")


if __name__ == "__main__":
    unittest.main()
