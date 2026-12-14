"""Ocarina Hero desktop preview for Windows and Linux."""
from pathlib import Path
import os
import sys
from PySide6.QtCore import Qt, QPoint, QThread, Signal, QTimer, QStandardPaths, QUrl, QLockFile
from PySide6.QtGui import QIcon, QPixmap, QDesktopServices, QColor, QPainter, QPolygon
from PySide6.QtWidgets import (QApplication, QWidget, QLabel, QPushButton, QVBoxLayout,
                               QHBoxLayout, QFrame, QMessageBox, QFileDialog, QProgressBar)
import engine

SITE = "https://stores.horiusa.com/nsx-261/firmware/"
NAMES = {"update": "Update mode", "midi": "USB MIDI connected", "stock": "HORI connected",
         "waiting": "Connect your ocarina", "multiple": "Connect only one ocarina",
         "error": "USB unavailable"}
ICON = (engine.ROOT if getattr(sys, "frozen", False) else engine.HERE) / "ocarina.png"


class Work(QThread):
    progress = Signal(str)

    def __init__(self, name, job):
        super().__init__()
        self.name, self.job = name, job
        self.error = None
        self.value = None

    def run(self):
        try:
            self.value = self.job(self.progress.emit)
        except PermissionError:
            self.error = ("Run Ocarina Hero as administrator." if os.name == "nt"
                          else "Check your USB permissions and reconnect.")
        except Exception as error:
            self.error = str(error) or "USB operation interrupted."


def mouthpiece():
    image = QPixmap(168, 112)
    image.fill(Qt.transparent)
    p = QPainter(image)
    p.setRenderHint(QPainter.Antialiasing)
    p.setPen(Qt.NoPen)
    p.setBrush(QColor("#ff983e"))
    p.drawRoundedRect(42, 56, 26, 40, 5, 5)
    p.setBrush(QColor("#3285ee"))
    p.drawEllipse(8, 10, 126, 60)
    p.drawPolygon(QPolygon([QPoint(102,12), QPoint(162,34), QPoint(104,66)]))
    p.setBrush(QColor("#092c6c"))
    for x, y in [(25,33),(44,29),(63,25),(86,46),(104,39),(122,33)]:
        p.drawEllipse(x-7,y-7,14,14)
    p.setPen(QColor("#ff983e"))
    pen = p.pen()
    pen.setWidth(5)
    p.setPen(pen)
    p.setBrush(Qt.NoBrush)
    p.drawEllipse(31, 58, 48, 48)
    p.end()
    return image.scaled(84, 56, Qt.KeepAspectRatio, Qt.SmoothTransformation)


def label(text, style=""):
    item = QLabel(text)
    item.setTextFormat(Qt.PlainText)
    item.setStyleSheet(style)
    item.setWordWrap(True)
    return item


