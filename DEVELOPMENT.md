# 构建与发布

使用 Node.js 22 或更新版本、Rust stable 和系统编译工具。macOS 需要 Xcode Command Line Tools，Windows 需要 Visual Studio C++ Build Tools。运行 `npm ci`、`npm test`、`npm run package`，在项目根目录获取当前系统及架构的 VSIX。开发时执行 `npm run build`，再用 VS Code 扩展开发宿主加载此目录。

## 版本与 GitHub Actions

扩展版本来自 package.json。升级引擎时运行 `npm install -D -E pixel-pet@latest`。发版时单独更新扩展版本、package-lock.json 和 CHANGELOG.md。每日任务检查最新引擎的兼容性，仅生成测试包。手动运行工作流时使用锁定的引擎版本，四个平台均通过测试及打包后才进入发布步骤。工作流从当前 GitHub 仓库生成源码、主页和反馈链接，演示图引用对应的提交。公开上架前确认仓库和图片可公开访问。

只有手动触发且仓库变量 `PUBLISH_MARKETPLACE=true` 时会发布。预先确认 Marketplace 发布者 ID 为 `luantao` 并设置仓库密钥 `VSCE_PAT`。同平台同版本重复发布会报错。若仅部分平台发布成功，先核实已上线的平台，再只补发缺失的包。

## 发布前实机检查

在 macOS 和 Windows 的 x64、ARM64 上分别安装对应 VSIX。使用全新配置确认右下角静音小猫、22 像素留白、鼠标穿透及切窗隐藏。依次验证切换猫狗、输入和保存、扔玩具、编辑与取消、拖入围栏后重置、缩放窗口、清空布局、标签页切换和卸载退出。Windows 额外检查 WebView2 与多屏 DPI。
