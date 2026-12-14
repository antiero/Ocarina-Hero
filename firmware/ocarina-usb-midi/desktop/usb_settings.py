"""USB Synth v3 output controls. Hold MIDI ports only while the panel is open."""
from time import monotonic
from PySide6.QtCore import QTimer
from PySide6.QtWidgets import QCheckBox, QDialog, QHBoxLayout, QLabel, QPushButton, QVBoxLayout

HEADER = [240, 125, 79, 72, 3]
LIMITS = (100,100,100,10,10,4,10,100,9,50,24,100)


def decode(message):
    if len(message)!=21 or message[:6]!=HEADER+[3] or message[-1]!=247:
        return None
    if any(not 0<=v<=limit for v,limit in zip(message[6:18], LIMITS)):
        return None
    status, slots = message[18:20]
    if status==10 and 0<=slots<=3:
        return slots, "RAM only", False, 0
    state = status & 7
    if not (32<=status<96 and state in (0,1,2,4,5) and 0<=slots<=16):
        return None
    if state==0:
        label="Storage unavailable"
    elif state==5:
        label="Save unverified"
    elif status<64:
        label="USB settings saved"
    elif not slots:
        label="Storage full"
    else:
        label="Save USB"
    return (status>>3)&3, label, label=="Save USB", slots


class USBSettings(QDialog):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowTitle("USB outputs")
        self.setMinimumWidth(320)
        self.source = self.out = None
        self.busy = False
        self.saving = False
        self.mask = self.slots = 0
        layout = QVBoxLayout(self)
        layout.setContentsMargins(22,20,22,20)
        layout.setSpacing(18)
        self.switches = []
        for index, (name, hint) in enumerate([
            ("USB MIDI", "Send notes. Sound editing stays connected."),
            ("USB Audio", "Send the synth to USB. The speaker stays on.")
        ]):
            switch=QCheckBox(name)
            switch.setToolTip(hint)
            switch.setAccessibleDescription(hint)
            switch.clicked.connect(lambda on,i=index: self.request(7,i,int(on)))
            self.switches.append(switch)
            layout.addWidget(switch)
        self.error=QLabel()
        self.error.setWordWrap(True)
        self.error.hide()
        layout.addWidget(self.error)
        row=QHBoxLayout()
        self.save=QPushButton("Reading…")
        self.save.clicked.connect(lambda: self.request(9,self.mask,self.slots))
        self.save.setAutoDefault(False)
        row.addWidget(self.save)
        row.addStretch()
        self.done_button=QPushButton("Done")
        self.done_button.clicked.connect(self.reject)
        row.addWidget(self.done_button)
        layout.addLayout(row)
        self.timer=QTimer(self)
        self.timer.timeout.connect(self.receive)
        self.enable(False)

    def enable(self, active):
        for control in self.switches:
            control.setEnabled(active)
        self.save.setEnabled(False)

    def start(self):
        try:
            import rtmidi
            self.source=rtmidi.MidiIn()
            self.out=rtmidi.MidiOut()
            for port in (self.source,self.out):
                matches=[i for i,name in enumerate(port.get_ports()) if "OCARINA USB-MIDI" in name.upper()]
                if len(matches)!=1:
                    raise RuntimeError("Expected one Ocarina")
                port.open_port(matches[0])
            self.source.ignore_types(sysex=False)
            self.request(0,0,0)
        except Exception:
            self.fail("Close other MIDI apps and reconnect one Ocarina.")

    def request(self, command, key, value):
        if self.busy:
            return
        self.busy=True
        self.saving=command==9
        self.enable(False)
        self.save.setText("Saving…" if self.saving else "Reading…")
        self.deadline=monotonic()+1.8
        try:
            self.out.send_message(HEADER+[command,key,value,247])
            self.timer.start(12)
        except Exception:
            self.fail("MIDI unavailable. Reconnect and try again.")

    def receive(self):
        try:
            for _ in range(64):
                event=self.source.get_message()
                if not event:
                    break
                reply=decode(event[0])
                if reply is None:
                    continue
                self.timer.stop()
                self.busy=self.saving=False
                self.mask,label,can_save,self.slots=reply
                for i,control in enumerate(self.switches):
                    control.setChecked(bool(self.mask & (1<<i)))
                self.enable(True)
                self.save.setText(label)
                self.save.setEnabled(can_save)
                self.save.setToolTip(f"Save both switches without changing the sound. {self.slots} shared saves left."
                                     if can_save else label)
                return
            if monotonic()>=self.deadline:
                self.fail("Save unconfirmed. Reopen USB to check." if self.saving else
                          "No compatible reply. Connect an Ocarina running USB Synth.")
        except Exception:
            self.fail("Connection lost. Reopen USB to check settings.")

    def disconnect(self):
        self.timer.stop()
        for port in (self.source,self.out):
            if port:
                port.close_port()
        self.source=self.out=None

    def fail(self, message):
        self.busy=self.saving=False
        self.disconnect()
        self.enable(False)
        self.save.hide()
        self.error.setText(message)
        self.error.show()

    def done(self, result):
        if self.saving:
            return
        self.disconnect()
        super().done(result)