class Window(QWidget):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Ocarina Hero · USB Preview" if engine.USB_PROFILE else "Ocarina Hero")
        self.setWindowIcon(QIcon(str(ICON)))
        self.setFixedWidth(520)
        self.job = self.ram = self.targets = self.saved = self.mode = None
        self.device = "waiting"
        self.reconnect = False
        self.setStyleSheet("""
            QWidget {background:#f4f6fa;color:#15253d;font:14px 'Segoe UI','DejaVu Sans';}
            QFrame#card {background:white;border-radius:15px;}
            QFrame#card QLabel {background:white;}
            QPushButton {border:0;border-radius:8px;padding:9px 15px;background:#e6eefc;color:#1557b2;font-weight:600;}
            QPushButton:hover {background:#d7e6ff;}
            QPushButton:focus {border:2px solid #17449a;}
            QPushButton#primary {background:#1964d8;color:white;}
            QPushButton#primary:hover {background:#0d53bf;}
            QPushButton:disabled, QPushButton#primary:disabled {background:#eef1f6;color:#798497;}
            QPushButton#link {background:transparent;border:2px solid transparent;padding:5px 12px;}
            QPushButton#link:focus {border-color:#17449a;}
            QProgressBar {background:#e1e7f2;border:0;height:4px;}
            QProgressBar::chunk {background:#1964d8;}
        """)
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 20)
        root.setSpacing(14)
        header = QHBoxLayout()
        logo = QLabel()
        logo.setPixmap(QPixmap(str(ICON)).scaled(72,72,Qt.KeepAspectRatio,Qt.SmoothTransformation))
        header.addWidget(logo)
        titles = QVBoxLayout()
        titles.setSpacing(2)
        wordmark = QLabel()
        wordmark.setAccessibleName("Ocarina Hero")
        wordmark.setPixmap(QPixmap(str(ICON.with_name("wordmark.png"))).scaledToWidth(192, Qt.SmoothTransformation))
        wordmark.setStyleSheet("background:#24190a;border-radius:6px;padding:4px 10px;")
        titles.addWidget(wordmark, 0, Qt.AlignLeft)
        self.status = label("", "color:#446288;")
        titles.addWidget(self.status)
        header.addLayout(titles,1)
        self.usb=QPushButton("USB…")
        self.usb.setAccessibleName("USB MIDI and audio settings")
        self.usb.setToolTip("USB MIDI and audio outputs")
        self.usb.clicked.connect(self.usb_settings)
        header.addWidget(self.usb)
        header.addWidget(label("NSX-261","color:#536883;font-weight:600;"))
        root.addLayout(header)
        guide = QHBoxLayout()
        art = QLabel()
        art.setPixmap(mouthpiece())
        guide.addWidget(art)
        copy = QVBoxLayout()
        copy.setSpacing(4)
        copy.addWidget(label("PLAY is on the mouthpiece","font-weight:600;"))
        self.tip = label("")
        copy.addWidget(self.tip)
        guide.addLayout(copy,1)
        root.addLayout(guide)
        card = QFrame()
        card.setObjectName("card")
        self.rows = QVBoxLayout(card)
        self.rows.setContentsMargins(18,15,18,15)
        self.rows.setSpacing(24)
        self.choose = self.row("HORI 0.77","Read the updater without running it.","Choose updater…",self.select)
        self.back = self.row("Firmware backup","Read twice and save a verified copy.","Back up",self.back_up)
        self.trial = self.row("Try USB Synth" if engine.USB_PROFILE else "Try Song Mode","Runs until you unplug.","Try now",self.try_now)
        self.flash = self.row("Permanent firmware","A verified backup is required.","Install…",self.confirm)
        root.addWidget(card)
        self.bar = QProgressBar()
        self.bar.setRange(0,0)
        self.bar.hide()
        root.addWidget(self.bar)
        self.message = label("", "color:#435a78;")
        self.message.hide()
        root.addWidget(self.message)
        links = QHBoxLayout()
        for name, fn in [("Get HORI 0.77",lambda: QDesktopServices.openUrl(QUrl(SITE))),
                         ("Show backups",self.show_backups)]:
            button = QPushButton(name, self)
            button.setObjectName("link")
            button.ensurePolished()
            button.setMinimumWidth(max(150, button.fontMetrics().horizontalAdvance(name) + 36))
            button.clicked.connect(fn)
            links.addWidget(button)
            links.addStretch()
        root.addLayout(links)
        self.folder = Path(QStandardPaths.writableLocation(QStandardPaths.AppLocalDataLocation)) / "Backups"
        self.timer = QTimer(self)
        self.timer.timeout.connect(self.poll)
        self.timer.start(1000)
        self.poll()

    def row(self, title, hint, caption, fn):
        line = QHBoxLayout()
        copy = QVBoxLayout()
        copy.setSpacing(4)
        copy.addWidget(label(title,"font-weight:600;"))
        detail = label(hint,"font-size:13px;color:#52647b;")
        copy.addWidget(detail)
        line.addLayout(copy,1)
        button = QPushButton(caption)
        button.detail = detail
        button.clicked.connect(fn)
        button.setAccessibleDescription(hint)
        button.setToolTip(hint)
        line.addWidget(button)
        self.rows.addLayout(line)
        return button

    def usb_settings(self):
        from usb_settings import USBSettings
        dialog=USBSettings(self)
        dialog.start()
        dialog.exec()
        dialog.deleteLater()

    def show_backups(self):
        self.folder.mkdir(parents=True,exist_ok=True,mode=0o700)
        QDesktopServices.openUrl(QUrl.fromLocalFile(str(self.folder)))

    def poll(self):
        if self.job:
            return
        try:
            self.device = engine.status()
        except Exception:
            self.device = "error"
        if self.device in ("waiting","midi","stock"):
            self.reconnect = False
        self.refresh()

    def refresh(self):
        self.status.setText(NAMES[self.device])
        active = self.job is None
        ready = active and self.device == "update" and not self.reconnect
        self.tip.setText("Unplug for two seconds before reconnecting." if self.reconnect else
                         "Release PLAY and keep USB connected." if self.device == "update" else
                         "Hold this button while connecting USB, then release it to enter update mode.")
        self.usb.setVisible(engine.USB_PROFILE and self.device == "midi")
        self.usb.setEnabled(active)
        self.choose.setEnabled(active)
        self.choose.setText("Change…" if self.ram else "Choose updater…")
        self.choose.detail.setText("Updater verified" if self.ram else "Read the updater without running it.")
        self.back.setEnabled(ready)
        self.trial.setEnabled(bool(ready and self.ram))
        self.mode = None
        if self.saved and self.targets:
            try:
                data = self.saved.read_bytes()
                self.mode = engine.operation(data, self.targets)
            except (ValueError,OSError):
                self.mode = None
        self.flash.setText("Restore…" if self.mode == "restore" else "Install…")
        self.flash.setEnabled(bool(ready and self.mode))
        self.flash.detail.setText("Return to HORI 0.77." if self.mode == "restore" else
                                  ("Keep USB Synth after unplugging." if engine.USB_PROFILE else "Keep Song Mode after unplugging.") if self.mode else
                                  "Unsupported backup layout." if self.saved and self.ram else
                                  "Verify the updater and back up first.")
        for b in [self.choose,self.back,self.trial]:
            b.setObjectName("primary" if b is (self.choose if not self.ram else self.back if not self.saved else self.trial) else "")
            b.style().unpolish(b)
            b.style().polish(b)
        self.adjustSize()

    def say(self, text):
        self.message.setText(text)
        self.message.setVisible(bool(text))
        self.adjustSize()

    def start(self, name, job):
        if self.job:
            return
        self.job = Work(name,job)
        self.job.progress.connect(self.say)
        self.job.finished.connect(self.finish)
        self.bar.show()
        self.say("Checking updater…" if name == "prepare" else "Keep USB connected and the computer awake.")
        self.refresh()
        self.job.start()

    def select(self):
        path,_ = QFileDialog.getOpenFileName(self,"Choose HORI 0.77","","HORI updater (*.exe *.EXE)")
        if path:
            self.ram = self.targets = None
            self.start("prepare",lambda notify: engine.prepare(path))

    def back_up(self):
        self.saved = None
        self.start("backup",lambda notify: engine.backup(self.folder,notify))

    def try_now(self):
        self.start("try",lambda notify: engine.try_song(self.ram))

    def confirm(self):
        mode = self.mode
        if not mode or self.job:
            return
        title = "Restore HORI 0.77" if mode == "restore" else ("Install USB Synth" if engine.USB_PROFILE else "Install Song Mode")
        dialog = QMessageBox(QMessageBox.Warning,title,
            f"{title} permanently? An interrupted write can prevent startup and require recovery with HORI’s Windows updater. Keep USB connected and the computer awake.",
            QMessageBox.Cancel,self)
        confirm = dialog.addButton(title,QMessageBox.DestructiveRole)
        dialog.setDefaultButton(QMessageBox.Cancel)
        dialog.exec()
        if dialog.clickedButton() == confirm and mode == self.mode and self.flash.isEnabled():
            self.start(mode,lambda notify: engine.write(mode,self.targets,self.saved,notify))

    def finish(self):
        job,self.job = self.job,None
        self.bar.hide()
        if job.name != "prepare":
            self.reconnect = True
        if job.name in ("install","restore"):
            self.saved = None
        if job.error:
            self.say(job.error)
        elif job.name == "prepare":
            self.ram,self.targets = job.value
            self.say("")
        elif job.name == "backup":
            self.saved = job.value
            self.say("Backup verified. Keep this copy private.")
        elif job.name == "try":
            self.say("With the music note selected, hold one pad and press PLAY to start a song." if job.value else
                     "RAM verified. MIDI hasn’t appeared here. If using a VM, check the host computer.")
        else:
            self.say("Flash verified. Reconnect normally without holding PLAY.")
        job.deleteLater()
        self.poll()

    def closeEvent(self,event):
        if self.job:
            event.ignore()
        else:
            event.accept()


def main():
    app = QApplication(sys.argv)
    # Keep backups and the single-instance lock shared with earlier versions.
    app.setApplicationName("Ocarina MIDI")
    app.setApplicationDisplayName("Ocarina Hero")
    app.setStyle("Fusion")
    if len(sys.argv) == 3 and sys.argv[1] == "--self-test":
        engine.prepare(sys.argv[2])
        window = Window()
        window.show()
        app.processEvents()
        return 0 if window.grab().save("preview.png") and window.device != "error" else 1
    folder = Path(QStandardPaths.writableLocation(QStandardPaths.AppLocalDataLocation))
    folder.mkdir(parents=True,exist_ok=True)
    lock = QLockFile(str(folder/"session.lock"))
    if not lock.tryLock(0):
        QMessageBox.information(None,"Ocarina Hero","Ocarina Hero is already running.")
        return 1
    window = Window()
    window.show()
    return app.exec()


if __name__ == "__main__":
    sys.exit(main())
