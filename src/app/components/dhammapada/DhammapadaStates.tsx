import type { ReactNode } from "react";
import { Link } from "react-router";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";

export function DhammapadaPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(244,160,36,0.12),transparent_28%),linear-gradient(180deg,#F8F5EE_0%,#F6F1E6_48%,#F9F7F0_100%)] py-10 sm:py-14">
      <div className="container mx-auto px-4">{children}</div>
    </div>
  );
}

export function DhammapadaLoading({ lines = 4 }: { lines?: number }) {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 rounded-3xl bg-white/70" />
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton key={index} className="h-28 rounded-3xl bg-white/70" />
      ))}
    </div>
  );
}

export function DhammapadaError({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="rounded-3xl border-amber-200 bg-white/95 shadow-lg">
      <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <AlertCircle size={24} />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl text-[#8B2500]">{title}</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-gray-600 sm:text-base">{message}</p>
        </div>
        {onRetry ? (
          <Button onClick={onRetry} className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
            <RefreshCw size={16} />
            Coba Lagi
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function DhammapadaEmpty({
  title,
  message,
  actionLabel,
  actionTo,
}: {
  title: string;
  message: string;
  actionLabel?: string;
  actionTo?: string;
}) {
  return (
    <Card className="rounded-3xl border-stone-200 bg-white/95 shadow-lg">
      <CardContent className="space-y-4 py-10 text-center">
        <div className="space-y-2">
          <h2 className="text-2xl text-[#8B2500]">{title}</h2>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-gray-600 sm:text-base">{message}</p>
        </div>
        {actionLabel && actionTo ? (
          <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
            <Link to={actionTo}>{actionLabel}</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
