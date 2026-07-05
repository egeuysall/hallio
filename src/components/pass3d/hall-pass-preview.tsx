"use client";

import HallPassCanvas from "./hall-pass-canvas";
import { useQrDataUrl } from "@/components/qr-code";
import { cn } from "@/lib/utils";
import type { PassView } from "@/lib/pass-types";

export function HallPassPreview({
  checkoutUrl = "",
  displayCode,
  immersive = false,
  now,
  pass
}: {
  checkoutUrl?: string;
  displayCode: string;
  immersive?: boolean;
  now: number;
  pass?: PassView;
}) {
  const qrDataUrl = useQrDataUrl(checkoutUrl);

  return (
    <div className={cn("relative flex flex-col overflow-hidden bg-[#050505]", immersive ? "min-h-svh" : "min-h-[620px]")}>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(255,255,255,0.08),transparent_34%),linear-gradient(145deg,rgba(255,255,255,0.04),transparent_42%)]" />
      <div className={immersive ? "sr-only" : "absolute inset-x-0 top-0 z-10 p-4"}>
        <AccessiblePassSummary displayCode={displayCode} now={now} pass={pass} />
      </div>
      <div className="absolute inset-0 motion-reduce:hidden">
        <HallPassCanvas displayCode={displayCode} now={now} pass={pass} qrDataUrl={qrDataUrl} />
      </div>
      <div className="hidden flex-1 items-end justify-center p-6 motion-reduce:flex">
        <StaticPass displayCode={displayCode} now={now} pass={pass} />
      </div>
    </div>
  );
}

function AccessiblePassSummary({
  displayCode,
  now,
  pass
}: {
  displayCode: string;
  now: number;
  pass?: PassView;
}) {
  const remaining =
    pass?.dueAt && ["active", "overdue"].includes(pass.status)
      ? Math.max(0, pass.dueAt - now)
      : undefined;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-white/20 bg-black/72 p-3 text-[#f4f4ef] shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur">
      <div>
        <p className="text-xs font-medium uppercase text-[#a6a69f]">
          {pass?.studentName ?? "No pass issued"}
        </p>
        <p className="text-sm font-semibold">
          {pass ? `${pass.destination} · ${pass.schoolStudentId}` : "Issue a pass to render the badge."}
        </p>
      </div>
      <div className="text-right">
        <p className="mono text-2xl font-semibold">{displayCode}</p>
        <p className="text-xs text-[#a6a69f]">
          {remaining === undefined ? "Waiting" : `${Math.ceil(remaining / 1000)}s left`}
        </p>
      </div>
    </div>
  );
}

function StaticPass({
  displayCode,
  now,
  pass
}: {
  displayCode: string;
  now: number;
  pass?: PassView;
}) {
  return (
    <div className="mb-10 w-full max-w-sm rounded-sm border border-white/25 bg-black p-5 shadow-xl">
      <AccessiblePassSummary displayCode={displayCode} now={now} pass={pass} />
    </div>
  );
}
