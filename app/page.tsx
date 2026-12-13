"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, ChevronDown, Compass, Copy, Eye, EyeOff,
  Globe2, History, KeyRound, Loader2, LockKeyhole, LogOut, Moon, Network,
  Pencil, Plus, RefreshCw, ShieldCheck, Sun, Trash2, UserPlus, UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ServiceIcon } from "@/components/service-icon";
import { ConnectionIconEditor } from "@/components/connection-icon-editor";
import {
  OnboardingBanner,
  OnboardingTour,
  type OnboardingStepId,
} from "@/components/onboarding-guide";
import { services, type Service } from "@/lib/services";
import {
  api, connectionUrl, defaultGuidePlatform, emptySnapshot, formatBindingClients, platformGuideFor, platforms,
  type Account, type Binding, type Snapshot, type TenantUser, type User,
} from "@/lib/management";

type Stage =
  | { kind: "home" }
  | { kind: "connect"; serviceId: string; preselectedAccountId?: string }
  | { kind: "connection"; id: string }
  | { kind: "accounts" }
  | { kind: "account-form"; serviceId: string; editing?: Account }
  | { kind: "users" }
  | { kind: "history" }
  | { kind: "password" };

type CreatedDelivery = {
  binding: Binding;
  password: string;
};

type InlineSecret = {
  title: string;
  subtitle: string;
  value: string;
  isToken?: boolean;
};

type ProvisionedMember = {
  username: string;
  password: string;
  isReset?: boolean;
};

const mailProviders: [string, string][] = [
  ["qq", "QQ 邮箱"],
  ["163", "163 邮箱"],
  ["126", "126 邮箱"],
  ["gmail", "Gmail"],
  ["icloud", "iCloud"],
  ["yahoo", "Yahoo"],
  ["fastmail", "Fastmail"],
  ["generic", "自定义 IMAP / SMTP"],
];

