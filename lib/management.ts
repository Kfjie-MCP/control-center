export type User = { id: string; username: string; admin: boolean };

export type TenantUser = {
  id: string;
  username: string;
  admin: boolean;
  created: number;
  account_count: number;
  binding_count: number;
};

export type Account = {
  id: string;
  service: string;
  label: string;
  identity: string;
  verified: number;
  created: number;
  settings?: { provider?: string; imap_host?: string; smtp_host?: string; smtp_port?: number };
};

export type Binding = {
  id: string;
  service: string;
  label: string;
  client: string;
  clients?: string[];
  icon?: string | null;
  accounts: string[];
  revoked: number;
  created: number;
  last_used: number | null;
  legacy?: boolean;
  path?: string;
  auth?: "oauth" | "bearer";
};

export type Event = { id: string; action: string; target: string; result: string; created: number };
export type Snapshot = { accounts: Account[]; bindings: Binding[]; events: Event[] };

export type PlatformGuide = {
  mode: "connector" | "code";
  configLabel: string;
  snippet?: string;
  steps: string[];
};

export const emptySnapshot: Snapshot = { accounts: [], bindings: [], events: [] };

export const platforms = [
  "ChatGPT",
  "Claude",
  "Gemini",
  "Claude Code",
  "Codex",
  "Cursor",
  "VS Code",
  "Gemini CLI",
];

export async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch("/center/api" + path, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(path.endsWith("/verify") ? 130000 : 30000),
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw Error("服务暂时不可用，请稍后重试");
  }
  if (!response.ok) throw Error(data.error || "操作失败");
  return data;
}

export const connectionUrl = (binding: Binding, origin: string) =>
  origin + (binding.legacy ? binding.path : "/connect/" + binding.id + "/mcp");

/**
 * Model APIs require MCP server identifiers in tool namespaces (mcp__<id>__<tool>)
 * to be strictly ASCII [a-zA-Z0-9_-]+. Fall back to service ID for CJK labels.
 */
export function serverKeyFor(binding: Binding): string {
  const ascii = binding.label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  return ascii.length >= 2 ? ascii : binding.service;
}

