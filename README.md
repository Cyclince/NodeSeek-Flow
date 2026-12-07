<h1 align="center">
  <img src="src/icon-128.png" width="40" height="40" alt="NodeSeek Flow Logo" align="top">&nbsp;NodeSeek Flow
</h1>

<p align="center">为 NodeSeek 打造清爽舒适的浏览体验。支持多种浅深配色、楼中楼、帖子预览、悬浮回复、丰富表情、私信增强、关键词屏蔽与高亮、用户标签和评论收藏，集成 NQ 报告一键导入、VPS 剩余价值计算器、帖子分享图片及热榜等功能。</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.1-2563eb?style=flat-square" alt="源码版本 1.0.1">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-16a34a?style=flat-square" alt="MIT License"></a>
</p>

<p align="center">支持 Chrome 扩展、Firefox 扩展、Tampermonkey 用户脚本和 macOS Safari 的 Stay 用户脚本。</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/nodeseek-flow/naaohdfplaibpihlomjpgnegpabpmheb">Chrome 应用商店</a> ·
  <a href="https://addons.mozilla.org/en-US/firefox/addon/nodeseek-flow/">Firefox 附加组件</a> ·
  <a href="https://greasyfork.org/zh-CN/scripts/609488-nodeseek-flow">Tampermonkey 安装</a> ·
  <a href="#safari--stay">Safari / Stay 安装</a>
</p>

<p align="center">
  <a href="#安装与使用">安装与使用</a> ·
  <a href="#功能">功能</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#本地构建">本地构建</a>
</p>

## 安装与使用

