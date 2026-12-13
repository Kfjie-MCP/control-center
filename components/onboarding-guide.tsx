"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LockKeyhole,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  connectionUrl,
  platformGuideFor,
  platforms,
  type Account,
  type Binding,
} from "@/lib/management";

export type OnboardingStepId = 1 | 2 | 3 | 4 | 5;

export type OnboardingStepMeta = {
  id: OnboardingStepId;
  short: string;
  sub: string;
  badge: string;
  title: string;
};

export const ONBOARDING_STEPS: OnboardingStepMeta[] = [
  {
    id: 1,
    short: "选学习通",
    sub: "点开服务卡片",
    badge: "第 1 步 · 选择服务",
    title: "点击「学习通」卡片进入配置",
  },
  {
    id: 2,
    short: "填账号建连",
    sub: "加密存凭据",
    badge: "第 2 步 · 绑定账号",
    title: "填写学习通账号并生成通用链接",
  },
  {
    id: 3,
    short: "复制凭据",
    sub: "地址 + 连接密码",
    badge: "第 3 步 · 保存凭据",
    title: "复制通用 MCP 地址与一次性连接密码",
  },
  {
    id: 4,
    short: "客户端授权",
    sub: "粘贴 + OAuth",
    badge: "第 4 步 · 接入 AI 客户端",
    title: "在 AI 客户端添加地址并完成授权",
  },
  {
    id: 5,
    short: "对话开用",
    sub: "直接问作业课表",
    badge: "第 5 步 · 开箱即用",
    title: "在对话里直接调用学习通 MCP",
  },
];

const XUEXITONG_PERMISSIONS = [
  {
    icon: BookOpen,
    title: "读取课程信息",
    description: "查看课程、章节与学习安排",
  },
  {
    icon: FileText,
    title: "查看作业与学习资料",
    description: "获取作业信息和课程资源",
  },
  {
    icon: ArrowDownToLine,
    title: "获取课件与课表",
    description: "下载课程资料及导出课表",
  },
];

const XUEXITONG_PROMPTS = [
  {
    tag: "查作业截止",
    prompt: "帮我查一下学习通最近两周有哪些未交作业和截止时间，按紧急程度排序。",
  },
  {
    tag: "看明日课表",
    prompt: "读取我这学期的学习通课表，整理出明天要上的课、时间和教室。",
  },
  {
    tag: "读课件重点",
    prompt: "列出我的课程资料，找出最近更新的 PPT 课件并帮我总结核心知识点。",
  },
  {
    tag: "查通知 / 多账号",
    prompt: "看看学习通最近有没有新的课程通知或考试安排。",
  },
];

const DEMO_BINDING: Binding = {
  id: "your-connection-id",
  service: "xuexitong",
  label: "学习通",
  client: "通用",
  accounts: [],
  revoked: 0,
  created: 0,
  last_used: null,
};

export function getXuexitongProgress(accounts: Account[], activeBindings: Binding[]) {
  const hasAccount = accounts.some(a => a.service === "xuexitong");
  const xuexitongBindings = activeBindings.filter(b => b.service === "xuexitong");
  const hasBinding = xuexitongBindings.length > 0;
  const hasClientConnected = xuexitongBindings.some(
    b => (b.clients?.length || 0) > 0 || b.last_used !== null,
  );
  const completedSteps: Record<OnboardingStepId, boolean> = {
    1: hasAccount || hasBinding,
    2: hasBinding,
    3: hasBinding,
    4: hasClientConnected,
    5: hasClientConnected,
  };
  const nextStep: OnboardingStepId = !hasBinding ? 1 : !hasClientConnected ? 4 : 5;
  return { hasAccount, hasBinding, hasClientConnected, completedSteps, nextStep };
}

/* -------------------------------------------------------------------------- */
/*  1. Home Quick-Start Banner (shown for newcomers with 0 active bindings)   */
/* -------------------------------------------------------------------------- */