export function formatBindingClients(binding: Binding): string {
  if (binding.legacy) return binding.client;
  const list = binding.clients || [];
  if (list.length === 0) {
    return !binding.client || binding.client === "通用" ? "通用 · 待接入" : binding.client;
  }
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} · ${list[1]}`;
  return `${list[0]} · ${list[1]} +${list.length - 2}`;
}

export function defaultGuidePlatform(binding: Binding): string {
  for (const candidate of [...(binding.clients || []), binding.client]) {
    if (!candidate) continue;
    if (platforms.includes(candidate)) return candidate;
    if (candidate === "Antigravity") return "Cursor";
  }
  return "ChatGPT";
}

export function platformGuideFor(
  binding: Binding,
  origin: string,
  bearerToken?: string,
  selectedPlatform?: string,
): PlatformGuide {
  const url = connectionUrl(binding, origin);
  const key = serverKeyFor(binding);
  const authAction = binding.legacy ? "原服务既有凭据" : "此连接的连接密码";
  const targetPlatform = selectedPlatform || defaultGuidePlatform(binding);

  if (binding.legacy && binding.auth === "bearer") {
    return {
      mode: "code",
      configLabel: "Bearer 请求头接入配置",
      snippet: JSON.stringify(
        { mcpServers: { [key]: { url, headers: { Authorization: "Bearer <你的墨墨 API Token>" } } } },
        null,
        2,
      ),
      steps: ["此旧版连接为无状态 Bearer 认证，请在客户端请求头中携带你自己的墨墨 API Token。"],
    };
  }

  switch (targetPlatform) {
    case "ChatGPT":
      return {
        mode: "connector",
        configLabel: "ChatGPT 连接器接入步骤",
        steps: [
          "打开 Settings → Connectors（首次使用需在高级设置开启 Developer mode）。",
          "点击 Create 添加自定义 MCP，粘贴上方地址，认证选 OAuth（Client ID 留空自动发现注册）。",
          `在弹出的授权卡片中输入${authAction}即可完成连接。`,
        ],
      };

    case "Claude":
      return {
        mode: "connector",
        configLabel: "Claude 网页 / 桌面端接入步骤",
        steps: [
          "打开 Settings → Connectors → Add custom connector。",
          "填入自定义名称并粘贴上方远程 MCP 地址（自动识别 OAuth 2.1 + PKCE）。",
          `点击连接，在浏览器弹出的授权卡片中输入${authAction}。`,
        ],
      };

    case "Gemini":
      return {
        mode: "connector",
        configLabel: "Gemini 网页端接入步骤",
        steps: [
          "在侧边栏打开 Customization → Connected Services → + Custom。",
          "粘贴上方 Streamable HTTP 地址并确认外部工具连接提示。",
          `在弹出的授权卡片中输入${authAction}完成绑定。`,
        ],
      };

    case "Claude Code":
      return bearerToken
        ? {
            mode: "code",
            configLabel: "Claude Code 免浏览器令牌命令",
            snippet: `claude mcp add --transport http --scope user ${key} ${url} --header "Authorization: Bearer ${bearerToken}"`,
            steps: ["直接在终端执行上方命令，无需浏览器跳转即可在无头服务器环境中使用。"],
          }
        : {
            mode: "code",
            configLabel: "Claude Code 终端命令",
            snippet: `claude mcp add --transport http --scope user ${key} ${url}`,
            steps: [
              `终端执行上方命令后，在 claude 会话中输入 /mcp，选择 ${key} 回车即可唤起浏览器完成 OAuth 授权。`,
            ],
          };

    case "Codex":
      return bearerToken
        ? {
            mode: "code",
            configLabel: "Codex CLI 环境变量令牌命令",
            snippet: `export MCP_TOKEN="${bearerToken}"\ncodex mcp add ${key} --url ${url} --bearer-token-env-var MCP_TOKEN`,
            steps: ["将 MCP_TOKEN 写入终端环境后执行上方命令，配置将保存在 ~/.codex/config.toml。"],
          }
        : {
            mode: "code",
            configLabel: "Codex CLI 命令（~/.codex/config.toml）",
            snippet: `codex mcp add ${key} --url ${url}\ncodex mcp login ${key}`,
            steps: ["依次执行上方两条命令，自动写入 ~/.codex/config.toml 并拉起浏览器完成 OAuth 登录。"],
          };

    case "VS Code":
      return {
        mode: "code",
        configLabel: ".vscode/mcp.json（VS Code 1.101+）",
        snippet: JSON.stringify(
          {
            servers: {
              [key]: {
                type: "http",
                url,
                ...(bearerToken ? { headers: { Authorization: `Bearer ${bearerToken}` } } : {}),
              },
            },
          },
          null,
          2,
        ),
        steps: [
          bearerToken
            ? "写入 .vscode/mcp.json 即可直接使用 Bearer 令牌连接。"
            : "写入 .vscode/mcp.json（或命令面板执行 MCP: Add Server → HTTP），首次启动服务时自动弹出浏览器完成 OAuth。",
        ],
      };

    case "Gemini CLI":
      return {
        mode: "code",
        configLabel: "~/.gemini/settings.json",
        snippet: JSON.stringify(
          {
            mcpServers: {
              [key]: bearerToken
                ? { httpUrl: url, headers: { Authorization: `Bearer ${bearerToken}` } }
                : { httpUrl: url, oauth: { enabled: true } },
            },
          },
          null,
          2,
        ),
        steps: [
          bearerToken
            ? "写入 ~/.gemini/settings.json 的 mcpServers 字段即可直接生效。"
            : `写入 ~/.gemini/settings.json 后，在 Gemini CLI 内运行 /mcp auth ${key} 唤起浏览器完成授权。`,
        ],
      };

    case "Cursor":
    default:
      return {
        mode: "code",
        configLabel: "~/.cursor/mcp.json（兼容 Antigravity mcp_config.json）",
        snippet: JSON.stringify(
          {
            mcpServers: {
              [key]: {
                url,
                ...(bearerToken ? { headers: { Authorization: `Bearer ${bearerToken}` } } : {}),
              },
            },
          },
          null,
          2,
        ),
        steps: [
          bearerToken
            ? "写入 ~/.cursor/mcp.json 或 ~/.gemini/config/mcp_config.json 即可免跳转连接。"
            : "写入 ~/.cursor/mcp.json（或 Antigravity 的 ~/.gemini/config/mcp_config.json），保存后在 MCP 面板点击登录完成浏览器授权。",
        ],
      };
  }
}

export function configFor(binding: Binding, origin: string): string {
  const guide = platformGuideFor(binding, origin);
  return guide.snippet || connectionUrl(binding, origin);
}
