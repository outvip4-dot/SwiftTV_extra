# SwiftTV_extra

基于开源电视直播播放器 [morangse/SwiftTV](https://github.com/morangse/SwiftTV) 的增强分支，在保留原生极简体验、多源并发择优与 EPG 节目单能力的基础上，新增**订阅源分组屏蔽**、**实时画面比例切换**以及 **GitHub Actions 云端自动编译 APK** 支持。

---

## ✨ 新增增强特性

1. **订阅级分组屏蔽（实时隐藏不想看的分类）**
   - 在电视端「设置 → 订阅管理」中可按每个订阅单独开关需要屏蔽的频道分组，开启后即时从频道列表隐藏。
   - 局域网手机扫码导入页（`import.html`）同步支持分组屏蔽配置。
2. **直播画面比例自由切换**
   - 支持 **适应屏幕**、**铺满裁剪**、**拉伸全屏**、**16:9 宽屏**、**4:3 传统**、**21:9 影院** 六种比例模式。
   - 在播放菜单/设置中切换即时生效，并自动记忆用户偏好。
3. **跨设备兼容与稳定性增强**
   - 针对手机与低内存设备优化渲染路径（默认启用轻量 `SurfaceView` 模式，电视端保留毛玻璃视觉效果）。
   - 内置启动/播放异常保护与错误诊断提示，发生异常时自动切换安全兼容模式，避免循环闪退。
4. **GitHub Actions 云端自动构建**
   - 推送至 `main` / `master` 分支或手动触发工作流即可自动拉取上游源码、应用增强补丁并生成安装文件，自动发布至 **Releases** 与 **Artifacts**。

---

## 📦 安装包下载与版本区别

前往仓库右侧 **Releases（latest）** 或 **Actions → Build SwiftTV APK → Artifacts** 下载 APK：

| 版本文件名 | 适用设备 | 主要差异 |
| :--- | :--- | :--- |
| **`SwiftTV-Standard-Debug.apk`** | **Android 6.0+** 智能电视 / 盒子 / 手机 | Media3 1.9.0 + FFmpeg 音频软解 1.9.0+1 + OkHttp 4.12，电视端支持实时视频毛玻璃背景与动效，缓冲上限更大 |
| **`SwiftTV-Lite-Debug.apk`** | **Android 4.4 ~ 5.1** 老旧盒子（也兼容 Android 6.0+ 手机/电视） | Media3 1.4.1 + FFmpeg 1.2.0+1 + OkHttp 3.12，固定使用低开销 `SurfaceView` 与纯色面板，占用更低、兼容性极强 |

> 提示：两版在频道管理、多源切换、订阅分组屏蔽、画面比例调整、扫码导入、EPG 节目单与开机自启等核心功能上完全一致。

---

## 🛠️ 仓库结构

```text
.
├── .github/workflows/build-apk.yml        # GitHub Actions 自动编译与 Release 发布流程
├── android-export/
│   ├── build-apk.yml                      # 工作流配置备份
│   └── swifttv-modifications.patch        # 针对 morangse/SwiftTV 的 Android 端增强补丁
├── src/                                   # 伴侣 Web 控制端前端（React + Vite + Tailwind CSS）
├── server.ts                              # 本地开发/服务入口（Express + Vite middlewares）
├── package.json
└── README.md
```

---

## 💻 本地运行伴侣 Web 端

```bash
npm install
npm run dev
```

默认服务端口为 `3000`。生产构建命令：

```bash
npm run build
```

---

## 🙏 致谢

- 上游原项目：[morangse/SwiftTV](https://github.com/morangse/SwiftTV)（本仓库增强补丁基于上游提交 `3380ce8396efc0902370716467cd7a2af0fc540e` 构建）
