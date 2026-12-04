"use client";

import { useRef, useState } from "react";
import { Loader2, RotateCcw, Upload } from "lucide-react";
import { ServiceIcon } from "@/components/service-icon";
import type { Service } from "@/lib/services";

export function ConnectionIconEditor({
  service,
  value,
  onChange,
  onBusyChange,
  disabled = false,
}: {
  service: Service;
  value: string | null;
  onChange: (value: string | null) => void;
  onBusyChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  const select = async (file?: File) => {
    if (!file) return;
    setError("");
    setReading(true);
    onBusyChange(true);
    try {
      if (file.type !== "image/png") throw Error("仅支持 PNG 图标");
      if (file.size > 10240) throw Error("图标需在 10 KB 以内");
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error("读取失败，请重试"));
        reader.readAsDataURL(file);
      });
      const image = new Image();
      image.src = src;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 1024 || image.naturalHeight > 1024) {
        throw Error("尺寸不超过 1024×1024");
      }
      onChange(src);
    } catch (e) {
      setError((e as Error).message || "图片无法读取");
    } finally {
      setReading(false);
      onBusyChange(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="relative flex shrink-0 items-center gap-1.5">
      <input
        className="sr-only"
        tabIndex={-1}
        type="file"
        ref={input}
        accept="image/png"
        aria-label="上传自定义 PNG 图标"
        disabled={disabled || reading}
        onChange={e => void select(e.target.files?.[0])}
      />
      <button
        type="button"
        title="点击更换图标（PNG，10 KB 内）"
        aria-label="更换连接图标"
        disabled={disabled || reading}
        onClick={() => input.current?.click()}
        className="group relative rounded-xl transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60"
      >
        <ServiceIcon service={service} src={value} />
        <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-md border border-border bg-card text-muted-foreground shadow-xs transition-colors group-hover:text-foreground">
          {reading ? <Loader2 className="loading-spinner size-3" /> : <Upload className="size-3" />}
        </span>
      </button>
      {value && (
        <button
          type="button"
          title="恢复默认服务图标"
          aria-label="恢复默认图标"
          disabled={disabled || reading}
          onClick={() => {
            onChange(null);
            setError("");
          }}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <RotateCcw className="size-3.5" />
        </button>
      )}
      {error && (
        <span role="alert" className="absolute left-0 top-12 z-20 whitespace-nowrap rounded-md border border-destructive/30 bg-card px-2 py-0.5 text-[11px] text-destructive shadow-sm">
          {error}
        </span>
      )}
    </div>
  );
}
