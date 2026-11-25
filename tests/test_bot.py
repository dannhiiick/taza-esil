from __future__ import annotations

import unittest

from bot import BUTTON_SPEND_POINTS, main_menu_keyboard


class BotMenuTests(unittest.TestCase):
    def test_menu_includes_spend_points_action(self) -> None:
        labels = {
            button.text
            for row in main_menu_keyboard().keyboard
            for button in row
        }
        self.assertIn(BUTTON_SPEND_POINTS, labels)


if __name__ == "__main__":
    unittest.main()
