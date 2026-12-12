# 一口一页 · iPhone 测试版

用 Xcode 打开 `OneBiteOnePage.xcodeproj`，选择共享方案 `OneBiteOnePage` 和一台 iPhone 模拟器运行。支持 iOS 17 及以上。执行 Product → Test 会在独立存储中模拟选择餐食照片、暂存、确认、补记第二份并重新打开手账。

从「今天」拍下的餐食照片会暂存在当前设备。确认前不计入饮食、手账或备份，换设备前请先确认要保留的照片。

构建时会从仓库根目录打包现有网页、模型、贴纸和字体。游客手账在 App 内离线可用。「我的」中的「登录并同步」沿用系统浏览器里的账号版。本机、Safari 和账号各有自己的存储。把本机记录带入账号时，在原记录所在的客户端导出 `.daka`，到登录版确认导入。

## 上传到 TestFlight

1. 在 App target 的 Signing & Capabilities 中选择自己的 Apple Developer Program 团队，确认 Bundle ID 与 App Store Connect 的 App 记录一致。工程默认标识为 `com.magicyinyin.yikouyiye`，初始版本为 0.1.0（1）。后续上传递增 Build。
2. 选择 Any iOS Device (arm64)，执行 Product → Archive。在 Organizer 选中归档，使用 Distribute App → App Store Connect 上传。
3. 在 App Store Connect 的 TestFlight 页面等待处理完成，按实际情况完成出口合规问题，给内部测试组添加构建。测试者在 iPhone 的 TestFlight 中接受邀请后即可安装。

已登录开发者团队并创建对应 App 记录时，也可以从仓库根目录运行 `ios/upload-testflight.sh TEAM_ID BUILD_NUMBER`，一次完成签名归档和上传。两个参数分别填写自己的十位团队标识和本次递增的构建号。已注册其他 Bundle ID 时可设置 `APP_BUNDLE_ID`。归档会保存在 `ios/build/`。

仓库提供了 `ios/ci/ios-build.yml` 作为 GitHub Actions 模板。拥有工作流写权限的维护者可将它放到本分支的 `.github/workflows/ios-build.yml`。生效后，推送该分支会构建未签名的 Release 设备归档并运行模拟器测试。TestFlight 安装需要 Apple 团队签名和成功上传。
