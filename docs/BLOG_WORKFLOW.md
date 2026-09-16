# 写作与发布

将仓库的 `source/` 作为 Obsidian 库打开。在库里阅读 `_notes/写作指南.md`，可以找到日常使用说明。

## 日常操作

- **Ctrl Alt N**：新建随手记，保存到 `_notes/private/`。
- **Ctrl Alt B**：新建博客草稿，选择专题，自动生成日期和永久链接。
- **Ctrl V**：粘贴截图，自动保存到当前笔记同名文件夹。
- **Ctrl Alt C**：检查当前文章与配图。
- **Ctrl Alt P**：启动本机预览，含草稿，监听 `127.0.0.1:4000`。
- 命令面板 → **博客写作助手：检查并设为可发布文章**：完成检查后移动文章和附件，更新链接与发布属性。
- 检查 Git 面板的改动，再执行 **Git: Commit-and-sync** 提交和推送。

Git 自动提交、自动推送均关闭。用户每次主动推送 `hexo` 才会触发网站部署。

## 哪些内容会公开

| 目录 | 网站 | GitHub 源码仓库 |
| --- | --- | --- |
| `source/_posts/` | 发布 | 公开 |
| `source/_drafts/` | 不发布 | 公开 |
| `source/_notes/private/` | 不发布 | 被 `.gitignore` 忽略，仅在本机 |
| `source/_notes/` 其他文件 | 不发布 | 公开 |
| `source/_template/`、`source/.obsidian/` | 不发布 | 公开（少量本机状态除外） |

私密记录必须放到 `_notes/private/`。`sensitive: true` 是发布检查标记，不是 Git 加密或隐藏机制。

## 内容约定

```yaml
---
title: 文章标题
date: 2026-09-16 10:00:00
updated: 2026-09-16 10:00:00
abbrlink: 1234abcd
description: 一两句摘要，说明这篇笔记解决什么问题。
categories:
  - 嵌入式软件
tags: [MCU, UART]
status: draft
published: false
sensitive: false
mathjax: false
---
```

`abbrlink` 创建时生成，改文件名和标题时保持它不变。发表后的有效网址为 `/archives/<abbrlink>.html`。修改已发布文章时，实质更新才修改 `updated`；克隆仓库不会重写文章更新日期。

专题包括：`嵌入式软件`、`量产测试`、`Linux 与工具链`、`数字花园`、`大模型`、`存算一体`。标签尽量复用已有拼写，尤其不要混用大小写版本。

首页专题入口与 Obsidian 草稿选项共同读取 `source/_data/topics.json`。没有文章的专题也有可访问的分类页，发布第一篇文章后自动显示文章列表。

正文用 `##` / `###` 分层。现有文章中的一级标题在网页渲染时下降一级，旧锚点保持不变。

配图使用 `![说明](文章文件名/image-日期-时间.png)`。普通笔记链接使用 `[标题](另一篇文章.md#章节)`，构建会转换为对应永久网址。私密和未发布链接、失效图片、错误大小写、重复 abbrlink 会阻止部署。代码块和行内代码中的双链示例不会误报。

## 本地开发

使用 Node.js 24，在仓库根目录运行：

```sh
npm ci
npm test
npm run build
npm run preview
npm run preview:drafts
```

`preview` 只展示已发布文章；`preview:drafts` 包含 `_drafts/`。预览与生产构建前均清理缓存。`build` 会检查 YAML、日期、图片、链接和发布状态，然后检查生成的网站。

单篇草稿检查与发布准备：

```sh
node tools/check-posts.js --draft "source/_drafts/文章.md"
node tools/check-posts.js --ready "source/_drafts/文章.md"
```

正式生成时，Hexo 的 `before_generate` 还会执行发布检查，直接运行 Hexo 也不能跳过 `_posts/` 的检查。

## GitHub Pages 部署

`.github/workflows/hexo-deploy.yml` 在推送 `hexo` 后：

1. 检出本次推送的准确提交，使用 Node.js 24 和 `npm ci`。
2. 执行回归测试、内容检查、构建及产物检查。
3. 上传经过检查的 `public/`，通过官方 `actions/deploy-pages` 发布。

仓库 Settings → Pages 的 Source 应设为 **GitHub Actions**。域名仍为 `aemaeth0.xyz`。`master` 保留历史生成文件，当前流程直接发布 Pages 构建产物，不再向 `master` 生成提交。这样不依赖 `GITHUB_TOKEN` 的二次推送去触发另一条构建。

## 插件和维护

已随库提供官方 GitHub Release 的插件文件：

- [Custom Attachment Location 9.26.1](https://github.com/RainCat1998/obsidian-custom-attachment-location/releases/tag/9.26.1)：同名附件目录、截图命名、随笔记改名。
- [Templater 2.25.0](https://github.com/SilentVoid13/Templater/releases/tag/2.25.0)：插入模板；自动插入关闭，避免与写作助手重复。
- [Git 2.39.0](https://github.com/Vinzent03/obsidian-git/releases/tag/2.39.0)：查看改动、手动提交和同步。
- `blog-workbench`：本仓库维护的写作助手，可读源码，不自动推送、不执行任意 shell 命令。

当前插件组合需要 Obsidian **1.13.0 或更高版本**。换电脑后先 `npm ci`；若 `node` 不在 PATH，在写作助手设置里填 Node.js 路径。该路径只存入被忽略的插件本机配置，不提交到公开仓库。

页面改动位于 `theme-overrides/`、`source/_data/styles.styl` 和 `source/js/reading.js`；不会修改 npm 安装的 NexT 文件。图片使用本地原图和浏览器懒加载，无远程图床。
