#include "USBAccess.h"
#include <IOKit/IOCFPlugIn.h>
#include <IOKit/usb/IOUSBLib.h>

static bool matches(io_service_t service, CFStringRef key, int value) {
    CFTypeRef prop = IORegistryEntryCreateCFProperty(service, key, NULL, 0);
    if (!prop) return false;
    int number = 0;
    bool match = CFGetTypeID(prop) == CFNumberGetTypeID() &&
        CFNumberGetValue(prop, kCFNumberIntType, &number) && number == value;
    CFRelease(prop);
    return match;
}

// Ask IOKit to create the same interface plug-in libusb needs, from the
// foreground app. No driver detach, interface seizure or USB transfers.
int32_t checkOcarinaInterface(void) {
    io_iterator_t iterator;
    kern_return_t result = IOServiceGetMatchingServices(kIOMainPortDefault,
        IOServiceMatching("IOUSBHostInterface"), &iterator);
    if (result != KERN_SUCCESS) return result;
    io_service_t item;
    result = kIOReturnNotFound;
    while ((item = IOIteratorNext(iterator))) {
        if (matches(item, CFSTR("idVendor"), 0x4c4a) &&
            matches(item, CFSTR("idProduct"), 0x3435) &&
            matches(item, CFSTR("bInterfaceClass"), 8) &&
            matches(item, CFSTR("bInterfaceProtocol"), 0x50)) {
            IOCFPlugInInterface **plugin = NULL;
            SInt32 score = 0;
            result = IOCreatePlugInInterfaceForService(item,
                kIOUSBInterfaceUserClientTypeID, kIOCFPlugInInterfaceID, &plugin, &score);
            if (plugin) IODestroyPlugInInterface(plugin);
            IOObjectRelease(item);
            break;
        }
        IOObjectRelease(item);
    }
    IOObjectRelease(iterator);
    return result;
}