const formatTime = (stamp: number | null) =>
  stamp
    ? new Date(stamp * 1000).toLocaleString("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "尚未使用";

const getService = (id: string): Service => services.find(s => s.id === id) || services[0];

function PlatformSetupBlock({
  binding,
  origin,
  copiedKey,
  copyId,
  onCopy,
  bearerToken,
}: {
  binding: Binding;
  origin: string;
  copiedKey: string;
  copyId: string;
  onCopy: (key: string, value: string) => Promise<void>;
  bearerToken?: string;
}) {
  const initialTab = () => {
    const base = defaultGuidePlatform(binding);
    return bearerToken && ["ChatGPT", "Claude", "Gemini"].includes(base) ? "Claude Code" : base;
  };
  const [selectedPlatform, setSelectedPlatform] = useState(initialTab);

  useEffect(() => {
    setSelectedPlatform(initialTab());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [binding.id, Boolean(bearerToken)]);

  const isLegacyBearer = Boolean(binding.legacy && binding.auth === "bearer");
  const guide = platformGuideFor(binding, origin, bearerToken, selectedPlatform);
  const fallbackBearerHeader =
    bearerToken && !guide.snippet ? `Authorization: Bearer ${bearerToken}` : undefined;
  const snippet = guide.snippet || fallbackBearerHeader;
  const label = fallbackBearerHeader ? "HTTP 请求头（网页端推荐直接走 OAuth）" : guide.configLabel;

  return (
    <div className="space-y-2">
      {!isLegacyBearer && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs font-medium">接入方式速查</Label>
            <span className="text-[11px] text-muted-foreground">同一链接通用于全部客户端</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {platforms.map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setSelectedPlatform(p)}
                className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                  selectedPlatform === p
                    ? "border-primary bg-primary text-primary-foreground font-medium"
                    : "border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-[11.5px] font-medium text-muted-foreground">{label}</span>
        {snippet && (
          <button
            type="button"
            onClick={() => void onCopy(copyId, snippet)}
            className="inline-flex shrink-0 items-center gap-1 text-xs text-[var(--service)] hover:underline"
          >
            {copiedKey === copyId ? (
              <><Check className="size-3" />已复制</>
            ) : (
              <><Copy className="size-3" />复制配置</>
            )}
          </button>
        )}
      </div>

      {snippet ? (
        <>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border/80 bg-muted/45 p-3.5 font-mono text-[11.5px] leading-5">
            {snippet}
          </pre>
          {!fallbackBearerHeader && guide.steps[0] && (
            <p className="text-[11.5px] leading-5 text-muted-foreground">{guide.steps[0]}</p>
          )}
        </>
      ) : (
        <ol className="space-y-1.5 rounded-xl border border-border/80 bg-muted/35 px-3.5 py-3 text-xs leading-5 text-muted-foreground">
          {guide.steps.map((step, idx) => (
            <li key={idx} className="flex gap-2">
              <span className="font-semibold text-foreground/80 tabular-nums">{idx + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function AccountCredentialFields({
  serviceId,
  provider,
  onProviderChange,
  editing,
  includeLabel = true,
  defaultLabel = "",
}: {
  serviceId: string;
  provider: string;
  onProviderChange: (next: string) => void;
  editing?: Account;
  includeLabel?: boolean;
  defaultLabel?: string;
}) {
  return (
    <div className="space-y-3.5">
      {includeLabel && (
        <div className="space-y-1.5">
          <Label htmlFor="acc-label" className="text-xs font-medium">账号备注名称</Label>
          <Input
            id="acc-label"
            name="account_label"
            defaultValue={editing?.label || defaultLabel}
            placeholder={
              serviceId === "mailbridge"
                ? "例如：QQ 邮箱"
                : "例如：默认账号"
            }
            required
            maxLength={60}
            className="h-10 rounded-lg bg-card text-[13px]"
          />
        </div>
      )}

      {serviceId === "mailbridge" && (
        <>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">邮箱服务商</Label>
            <div className="flex flex-wrap gap-1.5">
              {mailProviders.map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onProviderChange(val)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                    provider === val
                      ? "border-primary bg-primary text-primary-foreground font-medium"
                      : "border-border bg-muted/45 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <input type="hidden" name="provider" value={provider} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="acc-email" className="text-xs font-medium">邮箱地址</Label>
              <Input
                id="acc-email"
                name="email"
                type="email"
                required
                defaultValue={editing?.identity || ""}
                autoComplete="off"
                placeholder="name@example.com"
                className="h-10 rounded-lg bg-card text-[13px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-mail-pass" className="text-xs font-medium">客户端授权码 / 应用密码</Label>
              <Input
                id="acc-mail-pass"
                name="password"
                type="password"
                required
                autoComplete="new-password"
                placeholder={editing ? "重新输入授权码" : "邮箱后台生成的授权码"}
                className="h-10 rounded-lg bg-card text-[13px]"
              />
            </div>
          </div>

          {provider === "generic" && (
            <div className="grid gap-3 rounded-xl border border-border/80 bg-muted/35 p-3.5 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="acc-imap" className="text-xs font-medium">IMAP 服务器</Label>
                <Input
                  id="acc-imap"
                  name="imap_host"
                  defaultValue={editing?.settings?.imap_host || ""}
                  required
                  placeholder="imap.example.com"
                  className="h-9 rounded-lg bg-card text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-smtp" className="text-xs font-medium">SMTP 服务器</Label>
                <Input
                  id="acc-smtp"
                  name="smtp_host"
                  defaultValue={editing?.settings?.smtp_host || ""}
                  required
                  placeholder="smtp.example.com"
                  className="h-9 rounded-lg bg-card text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-port" className="text-xs font-medium">SMTP 端口</Label>
                <select
                  id="acc-port"
                  name="smtp_port"
                  defaultValue={editing?.settings?.smtp_port || 465}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                >
                  <option value="465">465 · TLS</option>
                  <option value="587">587 · STARTTLS</option>
                </select>
              </div>
            </div>
          )}
        </>
      )}

      {serviceId === "xuexitong" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="acc-phone" className="text-xs font-medium">学习通手机号 / 账号</Label>
            <Input
              id="acc-phone"
              name="phone"
              required
              defaultValue={editing?.identity || ""}
              autoComplete="off"
              placeholder="输入绑定手机号"
              className="h-10 rounded-lg bg-card text-[13px]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-xxt-pass" className="text-xs font-medium">学习通密码</Label>
            <Input
              id="acc-xxt-pass"
              name="password"
              type="password"
              required
              autoComplete="new-password"
              placeholder={editing ? "重新输入密码" : "输入学习通登录密码"}
              className="h-10 rounded-lg bg-card text-[13px]"
            />
          </div>
        </div>
      )}

      {serviceId === "momo" && (
        <div className="space-y-1.5">
          <Label htmlFor="acc-token" className="text-xs font-medium">墨墨开放 API Token</Label>
          <Input
            id="acc-token"
            name="token"
            type="password"
            required
            minLength={16}
            autoComplete="new-password"
            placeholder="在墨墨背单词设置中获取个人 API Token"
            className="h-10 rounded-lg bg-card text-[13px]"
          />
        </div>
      )}

      {serviceId === "agent-reach" && (
        <p className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
          创建独立的公开内容检索环境，不共享服务器或其他用户的登录会话。
        </p>
      )}

      {serviceId === "transcriptor" && (
        <div className="space-y-1.5">
          <Label htmlFor="acc-cookies" className="text-xs font-medium">Netscape 登录 Cookie（可选）</Label>
          <textarea
            id="acc-cookies"
            name="cookies"
            rows={4}
            placeholder="# Netscape HTTP Cookie File（留空则仅访问公开视频内容）"
            spellCheck={false}
            className="w-full rounded-lg border border-input bg-card p-3 font-mono text-xs leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
          />
        </div>
      )}
    </div>
  );
}

export default function Center() {
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<Snapshot>(emptySnapshot);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [registrationEnabled, setRegistrationEnabled] = useState(false);

  const [dark, setDark] = useState(false);
  const [origin, setOrigin] = useState("");
  const [publicHost, setPublicHost] = useState("");

  // Unauthenticated card state
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authPassVisible, setAuthPassVisible] = useState(false);

  // Main stage state machine
  const [stage, setStage] = useState<Stage>({ kind: "home" });
  const [showRevoked, setShowRevoked] = useState(false);

  // Connect wizard card state
  const connectFormRef = useRef<HTMLFormElement>(null);
  const [chosenAccounts, setChosenAccounts] = useState<string[]>([]);
  const [inlineNewAccount, setInlineNewAccount] = useState(false);
  const [mailProvider, setMailProvider] = useState("qq");
  const [connectLabel, setConnectLabel] = useState("");
  const [draftIcon, setDraftIcon] = useState<string | null>(null);
  const [iconReading, setIconReading] = useState(false);
  const [createdDelivery, setCreatedDelivery] = useState<CreatedDelivery | null>(null);
  const [secretVisible, setSecretVisible] = useState(false);

  // Connection detail card state
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [connSubMode, setConnSubMode] = useState<"view" | "secret" | "confirm-reset" | "confirm-revoke">("view");
  const [inlineSecret, setInlineSecret] = useState<InlineSecret | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState<string | null>(null);

  // Accounts & Admin Tenant Users state
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);
  const [tenantUsers, setTenantUsers] = useState<TenantUser[]>([]);
  const [newMemberUsername, setNewMemberUsername] = useState("");
  const [provisionedMember, setProvisionedMember] = useState<ProvisionedMember | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Onboarding interactive walkthrough state
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState<OnboardingStepId>(1);
  const [tourMode, setTourMode] = useState<"spotlight" | "preview">("spotlight");
  const [onboardingHidden, setOnboardingHidden] = useState(true);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [tourCopiedUrl, setTourCopiedUrl] = useState(false);
  const [tourCopiedPass, setTourCopiedPass] = useState(false);

  // Shared feedback state
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const epoch = useRef(0);

  const notify = (text: string, isError = false) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ text, error: isError });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (key === "new-url") setTourCopiedUrl(true);
      if (key === "new-pass") setTourCopiedPass(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      notify("复制失败，请手动选中文本复制", true);
    }
  };

  const refresh = async () => {
    const current = epoch.current;
    const next = await api("/data");
    if (current === epoch.current) setData(next);
  };

  const loadTenantUsers = async () => {
    const res = await api("/users");
    setTenantUsers(res.users);
  };

  const initialize = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await api("/session");
      setUser(result.user);
      setRegistrationEnabled(result.registrationEnabled === true);
      if (result.user) await refresh();
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setOrigin(window.location.origin);
    setPublicHost(window.location.host);
    setDark(document.documentElement.dataset.theme === "dark");
    void initialize();
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setTourOpen(false);
      setOnboardingHidden(true);
      setOnboardingCompleted(false);
      return;
    }
    try {
      const saved = localStorage.getItem(`mcp-center-onboarding-v1:${user.username}`);
      setOnboardingHidden(saved === "dismissed" || saved === "completed");
      setOnboardingCompleted(saved === "completed");
    } catch {
      setOnboardingHidden(false);
      setOnboardingCompleted(false);
    }
  }, [user]);

  const persistOnboarding = (status: "dismissed" | "completed") => {
    setOnboardingHidden(true);
    if (status === "completed") setOnboardingCompleted(true);
    if (!user) return;
    try {
      localStorage.setItem(`mcp-center-onboarding-v1:${user.username}`, status);
    } catch { /* Optional storage */ }
  };

  const openOnboarding = (step: OnboardingStepId = 1, mode: "spotlight" | "preview" = "spotlight") => {
    if (busy) return;
    setError("");
    setTourMode(mode);
    setTourStep(step);
    if (mode === "spotlight") {
      if (step === 1 && stage.kind !== "home") {
        setDetailsOpen(false);
        setCreatedDelivery(null);
        setInlineSecret(null);
        setConnSubMode("view");
        setStage({ kind: "home" });
      } else if (step === 2 && !(stage.kind === "connect" && stage.serviceId === "xuexitong" && !createdDelivery)) {
        openXuexitongConnectForm();
      }
    }
    setTourOpen(true);
  };

  const openOnboardingFromHeader = () => {
    if (busy) return;
    if (tourOpen) {
      setTourOpen(false);
      return;
    }
    if (stage.kind === "connect" && createdDelivery?.binding.service === "xuexitong") {
      openOnboarding(3, "spotlight");
    } else if (stage.kind === "connect" && stage.serviceId === "xuexitong" && !createdDelivery) {
      openOnboarding(2, "spotlight");
    } else {
      openOnboarding(1, "spotlight");
    }
  };

  const closeOnboarding = (markCompleted = false) => {
    setTourOpen(false);
    if (markCompleted) {
      persistOnboarding("completed");
      notify("新人引导已完成，随时可在顶部「新人引导」重新打开");
    }
  };

  const switchTheme = () => {
    const next = document.documentElement.dataset.theme !== "dark";
    setDark(next);
    const value = next ? "dark" : "light";
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem("mcp-auth-theme", value);
      localStorage.setItem("mcp-manager-theme", value);
    } catch { /* Optional storage */ }
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    setError("");
    try {
      await fn();
    } catch (e) {
      const message = (e as Error).name === "TimeoutError" ? "操作超时，请稍后重试" : (e as Error).message;
      setError(message);
    } finally {
      setBusy("");
    }
  };

  const resetTransientStage = () => {
    setError("");
    setDetailsOpen(false);
    setCreatedDelivery(null);
    setInlineSecret(null);
    setProvisionedMember(null);
    setConnSubMode("view");
    setConfirmDeleteAccountId(null);
    setConfirmDeleteUserId(null);
  };

  const navigateHomeKeepingTour = () => {
    if (busy) return;
    resetTransientStage();
    setStage({ kind: "home" });
  };

  const goHome = () => {
    if (busy) return;
    resetTransientStage();
    if (tourOpen && tourMode === "spotlight" && tourStep === 2) {
      setTourStep(1);
    } else if (tourOpen) {
      setTourOpen(false);
    }
    setStage({ kind: "home" });
  };

  const openXuexitongConnectForm = () => {
    const svc = getService("xuexitong");
    setError("");
    setCreatedDelivery(null);
    setSecretVisible(false);
    setDraftIcon(null);
    setMailProvider("qq");
    const available = data.accounts.filter(a => a.service === svc.id);
    setChosenAccounts(available.length ? [available[0].id] : []);
    setInlineNewAccount(available.length === 0);
    setConnectLabel(svc.name);
    setStage({ kind: "connect", serviceId: svc.id });
  };

  const startConnect = (service: Service, preselected?: Account) => {
    setError("");
    setCreatedDelivery(null);
    setSecretVisible(false);
    setDraftIcon(null);
    setMailProvider("qq");
    const available = data.accounts.filter(a => a.service === service.id);
    const initialIds = preselected ? [preselected.id] : available.length ? [available[0].id] : [];
    setChosenAccounts(initialIds);
    const needsInline = !preselected && available.length === 0 && !["agent-reach", "transcriptor"].includes(service.id);
    setInlineNewAccount(needsInline);
    setConnectLabel(service.name);
    setStage({ kind: "connect", serviceId: service.id, preselectedAccountId: preselected?.id });
    if (tourOpen && tourMode === "spotlight") {
      if (service.id === "xuexitong" && tourStep === 1) {
        setTourStep(2);
      } else if (service.id !== "xuexitong") {
        setTourOpen(false);
      }
    }
  };

  const openConnectionCard = (binding: Binding) => {
    setError("");
    setDetailsOpen(false);
    setConnSubMode("view");
    setInlineSecret(null);
    setSecretVisible(false);
    setEditName(binding.label);
    setEditIcon(binding.icon || null);
    setStage({ kind: "connection", id: binding.id });
  };

  const openAccountForm = (serviceId = "mailbridge", editing?: Account) => {
    setError("");
    setMailProvider(editing?.settings?.provider || "qq");
    setStage({ kind: "account-form", serviceId, editing });
  };

  const openUsersCard = () => {
    setError("");
    setProvisionedMember(null);
    setConfirmDeleteUserId(null);
    setStage({ kind: "users" });
    void run("load-users", loadTenantUsers);
  };

  const submitAuth = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run("auth", async () => {
      if (authMode === "register" && form.get("password") !== form.get("confirm")) {
        throw Error("两次输入的密码不一致");
      }
      const result = await api("/" + authMode, "POST", {
        username: form.get("username"),
        password: form.get("password"),
      });
      epoch.current++;
      setUser(result.user);
      await refresh();
      setAuthPassVisible(false);
      setStage({ kind: "home" });
    });
  };

  const saveInlineAccountAndSelect = () => {
    if (stage.kind !== "connect" || !connectFormRef.current) return;
    if (!connectFormRef.current.reportValidity()) return;
    const service = getService(stage.serviceId);
    const form = new FormData(connectFormRef.current);
    void run("add-inline-acc", async () => {
      const rawEntries = Object.fromEntries(form.entries());
      const accLabel = String(form.get("account_label") || service.name).trim();
      const createdAcc: Account = await api("/accounts", "POST", {
        service: service.id,
        label: accLabel,
        credentials: rawEntries,
      });
      await refresh();
      setChosenAccounts(prev => (prev.includes(createdAcc.id) ? prev : [...prev, createdAcc.id]));
      setInlineNewAccount(false);
      notify(`已保存「${createdAcc.label}」并加入配对`);
    });
  };

  const submitConnect = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (stage.kind !== "connect" || iconReading) return;
    const service = getService(stage.serviceId);
    const form = new FormData(e.currentTarget);

    void run("connect", async () => {
      let accountIds = [...chosenAccounts];

      if (inlineNewAccount) {
        const rawEntries = Object.fromEntries(form.entries());
        const accLabel = String(form.get("account_label") || service.name).trim();
        const createdAcc: Account = await api("/accounts", "POST", {
          service: service.id,
          label: accLabel,
          credentials: rawEntries,
        });
        accountIds = accountIds.length > 0 ? [...new Set([...accountIds, createdAcc.id])] : [createdAcc.id];
      } else if (accountIds.length === 0 && (service.id === "agent-reach" || service.id === "transcriptor")) {
        const createdAcc: Account = await api("/accounts", "POST", {
          service: service.id,
          label: service.id === "agent-reach" ? "公开内容检索" : "公开视频解析",
          credentials: service.id === "transcriptor" ? { cookies: "" } : {},
        });
        accountIds = [createdAcc.id];
      }

      const finalLabel = String(form.get("connection_label") || connectLabel || service.name).trim();
      const result = await api("/bindings", "POST", {
        service: service.id,
        client: "通用",
        label: finalLabel,
        icon: draftIcon,
        accounts: accountIds,
      });

      await refresh();
      setSecretVisible(false);
      setTourCopiedUrl(false);
      setTourCopiedPass(false);
      setCreatedDelivery({
        binding: result.binding,
        password: result.password,
      });
      if (tourOpen && service.id === "xuexitong") {
        setTourMode("spotlight");
        setTourStep(3);
      }
    });
  };

  const submitStandaloneAccount = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (stage.kind !== "account-form") return;
    const { serviceId, editing } = stage;
    const form = new FormData(e.currentTarget);
    void run("account-save", async () => {
      const label = String(form.get("account_label") || "").trim();
      await api("/accounts" + (editing ? "/" + editing.id : ""), editing ? "PUT" : "POST", {
        service: serviceId,
        label,
        credentials: Object.fromEntries(form.entries()),
      });
      await refresh();
      notify(editing ? "账号凭据已更新" : "平台账号已保存");
      setStage({ kind: "accounts" });
    });
  };

  const saveConnectionBranding = (binding: Binding, overrideLabel?: string) => {
    if (iconReading) return;
    const nextLabel = (overrideLabel ?? editName).trim();
    if (!nextLabel) return;
    void run("save-branding", async () => {
      const path = (binding.legacy ? "/legacy-bindings/" : "/bindings/") + binding.id;
      const updated: Binding = await api(path, "PUT", { label: nextLabel, icon: editIcon });
      setEditName(updated.label);
      setEditIcon(updated.icon || null);
      await refresh();
      notify("MCP 名称已保存");
    });
  };

  const activeBindings = data.bindings.filter(b => !b.revoked);
  const revokedBindings = data.bindings.filter(b => b.revoked);
  const currentBinding = stage.kind === "connection" ? data.bindings.find(b => b.id === stage.id) || null : null;

  return (
    <div className="page-surface flex min-h-svh flex-col">
      {/* Shared Top Header */}
      <header className="page-header relative z-30 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-4 sm:px-8 sm:py-6">
        <button
          type="button"
          onClick={goHome}
          className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          aria-label="kfjie MCP 服务中心"
        >
          <span className="flex size-8 items-center justify-center rounded-[9px] bg-primary text-primary-foreground">
            <Network className="size-[18px]" strokeWidth={1.7} />
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.4px]">
            kfjie
            <span className="mx-2 font-normal text-muted-foreground/35">/</span>
            <span className="font-normal text-muted-foreground">MCP</span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {!user ? (
            <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              <LockKeyhole className="size-3" />
              {publicHost}
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setTourOpen(false);
                  setConfirmDeleteAccountId(null);
                  setStage(stage.kind === "accounts" ? { kind: "home" } : { kind: "accounts" });
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs transition-colors ${
                  stage.kind === "accounts" || stage.kind === "account-form"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                }`}
              >
                <UsersRound className="size-3.5" />
                <span>账号库</span>
                {data.accounts.length > 0 && (
                  <span className="tabular-nums opacity-75">{data.accounts.length}</span>
                )}
              </button>

              {user.admin && (
                <button
                  type="button"
                  onClick={() => {
                    setTourOpen(false);
                    if (stage.kind === "users") goHome();
                    else openUsersCard();
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors ${
                    stage.kind === "users"
                      ? "bg-primary text-primary-foreground font-medium"
                      : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                  }`}
                >
                  <UserPlus className="size-3.5" />
                  <span>成员</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setError("");
                  setTourOpen(false);
                  setStage(stage.kind === "history" ? { kind: "home" } : { kind: "history" });
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors ${
                  stage.kind === "history"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                }`}
                aria-label="活动记录"
              >
                <History className="size-3.5" />
                <span className="hidden sm:inline">记录</span>
              </button>

              <button
                type="button"
                onClick={openOnboardingFromHeader}
                className={`relative inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors ${
                  tourOpen
                    ? "bg-[var(--service)] text-white font-medium"
                    : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                }`}
                aria-label="新人引导"
              >
                <Compass className="size-3.5" />
                <span className="hidden sm:inline">新人引导</span>
                <span className="sm:hidden">引导</span>
                {!onboardingCompleted && activeBindings.length === 0 && !tourOpen && (
                  <span className="size-1.5 rounded-full bg-[var(--service)]" aria-hidden="true" />
                )}
              </button>
            </>
          )}

          <button
            type="button"
            className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            onClick={switchTheme}
            aria-label={dark ? "切换到浅色模式" : "切换到深色模式"}
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          {user && (
            <details className="group relative">
              <summary className="flex list-none items-center gap-2 rounded-full border border-border/80 bg-card py-1 pl-1.5 pr-2.5 text-xs font-medium shadow-2xs marker:hidden hover:border-ring/40">
                <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">
                  {user.username[0].toUpperCase()}
                </span>
                <span className="hidden max-w-[96px] truncate sm:inline">{user.username}</span>
                <ChevronDown className="size-3 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="absolute right-0 top-10 z-40 min-w-[168px] rounded-xl border border-border bg-card p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={e => {
                    e.currentTarget.closest("details")?.removeAttribute("open");
                    setError("");
                    setTourOpen(false);
                    setStage({ kind: "password" });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-muted"
                >
                  <KeyRound className="size-3.5 text-muted-foreground" />
                  修改登录密码
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={e => {
                    e.currentTarget.closest("details")?.removeAttribute("open");
                    void run("logout", async () => {
                      await api("/logout", "POST", {});
                      epoch.current++;
                      setUser(null);
                      setData(emptySnapshot);
                      setTenantUsers([]);
                      setStage({ kind: "home" });
                      notify("已安全退出");
                    });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-destructive hover:bg-muted"
                >
                  <LogOut className="size-3.5" />
                  退出登录
                </button>
              </div>
            </details>
          )}
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="mx-auto flex w-full flex-1 flex-col justify-center px-5 pb-12 pt-2 sm:px-8">
        {loadError && (
          <div role="alert" className="mx-auto mb-6 flex w-full max-w-[540px] items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-card px-4 py-3 text-xs text-destructive shadow-xs">
            <span className="flex items-center gap-2"><AlertCircle className="size-4 shrink-0" />{loadError}</span>
            <Button variant="outline" size="sm" onClick={() => void initialize()}>重试</Button>
          </div>
        )}

        {loading ? (
          <div className="mx-auto w-full max-w-[460px]">
            <div className="focus-stack">
              <div className="focus-card flex min-h-[340px] flex-col items-center justify-center gap-3 p-8 text-xs text-muted-foreground">
                <Loader2 className="loading-spinner size-5" />
                正在加载服务中心…
              </div>
            </div>
          </div>
        ) : !user ? (
          /* 1. Unauthenticated: Centered Auth Card */
          <div className="mx-auto w-full max-w-[460px] py-4">
            <div className="focus-stack card-enter">
              <div className="focus-card overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b bg-muted/45 px-6 py-4 sm:px-8">
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-card text-foreground">
                      <Network className="size-5" strokeWidth={1.7} />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold leading-6">MCP 服务中心</p>
                      <p className="text-xs leading-5 text-muted-foreground">多租户隔离凭据与连接签发</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[10px] text-muted-foreground">
                    <ShieldCheck className="size-3" />身份验证
                  </span>
                </div>

                <div className="px-6 py-7 sm:px-8 sm:py-8">
                  <div className="mb-6">
                    <h1 className="text-[22px] font-semibold leading-[1.4] tracking-[-0.6px]">
                      {authMode === "login" ? (
                        <>登录到 <span className="text-[var(--service)]">服务中心</span></>
                      ) : (
                        <>创建 <span className="text-[var(--service)]">独立账号</span></>
                      )}
                    </h1>
                    <p className="mt-2 text-[13px] leading-[1.85] text-muted-foreground">
                      {authMode === "login"
                        ? "使用你的个人账号登录，管理自己名下的各平台凭据与 MCP 连接。"
                        : "创建独立加密空间，你添加的所有平台账号与连接与其他用户严格隔离。"}
                    </p>
                  </div>

                  <form onSubmit={submitAuth} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="login-user" className="text-xs font-medium">用户名</Label>
                      <Input
                        id="login-user"
                        name="username"
                        autoComplete="username"
                        required
                        minLength={3}
                        maxLength={32}
                        pattern="^[a-zA-Z0-9_\-]+$"
                        placeholder="字母、数字、下划线或短横线"
                        autoFocus
                        className="h-11 rounded-lg bg-card text-[13px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="login-pass" className="flex items-center gap-1.5 text-xs font-medium">
                        <KeyRound className="size-3.5 text-muted-foreground" />
                        登录密码
                      </Label>
                      <div className="relative">
                        <Input
                          id="login-pass"
                          name="password"
                          type={authPassVisible ? "text" : "password"}
                          required
                          minLength={authMode === "register" ? 12 : 1}
                          maxLength={128}
                          autoComplete={authMode === "login" ? "current-password" : "new-password"}
                          placeholder={authMode === "register" ? "设置至少 12 位登录密码" : "输入管理中心密码"}
                          className="h-11 rounded-lg bg-card pr-11 text-[13px]"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setAuthPassVisible(!authPassVisible)}
                          aria-label={authPassVisible ? "隐藏密码" : "显示密码"}
                          className="absolute right-1 top-1 size-9 text-muted-foreground hover:bg-transparent hover:text-foreground"
                        >
                          {authPassVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </Button>
                      </div>
                    </div>

                    {authMode === "register" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="login-confirm" className="text-xs font-medium">确认密码</Label>
                        <Input
                          id="login-confirm"
                          name="confirm"
                          type={authPassVisible ? "text" : "password"}
                          required
                          minLength={12}
                          autoComplete="new-password"
                          placeholder="再次输入登录密码"
                          className="h-11 rounded-lg bg-card text-[13px]"
                        />
                      </div>
                    )}

                    {error && (
                      <p role="alert" className="flex items-start gap-1.5 text-xs leading-5 text-destructive">
                        <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                        {error}
                      </p>
                    )}

                    <Button
                      type="submit"
                      disabled={!!busy}
                      className="auth-action auth-action-primary mt-2 h-11 w-full gap-2 rounded-lg text-[13px] font-medium"
                    >
                      {busy === "auth" ? (
                        <><Loader2 className="loading-spinner size-4" />正在验证…</>
                      ) : (
                        <>{authMode === "login" ? "进入服务中心" : "创建账号并进入"}<ArrowRight className="size-4" /></>
                      )}
                    </Button>

                    {(registrationEnabled || authMode === "register") && (
                      <div className="pt-1 text-center">
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => {
                            setAuthMode(authMode === "login" ? "register" : "login");
                            setError("");
                          }}
                          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {authMode === "login" ? "还没有账号？创建新账号" : "已有账号？返回登录"}
                        </button>
                      </div>
                    )}
                  </form>
                </div>

                <div className="flex items-center justify-center gap-1.5 border-t bg-muted/35 px-4 py-3 text-[10px] text-muted-foreground">
                  <LockKeyhole className="size-3" />凭据按用户使用 AES-256-GCM 独立加密保存
                </div>
              </div>
            </div>

            <footer className="mt-5 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
              <Check className="size-3" strokeWidth={1.5} />由 kfjie 提供
              <span className="mx-1 text-muted-foreground/30">·</span>Model Context Protocol
            </footer>
          </div>
        ) : stage.kind === "home" ? (
          /* 2. Authenticated Main Stage */
          <div className="card-enter mx-auto w-full max-w-[760px] space-y-9 py-4">
            {activeBindings.length === 0 && !onboardingHidden && (
              <OnboardingBanner
                accounts={data.accounts}
                activeBindings={activeBindings}
                onStartTour={(step, mode) => openOnboarding(step, mode)}
                onDismiss={() => {
                  persistOnboarding("dismissed");
                  notify("已收起新人引导，随时可从顶部「新人引导」重新打开");
                }}
              />
            )}

            {activeBindings.length > 0 && (
              <section aria-labelledby="active-connections-heading" className="space-y-3.5">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2.5">
                    <h1 id="active-connections-heading" className="text-[17px] font-semibold tracking-[-0.3px]">
                      已生效的连接
                    </h1>
                    <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {activeBindings.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => void run("refresh", refresh)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <RefreshCw className={`size-3.5 ${busy === "refresh" ? "loading-spinner" : ""}`} />
                    刷新
                  </button>
                </div>

                <div className="space-y-3">
                  {activeBindings.map(b => {
                    const svc = getService(b.service);
                    const url = connectionUrl(b, origin);
                    const accountSummary = b.legacy
                      ? b.auth === "bearer"
                        ? "客户端自带 Token"
                        : "原服务托管授权"
                      : b.accounts
                          .map(id => data.accounts.find(a => a.id === id)?.label || "账号已移除")
                          .join("、");

                    return (
                      <div
                        key={b.id}
                        onClick={() => openConnectionCard(b)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={e => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openConnectionCard(b);
                          }
                        }}
                        className="stage-card stage-card-interactive flex items-center justify-between gap-4 px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <ServiceIcon service={svc} src={b.icon} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-[14.5px] font-semibold">{b.label}</span>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                                  !b.legacy && (b.clients?.length || 0) > 0
                                    ? "border-border bg-card text-foreground"
                                    : "border-border bg-muted/55 text-muted-foreground"
                                }`}
                              >
                                {formatBindingClients(b)}
                              </span>
                              {!b.legacy && b.accounts.length > 1 && (
                                <span className="rounded-md bg-[var(--service-tint)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--service)]">
                                  {b.accounts.length} 账号
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {accountSummary}
                              {!b.legacy && (
                                <>
                                  <span className="mx-1.5 opacity-40">·</span>
                                  <span className="tabular-nums">{formatTime(b.last_used)}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={e => {
                              e.stopPropagation();
                              void copyText("row-" + b.id, url);
                            }}
                            className="h-8 gap-1.5 rounded-lg bg-card px-3 text-xs"
                          >
                            {copiedKey === "row-" + b.id ? (
                              <><Check className="size-3.5 text-[var(--ok)]" />已复制</>
                            ) : (
                              <><Copy className="size-3.5 text-muted-foreground" />复制地址</>
                            )}
                          </Button>
                          <span className="hidden items-center gap-0.5 pl-1 text-xs font-medium text-muted-foreground sm:inline-flex">
                            详情<ArrowRight className="size-3.5" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {revokedBindings.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowRevoked(!showRevoked)}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <ChevronDown className={`size-3.5 transition-transform ${showRevoked ? "rotate-180" : ""}`} />
                      {showRevoked ? "收起已撤销记录" : `查看 ${revokedBindings.length} 条已撤销连接`}
                    </button>
                    {showRevoked && (
                      <div className="mt-2.5 space-y-2 opacity-60">
                        {revokedBindings.map(b => (
                          <div key={b.id} className="flex items-center justify-between rounded-xl border border-border/70 bg-card/60 px-4 py-2.5 text-xs">
                            <span className="truncate font-medium">{b.label} · {formatBindingClients(b)}</span>
                            <span className="text-muted-foreground">已撤销</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            <section aria-labelledby="services-heading" className="space-y-3.5">
              <div className="px-1">
                <h2 id="services-heading" className="text-[17px] font-semibold tracking-[-0.3px]">
                  {activeBindings.length === 0 ? "选择服务建立第一条连接" : "新建服务连接"}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  每项服务均可保存并组合勾选你名下的多个账号（如多个学习通、邮箱、墨墨词库），在单张卡片内完成签发。
                </p>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                {services.map(svc => {
                  const accCount = data.accounts.filter(a => a.service === svc.id).length;
                  const connCount = activeBindings.filter(b => b.service === svc.id).length;
                  const instantReady = svc.id === "agent-reach" || svc.id === "transcriptor";

                  return (
                    <button
                      key={svc.id}
                      type="button"
                      data-tour={`service-${svc.id}`}
                      onClick={() => startConnect(svc)}
                      className="stage-card stage-card-interactive group flex flex-col justify-between p-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <ServiceIcon service={svc} />
                          <span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/45 px-2 py-0.5 text-[10px] text-muted-foreground">
                            <ShieldCheck className="size-3" />OAuth
                          </span>
                        </div>
                        <div className="mt-4 flex items-center gap-1.5">
                          <span className="text-[15.5px] font-semibold tracking-[-0.3px]">{svc.name}</span>
                          <ArrowRight className="size-3.5 -translate-x-1 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0 group-hover:text-foreground group-hover:opacity-100" />
                        </div>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">{svc.purpose}</p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
                        <span>
                          {accCount > 0
                            ? `已存 ${accCount} 个账号`
                            : instantReady
                              ? "免凭据即连"
                              : "支持多账号配对"}
                        </span>
                        {connCount > 0 ? (
                          <span className="font-medium text-[var(--ok)]">{connCount} 条活跃连接</span>
                        ) : (
                          <span className="group-hover:text-foreground">配置连接</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : stage.kind === "connect" ? (
          /* 3. Connect Wizard Focus Card (Unified Multi-Account Pairing Across All MCPs) */
          (() => {
            const service = getService(stage.serviceId);
            const serviceAccounts = data.accounts.filter(a => a.service === service.id);

            return (
              <div className="mx-auto w-full max-w-[540px] py-3">
                <div className="mb-4 px-1">
                  <button
                    type="button"
                    onClick={goHome}
                    disabled={!!busy}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <ArrowLeft className="size-3.5" />返回概览
                  </button>
                </div>

                <div className="focus-stack card-enter">
                  <div
                    data-tour={!createdDelivery ? "connect-form-card" : undefined}
                    className="focus-card overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3 border-b bg-muted/45 px-6 py-4 sm:px-8">
                      <div className="flex min-w-0 items-center gap-3">
                        {createdDelivery ? (
                          <ServiceIcon service={service} src={createdDelivery.binding.icon} />
                        ) : (
                          <ConnectionIconEditor
                            service={service}
                            value={draftIcon}
                            onChange={setDraftIcon}
                            onBusyChange={setIconReading}
                            disabled={!!busy}
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold leading-6">{service.name}</p>
                          <p className="text-xs leading-5 text-muted-foreground">
                            {createdDelivery ? "独立 MCP 连接已签发" : "点击左侧图标可自定义 PNG"}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[10px] text-muted-foreground">
                        {createdDelivery ? (
                          <><Check className="size-3 text-[var(--ok)]" />连接就绪</>
                        ) : (
                          <><ShieldCheck className="size-3" />新建连接</>
                        )}
                      </span>
                    </div>

                    {createdDelivery ? (
                      /* 3B. In-place Delivery State */
                      <div className="space-y-5 px-6 py-7 sm:px-8 sm:py-8">
                        <div>
                          <h1 className="text-[22px] font-semibold leading-[1.4] tracking-[-0.6px]">
                            <span className="text-[var(--service)]">{service.name}</span> 通用连接已生成
                          </h1>
                          <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">
                            复制下方通用地址与一次性连接密码，粘贴到任意客户端即可自动识别平台并完成授权。
                          </p>
                        </div>

                        <div className="space-y-4">
                          <div data-tour="delivery-credentials" className="space-y-4 rounded-xl">
                            <div className="space-y-1.5">
                              <Label className="text-xs font-medium">通用 MCP 服务地址</Label>
                              <div className="flex gap-2">
                                <Input
                                  readOnly
                                  value={connectionUrl(createdDelivery.binding, origin)}
                                  onFocus={e => e.currentTarget.select()}
                                  className="h-10 rounded-lg bg-muted/45 font-mono text-xs"
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => void copyText("new-url", connectionUrl(createdDelivery.binding, origin))}
                                  className="h-10 shrink-0 gap-1.5 rounded-lg px-3.5 text-xs"
                                >
                                  {copiedKey === "new-url" ? <><Check className="size-3.5 text-[var(--ok)]" />已复制</> : <><Copy className="size-3.5" />复制</>}
                                </Button>
                              </div>
                            </div>

                            <div className="space-y-1.5 rounded-xl border border-border bg-muted/35 p-4">
                              <div className="flex items-center justify-between">
                                <Label className="flex items-center gap-1.5 text-xs font-semibold">
                                  <KeyRound className="size-3.5 text-[var(--service)]" />
                                  一次性连接密码
                                </Label>
                                <span className="text-[11px] text-muted-foreground">关闭后无法再次查看原值</span>
                              </div>
                              <div className="mt-2 flex gap-2">
                                <div className="relative flex-1">
                                  <Input
                                    readOnly
                                    type={secretVisible ? "text" : "password"}
                                    value={createdDelivery.password}
                                    onFocus={e => e.currentTarget.select()}
                                    className="h-10 rounded-lg bg-card pr-10 font-mono text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setSecretVisible(!secretVisible)}
                                    aria-label={secretVisible ? "隐藏密码" : "显示密码"}
                                    className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                                  >
                                    {secretVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                  </button>
                                </div>
                                <Button
                                  type="button"
                                  onClick={() => void copyText("new-pass", createdDelivery.password)}
                                  className="auth-action h-10 shrink-0 gap-1.5 rounded-lg px-4 text-xs"
                                >
                                  {copiedKey === "new-pass" ? <><Check className="size-3.5" />已复制</> : <><Copy className="size-3.5" />复制密码</>}
                                </Button>
                              </div>
                            </div>
                          </div>

                          <PlatformSetupBlock
                            binding={createdDelivery.binding}
                            origin={origin}
                            copiedKey={copiedKey}
                            copyId="new-cfg"
                            onCopy={copyText}
                          />
                        </div>

                        <div className="flex gap-3 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => openConnectionCard(createdDelivery.binding)}
                            className="auth-action h-11 flex-1 rounded-lg text-[13px]"
                          >
                            管理此连接
                          </Button>
                          <Button
                            type="button"
                            onClick={goHome}
                            className="auth-action auth-action-primary h-11 flex-[1.6] gap-2 rounded-lg text-[13px] font-medium"
                          >
                            完成并返回<ArrowRight className="size-4" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      /* 3A. In-place Connect Configuration Form */
                      <form ref={connectFormRef} onSubmit={submitConnect} className="space-y-5 px-6 py-7 sm:px-8 sm:py-8">
                        <div>
                          <h1 className="text-[22px] font-semibold leading-[1.4] tracking-[-0.6px]">
                            创建 <span className="text-[var(--service)]">{service.name}</span> 通用连接
                          </h1>
                          <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">
                            签发一条全平台通用的 MCP 链接，接入时自动识别客户端身份；可同时勾选多个{service.name}账号在对话中切换。
                          </p>
                        </div>

                        {/* Unified Multi-Account Pairing Section */}
                        <div className="space-y-2.5">
                          {service.id === "agent-reach" ? (
                            <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/35 px-3.5 py-2.5 text-xs">
                              <span className="text-muted-foreground">运行环境</span>
                              <span className="font-medium text-[var(--ok)]">当前用户独立检索沙箱（自动就绪）</span>
                            </div>
                          ) : service.id === "transcriptor" && serviceAccounts.length === 0 && !inlineNewAccount ? (
                            <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/35 px-3.5 py-2.5 text-xs">
                              <span className="text-muted-foreground">默认使用免登录公开视频解析</span>
                              <button
                                type="button"
                                onClick={() => setInlineNewAccount(true)}
                                className="font-medium text-[var(--service)] hover:underline"
                              >
                                + 添加平台 Cookie 账号
                              </button>
                            </div>
                          ) : inlineNewAccount ? (
                            <div className="space-y-3.5 rounded-xl border border-border/90 bg-muted/30 p-4">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold">
                                  {serviceAccounts.length === 0 ? `配置${service.name}账号` : `新增另一个${service.name}账号`}
                                </span>
                                {(serviceAccounts.length > 0 || service.id === "transcriptor") && (
                                  <button
                                    type="button"
                                    onClick={() => setInlineNewAccount(false)}
                                    className="text-xs text-muted-foreground hover:text-foreground"
                                  >
                                    {serviceAccounts.length > 0 ? "返回已存账号列表" : "暂不配置 Cookie"}
                                  </button>
                                )}
                              </div>
                              <AccountCredentialFields
                                serviceId={service.id}
                                provider={mailProvider}
                                onProviderChange={setMailProvider}
                                defaultLabel={
                                  serviceAccounts.length > 0
                                    ? `${service.name} ${serviceAccounts.length + 1}`
                                    : service.name
                                }
                              />
                              {serviceAccounts.length > 0 && (
                                <div className="flex justify-end pt-0.5">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!!busy}
                                    onClick={saveInlineAccountAndSelect}
                                    className="h-8 gap-1.5 rounded-lg bg-card text-xs"
                                  >
                                    {busy === "add-inline-acc" ? (
                                      <><Loader2 className="loading-spinner size-3" />保存中…</>
                                    ) : (
                                      <><Plus className="size-3.5" />保存并加入勾选列表</>
                                    )}
                                  </Button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <Label className="text-xs font-medium">
                                  选择允许访问的{service.name}账号（可勾选多个）
                                </Label>
                                <button
                                  type="button"
                                  onClick={() => setInlineNewAccount(true)}
                                  className="inline-flex items-center gap-1 text-xs text-[var(--service)] hover:underline"
                                >
                                  <Plus className="size-3" />添加新账号
                                </button>
                              </div>
                              <div className="max-h-44 space-y-1.5 overflow-auto pr-0.5">
                                {serviceAccounts.map(acc => {
                                  const selected = chosenAccounts.includes(acc.id);
                                  return (
                                    <label
                                      key={acc.id}
                                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                                        selected
                                          ? "border-ring bg-[var(--service-tint)]/45"
                                          : "border-border bg-card hover:bg-muted/40"
                                      }`}
                                    >
                                      <div className="flex min-w-0 items-center gap-2.5">
                                        <input
                                          type="checkbox"
                                          name="paired_account"
                                          checked={selected}
                                          onChange={() => {
                                            const next = selected
                                              ? chosenAccounts.filter(id => id !== acc.id)
                                              : [...chosenAccounts, acc.id];
                                            setChosenAccounts(next);
                                          }}
                                          className="size-4 accent-primary"
                                        />
                                        <div className="min-w-0">
                                          <p className="truncate text-xs font-semibold">{acc.label}</p>
                                          <p className="truncate text-[11px] text-muted-foreground">{acc.identity}</p>
                                        </div>
                                      </div>
                                      {selected && <Check className="size-4 shrink-0 text-[var(--service)]" />}
                                    </label>
                                  );
                                })}
                              </div>
                              {chosenAccounts.length > 1 && (
                                <p className="text-[11px] leading-5 text-muted-foreground">
                                  已勾选 {chosenAccounts.length} 个账号（默认使用首个，对话中可直接指定账号名切换）。
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* MCP Display Name */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <Label htmlFor="conn-label" className="text-xs font-medium">MCP 名称</Label>
                            <span className="text-[11px] text-muted-foreground">默认原名称，可自由修改</span>
                          </div>
                          <Input
                            id="conn-label"
                            name="connection_label"
                            value={connectLabel}
                            onChange={e => setConnectLabel(e.target.value)}
                            placeholder={service.name}
                            required
                            maxLength={60}
                            className="h-10 rounded-lg bg-card text-[13px]"
                          />
                        </div>

                        {error && (
                          <p role="alert" className="flex items-start gap-1.5 text-xs leading-5 text-destructive">
                            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                            {error}
                          </p>
                        )}

                        <div className="flex gap-3 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            disabled={!!busy}
                            onClick={goHome}
                            className="auth-action h-11 flex-1 rounded-lg text-[13px]"
                          >
                            取消
                          </Button>
                          <Button
                            type="submit"
                            disabled={
                              !!busy ||
                              iconReading ||
                              (!inlineNewAccount &&
                                !["agent-reach", "transcriptor"].includes(service.id) &&
                                chosenAccounts.length === 0)
                            }
                            className="auth-action auth-action-primary h-11 flex-[2] gap-2 rounded-lg text-[13px] font-medium"
                          >
                            {busy === "connect" ? (
                              <><Loader2 className="loading-spinner size-4" />正在签发连接…</>
                            ) : (
                              <>生成通用链接<ArrowRight className="size-4" /></>
                            )}
                          </Button>
                        </div>
                      </form>
                    )}

                    <div className="flex items-center justify-center gap-1.5 border-t bg-muted/35 px-4 py-3 text-[10px] text-muted-foreground">
                      <LockKeyhole className="size-3" />连接密码与平台账号相互独立，各用户空间完全隔离
                    </div>
                  </div>
                </div>
              </div>
            );
          })()
        ) : stage.kind === "connection" && currentBinding ? (
          /* 4. Existing Connection Management Dual-Layer Card */
          (() => {
            const service = getService(currentBinding.service);
            const url = connectionUrl(currentBinding, origin);
            const brandingDirty =
              editName.trim() !== currentBinding.label || editIcon !== (currentBinding.icon || null);
            const accountSummary = currentBinding.legacy
              ? currentBinding.auth === "bearer"
                ? "沿用客户端保存的墨墨 API Token"
                : "原服务独立托管账号与 OAuth 授权"
              : currentBinding.accounts
                  .map(id => {
                    const acc = data.accounts.find(a => a.id === id);
                    return acc ? `${acc.label} (${acc.identity})` : "账号已删除";
                  })
                  .join("、");

            return (
              <div className="mx-auto w-full max-w-[540px] py-3">
                <div
                  className={`mb-4 px-1 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    detailsOpen && connSubMode === "view" ? "-translate-x-2 -translate-y-4 sm:-translate-x-6 sm:-translate-y-6" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={goHome}
                    disabled={!!busy}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <ArrowLeft className="size-3.5" />返回概览
                  </button>
                </div>

                <div className="focus-stack card-enter" data-details-open={detailsOpen && connSubMode === "view"}>
                  {/* Upper Primary Card */}
                  <div className="focus-card overflow-hidden">
                    <div className="flex items-center justify-between gap-3 border-b bg-muted/45 px-6 py-4 sm:px-8">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <ConnectionIconEditor
                          key={currentBinding.id}
                          service={service}
                          value={editIcon}
                          onChange={setEditIcon}
                          onBusyChange={setIconReading}
                          disabled={!!busy}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold leading-6">{currentBinding.label}</p>
                          <p className="truncate text-xs leading-5 text-muted-foreground">
                            {currentBinding.label !== service.name
                              ? `原服务：${service.name} · 点击左侧图标可更换 PNG`
                              : "点击左侧图标可自定义 PNG"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-medium ${
                          !currentBinding.legacy && (currentBinding.clients?.length || 0) > 0
                            ? "border-border bg-card text-foreground"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        {formatBindingClients(currentBinding)}
                      </span>
                    </div>

                    <div className="px-6 py-7 sm:px-8 sm:py-8">
                      {connSubMode === "secret" && inlineSecret ? (
                        <div className="space-y-5">
                          <div>
                            <h1 className="text-[20px] font-semibold tracking-[-0.4px]">{inlineSecret.title}</h1>
                            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{inlineSecret.subtitle}</p>
                          </div>

                          <div className="space-y-2 rounded-xl border border-border bg-muted/35 p-4">
                            <div className="flex gap-2">
                              <div className="relative flex-1">
                                <Input
                                  readOnly
                                  type={secretVisible ? "text" : "password"}
                                  value={inlineSecret.value}
                                  onFocus={e => e.currentTarget.select()}
                                  className="h-10 rounded-lg bg-card pr-10 font-mono text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => setSecretVisible(!secretVisible)}
                                  aria-label={secretVisible ? "隐藏凭据" : "显示凭据"}
                                  className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                                >
                                  {secretVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                </button>
                              </div>
                              <Button
                                type="button"
                                onClick={() => void copyText("inline-sec", inlineSecret.value)}
                                className="auth-action h-10 shrink-0 gap-1.5 rounded-lg px-4 text-xs"
                              >
                                {copiedKey === "inline-sec" ? <><Check className="size-3.5" />已复制</> : <><Copy className="size-3.5" />复制</>}
                              </Button>
                            </div>
                            <p className="text-[11px] text-muted-foreground">只展示这一次，离开后无法找回明文。</p>
                          </div>

                          {inlineSecret.isToken && (
                            <PlatformSetupBlock
                              binding={currentBinding}
                              origin={origin}
                              copiedKey={copiedKey}
                              copyId="token-cfg"
                              onCopy={copyText}
                              bearerToken={inlineSecret.value}
                            />
                          )}

                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setConnSubMode("view");
                              setInlineSecret(null);
                            }}
                            className="h-10 w-full rounded-lg text-xs"
                          >
                            已妥善保存，返回连接卡片
                          </Button>
                        </div>
                      ) : connSubMode === "confirm-reset" || connSubMode === "confirm-revoke" ? (
                        <div className="space-y-5 py-2">
                          <div>
                            <h1 className="text-[20px] font-semibold tracking-[-0.4px]">
                              {connSubMode === "confirm-reset" ? "重置这条连接的密码？" : "撤销这条 MCP 连接？"}
                            </h1>
                            <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
                              {connSubMode === "confirm-reset"
                                ? "重置后，旧连接密码、已有 OAuth 令牌与 90 天访问令牌将立即全部失效，客户端需使用新密码重新授权。"
                                : "撤销后，该客户端将立即失去访问权限，且无法恢复此地址；其他连接与平台账号不受影响。"}
                            </p>
                          </div>

                          {error && (
                            <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
                              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />{error}
                            </p>
                          )}

                          <div className="flex gap-3 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={!!busy}
                              onClick={() => {
                                setError("");
                                setConnSubMode("view");
                              }}
                              className="h-10 flex-1 rounded-lg text-xs"
                            >
                              返回
                            </Button>
                            {connSubMode === "confirm-reset" ? (
                              <Button
                                type="button"
                                disabled={!!busy}
                                onClick={() =>
                                  void run("reset-pass", async () => {
                                    const res = await api(`/bindings/${currentBinding.id}/password`, "POST", {});
                                    await refresh();
                                    setSecretVisible(false);
                                    setInlineSecret({
                                      title: "新的连接密码已生成",
                                      subtitle: "旧授权已失效，请在客户端重新发起 OAuth 并填入下方新密码。",
                                      value: res.password,
                                    });
                                    setConnSubMode("secret");
                                  })
                                }
                                className="auth-action h-10 flex-[1.4] rounded-lg text-xs"
                              >
                                {busy === "reset-pass" ? "正在重置…" : "确认重置密码"}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="destructive"
                                disabled={!!busy}
                                onClick={() =>
                                  void run("revoke-conn", async () => {
                                    await api(`/bindings/${currentBinding.id}`, "DELETE", {});
                                    await refresh();
                                    notify("连接已撤销");
                                    goHome();
                                  })
                                }
                                className="h-10 flex-[1.4] rounded-lg text-xs"
                              >
                                {busy === "revoke-conn" ? "正在撤销…" : "确认撤销连接"}
                              </Button>
                            )}
                          </div>
                        </div>
                      ) : (
                        /* Primary High-Frequency View */
                        <div className="space-y-4">
                          <form
                            onSubmit={e => {
                              e.preventDefault();
                              if (brandingDirty && editName.trim()) saveConnectionBranding(currentBinding);
                            }}
                            className="space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Label htmlFor="edit-mcp-name" className="text-xs font-medium">MCP 名称</Label>
                              {currentBinding.label !== service.name && !brandingDirty ? (
                                <button
                                  type="button"
                                  disabled={!!busy}
                                  onClick={() => saveConnectionBranding(currentBinding, service.name)}
                                  className="text-[11px] text-[var(--service)] hover:underline"
                                >
                                  恢复原名称（{service.name}）
                                </button>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">同步作用于客户端、授权页与列表</span>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <Input
                                id="edit-mcp-name"
                                value={editName}
                                onChange={e => setEditName(e.target.value)}
                                required
                                maxLength={60}
                                disabled={!!busy}
                                placeholder={service.name}
                                className="h-10 rounded-lg bg-card text-[13px]"
                              />
                              {brandingDirty && (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    disabled={!!busy}
                                    onClick={() => {
                                      setEditName(currentBinding.label);
                                      setEditIcon(currentBinding.icon || null);
                                    }}
                                    className="h-10 shrink-0 rounded-lg px-3 text-xs"
                                  >
                                    取消
                                  </Button>
                                  <Button
                                    type="submit"
                                    disabled={!!busy || iconReading || !editName.trim()}
                                    className="auth-action h-10 shrink-0 rounded-lg px-4 text-xs"
                                  >
                                    {busy === "save-branding" ? "保存中…" : "保存"}
                                  </Button>
                                </>
                              )}
                            </div>
                          </form>

                          <div className="space-y-1.5">
                            <Label className="text-xs font-medium">
                              {currentBinding.legacy ? "MCP 服务地址" : "通用 MCP 服务地址"}
                            </Label>
                            <div className="flex gap-2">
                              <Input
                                readOnly
                                value={url}
                                onFocus={e => e.currentTarget.select()}
                                className="h-10 rounded-lg bg-muted/45 font-mono text-xs"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => void copyText("conn-url", url)}
                                className="h-10 shrink-0 gap-1.5 rounded-lg px-3.5 text-xs"
                              >
                                {copiedKey === "conn-url" ? <><Check className="size-3.5 text-[var(--ok)]" />已复制</> : <><Copy className="size-3.5" />复制</>}
                              </Button>
                            </div>
                          </div>

                          <PlatformSetupBlock
                            binding={currentBinding}
                            origin={origin}
                            copiedKey={copiedKey}
                            copyId="conn-cfg"
                            onCopy={copyText}
                          />

                          <div className="rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5 text-xs leading-5">
                            <span className="text-muted-foreground">配对账号：</span>
                            <span className="font-medium">{accountSummary}</span>
                            {!currentBinding.legacy && currentBinding.accounts.length > 1 && (
                              <span className="ml-1.5 text-muted-foreground">（对话中可按名称切换）</span>
                            )}
                          </div>

                          {error && (
                            <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
                              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />{error}
                            </p>
                          )}

                          <button
                            type="button"
                            aria-expanded={detailsOpen}
                            aria-controls="connection-detail-layer"
                            onClick={() => setDetailsOpen(!detailsOpen)}
                            className={`mt-2 flex w-full items-center justify-between rounded-lg border border-border/80 px-3.5 py-2.5 text-[11.5px] transition-colors ${
                              detailsOpen
                                ? "bg-muted/70 text-foreground font-medium"
                                : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Globe2 className="size-3.5" />连接详情与凭据操作
                            </span>
                            <ChevronDown className={`size-3.5 transition-transform duration-300 ${detailsOpen ? "rotate-180" : ""}`} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-center gap-1.5 border-t bg-muted/35 px-4 py-3 text-[10px] text-muted-foreground">
                      <LockKeyhole className="size-3" />修改名称与图标不会影响已有 OAuth 令牌
                    </div>
                  </div>

                  {/* Lower Offset Sliding Card Layer */}
                  <div id="connection-detail-layer" className="details-layer" aria-label="连接详情与凭据操作">
                    <div className="details-layer-content">
                      <dl className="grid grid-cols-3 gap-3 text-xs">
                        <div className="min-w-0">
                          <dt className="mb-1 text-[11px] text-muted-foreground">已识别端</dt>
                          <dd
                            className="truncate font-semibold"
                            title={
                              currentBinding.legacy
                                ? currentBinding.client
                                : currentBinding.clients?.length
                                  ? currentBinding.clients.join("、")
                                  : "尚未接入（首次连接时自动识别）"
                            }
                          >
                            {currentBinding.legacy
                              ? currentBinding.client
                              : currentBinding.clients?.length
                                ? currentBinding.clients.join("、")
                                : "尚未接入"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="mb-1 text-[11px] text-muted-foreground">授权范围</dt>
                          <dd className="truncate font-mono font-semibold">{service.scope || "—"}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="mb-1 text-[11px] text-muted-foreground">最近活跃</dt>
                          <dd className="truncate font-semibold tabular-nums">
                            {currentBinding.legacy ? "原服务维护" : formatTime(currentBinding.last_used)}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-2.5 text-xs">
                        {currentBinding.legacy ? (
                          <span className="text-[11px] text-muted-foreground">旧版连接凭据由原独立网关维护</span>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!!busy}
                                onClick={() => {
                                  setDetailsOpen(false);
                                  setError("");
                                  setConnSubMode("confirm-reset");
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2.5 py-1 text-[11.5px] font-medium hover:bg-muted"
                              >
                                <KeyRound className="size-3" />重置密码
                              </button>
                              <button
                                type="button"
                                disabled={!!busy}
                                onClick={() =>
                                  void run("gen-token", async () => {
                                    const res = await api(`/bindings/${currentBinding.id}/token`, "POST", {});
                                    await refresh();
                                    setDetailsOpen(false);
                                    setSecretVisible(false);
                                    setInlineSecret({
                                      title: "90 天访问令牌已生成",
                                      subtitle: "适用于不支持 OAuth 跳转的脚本或命令行环境（Authorization: Bearer）。",
                                      value: res.token,
                                      isToken: true,
                                    });
                                    setConnSubMode("secret");
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2.5 py-1 text-[11.5px] font-medium hover:bg-muted"
                              >
                                {busy === "gen-token" ? <Loader2 className="loading-spinner size-3" /> : <ShieldCheck className="size-3" />}
                                90 天令牌
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={!!busy}
                              onClick={() => {
                                setDetailsOpen(false);
                                setError("");
                                setConnSubMode("confirm-revoke");
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-medium text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="size-3" />撤销连接
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()
        ) : stage.kind === "accounts" ? (
          /* 5. Saved Platform Accounts Library */
          <div className="card-enter mx-auto w-full max-w-[680px] space-y-4 py-4">
            <div className="flex items-center justify-between px-1">
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={goHome}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />返回概览
                </button>
                <h1 className="pt-1 text-[18px] font-semibold tracking-[-0.3px]">我名下的平台账号</h1>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => openAccountForm("mailbridge")}
                className="auth-action gap-1.5 rounded-lg text-xs"
              >
                <Plus className="size-3.5" />添加账号
              </Button>
            </div>

            {error && (
              <p role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-card px-4 py-2.5 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />{error}
              </p>
            )}

            {data.accounts.length === 0 ? (
              <div className="focus-stack pt-2">
                <div className="focus-card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                  <UsersRound className="size-7 text-muted-foreground" strokeWidth={1.6} />
                  <div>
                    <p className="text-sm font-semibold">尚未保存平台账号</p>
                    <p className="mt-1 text-xs text-muted-foreground">你可以为同一服务添加多个账号（如多个学习通或邮箱），按需配对连接。</p>
                  </div>
                  <Button type="button" size="sm" onClick={() => openAccountForm("mailbridge")} className="mt-2 gap-1.5 rounded-lg text-xs">
                    <Plus className="size-3.5" />添加第一个账号
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {data.accounts.map(acc => {
                  const svc = getService(acc.service);
                  const confirmingDelete = confirmDeleteAccountId === acc.id;

                  return (
                    <div key={acc.id} className="stage-card px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <ServiceIcon service={svc} small />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold">{acc.label}</span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-medium ${
                                  acc.verified
                                    ? "bg-[var(--ok)]/12 text-[var(--ok)]"
                                    : "bg-muted text-muted-foreground"
                                }`}
                              >
                                {acc.verified ? "已验证" : "未检查"}
                              </span>
                            </div>
                            <p className="truncate text-xs text-muted-foreground">
                              {svc.name} · {acc.identity}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {confirmingDelete ? (
                            <>
                              <span className="mr-1 text-xs text-destructive">连同关联连接一并撤销？</span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!!busy}
                                onClick={() => setConfirmDeleteAccountId(null)}
                                className="h-8 rounded-lg px-2.5 text-xs"
                              >
                                取消
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={!!busy}
                                onClick={() =>
                                  void run("del-" + acc.id, async () => {
                                    await api("/accounts/" + acc.id, "DELETE", {});
                                    setConfirmDeleteAccountId(null);
                                    await refresh();
                                    notify("账号已删除");
                                  })
                                }
                                className="h-8 rounded-lg px-2.5 text-xs"
                              >
                                {busy === "del-" + acc.id ? "删除中…" : "确认删除"}
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!!busy}
                                onClick={() =>
                                  void run("verify-" + acc.id, async () => {
                                    const r = await api(`/accounts/${acc.id}/verify`, "POST", {});
                                    await refresh();
                                    notify(r.kind === "account" ? "账号凭据验证通过" : "服务接口可用");
                                  })
                                }
                                className="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
                              >
                                {busy === "verify-" + acc.id && <Loader2 className="loading-spinner size-3" />}
                                {busy === "verify-" + acc.id ? "检查中…" : "检查"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => startConnect(svc, acc)}
                                className="h-8 gap-1 rounded-lg px-3 text-xs"
                              >
                                建连接<ArrowRight className="size-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`编辑 ${acc.label}`}
                                onClick={() => openAccountForm(acc.service, acc)}
                                className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`删除 ${acc.label}`}
                                onClick={() => setConfirmDeleteAccountId(acc.id)}
                                className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : stage.kind === "account-form" ? (
          /* 6. Add / Edit Standalone Account Focus Card */
          (() => {
            const currentSvc = getService(stage.serviceId);
            const editing = stage.editing;

            return (
              <div className="mx-auto w-full max-w-[520px] py-3">
                <div className="mb-3.5 px-1">
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => {
                      setError("");
                      setStage({ kind: "accounts" });
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <ArrowLeft className="size-3.5" />返回账号库
                  </button>
                </div>

                <div className="focus-stack card-enter">
                  <div
                    data-tour={!createdDelivery ? "connect-form-card" : undefined}
                    className="focus-card overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3 border-b bg-muted/45 px-6 py-4 sm:px-8">
                      <div className="flex items-center gap-3">
                        <ServiceIcon service={currentSvc} />
                        <div>
                          <p className="text-[15px] font-semibold leading-6">
                            {editing ? `更新 · ${editing.label}` : "添加平台账号"}
                          </p>
                          <p className="text-xs leading-5 text-muted-foreground">{currentSvc.name}</p>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={submitStandaloneAccount} className="space-y-5 px-6 py-7 sm:px-8 sm:py-8">
                      {!editing && (
                        <div className="space-y-2">
                          <Label className="text-xs font-medium">选择服务</Label>
                          <div className="flex flex-wrap gap-1.5">
                            {services.map(s => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setStage({ kind: "account-form", serviceId: s.id })}
                                className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                                  s.id === stage.serviceId
                                    ? "border-primary bg-primary text-primary-foreground font-medium"
                                    : "border-border bg-muted/45 text-muted-foreground hover:bg-muted hover:text-foreground"
                                }`}
                              >
                                {s.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <AccountCredentialFields
                        key={stage.serviceId + (editing?.id || "new")}
                        serviceId={stage.serviceId}
                        provider={mailProvider}
                        onProviderChange={setMailProvider}
                        editing={editing}
                      />

                      {error && (
                        <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
                          <AlertCircle className="mt-0.5 size-3.5 shrink-0" />{error}
                        </p>
                      )}

                      <div className="flex gap-3 pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!!busy}
                          onClick={() => {
                            setError("");
                            setStage({ kind: "accounts" });
                          }}
                          className="h-10 flex-1 rounded-lg text-xs"
                        >
                          取消
                        </Button>
                        <Button
                          type="submit"
                          disabled={!!busy}
                          className="auth-action auth-action-primary h-10 flex-[1.6] rounded-lg text-xs font-medium"
                        >
                          {busy === "account-save" ? "正在保存…" : editing ? "更新凭据" : "保存账号"}
                        </Button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            );
          })()
        ) : stage.kind === "users" && user.admin ? (
          /* 7. Admin Isolated Member Provisioning Focus Card */
          <div className="mx-auto w-full max-w-[560px] py-3">
            <div className="mb-3.5 px-1">
              <button
                type="button"
                onClick={goHome}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />返回概览
              </button>
            </div>

            <div className="focus-stack card-enter">
              <div className="focus-card overflow-hidden">
                <div className="flex items-center justify-between border-b bg-muted/45 px-6 py-4 sm:px-8">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl border border-border/80 bg-card">
                      <UserPlus className="size-4" strokeWidth={1.7} />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold leading-6">独立成员管理</p>
                      <p className="text-xs text-muted-foreground">开通新管理中心账号，各成员的平台凭据与连接彼此隔离</p>
                    </div>
                  </div>
                  <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {tenantUsers.length}
                  </span>
                </div>

                <div className="space-y-5 px-6 py-6 sm:px-8 sm:py-7">
                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      const uname = newMemberUsername.trim();
                      if (!uname) return;
                      void run("create-member", async () => {
                        const res = await api("/users", "POST", { username: uname });
                        setNewMemberUsername("");
                        setProvisionedMember({ username: res.user.username, password: res.password });
                        await loadTenantUsers();
                      });
                    }}
                    className="flex gap-2"
                  >
                    <Input
                      value={newMemberUsername}
                      onChange={e => setNewMemberUsername(e.target.value)}
                      required
                      minLength={3}
                      maxLength={32}
                      pattern="^[a-zA-Z0-9_\-]+$"
                      placeholder="输入新成员用户名（3–32 位字母/数字）"
                      className="h-10 rounded-lg bg-card text-xs"
                    />
                    <Button
                      type="submit"
                      disabled={!!busy}
                      className="auth-action h-10 shrink-0 gap-1.5 rounded-lg px-4 text-xs"
                    >
                      {busy === "create-member" ? (
                        <><Loader2 className="loading-spinner size-3.5" />开通中…</>
                      ) : (
                        <><Plus className="size-3.5" />开通账号</>
                      )}
                    </Button>
                  </form>

                  {provisionedMember && (
                    <div className="space-y-2 rounded-xl border border-border bg-[var(--service-tint)]/45 p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          {provisionedMember.isReset ? "已重置成员登录密码" : "新成员账号已开通"}：{provisionedMember.username}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void copyText(
                              "member-cred",
                              `登录地址：${origin}/center/\n用户名：${provisionedMember.username}\n初始密码：${provisionedMember.password}`,
                            )
                          }
                          className="h-7 gap-1 rounded-md px-2.5 text-[11px]"
                        >
                          {copiedKey === "member-cred" ? <><Check className="size-3" />已复制</> : <><Copy className="size-3" />复制登录信息</>}
                        </Button>
                      </div>
                      <p className="font-mono text-xs select-all">{provisionedMember.password}</p>
                      <p className="text-[11px] text-muted-foreground">
                        仅展示这一次；成员登录后自行添加其学习通、邮箱或墨墨账号，与其他用户完全隔离。
                      </p>
                    </div>
                  )}

                  {error && (
                    <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />{error}
                    </p>
                  )}

                  <div className="max-h-[320px] divide-y divide-border/75 overflow-auto">
                    {tenantUsers.map(u => {
                      const confirming = confirmDeleteUserId === u.id;
                      return (
                        <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{u.username}</span>
                              <span className="rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                                {u.admin ? "管理员" : "独立成员"}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {u.account_count} 个平台账号 · {u.binding_count} 条活跃连接
                            </p>
                          </div>

                          {!u.admin && (
                            <div className="flex items-center gap-1.5">
                              {confirming ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!!busy}
                                    onClick={() => setConfirmDeleteUserId(null)}
                                    className="h-7 rounded-md px-2.5 text-[11px]"
                                  >
                                    取消
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    disabled={!!busy}
                                    onClick={() =>
                                      void run("del-user-" + u.id, async () => {
                                        await api("/users/" + u.id, "DELETE", {});
                                        setConfirmDeleteUserId(null);
                                        await loadTenantUsers();
                                        notify(`成员 ${u.username} 及其隔离数据已清理`);
                                      })
                                    }
                                    className="h-7 rounded-md px-2.5 text-[11px]"
                                  >
                                    确认移除
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={!!busy}
                                    onClick={() =>
                                      void run("rst-user-" + u.id, async () => {
                                        const res = await api(`/users/${u.id}/password`, "POST", {});
                                        setProvisionedMember({
                                          username: u.username,
                                          password: res.password,
                                          isReset: true,
                                        });
                                      })
                                    }
                                    className="rounded-md border border-border bg-muted/45 px-2.5 py-1 text-[11px] hover:bg-muted"
                                  >
                                    重置密码
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!!busy}
                                    onClick={() => setConfirmDeleteUserId(u.id)}
                                    className="rounded-md px-2 py-1 text-[11px] text-destructive hover:bg-destructive/10"
                                  >
                                    移除
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : stage.kind === "history" ? (
          /* 8. Compact Activity Stream Card */
          <div className="mx-auto w-full max-w-[560px] py-3">
            <div className="mb-3.5 px-1">
              <button
                type="button"
                onClick={goHome}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />返回概览
              </button>
            </div>

            <div className="focus-stack card-enter">
              <div className="focus-card overflow-hidden">
                <div className="flex items-center justify-between border-b bg-muted/45 px-6 py-4 sm:px-8">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl border border-border/80 bg-card">
                      <History className="size-4" strokeWidth={1.7} />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold leading-6">最近活动记录</p>
                      <p className="text-xs text-muted-foreground">授权、账号变更与连接操作日志</p>
                    </div>
                  </div>
                  <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {data.events.length}
                  </span>
                </div>

                <div className="max-h-[460px] divide-y divide-border/75 overflow-auto px-6 py-2 sm:px-8">
                  {data.events.length === 0 ? (
                    <p className="py-12 text-center text-xs text-muted-foreground">暂无操作记录</p>
                  ) : (
                    data.events.map(ev => (
                      <div key={ev.id} className="flex items-center justify-between gap-4 py-3.5 text-xs">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[var(--ok)]">
                            <Check className="size-3" />
                          </span>
                          <span className="font-medium">{ev.action}</span>
                          <span className="truncate text-muted-foreground">{ev.target}</span>
                        </div>
                        <time className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                          {formatTime(ev.created)}
                        </time>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* 9. Change Login Password Focus Card */
          <div className="mx-auto w-full max-w-[460px] py-3">
            <div className="mb-3.5 px-1">
              <button
                type="button"
                disabled={!!busy}
                onClick={goHome}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />返回概览
              </button>
            </div>

            <div className="focus-stack card-enter">
              <div className="focus-card overflow-hidden">
                <div className="flex items-center gap-3 border-b bg-muted/45 px-6 py-4 sm:px-8">
                  <span className="flex size-10 items-center justify-center rounded-xl border border-border/80 bg-card">
                    <KeyRound className="size-4" strokeWidth={1.7} />
                  </span>
                  <div>
                    <p className="text-[15px] font-semibold leading-6">修改管理中心密码</p>
                    <p className="text-xs text-muted-foreground">更新后其他浏览器的登录会话将自动退出</p>
                  </div>
                </div>

                <form
                  onSubmit={e => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void run("change-pw", async () => {
                      if (f.get("password") !== f.get("confirm")) throw Error("两次输入的新密码不一致");
                      await api("/password", "POST", { current: f.get("current"), password: f.get("password") });
                      notify("登录密码已更新");
                      goHome();
                    });
                  }}
                  className="space-y-4 px-6 py-7 sm:px-8 sm:py-8"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="pw-cur" className="text-xs font-medium">当前密码</Label>
                    <Input id="pw-cur" name="current" type="password" autoComplete="current-password" required className="h-10 rounded-lg bg-card text-[13px]" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pw-new" className="text-xs font-medium">新密码（至少 12 位）</Label>
                    <Input id="pw-new" name="password" type="password" autoComplete="new-password" required minLength={12} className="h-10 rounded-lg bg-card text-[13px]" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pw-cfm" className="text-xs font-medium">确认新密码</Label>
                    <Input id="pw-cfm" name="confirm" type="password" autoComplete="new-password" required minLength={12} className="h-10 rounded-lg bg-card text-[13px]" />
                  </div>

                  {error && (
                    <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />{error}
                    </p>
                  )}

                  <div className="flex gap-3 pt-1">
                    <Button type="button" variant="outline" disabled={!!busy} onClick={goHome} className="h-10 flex-1 rounded-lg text-xs">
                      取消
                    </Button>
                    <Button type="submit" disabled={!!busy} className="auth-action auth-action-primary h-10 flex-[1.5] rounded-lg text-xs font-medium">
                      {busy === "change-pw" ? "更新中…" : "保存新密码"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </main>

      {user && (
        <OnboardingTour
          open={tourOpen}
          step={tourStep}
          mode={tourMode}
          onModeChange={setTourMode}
          onStepChange={setTourStep}
          onClose={closeOnboarding}
          stageKind={stage.kind}
          stageServiceId={stage.kind === "connect" ? stage.serviceId : undefined}
          hasRealDelivery={Boolean(createdDelivery && createdDelivery.binding.service === "xuexitong")}
          realBinding={
            createdDelivery?.binding.service === "xuexitong"
              ? createdDelivery.binding
              : activeBindings.find(b => b.service === "xuexitong" && !b.legacy) || null
          }
          xuexitongAccountCount={data.accounts.filter(a => a.service === "xuexitong").length}
          origin={origin}
          copiedUrl={tourCopiedUrl}
          copiedPassword={tourCopiedPass}
          copiedKey={copiedKey}
          onCopy={copyText}
          onNavigateHome={navigateHomeKeepingTour}
          onNavigateXuexitongConnect={openXuexitongConnectForm}
        />
      )}

      {/* Subtle Floating Toast */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs shadow-lg transition-all duration-200 ${
          toast ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        } ${toast?.error ? "text-destructive" : "text-foreground"}`}
      >
        {toast && (
          <>
            {toast.error ? (
              <AlertCircle className="size-4 shrink-0 text-destructive" />
            ) : (
              <span className="flex size-5 items-center justify-center rounded-full bg-[var(--ok)]/12 text-[var(--ok)]">
                <Check className="size-3.5" />
              </span>
            )}
            <span>{toast.text}</span>
          </>
        )}
      </div>
    </div>
  );
}
