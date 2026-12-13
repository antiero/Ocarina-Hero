"""Keep the libusb capture and interface claim on the same handle."""
from contextlib import contextmanager
import os


@contextmanager
def claim_as_user(uid):
    # Scope the effective UID change to IOKit's claim. The frozen helper
    # needs its original identity for private resources and driver cleanup.
    if uid <= 0 or uid != os.stat('/dev/console').st_uid:
        raise PermissionError('Start Ocarina Hero from the active Mac account.')
    original = os.geteuid()
    if original != 0:
        raise PermissionError('Administrator permission is required to detach USB.')
    os.seteuid(uid)
    try:
        print(f'Claiming existing USB handle with effective uid={os.geteuid()}')
        yield
    finally:
        os.seteuid(original)
