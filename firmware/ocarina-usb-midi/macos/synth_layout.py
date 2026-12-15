"""Mac synth profile. Keep Qt's 0.2.3 images and layout independent."""
from layout import (SIZE, START, SECTOR, APP_END, HEADER, BOOT, build_prefixes,
                    write_verified)
from release import IMAGES, checked, digest

IMAGES.update({
    "synth_ram": ("8a82c136c8d7fada8ed46bb86b82831b808948a4e1ed99637d50b7aadffef69b", 17276, 10544, 16658),
    "synth_flash": ("7bc2dfc967be7471046d7eea76216db51e3a58b16bf3072e4794baeebf1dc560", 17340, 10608, 16722),
})
END = 0x7000
ORDER = (0x5000, 0x6000, 0x3000, 0x4000, START)
TAIL = "9ea364962a7463c4370d8748d89f77836156d8d1b6feed6fe77074b0e5306cb0"
SONG_023 = "2807d562cb825e4c6fa52cccb8f0b0321fdd8d7b259bcebd817353de1a1e80a8"
TARGETS = {
    "install": 'c97c69f91bbfb2025f4d234fe2fed94f5f50277fbdd008efc8d4b34386d1cf59',
    "restore": "580a358779a21cc702b76c80d576b47ab9a6c89ebf63285ca43620d417e663e3",
}


SYNTH_030 = TARGETS["install"]
USB_PREVIOUS = "48e9d4a0b86b798e046f72f517a97ac1d8d5bd52205a516fd87c4c5643b7f87a"
USB_RELEASE_040 = "3c658a92970855208cb05a225f09625ee9b2d6c88872a8a2a1d260cea6d3f505"
USB_SPLIT_PREVIEW = "4bd44f8d56a42d8072df1a4175e859b4710124fe4d25e731449cd342a3cc4246"
USB_RELEASE_041 = "ad07ebda298a11e39a6924464d0fcdce156260d6e05649475f89ff8233f81df5"
USB_RELEASE_042 = "ad03f4fd598d9527dab4579f02f9c89644a5652ab6b21a39fd6e598291b22c98"
USB_RELEASE_043 = "2de3407b91ec86ce1eac94dee215282bef116240a8904763962686984eb1f1ef"
USB_TARGET = "b00ef7393015fc749825ed0cda37a9007c10200182f0d7a913d3fdac6f05661f"
USB_REVISED = "5710896fca0783ced5f83377e75d0c9e21d91e516dc9d96cda8ede37c409ecc5"
USB_RAM = ("188ad8dbfa05c3abecd669fc8f9a0b0359cb7182ab8e6c5280377ab4bd4c3af2", 18252, 11040, 17488)
USB_IMAGE = ("2687597cc9f1f81109c446882f0e1caab4de9977e1ac725c2409136ea42d5438", 20108, 12916, 19340)


def use_usb_candidate():
    # Selected once by the separately packaged candidate. Never accept
    # release hashes supplied by an updater, USB device or CLI argument.
    IMAGES["synth_ram"] = USB_RAM
    IMAGES["synth_flash"] = USB_IMAGE
    TARGETS["install"] = USB_TARGET


def prefixes(path, song):
    return build_prefixes(path, checked("synth_flash", song), END)


def validate_target(action, data):
    if action not in TARGETS or len(data) != END-START or digest(data) != TARGETS[action]:
        raise ValueError("Invalid synth release.")


def plan(before, action, target):
    validate_target(action, target)
    if (len(before) != SIZE or digest(before[:32]) != HEADER or
            digest(before[32:START]) != BOOT or digest(before[END:APP_END]) != TAIL):
        raise ValueError("Unsupported boot or application layout.")
    current = digest(before[START:END])
    supported = (*TARGETS.values(), SONG_023, SYNTH_030)
    if TARGETS["install"] == USB_TARGET:
        supported += (USB_PREVIOUS, USB_REVISED, USB_RELEASE_040, USB_SPLIT_PREVIEW,
                      USB_RELEASE_041, USB_RELEASE_042, USB_RELEASE_043)
    if current == TARGETS[action] or current not in supported:
        raise ValueError("Already installed or unsupported application.")
    return before[:START] + target + before[END:]


def execute(io, action, target, backup_hash):
    validate_target(action, target)
    return write_verified(io, action, target, backup_hash, plan, ORDER)