| 形式 | 安装方式 | 设置入口 |
| --- | --- | --- |
| Chrome 扩展 | [Chrome 应用商店](https://chromewebstore.google.com/detail/nodeseek-flow/naaohdfplaibpihlomjpgnegpabpmheb)；本地构建安装见下方 | 浏览器工具栏中的 NodeSeek Flow 图标 |
| Firefox 扩展 | [Firefox 附加组件商店](https://addons.mozilla.org/en-US/firefox/addon/nodeseek-flow/)；本地调试见下方 | 浏览器工具栏中的 NodeSeek Flow 图标 |
| Tampermonkey 用户脚本 | [Greasy Fork 安装页面](https://greasyfork.org/zh-CN/scripts/609488-nodeseek-flow)；需先安装 Tampermonkey | Tampermonkey 菜单中的「NodeSeek Flow · 设置」或「快捷设置」 |
| Safari / Stay 用户脚本 | 构建 Stay 版本，在 Stay 中导入 `.user.js`，并按下方步骤选用 Safari 样式表 | Safari 工具栏的 Stay 菜单中的「NodeSeek Flow · 设置」或「快捷设置」 |

安装后打开或刷新 [NodeSeek](https://www.nodeseek.com/)，在设置中调整外观与功能。**同一浏览器资料中只启用一种安装形式**，避免扩展与脚本重复运行。

本地构建结果不代表商店已上架的版本；商店版本以对应页面为准。

### Safari / Stay

已在 macOS Safari 27.3、Stay 2.9.24（build 286）的普通窗口验证设置、深色主题、帖子详情和列表翻页。Stay 版本以 `NodeSeek Flow (Stay local)` 显示，`1.0.1-stay.1` 修复切到 NodeImage 授权标签页时丢失连接记录，以及 Stay 开页未返回标签句柄时误判授权失败的问题。NodeImage 网站上的上传使用原生 fetch，保留图片的 multipart 请求体。更新后从原编辑器重新发起授权。

Stay 适配版使用 `<原版版本>-stay.<修订号>`，例如 `1.0.1-stay.1`。共用扩展版本沿用原版版本号。该 Stay 版本已实际完成 NodeImage 授权、测试图片上传及链接插入。

1. 从 Mac App Store 安装 Stay，在 Safari「设置 → 扩展」中启用 Stay，并允许它在 NodeSeek 上运行。已有 Stay 的用户可直接继续导入。
2. 按下方「Stay 构建」生成 `NodeSeek-Flow-Stay.user.js` 和 `NodeSeek-Flow-Safari.css`。将 CSS 放入长期保留的本地目录，例如 `~/Documents/NodeSeek-Flow/`。
3. 在 Stay 中导入 `NodeSeek-Flow-Stay.user.js`，通过本机 HTTP 地址导入的实测流程见下方「Stay 构建」。启用 `NodeSeek Flow (Stay local)`，关闭当前脚本库中其他 NodeSeek 外观脚本，包括 Nodeseek Pro 和另一份 NodeSeek Flow。
4. 打开 Safari「设置 → 高级 → 样式表」，选择「其他…」，选中保存的 `NodeSeek-Flow-Safari.css`。Safari 已使用自定义样式表时，先把此文件的 CSS 追加到现有文件，再继续选用合并后的文件。该设置使用一个样式表文件。
5. 刷新 NodeSeek，打开 Safari 工具栏的 Stay 菜单，选择「NodeSeek Flow · 设置」调整主题，再测试列表翻页和打开帖子。设置页也可通过 `https://www.nodeseek.com/?flow-userscript=options` 打开。
6. 这个版本通过本地构建更新。在 Stay 中关闭该脚本的自动更新，更新时重新构建并替换原脚本内容，保留同一脚本记录以沿用设置。同步替换 CSS，并保持 Safari 选用的文件路径有效。

Stay 的 `document-start` 注入在实测中晚于原站首次绘制。Safari 用户样式表会提前隐藏匹配 NodeSeek 元数据与论坛结构的正文，Flow 完成首次排版后立即显示。CSS 自带 0.9 秒恢复显示的上限，即使脚本关闭或加载失败，页面也会恢复可见。加载较慢、超出这个上限时，仍可能先显示原站布局。

停用 Flow 时，在 Stay 中关闭脚本，并将 Safari「样式表」改回原来的选择。该样式表设置仅在 macOS Safari 验证，iPhone / iPad 的启动显示行为还需单独验证。

**选图或授权入口不显示时**，在 Flow 设置的「常用工具 → 图片上传方式」选择「自动识别助手」。选择「仅使用已有助手」会关闭 Flow 上传，需要已有 NodeImage 助手提供上传功能。

## 功能

| 分类 | 功能 |
| --- | --- |
| 页面外观 | 多种浅色、深色配色，阅读字号、标准与紧凑排版 |
| 阅读 | 帖子预览、楼中楼、只看楼主、长回复折叠、悬浮回复、最近查看 |
| 回复与编辑 | 常用语、多平台表情、内容/预览/对照、`Ctrl+Enter` 快捷提交 |
| 图片 | 选择、粘贴或拖放图片上传，帖子分享图片 |
| 私信 | 联系人搜索、置顶、备注、历史私信找回 |
| 内容整理 | 用户标签、关键词屏蔽与高亮、帖子屏蔽、评论收藏、搜索历史 |
| 实用工具 | NQ 报告导入与预览、VPS 剩余价值计算和图片卡片 |
| 站内信息 | 签到状态、热榜、早期标题、用户资料卡和管理记录查询 |
| 数据管理 | 设置和个人数据备份、恢复，版本更新记录 |
| 链接 | 外链直达、已识别 AFF 参数清理与单次保留 |

Mac 上的快捷提交使用 **Control + Enter**。提交仍受原站校验和确认流程约束。

## 常见问题

**油猴的设置在哪里？**

打开 Tampermonkey 菜单，选择「NodeSeek Flow · 设置」。油猴没有独立扩展图标，版本提醒通过快捷设置菜单中的红点显示。油猴不在无痕窗口运行。

**油猴提示保留 NodeSeek 标签页怎么办？**

跨标签功能需要一个 NodeSeek 页面作为后台。保持一个 `www.nodeseek.com` 标签页打开，或从油猴菜单选择「NodeSeek Flow · 打开后台」。

**怎样临时保留 AFF 参数？**

扩展可使用链接右键菜单「保留 AFF 打开」。油猴需先在正文或签名中的链接上右键，再在 120 秒内选择油猴菜单「保留最近右键链接的 AFF 打开」。

**NQ 报告插入已有正文时需要注意什么？**

先把光标放在独立的空行，再导入报告，避免代码围栏与原有文字相连。

**如何迁移数据？**

在设置中导出备份，在目标安装中恢复。恢复前先保存目标安装的数据；图床授权需要在目标安装单独连接。

## 本地构建

需要 **Node.js 22 或更新版本**，使用随 Node.js 提供的 npm。先安装锁定依赖：

```sh
npm ci --ignore-scripts
```

### Chrome

```sh
npm run build
npm run check
```

在 `chrome://extensions` 启用开发者模式，选择「加载已解压的扩展程序」，加载 `dist` 目录。

### Firefox

需要 Firefox 153 或更新版本。

```sh
npm run build:firefox
npm run check:firefox
```

在 `about:debugging#/runtime/this-firefox` 选择「临时载入附加组件」，加载 `dist-firefox/manifest.json`。临时安装在关闭 Firefox 后失效；正常分发需要 Mozilla 签名。

### Tampermonkey

```sh
npm run build:userscript
npm run check:userscript
```

构建会先生成 Firefox 形式的共用代码，再组合油猴适配层，输出 `dist-userscript/NodeSeek-Flow-<版本号>.user.js`。不需要另行下载扩展 ZIP。

在 Tampermonkey 中新建脚本，用生成文件的完整内容替换模板，保存并启用。Chrome 若提示脚本执行权限未开启，按 Tampermonkey 的提示在扩展管理页开启对应权限，然后刷新 NodeSeek。

用户脚本本身是可阅读的 JavaScript。仓库中的 `src/`、`userscript/` 和构建脚本共同生成它；`.user.js` 是合并产物，与拆分源码的文件布局不同。

### Stay 构建

```sh
npm run build:stay
npm run check:stay
```

输出 `dist-userscript/NodeSeek-Flow-Stay.user.js` 和 `dist-userscript/NodeSeek-Flow-Safari.css`，安装步骤见上方「Safari / Stay」。构建包含全部共用代码与资源，可直接导入 Stay。适配层沿用 Stay 脚本 UUID 对应的存储空间，处理跨页面存储、设置菜单更新及 Safari 后台标签页挂起后的接续。

也可通过本机 HTTP 地址导入，这是本次 macOS 实测采用的方式。在构建目录启动临时服务器，并让终端保持运行。

```sh
cd dist-userscript
python3 -m http.server 8767 --bind 127.0.0.1
```

把下面完整地址粘贴到 Safari 地址栏并打开，在 Stay 的安装界面确认导入。导入完成后，在终端按 Control+C 关闭临时服务器。

```text
stay://x-callback-url/install?scriptURL=http%3A%2F%2F127.0.0.1%3A8767%2FNodeSeek-Flow-Stay.user.js
```

### Greasy Fork 构建

```sh
npm ci --ignore-scripts
npm run build:firefox
npm run build:greasyfork -- --input dist-firefox --out dist-greasyfork --resources https://cdn.jsdelivr.net/gh/undcc/NodeSeek-Flow@5c763c22ea6cc8960ae4475f6e83d08879fe9703/assets/
```

上面的地址固定到 1.0.1 对应的资源提交。输出目录必须不存在；生成的 `.user.js` 使用固定资源地址及完整性校验。

### 目录

```text
src/          共用功能、样式与资源
userscript/   油猴运行、存储、通信及打包适配
scripts/      构建与静态检查
licenses/     第三方许可
```

修改共用功能后，应分别构建并检查 Chrome、Firefox 和用户脚本，在 Chrome 扩展、Firefox 扩展、Chrome 油猴、Firefox 油猴中验证受影响的行为。

## 问题反馈

请提供浏览器、扩展或脚本及 Tampermonkey 版本、简短复现步骤、预期结果与实际结果。截图和日志请先去除账号信息、私信、Cookie 和密钥。

## 许可

自有源码采用 [MIT 许可](LICENSE)。打包依赖见 [第三方许可](THIRD_PARTY_LICENSES.md)，相应声明保留在 `licenses/` 及生成产物中。原站资源与第三方平台图片不因本仓库的源码许可而重新授权。
