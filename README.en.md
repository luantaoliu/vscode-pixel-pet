# Pixel Pet

[简体中文](README.md)

A pixel cat or dog lives in your VS Code window. It reacts to typing and saving. Only action names reach the pet. Your code stays in the editor.

![Drawing a fence, moving the cat, resetting its position and dropping a toy](media/demo.gif)

## Get started

Use VS Code desktop 1.90 or later on macOS or Windows (x64 or ARM64). Windows needs the WebView2 Runtime. Linux and web builds are unavailable.

Focus the editor after installation. A quiet cat appears near the bottom right. The overlay leaves 22 pixels below the ground for the status bar. This gap does not track zoom or status bar visibility. It shrinks to accommodate custom layouts near the bottom edge. No platforms or fences are created automatically. No Accessibility or screen recording permission is needed.

Open the Command Palette and search for `pixel-pet`. Choose **显示或隐藏宠物** to toggle visibility, **切换猫狗** to switch species, **扔一个玩具** to drop a toy or **重置宠物位置** to bring the pet back without deleting your layout. **在编辑器标签页中打开** moves the pet into its own tab, which uses the full tab height. Close the tab to restore the previous overlay mode.

## Place the pet above the terminal

1. Point at the terminal divider. Press **Cmd+Option+Shift+P** on macOS or **Ctrl+Alt+Shift+P** on Windows. Repeat at the same height to remove the mark.
2. For more control, press **Cmd+Option+Shift+E** or **Ctrl+Alt+Shift+E**. Drag a line at least 56 px wide for a platform or a rectangle at least 128 × 72 px for a fence. Fences cannot overlap.
3. Drag edges to resize, then choose **保存** to save or press **Esc** to cancel. Drag the pet inside a fence to keep it there. Drag it out to release it.

The extension does not detect panel edges. Adjust marks after moving a divider. Layouts are saved in `pixel-pet.platformHeights` in workspace settings when a folder is open, otherwise in user settings. Use **清空踏板和围栏** to remove all marks and fences.

Search Settings for `@ext:luantao.vscode-pixel-pet` to change sound, volume, speed, automatic toys, typing and save reactions, daily rhythms and reduced motion.
