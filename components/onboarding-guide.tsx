"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Compass,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  RotateCcw,
  ShieldCheck,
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
  title: string;
};

export const ONBOARDING_STEPS: OnboardingStepMeta[] = [
  { id: 1, short: "选学习通", title: "选择学习通" },
  { id: 2, short: "填账号", title: "填账号并建连" },
  { id: 3, short: "复制凭据", title: "复制地址与密码" },
  { id: 4, short: "端内授权", title: "客户端 OAuth 授权" },
  { id: 5, short: "开始对话", title: "在对话中提问" },
];

const XUEXITONG_PERMISSIONS = [
  { icon: BookOpen, title: "读取课程信息" },
  { icon: FileText, title: "查看作业与学习资料" },
  { icon: ArrowDownToLine, title: "获取课件与课表" },
];

const XUEXITONG_PROMPTS = [
  { tag: "查作业", prompt: "帮我查一下学习通最近两周有哪些未交作业和截止时间，按紧急程度排序。" },
  { tag: "看课表", prompt: "读取我这学期的学习通课表，整理出明天要上的课、时间和教室。" },
  { tag: "读课件", prompt: "列出我的课程资料，找出最近更新的 PPT 课件并总结重点。" },
  { tag: "查通知", prompt: "看看学习通最近有没有新的课程通知或考试安排。" },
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
/*  0. On-Demand CircleHelp Popover (viewport-clamped portal, never clipped)  */
/* -------------------------------------------------------------------------- */

function HelpTip({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const width = wide ? 284 : 244;

  const updatePosition = () => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const popH = popRef.current?.getBoundingClientRect().height || 104;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(12, Math.min(r.left + r.width / 2 - width / 2, vw - width - 12));
    const preferBelow = r.bottom + 8 + popH <= vh - 12;
    const top = preferBelow ? r.bottom + 8 : Math.max(12, r.top - popH - 8);
    setPos({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition, { passive: true });
    window.addEventListener("scroll", updatePosition, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wide]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={e => {
          e.stopPropagation();
          setOpen(v => !v);
        }}
        className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
          open
            ? "bg-[var(--service-tint)] text-[var(--service)]"
            : "text-muted-foreground/80 hover:bg-muted hover:text-foreground"
        }`}
      >
        <CircleHelp className="size-3.5" strokeWidth={1.9} />
      </button>
      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popRef}
            role="tooltip"
            style={{ top: pos.top, left: pos.left, width }}
            className="fixed z-[70] rounded-xl border border-border bg-popover p-3 text-xs leading-5 text-popover-foreground shadow-lg"
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}

function PasswordHelpContent() {
  return (
    <div className="space-y-1.5 text-[11.5px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground">管理中心密码</span>
        <span className="text-muted-foreground">登录本网页</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground">学习通密码</span>
        <span className="text-muted-foreground">服务器加密托管</span>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-md bg-[var(--service-tint)]/65 px-2 py-1">
        <span className="font-semibold text-[var(--service)]">一次性连接密码</span>
        <span className="font-medium text-foreground">授权弹窗填写</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  1. Compact Task-First Home Strip (only shown when 0 active bindings)      */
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
      className="stage-card px-4 py-3.5 sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-[var(--service-tint)] text-[var(--service)]">
            <Compass className="size-4" strokeWidth={1.8} />
          </span>
          <h2
            id="onboarding-banner-heading"
            className="text-[14px] font-semibold tracking-[-0.2px]"
          >
            学习通接入引导
          </h2>
          <HelpTip label="说明">
            以学习通为例分 5 步完成账号保存、连接签发与客户端授权，其他服务流程相同。
          </HelpTip>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            onClick={() => onStartTour(progress.nextStep, "spotlight")}
            className="auth-action auth-action-primary h-8 gap-1 rounded-lg px-3 text-xs font-medium"
          >
            开始引导
            <ArrowRight className="size-3.5" />
          </Button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="关闭引导提示"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      <ol className="mt-3 grid grid-cols-5 gap-1.5">
        {ONBOARDING_STEPS.map(item => {
          const done = progress.completedSteps[item.id];
          const isNext = item.id === progress.nextStep && !done;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onStartTour(item.id, item.id <= 2 ? "spotlight" : "preview")}
                className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-[11px] transition-colors ${
                  isNext
                    ? "border-[var(--service)]/55 bg-[var(--service-tint)]/55 font-medium text-[var(--service)]"
                    : "border-border/80 bg-muted/25 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <span
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                    done
                      ? "bg-[var(--ok)]/15 text-[var(--ok)]"
                      : isNext
                        ? "bg-[var(--service)] text-white"
                        : "bg-card text-muted-foreground border border-border"
                  }`}
                >
                  {done ? <Check className="size-2.5" strokeWidth={2.5} /> : item.id}
                </span>
                <span className="hidden truncate sm:inline">{item.short}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  2. Shared Step Progress Strip                                             */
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
    <nav aria-label="引导步骤" className="w-full">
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
                title={`${item.id}. ${item.short}`}
                onClick={() => onSelect(item.id)}
                className={`flex w-full items-center justify-center gap-1 rounded-lg border transition-colors ${
                  compact ? "px-1 py-1 text-[11px]" : "px-2 py-1.5 text-[11px]"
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
                {!compact && <span className="hidden truncate sm:inline">{item.short}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/*  3. Interactive 5-Step Onboarding Tour (Spotlight + Minimal Modal)         */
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
  const [coachHeight, setCoachHeight] = useState(220);
  const [dockMinimized, setDockMinimized] = useState(false);

  const [demoSecretVisible, setDemoSecretVisible] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<string>("ChatGPT");
  const [simAuthDone, setSimAuthDone] = useState(false);

  const coachRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    setDockMinimized(false);
    if (step !== 4) setSimAuthDone(false);
  }, [step, open]);

  useEffect(() => {
    setSimAuthDone(false);
  }, [selectedPlatform]);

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
    if (window.innerWidth < 1080) {
      document.body.style.paddingBottom = "340px";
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
          const targetScrollY = Math.max(0, window.scrollY + r.top - 76);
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
      setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height });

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

  useLayoutEffect(() => {
    if (!isSpotlightActive || !coachRef.current) return;
    const h = coachRef.current.getBoundingClientRect().height;
    if (h > 0) setCoachHeight(h);
  }, [isSpotlightActive, step, dockMinimized, copiedUrl, copiedPassword, xuexitongAccountCount]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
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
  /*  A. Live Spotlight + Minimal Floating Coachmark (Steps 1, 2, live 3)     */
  /* ------------------------------------------------------------------------ */
  if (isSpotlightActive && targetRect) {
    const pad = 8;
    const holeTop = targetRect.top - pad;
    const holeLeft = targetRect.left - pad;
    const holeWidth = targetRect.width + pad * 2;
    const holeHeight = targetRect.height + pad * 2;

    const gap = 16;
    const minSideWidth = 280;
    const spaceRight = viewport.w - (holeLeft + holeWidth + gap + 12);
    const spaceLeft = holeLeft - gap - 12;

    let placement: "right" | "left" | "bottom" = "bottom";
    let coachWidth = 316;
    if (viewport.w >= 1080) {
      if (spaceRight >= minSideWidth) {
        placement = "right";
        coachWidth = Math.min(316, Math.floor(spaceRight));
      } else if (spaceLeft >= minSideWidth) {
        placement = "left";
        coachWidth = Math.min(316, Math.floor(spaceLeft));
      }
    }

    const sideTop = Math.max(16, Math.min(Math.max(16, holeTop), viewport.h - coachHeight - 16));
    const beaconTop = Math.max(10, Math.min(holeTop - 12, viewport.h - 36));
    const beaconLeft = Math.max(12, Math.min(holeLeft + 14, viewport.w - 140));
    const beaconText = step === 1 ? "点击这里" : step === 2 ? "填写并生成" : "复制这两项";

    return (
      <div role="dialog" aria-modal="false" aria-label={`步骤 ${step}：${meta.title}`}>
        <div
          className="tour-spotlight-hole"
          style={{ top: holeTop, left: holeLeft, width: holeWidth, height: holeHeight }}
        />
        <span
          className="pointer-events-none fixed z-[45] inline-flex items-center gap-1.5 rounded-full bg-[var(--service)] px-2.5 py-0.5 text-[10.5px] font-medium text-white shadow-md transition-[top,left] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ top: beaconTop, left: beaconLeft }}
        >
          <span className="size-1.5 rounded-full bg-white" />
          {beaconText}
        </span>

        <div
          ref={coachRef}
          className={`tour-coachmark fixed z-50 overflow-hidden ${
            placement === "bottom"
              ? "bottom-3.5 left-1/2 w-[min(480px,calc(100vw-24px))] -translate-x-1/2"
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
          <div className="flex items-center justify-between gap-2 border-b bg-muted/45 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="rounded bg-[var(--service-tint)] px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--service)]">
                {step}/5
              </span>
              <span className="truncate text-[13px] font-semibold">{meta.title}</span>
              {step === 1 && (
                <HelpTip label="查看说明">
                  无需先去账号库提前录入；其他服务（MailBridge、墨墨等）流程相同。
                </HelpTip>
              )}
              {step === 2 && (
                <HelpTip label="安全说明">
                  学习通密码以 AES-256-GCM 按用户加密托管，AI 客户端全程不可见。同一连接支持勾选多个账号。
                </HelpTip>
              )}
            </div>

            <div className="flex items-center gap-0.5">
              {placement === "bottom" && (
                <button
                  type="button"
                  onClick={() => setDockMinimized(!dockMinimized)}
                  aria-label={dockMinimized ? "展开引导" : "收起引导"}
                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {dockMinimized ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => onClose(false)}
                aria-label="关闭引导"
                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          {!dockMinimized && (
            <div className="space-y-3 p-3.5">
              <StepProgressBar step={step} onSelect={s => handleGoToStep(s)} compact />

              <div className="text-xs leading-5 text-foreground/90">
                {step === 1 && <p>点击高亮的「学习通」卡片进入配置。</p>}

                {step === 2 && (
                  <ol className="space-y-1">
                    <li>
                      1.{" "}
                      {xuexitongAccountCount === 0
                        ? "填备注、学习通手机号与密码"
                        : `勾选学习通账号（已存 ${xuexitongAccountCount} 个）`}
                    </li>
                    <li>2. 点击「生成通用链接」</li>
                  </ol>
                )}

                {step === 3 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex size-4 shrink-0 items-center justify-center rounded-full ${
                          copiedUrl
                            ? "bg-[var(--ok)] text-white"
                            : "border border-[var(--service)] bg-card text-[var(--service)]"
                        }`}
                      >
                        {copiedUrl ? (
                          <Check className="size-2.5" strokeWidth={2.6} />
                        ) : (
                          <span className="text-[10px] font-semibold">1</span>
                        )}
                      </span>
                      <span className={copiedUrl ? "text-[var(--ok)] line-through opacity-80" : ""}>
                        复制通用 MCP 地址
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
                        {copiedPassword ? (
                          <Check className="size-2.5" strokeWidth={2.6} />
                        ) : (
                          <span className="text-[10px] font-semibold">2</span>
                        )}
                      </span>
                      <span className={copiedPassword ? "text-[var(--ok)] line-through opacity-80" : ""}>
                        复制一次性连接密码
                      </span>
                      <HelpTip label="为什么只显示一次及密码区别" wide>
                        <p className="mb-2 text-[11px] text-muted-foreground">
                          关闭后无法再看明文；遗忘可在连接详情里「重置密码」。
                        </p>
                        <PasswordHelpContent />
                      </HelpTip>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border/80 pt-2.5">
                <div>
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
                </div>

                {step === 1 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleGoToStep(2)}
                    className="auth-action auth-action-primary h-8 gap-1 rounded-lg px-3 text-xs font-medium"
                  >
                    打开学习通
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}

                {step === 2 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleGoToStep(3)}
                    className="h-8 gap-1 rounded-lg bg-card px-3 text-xs"
                  >
                    演示下一步
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}

                {step === 3 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleGoToStep(4)}
                    className="auth-action auth-action-primary h-8 gap-1 rounded-lg px-3 text-xs font-medium"
                  >
                    {copiedUrl && copiedPassword ? "下一步：去授权" : "下一步"}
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
  /*  B. Centered Minimal Task Modal (Steps 3 preview, 4, 5, or preview mode) */
  /* ------------------------------------------------------------------------ */
  const wideModal = step === 4;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`学习通引导 · 步骤 ${step}`}
      className="tour-backdrop-modal fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-6"
      onClick={e => {
        if (e.target === e.currentTarget) onClose(false);
      }}
    >
      <div
        className={`focus-card card-enter my-auto w-full overflow-hidden ${
          wideModal ? "max-w-[880px]" : "max-w-[600px]"
        }`}
      >
        {/* Minimal Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b bg-muted/45 px-5 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-[var(--service-tint)] text-[var(--service)]">
              <Compass className="size-4" strokeWidth={1.8} />
            </span>
            <span className="text-[14px] font-semibold">学习通接入引导</span>
          </div>

          <div className="flex items-center gap-1.5">
            {step <= 2 && !hasRealDelivery && (
              <button
                type="button"
                onClick={() => {
                  const next = mode === "preview" ? "spotlight" : "preview";
                  onModeChange(next);
                  if (next === "spotlight") handleGoToStep(step, "spotlight");
                }}
                className="h-7 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                {mode === "preview" ? "切回实操高亮" : "仅看预览"}
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose(false)}
              aria-label="关闭引导"
              className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="max-h-[calc(100svh-142px)] space-y-4 overflow-x-hidden overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <StepProgressBar step={step} onSelect={s => handleGoToStep(s)} />

          {hasRealDelivery && step <= 2 && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--ok)]/30 bg-[var(--ok)]/10 px-3 py-2 text-xs text-[var(--ok)]">
              <span>已签发真实连接，切回第 3 步仍可复制密码。</span>
              <button
                type="button"
                onClick={() => handleGoToStep(3)}
                className="shrink-0 font-semibold underline underline-offset-2"
              >
                回第 3 步
              </button>
            </div>
          )}

          {/* STEP 1 PREVIEW */}
          {step === 1 && (
            <div className="space-y-3.5">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[16px] font-semibold tracking-[-0.3px]">
                  1. 点击首页「学习通」卡片
                </h2>
                <HelpTip label="说明">
                  无需先去账号库单独录入；MailBridge、墨墨、视频理解等其他服务操作步骤完全一致。
                </HelpTip>
              </div>

              <div className="rounded-xl border-2 border-[var(--service)] bg-card p-4 shadow-xs">
                <div className="flex items-start justify-between">
                  <span className="flex size-10 items-center justify-center rounded-xl border border-border/80 bg-card">
                    <BookOpen className="size-4" strokeWidth={1.7} />
                  </span>
                  <span className="rounded-full bg-[var(--service)] px-2 py-0.5 text-[10px] font-medium text-white">
                    点击进入
                  </span>
                </div>
                <p className="mt-3 text-sm font-semibold">学习通</p>
                <p className="mt-0.5 text-xs text-muted-foreground">查看课程与作业，获取课件和课表。</p>
              </div>
            </div>
          )}

          {/* STEP 2 PREVIEW */}
          {step === 2 && (
            <div className="space-y-3.5">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[16px] font-semibold tracking-[-0.3px]">
                  2. 填写学习通账号并点击「生成通用链接」
                </h2>
                <HelpTip label="安全与多账号说明">
                  学习通密码以 AES-256-GCM 按用户加密保存，AI 客户端全程不可见；已有账号时可直接勾选（支持多选）。
                </HelpTip>
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-muted/25 p-4 text-xs">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                    <span className="block text-[10.5px] text-muted-foreground">账号备注</span>
                    <span className="font-medium">我的学习通</span>
                  </div>
                  <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                    <span className="block text-[10.5px] text-muted-foreground">手机号 / 账号</span>
                    <span className="font-mono text-[11px]">138****8888</span>
                  </div>
                  <div className="rounded-lg border border-border bg-card px-2.5 py-2">
                    <span className="block text-[10.5px] text-muted-foreground">学习通密码</span>
                    <span className="font-mono text-[11px]">••••••••</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">MCP 名称：</span>
                    <span className="rounded-md border border-border bg-card px-2 py-0.5 font-medium">
                      学习通
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-[11.5px] font-medium text-primary-foreground">
                    生成通用链接
                    <ArrowRight className="size-3" />
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3 PREVIEW */}
          {step === 3 && (
            <div className="space-y-3.5">
              <h2 className="text-[16px] font-semibold tracking-[-0.3px]">
                3. 复制通用 MCP 地址与一次性连接密码
              </h2>

              <div className="space-y-3 rounded-xl border border-border bg-muted/25 p-3.5 text-xs">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      通用 MCP 地址{isUsingRealUrl ? "" : "（示例）"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onCopy("tour-demo-url", guideUrl)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--service)] hover:underline"
                    >
                      {copiedKey === "tour-demo-url" ? (
                        <><Check className="size-3 text-[var(--ok)]" />已复制</>
                      ) : (
                        <><Copy className="size-3" />复制</>
                      )}
                    </button>
                  </div>
                  <div className="truncate rounded-lg border border-border bg-card px-3 py-2 font-mono text-[11.5px]">
                    {guideUrl}
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[var(--service)]/35 bg-[var(--service-tint)]/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11.5px] font-semibold">
                      <KeyRound className="size-3.5 text-[var(--service)]" />
                      一次性连接密码
                    </span>
                    <HelpTip label="三种密码区别" wide>
                      <p className="mb-2 text-[11px] text-muted-foreground">
                        密码仅展示一次；遗忘可在连接详情里「重置密码」。
                      </p>
                      <PasswordHelpContent />
                    </HelpTip>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex min-w-0 flex-1 items-center justify-between rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-[11.5px]">
                      <span className="truncate">
                        {demoSecretVisible ? demoPassword : "••••••••••••••••••••••••"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDemoSecretVisible(!demoSecretVisible)}
                        aria-label={demoSecretVisible ? "隐藏密码" : "显示密码"}
                        className="ml-2 shrink-0 text-muted-foreground hover:text-foreground"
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
                        <><Copy className="size-3" />复制</>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: CLIENT CONFIG + MINI AUTH-UI POPUP */}
          {step === 4 && (
            <div className="space-y-3.5">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[16px] font-semibold tracking-[-0.3px]">
                  4. 粘贴到客户端，并在弹窗输入连接密码
                </h2>
                <HelpTip label="授权说明" wide>
                  <p className="mb-2 text-[11px] text-muted-foreground">
                    系统自动识别来访客户端；弹窗里输入的是第 3 步的「一次性连接密码」。
                  </p>
                  <PasswordHelpContent />
                </HelpTip>
              </div>

              <div className="grid gap-3.5 lg:grid-cols-[1.02fr_0.98fr]">
                {/* Left: Client Switcher */}
                <div className="flex min-w-0 flex-col space-y-2.5 rounded-xl border border-border/90 bg-muted/25 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">① 客户端配置</span>
                    {isUsingRealUrl && (
                      <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[var(--ok)]">
                        已填入真实地址
                      </span>
                    )}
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
                        <><Copy className="size-3" />复制</>
                      )}
                    </button>
                  </div>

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
                            <><Copy className="size-3" />复制</>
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
                      <ol className="space-y-1.5 rounded-xl border border-border/85 bg-card p-3 text-xs leading-5">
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

                {/* Right: 1:1 Mini auth-ui Popup */}
                <div className="flex min-w-0 flex-col rounded-xl border border-border/90 bg-muted/25 p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">② 授权弹窗</span>
                    <HelpTip label="授权弹窗说明">
                      在客户端发起连接后浏览器会自动打开此卡片，点击下方按钮可预览授权通过效果。
                    </HelpTip>
                  </div>

                  <div className="flex flex-1 flex-col overflow-hidden rounded-[14px] border border-border bg-card shadow-xs">
                    <div className="flex items-center justify-between gap-2 border-b bg-muted/45 px-3.5 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border/80 bg-card">
                          <BookOpen className="size-3.5" strokeWidth={1.7} />
                        </span>
                        <span className="whitespace-nowrap text-xs font-semibold">学习通</span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        <ShieldCheck className="size-3" />授权连接
                      </span>
                    </div>

                    {simAuthDone ? (
                      <div className="flex flex-1 flex-col items-center justify-center px-4 py-6 text-center">
                        <span className="flex size-10 items-center justify-center rounded-2xl bg-[var(--ok)]/15 text-[var(--ok)]">
                          <Check className="size-5" strokeWidth={2.2} />
                        </span>
                        <p className="mt-2.5 text-sm font-semibold">授权已通过</p>
                        <p className="mt-1 break-words text-[11.5px] text-muted-foreground">
                          自动返回 {selectedPlatform}
                        </p>
                        <button
                          type="button"
                          onClick={() => setSimAuthDone(false)}
                          className="mt-3.5 inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <RotateCcw className="size-3" />
                          重置演示
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-col justify-between space-y-2.5 p-3.5">
                        <div className="space-y-2">
                          <p className="text-[13.5px] font-semibold leading-snug">
                            允许{" "}
                            <span className="text-[var(--service)]">{selectedPlatform}</span>{" "}
                            连接吗？
                          </p>
                          <div className="space-y-1.5">
                            {XUEXITONG_PERMISSIONS.map(perm => {
                              const Icon = perm.icon;
                              return (
                                <div key={perm.title} className="flex items-center gap-2 text-[11.5px]">
                                  <span className="flex size-5 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                                    <Icon className="size-3" />
                                  </span>
                                  <span>{perm.title}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-border/80 pt-2.5">
                          <div className="space-y-1 rounded-lg border border-[var(--service)]/45 bg-[var(--service-tint)]/35 p-2.5">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold">
                                <KeyRound className="size-3 shrink-0 text-[var(--service)]" />
                                MCP 连接密码
                              </span>
                              <span className="shrink-0 whitespace-nowrap rounded bg-[var(--service)] px-1.5 py-0.5 text-[9.5px] font-medium text-white">
                                填第 3 步密码
                              </span>
                            </div>
                            <div className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
                              ••••••••••••••••
                            </div>
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setSimAuthDone(true)}
                            className="auth-action auth-action-primary h-8 w-full gap-1.5 rounded-lg text-[11.5px] font-medium"
                          >
                            模拟授权并连接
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

          {/* STEP 5: CLICK-TO-COPY PROMPTS */}
          {step === 5 && (
            <div className="space-y-3.5">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[16px] font-semibold tracking-[-0.3px]">
                  5. 回到 {selectedPlatform} 对话提问
                </h2>
                <HelpTip label="后续管理说明" wide>
                  <ul className="space-y-1 text-[11.5px]">
                    <li>
                      <strong>改名 / 换图标</strong>：首页点连接「详情」修改，不影响授权。
                    </li>
                    <li>
                      <strong>重置密码 / 90 天令牌 / 撤销</strong>：详情页展开底部操作区。
                    </li>
                    <li>
                      <strong>检查登录态</strong>：顶部「账号库」点「检查」。
                    </li>
                  </ul>
                </HelpTip>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {XUEXITONG_PROMPTS.map((item, idx) => {
                  const key = `tour-prompt-${idx}`;
                  const copied = copiedKey === key;
                  return (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => void onCopy(key, item.prompt)}
                      className="group flex flex-col justify-between rounded-xl border border-border/85 bg-card p-3 text-left transition-colors hover:border-ring/50 hover:bg-muted/30"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[var(--service)]">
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
                      <p className="mt-1.5 text-xs leading-5 text-foreground/90">{item.prompt}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Minimal Modal Footer */}
        <div className="flex items-center justify-between gap-2 border-t bg-muted/35 px-5 py-3 sm:px-6">
          <span className="text-xs font-medium text-muted-foreground tabular-nums">{step} / 5</span>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleGoToStep((step - 1) as OnboardingStepId)}
                className="h-8 gap-1 rounded-lg bg-card px-3 text-xs"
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
                className="auth-action auth-action-primary h-8 gap-1 rounded-lg px-3.5 text-xs font-medium"
              >
                下一步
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
                    className="auth-action auth-action-primary h-8 gap-1 rounded-lg px-3.5 text-xs font-medium"
                  >
                    去建学习通连接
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
                      ? "auth-action auth-action-primary h-8 gap-1 rounded-lg px-3.5 text-xs font-medium"
                      : "h-8 rounded-lg bg-card px-3 text-xs"
                  }
                >
                  <Check className="size-3.5" />
                  完成
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
