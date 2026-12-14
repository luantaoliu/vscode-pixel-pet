#include <windows.h>

int primary_down(void) {
    return (GetAsyncKeyState(VK_LBUTTON) & 0x8000) != 0;
}

int editor_rect(int pid, double *bounds, int tracking) {
    (void)tracking;
    HWND window = GetForegroundWindow();
    DWORD owner = 0;
    GetWindowThreadProcessId(window, &owner);
    if (owner != (DWORD)pid || IsIconic(window)) return 0;
    RECT rect;
    POINT origin = {0, 0};
    if (!GetClientRect(window, &rect) || !ClientToScreen(window, &origin)) return 0;
    if (rect.right < 240 || rect.bottom < 160) return 0;
    bounds[0] = origin.x;
    bounds[1] = origin.y;
    bounds[2] = rect.right;
    bounds[3] = rect.bottom;
    return 1;
}

void pointer_xy(double *point) {
    POINT cursor = {0, 0};
    GetCursorPos(&cursor);
    point[0] = cursor.x;
    point[1] = cursor.y;
}
