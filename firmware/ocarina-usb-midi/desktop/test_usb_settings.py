"""Offscreen checks only. No USB or MIDI hardware access."""
import unittest
from unittest.mock import Mock, patch
from PySide6.QtWidgets import QApplication
from usb_settings import USBSettings, decode, HEADER
from app import Window


def state(code, slots):
    return HEADER+[3,100,8,0,4,4,0,6,100,4,0,12,50,code,slots,247]


class SettingsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app=QApplication.instance() or QApplication([])

    def test_states(self):
        for mask in range(4):
            self.assertEqual(decode(state(10,mask)),(mask,"RAM only",False,0))
            self.assertEqual(decode(state(65+mask*8,14)),(mask,"Save USB",True,14))
            self.assertEqual(decode(state(33+mask*8,13)),(mask,"USB settings saved",False,13))
        for code,slots in [(65,0),(69,0),(64,0)]:
            self.assertFalse(decode(state(code,slots))[2])
        for code,slots in [(1,15),(10,4),(65,17),(39,0),(96,0)]:
            self.assertIsNone(decode(state(code,slots)))

    @patch("engine.status",return_value="midi")
    @patch("engine.USB_PROFILE",True)
    def test_usb_visible(self, _):
        window=Window()
        self.addCleanup(window.close)
        window.show()
        self.assertTrue(window.usb.isVisible())
        window.device="update"
        window.refresh()
        self.assertFalse(window.usb.isVisible())

    @patch("rtmidi.MidiOut")
    @patch("rtmidi.MidiIn")
    def test_confirmed_save(self, incoming, outgoing):
        panel=USBSettings()
        self.addCleanup(panel.close)
        for port in (incoming,outgoing):
            port.return_value.get_ports.return_value=["Ocarina USB-MIDI 1"]
        incoming.return_value.get_message.side_effect=[
            (state(57,15),0),([144,60,100],0),(state(81,15),0),(state(49,14),0)]
        panel.start()
        send=outgoing.return_value.send_message
        send.assert_called_with(HEADER+[0,0,0,247])
        panel.receive()
        self.assertTrue(all(x.isChecked() for x in panel.switches))
        panel.switches[0].click()
        send.assert_called_with(HEADER+[7,0,0,247])
        panel.receive()
        self.assertTrue(panel.save.isEnabled())
        panel.save.click()
        send.assert_called_with(HEADER+[9,2,15,247])
        self.assertFalse(panel.save.isEnabled())
        panel.receive()
        self.assertEqual(panel.slots,14)
        self.assertFalse(panel.save.isEnabled())
        self.assertFalse(panel.switches[0].isChecked())
        panel.reject()
        outgoing.return_value.close_port.assert_called_once()

    def test_no_reply(self):
        panel=USBSettings()
        self.addCleanup(panel.close)
        panel.source=Mock()
        panel.source.get_message.return_value=None
        panel.deadline=0
        panel.saving=True
        panel.receive()
        self.assertIn("unconfirmed",panel.error.text())
        self.assertFalse(panel.save.isEnabled())
