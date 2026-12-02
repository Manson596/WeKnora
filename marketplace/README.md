# 技能与 MCP 市场挂载目录说明

后端启动后会自动扫描本目录（环境变量 `WEKNORA_MARKETPLACE_DIR`，Docker 默认挂载 `./marketplace:/app/marketplace:ro`），**新增/修改文件实时生效，无需重启服务**。所有安装动作均由前端调用 WeKnora 官方接口完成。

## 1. 技能市场（`marketplace/skills/`）

支持两种放置方式：

- **目录形式**（推荐）：每个子目录包含 `SKILL.md`（标准 frontmatter `name`、`description`、`version`），可选附带：
  - `manifest.json`：市场展示元数据（`title`、`description`、`category`、`tags`、`featured`、`version`、`author`、`icon`、`order`）
  - `icon.svg` / `icon.png` / `icon.webp`：卡片图标（小于 64KB）
  - 安装时后端动态将该目录打包为标准 `.zip`（自动剔除 `manifest.json`、`icon.*`、`__pycache__`），前端调用官方 `POST /api/v1/skills/catalog` 上传注册并按需装入沙箱。
- **Zip 包形式**：直接放入 `<id>.zip`（内含 `SKILL.md`），可选放同名 `<id>.json` 作为市场元数据。

## 2. MCP 市场（`marketplace/mcp/`）

支持单文件 `<id>.json` 或目录 `<id>/mcp.json`（同目录可放 `icon.svg`/`icon.png`）。

- 无 `required_inputs` 的模板：点击 `+` 一键调用官方 `POST /api/v1/mcp-services` 完成安装。
- 声明了 `required_inputs` 的模板：点击 `+` 弹出精简输入框收集必填项（如 `url`、`auth_config.api_key`、`auth_config.token`、`env_vars.XXX`），确认后仍调用官方 `POST /api/v1/mcp-services` 安装。
