#import <AppKit/AppKit.h>
#import <CoreGraphics/CoreGraphics.h>

// Window metadata only. Core Graphics uses the same top-left origin as Tao.
int editor_rect(int pid, double *bounds, int tracking) {
    static CGWindowID editor = kCGNullWindowID;
    @autoreleasepool {
        if (NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier != pid) return 0;
        // During a drag, query just the window selected at drag start.
        BOOL single = tracking && editor != kCGNullWindowID;
        CGWindowListOption options = single ? kCGWindowListOptionIncludingWindow
            : (kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements);
        NSArray *windows = CFBridgingRelease(CGWindowListCopyWindowInfo(
            options, single ? editor : kCGNullWindowID));
        for (NSDictionary *window in windows) {
            if ([window[(id)kCGWindowOwnerPID] intValue] != pid ||
                [window[(id)kCGWindowLayer] intValue] != 0) continue;
            if (single && ![window[(id)kCGWindowIsOnscreen] boolValue]) continue;
            CGRect rect;
            if (!CGRectMakeWithDictionaryRepresentation(
                (__bridge CFDictionaryRef)window[(id)kCGWindowBounds], &rect)) continue;
            if (rect.size.width < 240 || rect.size.height < 160) continue;
            editor = [window[(id)kCGWindowNumber] unsignedIntValue];
            bounds[0] = rect.origin.x;
            bounds[1] = rect.origin.y;
            bounds[2] = rect.size.width;
            bounds[3] = rect.size.height;
            return 1;
        }
        editor = kCGNullWindowID;
        return single ? editor_rect(pid, bounds, 0) : 0;
    }
}

int primary_down(void) {
    return (NSEvent.pressedMouseButtons & 1) != 0;
}

void pointer_xy(double *point) {
    NSPoint cursor = NSEvent.mouseLocation;
    point[0] = cursor.x;
    point[1] = NSMaxY(NSScreen.screens.firstObject.frame) - cursor.y;
}

// Keep keyboard focus in Code when the overlay becomes visible.
void show_overlay(void *handle) {
    NSWindow *overlay = (__bridge NSWindow *)handle;
    overlay.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces |
                                 NSWindowCollectionBehaviorFullScreenAuxiliary;
    [overlay orderFrontRegardless];
}
