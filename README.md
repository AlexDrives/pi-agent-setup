# Pi Agent Setup

在另一台 Windows 电脑上复刻我的 Pi 配置：保留 Pi 默认全屏交互；点本地文件链接用 VS Code 打开；粘贴截图后直接发送原生图片附件。

## 快速安装

需要 Windows、VS Code、Git 和 Node.js **22.19+**。在 VS Code 集成终端（PowerShell）运行：

```powershell
npm.cmd install -g --ignore-scripts @earendil-works/pi-coding-agent@1.7.0
git clone https://github.com/AlexDrives/pi-agent-setup.git
cd pi-agent-setup
node install.mjs
```

已安装 Pi 时可以跳过 npm 命令。本配置以 **Pi 1.7.0** 为基准。[Pi 官方安装说明](https://github.com/earendil-works/pi#install)也提供 Windows 安装脚本。

安装器只复制 `agent/` 内列出的三个文件到 `~/.pi/agent/`（或 `PI_CODING_AGENT_DIR`）。它不会覆盖同名但内容不同的文件，遇到冲突会列出来；可以手动合并 `AGENTS.md`。不修改 VS Code 设置、Pi 的 `settings.json`、模型或凭据。要指定另一个目标目录：`node install.mjs --agent-dir <目录>`。

回到你要工作的目录，在 VS Code 终端运行 `pi`；已打开的 Pi 对话运行 `/reload`。新环境保持 Pi 默认的 **fullscreen** 和默认光标。如果旧环境曾设过 `"tuiMode": "regular"` 或调整过 `showHardwareCursor`，可从该环境的 `settings.json` 移除这些覆盖后重启 Pi。

## 模型和登录

- **GitHub Copilot 等内置供应商**：在新电脑的 Pi 中运行 `/login`，再运行 `/model`。登录后模型目录由 Pi 获取，不需要从旧电脑复制缓存。
- **GitHub Copilot 图片请求恢复**：Copilot 返回 HTTP 413 时，扩展会逐次从模型请求上下文中省略最早的历史图片并重试，最多 8 张；本地会话记录不变。状态栏显示当前省略数量。它仅处理可通过去除图片恢复的请求；如果没有历史图片可移除或继续 413，需缩小附件或新建会话。
- **自定义 OpenAI Responses 网关**：参考 [`examples/models.example.json`](examples/models.example.json)。把 `baseUrl` 换成你自己的服务地址，再把对应的 `providers` 条目合并到 `~/.pi/agent/models.json`，使用 `/login` 配置凭据。示例包含 `gpt-6.2-sol` 和 `gpt-6.1-terra`；模型 ID 和服务支持的能力以你的供应商为准。也可参考 [`examples/settings.example.json`](examples/settings.example.json) 恢复原来的默认模型选择。
- 支持视觉的自定义模型需要声明 `"input": ["text", "image"]`。`pi --list-models` 的 `images` 列能检查 Pi 的配置，但服务端是否真正处理图片，还要实际发送一张截图测试。

## 实际用法

| 功能 | 行为 |
| --- | --- |
| VS Code 文件链接 | Pi 回复中的 `file:///C:/…` Markdown 链接仅在显示时转为 `vscode://file/…`。在 Pi 全屏界面像网页链接一样直接左键点击。不改变聊天原文、鼠标选区、滚动或公网链接。 |
| 粘贴图片 | 截图后在 Pi 输入框粘贴。发送前仍显示 Pi 生成的临时路径；发送时扩展提示「已附加 1 张图片」，并把图片作为用户消息附件，而不是让模型先调用 `read`。 |

图片会提交给所选模型供应商，并可能保存在本机 Pi 会话里。不要把含有凭据或隐私内容的截图发送给不信任的供应商，也不要公开会话文件。

## 测试与卸载

- 从仓库根目录运行 `node --test`，测试不联网、不使用真实截图或凭据。
- 卸载时从 Pi 扩展目录移除三个 `.ts` 文件，按需从 `AGENTS.md` 移除链接规则，再运行 `/reload`。安装器没有修改其他设置。
- 仓库不包含 API 密钥、OAuth 凭据、实际网关地址、图片、会话或模型缓存。

[MIT License](LICENSE)
