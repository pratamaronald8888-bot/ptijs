import { Badge } from "../ui/badge";
import type { DhammapadaStoryStatus } from "../../../services/dhammapada";

const statusConfig: Record<DhammapadaStoryStatus, { label: string; className: string }> = {
  success: {
    label: "Cerita lengkap",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  resolved_by_fallback: {
    label: "Fallback berhasil",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
  redirected: {
    label: "Redirected",
    className: "border-blue-200 bg-blue-50 text-blue-700",
  },
  failed: {
    label: "Cerita belum tersedia",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  skipped_no_story_url: {
    label: "Tanpa cerita sumber",
    className: "border-stone-200 bg-stone-100 text-stone-700",
  },
};

export default function DhammapadaStatusBadge({ status }: { status: DhammapadaStoryStatus }) {
  const config = statusConfig[status] || statusConfig.failed;

  return <Badge className={`rounded-full px-3 py-1 ${config.className}`}>{config.label}</Badge>;
}