export function OnboardingBanner({
  accounts,
  activeBindings,
  onStartTour,
  onDismiss,
}: {
  accounts: Account[];
  activeBindings: Binding[];
  onStartTour: (step: OnboardingStepId, mode: "spotlight" | "preview") => void;
  onDismiss: () => void;
}) {
  const progress = getXuexitongProgress(accounts, activeBindings);

  return (
    <section
      aria-labelledby="onboarding-banner-heading"
      className="stage-card overflow-hidden border-border/95"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/45 px-5 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-[var(--service-tint)] text-[var(--service)]">
            <Compass className="size-4" strokeWidth={1.8} />
          </span>
          <span className="text-[13px] font-semibold">新人引导 · 以学习通 MCP 为例</span>
          <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[10.5px] text-muted-foreground">
            5 步 · 约 2 分钟
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          暂不需要
          <X className="size-3" />
        </button>
      </div>

      <div className="space-y-4 px-5 py-5 sm:px-6">
        <div>
          <h2
            id="onboarding-banner-heading"
            className="text-[16.5px] font-semibold tracking-[-0.3px]"
          >
            第一次使用？跟着 5 步快速接通你的第一个 MCP
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            每一步都会明确告诉你要做什么：从保存学习通账号、领取连接密码，到在 ChatGPT / Claude / Cursor 中完成授权并开始提问；其他服务流程完全一致。
          </p>
        </div>

        {/* 5-step visual roadmap */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {ONBOARDING_STEPS.map(item => {
            const done = progress.completedSteps[item.id];
            const isNext = item.id === progress.nextStep && !done;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onStartTour(item.id, item.id <= 2 ? "spotlight" : "preview")}
                className={`group flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all ${
                  isNext
                    ? "border-[var(--service)]/45 bg-[var(--service-tint)]/45"
                    : "border-border/80 bg-muted/25 hover:border-ring/40 hover:bg-muted/50"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span
                    className={`flex size-5 items-center justify-center rounded-full text-[10.5px] font-semibold tabular-nums ${
                      done
                        ? "bg-[var(--ok)]/15 text-[var(--ok)]"
                        : isNext
                          ? "bg-[var(--service)] text-white"
                          : "bg-card text-muted-foreground border border-border"
                    }`}
                  >
                    {done ? <Check className="size-3" strokeWidth={2.3} /> : item.id}
                  </span>
                  <ArrowRight className="size-3 -translate-x-0.5 text-muted-foreground/60 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                </div>
                <span className="mt-2 text-xs font-semibold leading-tight">{item.short}</span>
                <span className="mt-0.5 text-[10.5px] leading-4 text-muted-foreground">{item.sub}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => onStartTour(progress.nextStep, "spotlight")}
              className="auth-action auth-action-primary h-9 gap-1.5 rounded-lg px-4 text-xs font-medium"
            >
              <Sparkles className="size-3.5" />
              开始一步步引导
              <ArrowRight className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onStartTour(1, "preview")}
              className="h-9 gap-1.5 rounded-lg bg-card px-3.5 text-xs"
            >
              完整 5 步演示
            </Button>
          </div>
          <span className="text-[11px] text-muted-foreground">
            随时可从顶部「新人引导」重新打开
          </span>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  2. Shared Reusable Sub-Pieces for Stepper & Password Comparison           */
/* -------------------------------------------------------------------------- */

function StepProgressBar({
  step,
  onSelect,
  compact = false,
}: {
  step: OnboardingStepId;
  onSelect: (next: OnboardingStepId) => void;
  compact?: boolean;
}) {
  return (
    <nav aria-label="新人引导步骤" className="w-full">
      <ol className={`grid grid-cols-5 ${compact ? "gap-1" : "gap-1.5"}`}>
        {ONBOARDING_STEPS.map(item => {
          const active = item.id === step;
          const passed = item.id < step;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                aria-label={`第 ${item.id} 步：${item.short}`}
                title={`第 ${item.id} 步 · ${item.short}`}
                onClick={() => onSelect(item.id)}
                className={`flex w-full items-center justify-center gap-1 rounded-lg border transition-colors ${
                  compact ? "px-1 py-1.5 text-[11px]" : "px-2 py-1.5 text-[11px]"
                } ${
                  active
                    ? "border-[var(--service)] bg-[var(--service-tint)] font-semibold text-[var(--service)]"
                    : passed
                      ? "border-border/80 bg-muted/50 text-foreground hover:bg-muted"
                      : "border-border/70 bg-card text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                }`}
              >
                <span
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] tabular-nums ${
                    active
                      ? "bg-[var(--service)] text-white"
                      : passed
                        ? "bg-[var(--ok)]/15 text-[var(--ok)]"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {passed ? <Check className="size-2.5" strokeWidth={2.5} /> : item.id}
                </span>
                {!compact && (
                  <span className="hidden truncate sm:inline">
                    {item.short}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function PasswordDistinctionCard({ compact = false }: { compact?: boolean }) {
  const rows = [
    {
      label: "管理中心密码",
      usage: "只用来登录本网页",
      highlight: false,
    },
    {
      label: "学习通密码",
      usage: "仅第 2 步加密托管，客户端不用填",
      highlight: false,
    },
    {
      label: "一次性连接密码",
      usage: "第 4 步弹出授权页时填的就是它",
      highlight: true,
    },
  ];
  return (
    <div className="rounded-xl border border-border/85 bg-muted/35 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
        <KeyRound className="size-3.5 text-[var(--service)]" />
        三种密码别混用（最常见新手疑问）
      </p>
      <div className={`mt-2 space-y-1.5 ${compact ? "text-[11px]" : "text-[11.5px]"}`}>
        {rows.map(row => (
          <div
            key={row.label}
            className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 ${
              row.highlight
                ? "border border-[var(--service)]/30 bg-[var(--service-tint)]/55 text-foreground font-medium"
                : "bg-card/80 text-muted-foreground"
            }`}
          >
            <span className={row.highlight ? "text-[var(--service)] font-semibold" : "font-medium text-foreground/85"}>
              {row.label}
            </span>
            <span className="text-right">{row.usage}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  3. Main Interactive 5-Step Onboarding Tour (Spotlight + Walkthrough)      */
/* -------------------------------------------------------------------------- */

type RectBox = { top: number; left: number; width: number; height: number };

export function OnboardingTour({
  open,
  step,
  mode,
  onModeChange,
  onStepChange,
  onClose,
  stageKind,
  stageServiceId,
  hasRealDelivery,
  realBinding,
  xuexitongAccountCount,
  origin,
  copiedUrl,
  copiedPassword,
  copiedKey,
  onCopy,
  onNavigateHome,
  onNavigateXuexitongConnect,
}: {
  open: boolean;
  step: OnboardingStepId;
  mode: "spotlight" | "preview";
  onModeChange: (next: "spotlight" | "preview") => void;
  onStepChange: (next: OnboardingStepId) => void;
  onClose: (markCompleted?: boolean) => void;
  stageKind: string;
  stageServiceId?: string;
  hasRealDelivery: boolean;
  realBinding: Binding | null;
  xuexitongAccountCount: number;
  origin: string;
  copiedUrl: boolean;
  copiedPassword: boolean;
  copiedKey: string;
  onCopy: (key: string, value: string) => Promise<void>;
  onNavigateHome: () => void;
  onNavigateXuexitongConnect: () => void;
}) {
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const [coachHeight, setCoachHeight] = useState(340);
  const [dockMinimized, setDockMinimized] = useState(false);

  // Interactive demo state for Step 3 preview & Step 4 OAuth popup simulation
  const [demoSecretVisible, setDemoSecretVisible] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<string>("ChatGPT");
  const [simAuthDone, setSimAuthDone] = useState(false);

  const coachRef = useRef<HTMLDivElement>(null);

  // Determine whether this step should spotlight a real DOM element right now
  const spotlightSelector =
    open && mode === "spotlight"
      ? step === 1 && stageKind === "home"
        ? '[data-tour="service-xuexitong"]'
        : step === 2 && stageKind === "connect" && stageServiceId === "xuexitong" && !hasRealDelivery
          ? '[data-tour="connect-form-card"]'
          : step === 3 && stageKind === "connect" && hasRealDelivery
            ? '[data-tour="delivery-credentials"]'
            : null
      : null;

  const isSpotlightActive = Boolean(spotlightSelector && targetRect);

  // Reset per-step ephemeral UI state when changing steps
  useEffect(() => {
    setDockMinimized(false);
    if (step !== 4) setSimAuthDone(false);
  }, [step, open]);

  // Reset simulated auth confirmation when switching client tabs in Step 4
  useEffect(() => {
    setSimAuthDone(false);
  }, [selectedPlatform]);

  // Measure target element & keep spotlight locked on scroll / resize / layout shift
  useLayoutEffect(() => {
    if (!open || !spotlightSelector) {
      setTargetRect(null);
      return;
    }

    let rafId = 0;
    let scrolledOnce = false;
    let observer: ResizeObserver | null = null;
    let attempts = 0;
    const prevBodyPaddingBottom = document.body.style.paddingBottom;
    const isBottomDockViewport = window.innerWidth < 1080;
    if (isBottomDockViewport) {
      // Ensure cards near the bottom of the page can scroll cleanly into the upper half above the bottom-docked coachmark
      document.body.style.paddingBottom = "420px";
    }

    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector<HTMLElement>(spotlightSelector);
      if (!el) {
        setTargetRect(null);
        if (attempts < 24) {
          attempts++;
          rafId = requestAnimationFrame(measure);
        }
        return;
      }

      if (!scrolledOnce) {
        scrolledOnce = true;
        const r = el.getBoundingClientRect();
        const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (window.innerWidth < 1080) {
          const desiredTop = 76;
          const targetScrollY = Math.max(0, window.scrollY + r.top - desiredTop);
          window.scrollTo({
            top: targetScrollY,
            behavior: prefersReduced ? "auto" : "smooth",
          });
        } else {
          const fitsCenter = r.height < window.innerHeight * 0.72;
          el.scrollIntoView({
            behavior: prefersReduced ? "auto" : "smooth",
            block: fitsCenter ? "center" : "nearest",
          });
        }
      }

      const r = el.getBoundingClientRect();
      setTargetRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });

      if (!observer && typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {
          const updated = el.getBoundingClientRect();
          setTargetRect({
            top: updated.top,
            left: updated.left,
            width: updated.width,
            height: updated.height,
          });
        });
        observer.observe(el);
      }
    };

    measure();
    const timer = setTimeout(measure, 220);
    const onScrollOrResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("scroll", onScrollOrResize, { passive: true, capture: true });

    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      document.body.style.paddingBottom = prevBodyPaddingBottom;
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, spotlightSelector, stageKind, stageServiceId, hasRealDelivery]);

  // Measure coachmark height for vertical clamping
  useLayoutEffect(() => {
    if (!isSpotlightActive || !coachRef.current) return;
    const h = coachRef.current.getBoundingClientRect().height;
    if (h > 0) setCoachHeight(h);
  }, [isSpotlightActive, step, dockMinimized, copiedUrl, copiedPassword, xuexitongAccountCount]);

  // Keyboard navigation (Esc closes, Left/Right steps when not typing in form fields)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      if (e.key === "ArrowRight" && step < 5) {
        e.preventDefault();
        handleGoToStep((step + 1) as OnboardingStepId);
      } else if (e.key === "ArrowLeft" && step > 1) {
        e.preventDefault();
        handleGoToStep((step - 1) as OnboardingStepId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, mode, hasRealDelivery, stageKind, stageServiceId]);

  if (!open) return null;

  const meta = ONBOARDING_STEPS[step - 1];
  const displayOrigin = origin || "https://mcp.example.com";
  const effectiveBinding = realBinding || DEMO_BINDING;
  const isUsingRealUrl = Boolean(realBinding);
  const guideUrl = connectionUrl(effectiveBinding, displayOrigin);
  const clientGuide = platformGuideFor(effectiveBinding, displayOrigin, undefined, selectedPlatform);
  const demoPassword = "xxt_demo_k9m2-p4q8-w7n3";

  // Safe step switching that syncs real stage in spotlight mode without ever wiping a real delivery password
  const handleGoToStep = (target: OnboardingStepId, nextMode = mode) => {
    if (nextMode === "spotlight" && !hasRealDelivery) {
      if (target === 1 && stageKind !== "home") {
        onNavigateHome();
      } else if (target === 2 && !(stageKind === "connect" && stageServiceId === "xuexitong")) {
        onNavigateXuexitongConnect();
      }
    }
    onStepChange(target);
  };

  /* ------------------------------------------------------------------------ */
  /*  A. Live Spotlight + Smart Floating Coachmark (Steps 1, 2, live Step 3)  */
  /* ------------------------------------------------------------------------ */
  if (isSpotlightActive && targetRect) {
    const pad = 8;
    const holeTop = targetRect.top - pad;
    const holeLeft = targetRect.left - pad;
    const holeWidth = targetRect.width + pad * 2;
    const holeHeight = targetRect.height + pad * 2;

    const gap = 16;
    const minSideWidth = 304;
    const spaceRight = viewport.w - (holeLeft + holeWidth + gap + 12);
    const spaceLeft = holeLeft - gap - 12;

    let placement: "right" | "left" | "bottom" = "bottom";
    let coachWidth = 356;
    if (viewport.w >= 1080) {
      if (spaceRight >= minSideWidth) {
        placement = "right";
        coachWidth = Math.min(356, Math.floor(spaceRight));
      } else if (spaceLeft >= minSideWidth) {
        placement = "left";
        coachWidth = Math.min(356, Math.floor(spaceLeft));
      }
    }

    const sideTop = Math.max(
      16,
      Math.min(Math.max(16, holeTop), viewport.h - coachHeight - 16),
    );
    const beaconTop = Math.max(
      10,
      Math.min(holeTop - 13, viewport.h - 38),
    );
    const beaconLeft = Math.max(12, Math.min(holeLeft + 14, viewport.w - 230));

    const beaconText =
      step === 1
        ? "当前操作区 · 点击「学习通」卡片"
        : step === 2
          ? "当前操作区 · 填账号并生成链接"
          : "当前操作区 · 复制地址与连接密码";

    return (
      <div role="dialog" aria-modal="false" aria-label={`新人引导：${meta.badge}`}>
        {/* Seamless rounded spotlight cutout + pulsing focus ring */}
        <div
          className="tour-spotlight-hole"
          style={{
            top: holeTop,
            left: holeLeft,
            width: holeWidth,
            height: holeHeight,
          }}
        />
        <span
          className="pointer-events-none fixed z-[45] inline-flex items-center gap-1.5 rounded-full bg-[var(--service)] px-2.5 py-0.5 text-[10.5px] font-medium text-white shadow-md transition-[top,left] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ top: beaconTop, left: beaconLeft }}
        >
          <span className="size-1.5 rounded-full bg-white" />
          {beaconText}
        </span>

        {/* Floating Coachmark */}
        <div
          ref={coachRef}
          className={`tour-coachmark fixed z-50 overflow-hidden ${
            placement === "bottom"
              ? "bottom-3.5 left-1/2 w-[min(540px,calc(100vw-24px))] -translate-x-1/2"
              : ""
          }`}
          style={
            placement === "right"
              ? { top: sideTop, left: holeLeft + holeWidth + gap, width: coachWidth }
              : placement === "left"
                ? { top: sideTop, left: holeLeft - gap - coachWidth, width: coachWidth }
                : undefined
          }
        >
          {/* Coachmark Header */}
          <div className="flex items-center justify-between gap-2 border-b bg-muted/45 px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[var(--service-tint)] text-[var(--service)]">
                <Compass className="size-3.5" />
              </span>
              <span className="truncate text-xs font-semibold text-[var(--service)]">
                {meta.badge}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {placement === "bottom" && (
                <button
                  type="button"
                  onClick={() => setDockMinimized(!dockMinimized)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {dockMinimized ? (
                    <>展开指引<ChevronUp className="size-3.5" /></>
                  ) : (
                    <>先收起<ChevronDown className="size-3.5" /></>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onClose(false)}
                aria-label="关闭新人引导"
                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          {!dockMinimized && (
            <div className="space-y-3.5 p-4">
              <StepProgressBar step={step} onSelect={s => handleGoToStep(s)} compact />

              <div>
                <h2 className="text-[15.5px] font-semibold leading-snug tracking-[-0.3px]">
                  {meta.title}
                </h2>
              </div>

              {/* Explicit "What to do right now" action card */}
              <div className="space-y-2 rounded-xl border border-[var(--service)]/25 bg-[var(--service-tint)]/45 px-3.5 py-3 text-xs leading-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--service)]">
                  这一步你要做什么
                </p>

                {step === 1 && (
                  <ul className="space-y-1.5 text-foreground/90">
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--service)] text-[10px] font-semibold text-white">1</span>
                      <span>
                        直接点击高亮框里的 <strong>「学习通」</strong> 卡片（或点下方按钮），进入连接配置页。
                      </span>
                    </li>
                    <li className="flex items-start gap-2 text-muted-foreground">
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold">2</span>
                      <span>
                        无需先去「账号库」提前录入；后续接入 MailBridge、墨墨等服务步骤完全一样。
                      </span>
                    </li>
                  </ul>
                )}

                {step === 2 && (
                  <ul className="space-y-1.5 text-foreground/90">
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--service)] text-[10px] font-semibold text-white">1</span>
                      <span>
                        {xuexitongAccountCount === 0
                          ? "填写「账号备注名称」、你的「学习通手机号」和「学习通密码」。"
                          : `检测到你已保存 ${xuexitongAccountCount} 个学习通账号：勾选要绑定的账号（支持多选），或点「+ 添加新账号」。`}
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--service)] text-[10px] font-semibold text-white">2</span>
                      <span>
                        确认「MCP 名称」（默认学习通，可改）后，点击 <strong>「生成通用链接」</strong> —— 提交后本引导会自动跳到第 3 步！
                      </span>
                    </li>
                  </ul>
                )}

                {step === 3 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex size-4 shrink-0 items-center justify-center rounded-full ${
                          copiedUrl
                            ? "bg-[var(--ok)] text-white"
                            : "border border-[var(--service)] bg-card text-[var(--service)]"
                        }`}
                      >
                        {copiedUrl ? <Check className="size-2.5" strokeWidth={2.6} /> : <span className="text-[10px] font-semibold">1</span>}
                      </span>
                      <span className={copiedUrl ? "text-[var(--ok)] line-through opacity-85" : "text-foreground/95"}>
                        点击高亮区复制 <strong>「通用 MCP 服务地址」</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex size-4 shrink-0 items-center justify-center rounded-full ${
                          copiedPassword
                            ? "bg-[var(--ok)] text-white"
                            : "border border-[var(--service)] bg-card text-[var(--service)]"
                        }`}
                      >
                        {copiedPassword ? <Check className="size-2.5" strokeWidth={2.6} /> : <span className="text-[10px] font-semibold">2</span>}
                      </span>
                      <span className={copiedPassword ? "text-[var(--ok)] line-through opacity-85" : "text-foreground/95"}>
                        复制保存 <strong>「一次性连接密码」</strong>（关闭后无法再看）
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {step === 2 && (
                <p className="flex items-start gap-1.5 text-[11px] leading-5 text-muted-foreground">
                  <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-[var(--ok)]" />
                  <span>
                    学习通密码使用 AES-256-GCM 独立加密保存，AI 客户端全程接触不到你的真实密码。如果暂时只想先看看流程，也可以直接点下方「先看下一步演示」。
                  </span>
                </p>
              )}

              {step === 3 && <PasswordDistinctionCard compact />}

              {/* Coachmark Footer Controls */}
              <div className="flex items-center justify-between gap-2 border-t border-border/80 pt-3">
                <div className="flex items-center gap-1.5">
                  {step > 1 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleGoToStep((step - 1) as OnboardingStepId)}
                      className="h-8 gap-1 rounded-lg px-2.5 text-xs"
                    >
                      <ArrowLeft className="size-3" />
                      上一步
                    </Button>
                  )}
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {step} / 5
                  </span>
                </div>

                {step === 1 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleGoToStep(2)}
                    className="auth-action auth-action-primary h-8 gap-1.5 rounded-lg px-3.5 text-xs font-medium"
                  >
                    点开学习通配置
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}

                {step === 2 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleGoToStep(3)}
                    className="h-8 gap-1.5 rounded-lg bg-card px-3 text-xs"
                  >
                    先看下一步演示
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}

                {step === 3 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleGoToStep(4)}
                    className="auth-action auth-action-primary h-8 gap-1.5 rounded-lg px-3.5 text-xs font-medium"
                  >
                    {copiedUrl && copiedPassword ? "已复制，去客户端授权" : "下一步：客户端授权"}
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /*  B. Centered Interactive Walkthrough & Simulator Modal                   */
  /*     (Steps 3 preview, 4 Client + OAuth simulator, 5 Prompts, or preview) */
  /* ------------------------------------------------------------------------ */
  const wideModal = step === 4;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`新人引导：${meta.badge}`}
      className="tour-backdrop-modal fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-6"
      onClick={e => {
        if (e.target === e.currentTarget) onClose(false);
      }}
    >
      <div
        className={`focus-card card-enter my-auto w-full overflow-hidden ${
          wideModal ? "max-w-[900px]" : "max-w-[640px]"
        }`}
      >
        {/* Modal Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/45 px-5 py-3.5 sm:px-7">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[var(--service-tint)] text-[var(--service)]">
              <Compass className="size-4" strokeWidth={1.8} />
            </span>
            <div>
              <p className="text-[14px] font-semibold leading-5">新人引导 · 以学习通 MCP 为例</p>
              <p className="text-[11px] text-muted-foreground">{meta.badge}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {step <= 2 && !hasRealDelivery && (
              <button
                type="button"
                onClick={() => {
                  const next = mode === "preview" ? "spotlight" : "preview";
                  onModeChange(next);
                  if (next === "spotlight") {
                    handleGoToStep(step, "spotlight");
                  }
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Sparkles className="size-3 text-[var(--service)]" />
                {mode === "preview" ? "切回页面高亮实操" : "仅图文预览"}
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose(false)}
              aria-label="关闭新人引导"
              className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="max-h-[calc(100svh-146px)] space-y-4 overflow-x-hidden overflow-y-auto px-4 py-4 sm:px-7 sm:py-5">
          <StepProgressBar step={step} onSelect={s => handleGoToStep(s)} />

          {hasRealDelivery && step <= 2 && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--ok)]/30 bg-[var(--ok)]/10 px-3.5 py-2.5 text-xs text-[var(--ok)]">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="size-4 shrink-0" />
                你已生成真实的学习通连接；切回第 3 步仍可查看并复制一次性连接密码。
              </span>
              <button
                type="button"
                onClick={() => handleGoToStep(3)}
                className="shrink-0 font-semibold underline underline-offset-2"
              >
                回到第 3 步
              </button>
            </div>
          )}

          {/* Step Title & Clear Action Box */}
          <div className="space-y-3">
            <h2 className="text-[19px] font-semibold leading-snug tracking-[-0.4px]">
              {meta.title}
            </h2>

            {/* STEP 1 PREVIEW */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--service)]/25 bg-[var(--service-tint)]/45 px-4 py-3 text-xs leading-5">
                  <p className="font-semibold text-[var(--service)]">这一步你要做什么</p>
                  <p className="mt-1 text-foreground/90">
                    在服务中心首页找到 <strong>「学习通」</strong> 卡片并点击进入。你不需要先去顶部「账号库」单独添加账号，建连页里就能一次完成。
                  </p>
                </div>

                {/* Miniature Home Card Preview */}
                <div className="rounded-2xl border border-border/90 bg-muted/25 p-4">
                  <p className="mb-2.5 text-[11px] font-medium text-muted-foreground">首页服务列表示意</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border-2 border-[var(--service)] bg-card p-4 shadow-sm">
                      <div className="flex items-start justify-between">
                        <span className="flex size-10 items-center justify-center rounded-xl border border-border/80 bg-card">
                          <BookOpen className="size-4" strokeWidth={1.7} />
                        </span>
                        <span className="rounded-full bg-[var(--service)] px-2 py-0.5 text-[10px] font-medium text-white">
                          点这里进入
                        </span>
                      </div>
                      <p className="mt-3 text-sm font-semibold">学习通</p>
                      <p className="mt-1 text-[11.5px] text-muted-foreground">
                        查看课程与作业，获取课件和课表。
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5 text-[11px] text-muted-foreground">
                        <span>支持多账号配对</span>
                        <span className="font-medium text-[var(--service)]">配置连接 →</span>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between rounded-xl border border-border/70 bg-card/60 p-4 opacity-60">
                      <div>
                        <span className="inline-flex size-10 items-center justify-center rounded-xl border border-border/80 bg-muted/40 text-xs font-semibold text-muted-foreground">
                          其他
                        </span>
                        <p className="mt-3 text-sm font-semibold">MailBridge / 墨墨 / 视频理解</p>
                        <p className="mt-1 text-[11.5px] text-muted-foreground">
                          所有服务都采用相同的 5 步通用连接流程。
                        </p>
                      </div>
                      <p className="mt-3 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                        学会学习通后即可举一反三
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2 PREVIEW */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--service)]/25 bg-[var(--service-tint)]/45 px-4 py-3 text-xs leading-5">
                  <p className="font-semibold text-[var(--service)]">这一步你要做什么</p>
                  <ol className="mt-1.5 space-y-1 text-foreground/90">
                    <li>1. 填写 <strong>账号备注名称</strong>、<strong>学习通手机号</strong> 与 <strong>学习通密码</strong>（已存过账号直接勾选即可，支持多选）。</li>
                    <li>2. 确认 <strong>MCP 名称</strong>（默认「学习通」，会在 AI 客户端中展示，也可点图标换自定义 PNG）。</li>
                    <li>3. 点击底部 <strong>「生成通用链接」</strong> 完成签发。</li>
                  </ol>
                </div>

                {/* Miniature Connect Form Preview */}
                <div className="rounded-2xl border border-border/90 bg-muted/25 p-4">
                  <div className="space-y-3 rounded-xl border border-border bg-card p-4 text-xs">
                    <div className="flex items-center justify-between border-b border-border/70 pb-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted/40">
                          <BookOpen className="size-4" />
                        </span>
                        <div>
                          <p className="font-semibold">创建 学习通 通用连接</p>
                          <p className="text-[11px] text-muted-foreground">单条链接自动识别全部客户端</p>
                        </div>
                      </div>
                      <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[10px] text-muted-foreground">
                        表单示意
                      </span>
                    </div>

                    <div className="space-y-2.5 rounded-xl border border-[var(--service)]/35 bg-[var(--service-tint)]/25 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold">① 配置学习通账号</span>
                        <span className="text-[10.5px] text-[var(--ok)]">AES-256-GCM 独立加密</span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                          <span className="block text-[10px] text-muted-foreground">账号备注</span>
                          <span className="font-medium">我的学习通</span>
                        </div>
                        <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                          <span className="block text-[10px] text-muted-foreground">学习通手机号</span>
                          <span className="font-mono text-[11px]">138****8888</span>
                        </div>
                        <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                          <span className="block text-[10px] text-muted-foreground">学习通密码</span>
                          <span className="font-mono text-[11px]">••••••••</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11.5px]">
                        <span className="text-muted-foreground">② MCP 名称：</span>
                        <span className="rounded-md border border-border bg-muted/35 px-2 py-0.5 font-medium">
                          学习通
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-[11.5px] font-medium text-primary-foreground">
                        ③ 生成通用链接
                        <ArrowRight className="size-3" />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3 PREVIEW (when not on live delivery card) */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--service)]/25 bg-[var(--service-tint)]/45 px-4 py-3 text-xs leading-5">
                  <p className="font-semibold text-[var(--service)]">这一步你要做什么</p>
                  <p className="mt-1 text-foreground/90">
                    点击「生成通用链接」后，页面会立刻给出两样核心凭据：<strong>① 通用 MCP 服务地址</strong> 和 <strong>② 一次性连接密码</strong>。请分别复制保存好（密码仅显示这一次；若忘记，后续可在连接详情里点「重置密码」）。
                  </p>
                </div>

                {/* Interactive Miniature Delivery Preview */}
                <div className="space-y-3 rounded-2xl border border-border/90 bg-muted/25 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-semibold">
                      签发成功后的界面预览（可点复制 / 小眼睛体验）
                    </span>
                    <span className="rounded-md border border-border bg-card px-2 py-0.5 text-[10.5px] text-muted-foreground">
                      {isUsingRealUrl ? "使用你的真实地址" : "演示示例"}
                    </span>
                  </div>

                  <div className="space-y-3 rounded-xl border border-border bg-card p-3.5 text-xs">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          ① 通用 MCP 服务地址（全客户端通用）
                        </span>
                        <button
                          type="button"
                          onClick={() => void onCopy("tour-demo-url", guideUrl)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--service)] hover:underline"
                        >
                          {copiedKey === "tour-demo-url" ? (
                            <><Check className="size-3 text-[var(--ok)]" />已复制</>
                          ) : (
                            <><Copy className="size-3" />复制地址</>
                          )}
                        </button>
                      </div>
                      <div className="truncate rounded-lg border border-border bg-muted/45 px-3 py-2 font-mono text-[11.5px]">
                        {guideUrl}
                      </div>
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-[var(--service)]/35 bg-[var(--service-tint)]/30 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <KeyRound className="size-3.5 text-[var(--service)]" />
                          ② 一次性连接密码
                        </span>
                        <span className="text-[10.5px] text-muted-foreground">关闭后无法再次查看</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex flex-1 items-center justify-between rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-[11.5px]">
                          <span className="truncate">
                            {demoSecretVisible ? demoPassword : "••••••••••••••••••••••••"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDemoSecretVisible(!demoSecretVisible)}
                            aria-label={demoSecretVisible ? "隐藏示例密码" : "显示示例密码"}
                            className="ml-2 text-muted-foreground hover:text-foreground"
                          >
                            {demoSecretVisible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                          </button>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void onCopy("tour-demo-pass", demoPassword)}
                          className="h-8 shrink-0 gap-1 rounded-lg px-3 text-[11px]"
                        >
                          {copiedKey === "tour-demo-pass" ? (
                            <><Check className="size-3" />已复制</>
                          ) : (
                            <><Copy className="size-3" />复制密码</>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                <PasswordDistinctionCard />
              </div>
            )}

            {/* STEP 4: AI CLIENT SETUP + 1:1 MINI AUTH-UI POPUP SIMULATOR */}
            {step === 4 && (
              <div className="space-y-3.5">
                <div className="rounded-xl border border-[var(--service)]/25 bg-[var(--service-tint)]/45 px-3.5 py-2.5 text-xs leading-5">
                  <p className="font-semibold text-[var(--service)]">这一步你要做什么</p>
                  <p className="mt-1 text-foreground/90">
                    先在左侧选择你使用的 AI 客户端，把第 3 步的 <strong>通用地址</strong> 填进去发起连接；随后浏览器会自动弹出右侧所示的 <strong>授权卡片</strong>，在密码框填入 <strong>一次性连接密码</strong> 并点「授权并连接」就绑定成功！
                  </p>
                </div>

                <div className="grid gap-3.5 lg:grid-cols-[1.02fr_0.98fr]">
                  {/* Left: Client Switcher + Exact Steps/Config */}
                  <div className="flex min-w-0 flex-col justify-between space-y-3 rounded-2xl border border-border/90 bg-muted/25 p-3.5 sm:p-4">
                    <div className="min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold">① 选择你的 AI 客户端</span>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[10.5px] font-medium ${
                            isUsingRealUrl
                              ? "bg-[var(--ok)]/15 text-[var(--ok)]"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {isUsingRealUrl ? "已代入你的真实地址" : "当前为示例地址"}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {platforms.map(p => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setSelectedPlatform(p)}
                            className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                              selectedPlatform === p
                                ? "border-primary bg-primary font-medium text-primary-foreground"
                                : "border-border/80 bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>

                      {/* URL Quick Copy Strip */}
                      <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5">
                        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                          {guideUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() => void onCopy("tour-s4-url", guideUrl)}
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium text-[var(--service)] hover:bg-[var(--service-tint)]/60"
                        >
                          {copiedKey === "tour-s4-url" ? (
                            <><Check className="size-3 text-[var(--ok)]" />已复制</>
                          ) : (
                            <><Copy className="size-3" />复制地址</>
                          )}
                        </button>
                      </div>

                      {/* Exact Client Guide */}
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 break-words text-[11px] font-medium text-muted-foreground">
                            {clientGuide.configLabel}
                          </span>
                          {clientGuide.snippet && (
                            <button
                              type="button"
                              onClick={() => void onCopy("tour-s4-snippet", clientGuide.snippet!)}
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[var(--service)] hover:underline"
                            >
                              {copiedKey === "tour-s4-snippet" ? (
                                <><Check className="size-3 text-[var(--ok)]" />已复制</>
                              ) : (
                                <><Copy className="size-3" />复制配置</>
                              )}
                            </button>
                          )}
                        </div>

                        {clientGuide.snippet ? (
                          <>
                            <pre className="max-h-40 w-full max-w-full overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border/85 bg-card p-3 font-mono text-[11px] leading-5">
                              {clientGuide.snippet}
                            </pre>
                            {clientGuide.steps[0] && (
                              <p className="break-words text-[11.5px] leading-5 text-muted-foreground">
                                {clientGuide.steps[0]}
                              </p>
                            )}
                          </>
                        ) : (
                          <ol className="space-y-2 rounded-xl border border-border/85 bg-card p-3 text-xs leading-5">
                            {clientGuide.steps.map((line, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-foreground">
                                  {i + 1}
                                </span>
                                <span className="min-w-0 break-words text-foreground/90">{line}</span>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] leading-4 text-muted-foreground">
                      系统会自动识别来访的 {selectedPlatform}，无需在平台里提前选择客户端类型。
                    </p>
                  </div>

                  {/* Right: 1:1 Interactive Mini auth-ui OAuth Card */}
                  <div className="flex min-w-0 flex-col rounded-2xl border border-border/90 bg-muted/25 p-3.5 sm:p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">② 浏览器弹出授权页预览</span>
                      <span className="shrink-0 whitespace-nowrap rounded-md bg-[var(--service-tint)] px-2 py-0.5 text-[10px] font-medium text-[var(--service)]">
                        可点击体验
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col overflow-hidden rounded-[16px] border border-border bg-card shadow-sm">
                      <div className="flex items-center justify-between gap-2 border-b bg-muted/45 px-3.5 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-card">
                            <BookOpen className="size-3.5" strokeWidth={1.7} />
                          </span>
                          <span className="whitespace-nowrap text-xs font-semibold">学习通</span>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border bg-card px-2 py-0.5 text-[10px] text-muted-foreground">
                          <ShieldCheck className="size-3" />授权连接
                        </span>
                      </div>

                      {simAuthDone ? (
                        <div className="flex flex-1 flex-col items-center justify-center px-4 py-6 text-center">
                          <span className="flex size-11 items-center justify-center rounded-2xl bg-[var(--ok)]/15 text-[var(--ok)]">
                            <Check className="size-5" strokeWidth={2.2} />
                          </span>
                          <p className="mt-3 text-sm font-semibold">授权已通过</p>
                          <p className="mt-1 break-words text-[11.5px] leading-5 text-muted-foreground">
                            正在自动返回 <strong>{selectedPlatform}</strong>，学习通 MCP 已就绪！
                          </p>
                          <button
                            type="button"
                            onClick={() => setSimAuthDone(false)}
                            className="mt-4 inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <RotateCcw className="size-3" />
                            再演示一次
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-1 flex-col justify-between space-y-2.5 p-3.5">
                          <div className="space-y-2">
                            <div>
                              <p className="text-[13.5px] font-semibold leading-snug">
                                允许{" "}
                                <span className="text-[var(--service)]">{selectedPlatform}</span>{" "}
                                连接吗？
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                连接后，客户端可通过学习通使用以下功能。
                              </p>
                            </div>

                            <div className="space-y-1.5">
                              {XUEXITONG_PERMISSIONS.map(perm => {
                                const Icon = perm.icon;
                                return (
                                  <div key={perm.title} className="flex items-start gap-2">
                                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                      <Icon className="size-3" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-[11.5px] font-medium leading-4">{perm.title}</p>
                                      <p className="text-[10.5px] leading-4 text-muted-foreground">
                                        {perm.description}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-2 border-t border-border/80 pt-2.5">
                            <div className="space-y-1 rounded-xl border border-[var(--service)]/45 bg-[var(--service-tint)]/35 p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold">
                                  <KeyRound className="size-3 shrink-0 text-[var(--service)]" />
                                  MCP 连接密码
                                </span>
                                <span className="shrink-0 whitespace-nowrap rounded bg-[var(--service)] px-1.5 py-0.5 text-[9.5px] font-medium text-white">
                                  填第 3 步的密码
                                </span>
                              </div>
                              <div className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
                                ••••••••••••••••
                              </div>
                              <p className="text-[10px] leading-4 text-muted-foreground">
                                无需输入学习通密码
                              </p>
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              onClick={() => setSimAuthDone(true)}
                              className="auth-action auth-action-primary h-8 w-full gap-1.5 rounded-lg text-[11.5px] font-medium"
                            >
                              试试模拟授权并连接
                              <ArrowRight className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: READY TO CHAT + MANAGEMENT CHEAT SHEET */}
            {step === 5 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--ok)]/30 bg-[var(--ok)]/10 px-4 py-3 text-xs leading-5">
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--ok)]">
                    <CheckCircle2 className="size-4" />
                    全部打通！现在直接去 AI 对话框提问即可
                  </p>
                  <p className="mt-1 text-foreground/90">
                    学习通 MCP 已提供 <strong>18 个工具</strong>（课表、作业、章节、通知、资料与课件读取）。点下方任意示例可直接复制，去 {selectedPlatform} 里试跑第一句：
                  </p>
                </div>

                {/* Click-to-copy 学习通 prompts */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {XUEXITONG_PROMPTS.map((item, idx) => {
                    const key = `tour-prompt-${idx}`;
                    const copied = copiedKey === key;
                    return (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => void onCopy(key, item.prompt)}
                        className="group flex flex-col justify-between rounded-xl border border-border/85 bg-card p-3.5 text-left transition-all hover:border-ring/50 hover:bg-muted/30"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--service-tint)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--service)]">
                              <MessageSquare className="size-3" />
                              {item.tag}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground group-hover:text-foreground">
                              {copied ? (
                                <><Check className="size-3 text-[var(--ok)]" />已复制</>
                              ) : (
                                <><Copy className="size-3" />复制</>
                              )}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-5 text-foreground/90">
                            「{item.prompt}」
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Post-setup management cheat sheet */}
                <div className="rounded-xl border border-border/85 bg-muted/30 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold">
                    <SlidersHorizontal className="size-3.5 text-[var(--service)]" />
                    后续管理速查（需要时再来这里）
                  </p>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-3 text-[11.5px] leading-5">
                    <div className="rounded-lg border border-border/75 bg-card p-2.5">
                      <p className="font-semibold">改名 / 换图标</p>
                      <p className="mt-0.5 text-muted-foreground">
                        首页点连接「详情」即可修改，不影响已有授权。
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/75 bg-card p-2.5">
                      <p className="font-semibold">忘密码 / 90 天令牌</p>
                      <p className="mt-0.5 text-muted-foreground">
                        详情底部展开「连接详情与凭据操作」随时重置或签发。
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/75 bg-card p-2.5">
                      <p className="font-semibold">查账号 / 一键撤销</p>
                      <p className="mt-0.5 text-muted-foreground">
                        顶部「账号库」可检查学习通登录态，连接随时可撤销。
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t bg-muted/35 px-5 py-3.5 sm:px-7">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">步骤 {step} / 5</span>
            <span className="hidden sm:inline opacity-40">·</span>
            <span className="hidden sm:inline">键盘 ← → 可切换步骤，Esc 退出</span>
          </div>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleGoToStep((step - 1) as OnboardingStepId)}
                className="h-9 gap-1 rounded-lg bg-card px-3 text-xs"
              >
                <ArrowLeft className="size-3.5" />
                上一步
              </Button>
            )}

            {step < 5 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => handleGoToStep((step + 1) as OnboardingStepId)}
                className="auth-action auth-action-primary h-9 gap-1.5 rounded-lg px-4 text-xs font-medium"
              >
                {step === 1
                  ? "下一步：填账号建连"
                  : step === 2
                    ? "下一步：领取地址与密码"
                    : step === 3
                      ? "下一步：去 AI 客户端授权"
                      : "下一步：开始对话使用"}
                <ArrowRight className="size-3.5" />
              </Button>
            ) : (
              <>
                {!isUsingRealUrl && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onClose(true);
                      onNavigateXuexitongConnect();
                    }}
                    className="auth-action auth-action-primary h-9 gap-1.5 rounded-lg px-4 text-xs font-medium"
                  >
                    立即去建学习通连接
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant={isUsingRealUrl ? "default" : "outline"}
                  size="sm"
                  onClick={() => onClose(true)}
                  className={
                    isUsingRealUrl
                      ? "auth-action auth-action-primary h-9 gap-1.5 rounded-lg px-4 text-xs font-medium"
                      : "h-9 rounded-lg bg-card px-3.5 text-xs"
                  }
                >
                  <Check className="size-3.5" />
                  完成引导
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
