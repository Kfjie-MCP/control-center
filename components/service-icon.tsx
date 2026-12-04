import { BookOpen, Layers3, Mail, Network, Video } from "lucide-react";
import type { Service } from "@/lib/services";

const icons = {
  mail: Mail,
  reach: Network,
  video: Video,
  study: BookOpen,
  memo: Layers3,
};

export function ServiceIcon({
  service,
  small = false,
  src,
  className = "",
}: {
  service: Service;
  small?: boolean;
  src?: string | null;
  className?: string;
}) {
  const Icon = icons[service.kind];
  const box = small ? "size-9 rounded-[10px]" : "size-11 rounded-xl";
  const glyph = small ? "size-4" : "size-5";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-border/80 bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${box} ${className}`}
    >
      {src ? (
        <img src={src} alt="" className="size-full object-contain" />
      ) : (
        <Icon className={glyph} strokeWidth={1.7} aria-hidden="true" />
      )}
    </span>
  );
}
