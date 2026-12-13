"""Run under QT_QPA_PLATFORM=offscreen for layout regression tests."""
import unittest
from unittest.mock import patch
from PySide6.QtWidgets import QApplication, QPushButton, QStyleOptionButton, QStyle
from app import Window


class FooterTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])
        cls.app.setStyle("Fusion")

    @patch("engine.status",return_value="waiting")
    def test_footer_focus(self, _):
        window = Window()
        self.addCleanup(window.close)
        window.show()
        window.activateWindow()
        window.say("Flash verified. Reconnect normally without holding PLAY.")
        buttons = window.findChildren(QPushButton,"link")
        self.assertEqual(len(buttons),2)
        for button in buttons:
            window.choose.setFocus()
            self.app.processEvents()
            initial = button.size()
            button.setFocus()
            self.app.processEvents()
            self.assertTrue(button.hasFocus())
            self.assertEqual(button.size(), initial)
            option = QStyleOptionButton()
            button.initStyleOption(option)
            rect = button.style().subElementRect(QStyle.SE_PushButtonContents,option,button)
            self.assertGreaterEqual(rect.width(),button.fontMetrics().horizontalAdvance(button.text())+4)
