import { useEffect, useMemo, useState } from "react";
import { BellRing, Edit, Loader2, Megaphone, Pin, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { announcementsAPI, getAssetUrl } from "../../../../services/api";
import { broadcastAnnouncementsUpdated } from "../../../lib/content-sync";
import { logClientError } from "../../../lib/client-logger";
import { isVideoUrl } from "../../../lib/media";
import { prepareStandardMediaUpload, type PreparedUploadFile } from "../../../lib/upload-media";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Checkbox } from "../../../components/ui/checkbox";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Textarea } from "../../../components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../../components/ui/alert-dialog";

type AnnouncementStatus = "draft" | "published" | "archived";
type AnnouncementAudience = "public" | "member" | "all" | "donor";
type RecurrencePattern = "weekly" | "monthly_date" | "monthly_weekday" | "yearly_date";

interface AnnouncementItem {
  id: number;
  title: string;
  summary?: string | null;
  content: string;
  cover_image?: string | null;
  media_type?: "image" | "video" | null;
  audience: AnnouncementAudience;
  status: AnnouncementStatus;
  is_pinned: number | boolean;
  published_at?: string | null;
  expires_at?: string | null;
  recurrence_enabled?: boolean;
  recurrence_pattern?: RecurrencePattern | null;
  recurrence_day_of_week?: number | null;
  recurrence_week_of_month?: number | null;
  recurrence_day_of_month?: number | null;
  recurrence_month_of_year?: number | null;
  recurrence_time?: string | null;
  recurrence_limit?: number | null;
  created_by_name?: string | null;
  created_at?: string | null;
}

const dayOptions = [
  { value: 1, label: "Senin" },
  { value: 2, label: "Selasa" },
  { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" },
  { value: 5, label: "Jumat" },
  { value: 6, label: "Sabtu" },
  { value: 7, label: "Minggu" },
];

const weekOptions = [
  { value: 1, label: "Minggu ke-1" },
  { value: 2, label: "Minggu ke-2" },
  { value: 3, label: "Minggu ke-3" },
  { value: 4, label: "Minggu ke-4" },
  { value: 5, label: "Minggu ke-5" },
];

const monthOptions = [
  { value: 1, label: "Januari" },
  { value: 2, label: "Februari" },
  { value: 3, label: "Maret" },
  { value: 4, label: "April" },
  { value: 5, label: "Mei" },
  { value: 6, label: "Juni" },
  { value: 7, label: "Juli" },
  { value: 8, label: "Agustus" },
  { value: 9, label: "September" },
  { value: 10, label: "Oktober" },
  { value: 11, label: "November" },
  { value: 12, label: "Desember" },
];

const parseAnnouncementDateTimeParts = (value?: string | null) => {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return null;
  }

  const match = normalized.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,3})?Z?)?$/
  );
  if (!match) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4] || "0"),
    minute: Number(match[5] || "0"),
  };
};

const formatDateTime = (value?: string | null) => {
  if (!value) {
    return "-";
  }

  const parts = parseAnnouncementDateTimeParts(value);
  if (!parts) {
    return value;
  }

  const displayDate = new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(displayDate);
};

const toDateTimeLocalInputValue = (value?: string | null) => {
  const parts = parseAnnouncementDateTimeParts(value);
  if (!parts) {
    return "";
  }

  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}T${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
};

const getStatusBadge = (status: AnnouncementStatus) => {
  if (status === "published") {
    return <Badge className="rounded-lg bg-green-100 text-green-700">Dipublikasikan</Badge>;
  }
  if (status === "archived") {
    return <Badge className="rounded-lg bg-slate-100 text-slate-700">Diarsipkan</Badge>;
  }
  return <Badge className="rounded-lg bg-yellow-100 text-yellow-700">Draft</Badge>;
};

const emptyForm = {
  title: "",
  summary: "",
  content: "",
  cover_image: "",
  media_type: "image" as "image" | "video",
  audience: "all" as AnnouncementAudience,
  status: "draft" as AnnouncementStatus,
  is_pinned: false,
  published_at: "",
  expires_at: "",
  recurrence_enabled: false,
  recurrence_pattern: "weekly" as RecurrencePattern,
  recurrence_day_of_week: "1",
  recurrence_week_of_month: "1",
  recurrence_day_of_month: "1",
  recurrence_month_of_year: "1",
  recurrence_time: "09:00",
  recurrence_limit: "",
};

const getRecurrenceSummary = (announcement: AnnouncementItem) => {
  if (!announcement.recurrence_enabled) {
    return "Sekali publish";
  }

  const limitText = announcement.recurrence_limit ? `${announcement.recurrence_limit}x` : "tanpa batas";
  const timeText = announcement.recurrence_time ? String(announcement.recurrence_time).slice(0, 5) : "--:--";

  switch (announcement.recurrence_pattern) {
    case "weekly":
      return `Spam mingguan ${dayOptions.find((item) => item.value === Number(announcement.recurrence_day_of_week))?.label || ""} jam ${timeText} • ${limitText}`;
    case "monthly_date":
      return `Spam tiap tanggal ${announcement.recurrence_day_of_month || "-"} jam ${timeText} • ${limitText}`;
    case "monthly_weekday":
      return `Spam ${weekOptions.find((item) => item.value === Number(announcement.recurrence_week_of_month))?.label || ""} ${dayOptions.find((item) => item.value === Number(announcement.recurrence_day_of_week))?.label || ""} jam ${timeText} • ${limitText}`;
    case "yearly_date":
      return `Spam tiap ${announcement.recurrence_day_of_month || "-"} ${monthOptions.find((item) => item.value === Number(announcement.recurrence_month_of_year))?.label || ""} jam ${timeText} • ${limitText}`;
    default:
      return "Spam terjadwal";
  }
};

export default function AnnouncementsTab() {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AnnouncementStatus>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<AnnouncementItem | null>(null);
  const [deletingAnnouncement, setDeletingAnnouncement] = useState<AnnouncementItem | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState("");
  const [mediaUploadInfo, setMediaUploadInfo] = useState<PreparedUploadFile | null>(null);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);

  const resolveMediaUrl = (assetPath?: string | null) => getAssetUrl(assetPath || "");

  const loadAnnouncements = async (silent = false) => {
    try {
      if (!silent) {
        setIsLoading(true);
      }

      const response = await announcementsAPI.getAllAnnouncementsAdmin();
      setAnnouncements(Array.isArray(response?.announcements) ? response.announcements : []);
    } catch (error) {
      logClientError("Gagal memuat pengumuman:", error);
      toast.error(error instanceof Error ? error.message : "Gagal memuat pengumuman");
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadAnnouncements();
  }, []);

  const filteredAnnouncements = useMemo(() => {
    return announcements.filter((announcement) => {
      const matchesSearch =
        announcement.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(announcement.summary || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        announcement.content.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === "all" || announcement.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [announcements, searchTerm, statusFilter]);

  const resetForm = () => {
    if (mediaPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(mediaPreviewUrl);
    }
    setForm(emptyForm);
    setEditingAnnouncement(null);
    setMediaFile(null);
    setMediaPreviewUrl("");
    setMediaUploadInfo(null);
    setIsProcessingMedia(false);
  };

  const openCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (announcement: AnnouncementItem) => {
    setEditingAnnouncement(announcement);
    setForm({
      title: announcement.title || "",
      summary: announcement.summary || "",
      content: announcement.content || "",
      cover_image: announcement.cover_image || "",
      media_type: announcement.media_type || "image",
      audience: announcement.audience || "all",
      status: announcement.status || "draft",
      is_pinned: Boolean(announcement.is_pinned),
      published_at: toDateTimeLocalInputValue(announcement.published_at),
      expires_at: toDateTimeLocalInputValue(announcement.expires_at),
      recurrence_enabled: Boolean(announcement.recurrence_enabled),
      recurrence_pattern: announcement.recurrence_pattern || "weekly",
      recurrence_day_of_week: String(announcement.recurrence_day_of_week || 1),
      recurrence_week_of_month: String(announcement.recurrence_week_of_month || 1),
      recurrence_day_of_month: String(announcement.recurrence_day_of_month || 1),
      recurrence_month_of_year: String(announcement.recurrence_month_of_year || 1),
      recurrence_time: announcement.recurrence_time ? String(announcement.recurrence_time).slice(0, 5) : "09:00",
      recurrence_limit: announcement.recurrence_limit ? String(announcement.recurrence_limit) : "",
    });
    setMediaFile(null);
    setMediaPreviewUrl("");
    setMediaUploadInfo(null);
    setIsModalOpen(true);
  };

  const handleSelectMediaFile = async (file: File | null) => {
    if (mediaPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(mediaPreviewUrl);
    }

    if (!file) {
      setMediaFile(null);
      setMediaPreviewUrl("");
      setMediaUploadInfo(null);
      return;
    }

    try {
      setIsProcessingMedia(true);
      const preparedFile = await prepareStandardMediaUpload(file);
      setMediaFile(preparedFile.file);
      setMediaPreviewUrl(URL.createObjectURL(preparedFile.file));
      setMediaUploadInfo(preparedFile);
      setForm((current) => ({
        ...current,
        media_type: preparedFile.kind,
      }));
      toast.success(preparedFile.note);
    } catch (error) {
      setMediaFile(null);
      setMediaPreviewUrl("");
      setMediaUploadInfo(null);
      toast.error(error instanceof Error ? error.message : "Gagal memproses media announcement");
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      toast.error("Judul dan isi announcement wajib diisi");
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        ...form,
        title: form.title.trim(),
        summary: form.summary.trim(),
        content: form.content.trim(),
        cover_image: form.cover_image.trim(),
        media_type: form.media_type,
        published_at: form.published_at || null,
        expires_at: form.expires_at || null,
        recurrence_enabled: form.recurrence_enabled,
        recurrence_pattern: form.recurrence_enabled ? form.recurrence_pattern : null,
        recurrence_day_of_week: form.recurrence_enabled ? Number(form.recurrence_day_of_week) : null,
        recurrence_week_of_month: form.recurrence_enabled ? Number(form.recurrence_week_of_month) : null,
        recurrence_day_of_month: form.recurrence_enabled ? Number(form.recurrence_day_of_month) : null,
        recurrence_month_of_year: form.recurrence_enabled ? Number(form.recurrence_month_of_year) : null,
        recurrence_time: form.recurrence_enabled ? form.recurrence_time : null,
        recurrence_limit: form.recurrence_enabled && form.recurrence_limit ? Number(form.recurrence_limit) : null,
      };

      const shouldUseFormData = Boolean(mediaFile);
      const requestBody = shouldUseFormData
        ? (() => {
            const formData = new FormData();
            Object.entries(payload).forEach(([key, value]) => {
              formData.append(key, value === null ? "" : String(value));
            });
            if (mediaFile) {
              formData.append("media", mediaFile);
            }
            return formData;
          })()
        : payload;

      if (editingAnnouncement) {
        await announcementsAPI.updateAnnouncement(editingAnnouncement.id, requestBody);
        toast.success("Pengumuman berhasil diperbarui");
      } else {
        await announcementsAPI.createAnnouncement(requestBody);
        toast.success("Pengumuman berhasil dibuat");
      }
      broadcastAnnouncementsUpdated();

      setIsModalOpen(false);
      resetForm();
      await loadAnnouncements(true);
    } catch (error) {
      logClientError("Gagal menyimpan pengumuman:", error);
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan pengumuman");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingAnnouncement) {
      return;
    }

    try {
      setIsSubmitting(true);
      await announcementsAPI.deleteAnnouncement(deletingAnnouncement.id);
      toast.success("Pengumuman berhasil dihapus");
      broadcastAnnouncementsUpdated();
      setDeletingAnnouncement(null);
      await loadAnnouncements(true);
    } catch (error) {
      logClientError("Gagal menghapus pengumuman:", error);
      toast.error(error instanceof Error ? error.message : "Gagal menghapus pengumuman");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl text-[#8B0000] sm:text-2xl">Pengumuman</h2>
          <p className="text-gray-600">Kelola pengumuman yang bisa dipublikasikan untuk publik, member, atau keduanya.</p>
        </div>
        <Button onClick={openCreateModal} className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto">
          <Plus size={16} className="mr-2" />
          Tambah Pengumuman
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl border-amber-100 p-5 shadow-sm">
          <p className="text-sm text-[#8B2500]">Total Pengumuman</p>
          <p className="mt-3 text-4xl font-bold text-[#8B0000]">{announcements.length}</p>
        </Card>
        <Card className="rounded-2xl border-green-100 p-5 shadow-sm">
          <p className="text-sm text-[#8B2500]">Dipublikasikan</p>
          <p className="mt-3 text-4xl font-bold text-green-600">{announcements.filter((item) => item.status === "published").length}</p>
        </Card>
        <Card className="rounded-2xl border-yellow-100 p-5 shadow-sm">
          <p className="text-sm text-[#8B2500]">Draft</p>
          <p className="mt-3 text-4xl font-bold text-yellow-600">{announcements.filter((item) => item.status === "draft").length}</p>
        </Card>
        <Card className="rounded-2xl border-purple-100 p-5 shadow-sm">
          <p className="text-sm text-[#8B2500]">Disematkan</p>
          <p className="mt-3 text-4xl font-bold text-purple-600">{announcements.filter((item) => Boolean(item.is_pinned)).length}</p>
        </Card>
      </div>

      <Card className="rounded-2xl border-amber-100 p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Cari judul atau isi pengumuman..."
              className="rounded-xl pl-10"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as "all" | AnnouncementStatus)}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
          >
            <option value="all">Semua Status</option>
            <option value="published">Dipublikasikan</option>
            <option value="draft">Draft</option>
            <option value="archived">Diarsipkan</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden rounded-2xl border-amber-100 p-0 shadow-sm">
        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-gray-500">
            <Loader2 className="mr-3 h-6 w-6 animate-spin text-[#F4A024]" />
            Memuat pengumuman dari database...
          </div>
        ) : filteredAnnouncements.length === 0 ? (
          <div className="py-20 text-center text-gray-500">Belum ada pengumuman yang cocok.</div>
        ) : (
          <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredAnnouncements.map((announcement) => (
              <Card key={announcement.id} className="rounded-2xl border border-amber-100 p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {getStatusBadge(announcement.status)}
                      {Boolean(announcement.is_pinned) ? (
                        <Badge className="rounded-lg bg-purple-100 text-purple-700">
                          <Pin size={12} className="mr-1" />
                          Disematkan
                        </Badge>
                      ) : null}
                    </div>
                    <h3 className="text-lg text-[#8B0000]">{announcement.title}</h3>
                  </div>
                  <Megaphone className="mt-1 h-5 w-5 text-[#F4A024]" />
                </div>

                {announcement.cover_image ? (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-amber-100 bg-[#F6F4EC]">
                    {announcement.media_type === "video" || isVideoUrl(announcement.cover_image) ? (
                      <video src={resolveMediaUrl(announcement.cover_image)} className="h-44 w-full object-cover" controls muted />
                    ) : (
                      <img src={resolveMediaUrl(announcement.cover_image)} alt={announcement.title} className="h-44 w-full object-cover" />
                    )}
                  </div>
                ) : null}

                <p className="mt-4 text-sm leading-6 text-gray-600">
                  {announcement.summary || announcement.content.slice(0, 140)}
                </p>

                <div className="mt-4 space-y-2 text-sm text-gray-500">
                  <div className="flex items-center gap-2">
                    <BellRing size={14} className="text-[#F4A024]" />
                    <span>Audiens: {announcement.audience}</span>
                  </div>
                  <p>Media: {announcement.media_type === "video" ? "Video" : "Image / URL"}</p>
                  <p>{getRecurrenceSummary(announcement)}</p>
                  <p>Dipublikasikan: {formatDateTime(announcement.published_at)}</p>
                  <p>Dibuat oleh: {announcement.created_by_name || "-"}</p>
                </div>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    onClick={() => openEditModal(announcement)}
                    className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                  >
                    <Edit size={16} className="mr-2" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setDeletingAnnouncement(announcement)}
                    className="rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                  >
                    <Trash2 size={16} className="mr-2" />
                    Hapus
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) {
            resetForm();
          }
        }}
      >
        <DialogContent className="max-h-[92vh] w-[min(96vw,840px)] max-w-[96vw] overflow-y-auto rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-[#8B0000]">
              {editingAnnouncement ? "Edit Pengumuman" : "Tambah Pengumuman"}
            </DialogTitle>
            <DialogDescription>
              Pengumuman dengan status `published` akan siap dipakai untuk alur publikasi berikutnya.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>Judul</Label>
              <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className="rounded-xl" />
            </div>

            <div>
              <Label>Ringkasan</Label>
              <Textarea value={form.summary} onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))} className="rounded-xl" />
            </div>

            <div>
              <Label>Isi Pengumuman</Label>
              <Textarea value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))} className="min-h-[160px] rounded-xl" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Audiens</Label>
                <select
                  value={form.audience}
                  onChange={(event) => setForm((current) => ({ ...current, audience: event.target.value as AnnouncementAudience }))}
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                >
                  <option value="all">Semua</option>
                  <option value="public">Publik</option>
                  <option value="member">Member</option>
                  <option value="donor">Donatur</option>
                </select>
              </div>
              <div>
                <Label>Status</Label>
                <select
                  value={form.status}
                  onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as AnnouncementStatus }))}
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Dipublikasikan</option>
                  <option value="archived">Diarsipkan</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Dipublikasikan Pada</Label>
                <Input type="datetime-local" value={form.published_at} onChange={(event) => setForm((current) => ({ ...current, published_at: event.target.value }))} className="rounded-xl" />
              </div>
              <div>
                <Label>Kedaluwarsa Pada</Label>
                <Input type="datetime-local" value={form.expires_at} onChange={(event) => setForm((current) => ({ ...current, expires_at: event.target.value }))} className="rounded-xl" />
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-amber-100 p-4">
              <div>
                <Label>Upload Media dari Device</Label>
                <Input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/webm"
                  onChange={(event) => {
                    void handleSelectMediaFile(event.target.files?.[0] || null);
                    event.currentTarget.value = "";
                  }}
                  className="rounded-xl"
                />
                <p className="mt-2 text-xs text-gray-500">Gambar akan dikompresi otomatis. Video MP4/WEBM diupload langsung tanpa kompresi browser.</p>
                {isProcessingMedia ? (
                  <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                    Sedang memproses media...
                  </div>
                ) : null}
                {mediaUploadInfo ? (
                  <div className="mt-3 rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm text-[#8B2500]">
                    <p>Ukuran asli: <span className="font-semibold">{mediaUploadInfo.originalSizeLabel}</span></p>
                    <p>Ukuran upload: <span className="font-semibold">{mediaUploadInfo.finalSizeLabel}</span></p>
                    <p className="mt-1 text-xs text-gray-500">{mediaUploadInfo.note}</p>
                  </div>
                ) : null}
              </div>

              <div>
                <Label>Cover Image / Video URL</Label>
                <Input value={form.cover_image} onChange={(event) => setForm((current) => ({ ...current, cover_image: event.target.value }))} className="rounded-xl" placeholder="/uploads/... atau https://..." />
              </div>

              {(mediaFile || form.cover_image) ? (
                <div className="overflow-hidden rounded-2xl border border-gray-200 bg-[#F6F4EC]">
                  {mediaFile ? (
                    mediaFile.type.startsWith("video/") ? (
                      <video src={mediaPreviewUrl} className="h-52 w-full object-cover" controls muted />
                    ) : (
                      <img src={mediaPreviewUrl} alt="Preview media announcement" className="h-52 w-full object-cover" />
                    )
                  ) : form.media_type === "video" || isVideoUrl(form.cover_image) ? (
                    <video src={resolveMediaUrl(form.cover_image)} className="h-52 w-full object-cover" controls muted />
                  ) : (
                    <img src={resolveMediaUrl(form.cover_image)} alt="Preview media announcement" className="h-52 w-full object-cover" />
                  )}
                </div>
              ) : null}
            </div>

            <div className="space-y-4 rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
              <label className="flex items-center gap-3">
                <Checkbox
                  checked={form.recurrence_enabled}
                  onCheckedChange={(checked) => setForm((current) => ({ ...current, recurrence_enabled: Boolean(checked) }))}
                />
                <span className="text-sm text-blue-900">Spam otomatis announcement ini sesuai jadwal</span>
              </label>

              {form.recurrence_enabled ? (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label>Pola Spam</Label>
                      <select
                        value={form.recurrence_pattern}
                        onChange={(event) => setForm((current) => ({ ...current, recurrence_pattern: event.target.value as RecurrencePattern }))}
                        className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                      >
                        <option value="weekly">Tiap Minggu</option>
                        <option value="monthly_weekday">Tiap Minggu Ke-Berapa</option>
                        <option value="monthly_date">Tiap Tanggal Berapa</option>
                        <option value="yearly_date">Tiap Tanggal di Bulan Tertentu</option>
                      </select>
                    </div>
                    <div>
                      <Label>Jam Spam</Label>
                      <Input
                        type="time"
                        value={form.recurrence_time}
                        onChange={(event) => setForm((current) => ({ ...current, recurrence_time: event.target.value }))}
                        className="rounded-xl"
                      />
                    </div>
                  </div>

                  {form.recurrence_pattern === "weekly" ? (
                    <div>
                      <Label>Hari</Label>
                      <select
                        value={form.recurrence_day_of_week}
                        onChange={(event) => setForm((current) => ({ ...current, recurrence_day_of_week: event.target.value }))}
                        className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                      >
                        {dayOptions.map((item) => (
                          <option key={item.value} value={item.value}>{item.label}</option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {form.recurrence_pattern === "monthly_weekday" ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label>Minggu Ke-Berapa</Label>
                        <select
                          value={form.recurrence_week_of_month}
                          onChange={(event) => setForm((current) => ({ ...current, recurrence_week_of_month: event.target.value }))}
                          className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                        >
                          {weekOptions.map((item) => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <Label>Hari</Label>
                        <select
                          value={form.recurrence_day_of_week}
                          onChange={(event) => setForm((current) => ({ ...current, recurrence_day_of_week: event.target.value }))}
                          className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                        >
                          {dayOptions.map((item) => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : null}

                  {form.recurrence_pattern === "monthly_date" ? (
                    <div>
                      <Label>Tanggal</Label>
                      <Input
                        type="number"
                        min="1"
                        max="31"
                        value={form.recurrence_day_of_month}
                        onChange={(event) => setForm((current) => ({ ...current, recurrence_day_of_month: event.target.value }))}
                        className="rounded-xl"
                      />
                    </div>
                  ) : null}

                  {form.recurrence_pattern === "yearly_date" ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label>Tanggal</Label>
                        <Input
                          type="number"
                          min="1"
                          max="31"
                          value={form.recurrence_day_of_month}
                          onChange={(event) => setForm((current) => ({ ...current, recurrence_day_of_month: event.target.value }))}
                          className="rounded-xl"
                        />
                      </div>
                      <div>
                        <Label>Bulan</Label>
                        <select
                          value={form.recurrence_month_of_year}
                          onChange={(event) => setForm((current) => ({ ...current, recurrence_month_of_year: event.target.value }))}
                          className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                        >
                          {monthOptions.map((item) => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <Label>Mau di-spam berapa kali?</Label>
                    <Input
                      type="number"
                      min="1"
                      value={form.recurrence_limit}
                      onChange={(event) => setForm((current) => ({ ...current, recurrence_limit: event.target.value }))}
                      className="rounded-xl"
                      placeholder="Kosongkan jika mau jalan terus"
                    />
                    <p className="mt-2 text-xs text-gray-500">Kalau kosong, announcement ini akan terus muncul sesuai jadwal yang kamu pilih.</p>
                  </div>
                </div>
              ) : null}
            </div>

            <label className="flex items-center gap-3 rounded-xl border border-purple-100 bg-purple-50 px-4 py-3">
              <Checkbox checked={form.is_pinned} onCheckedChange={(checked) => setForm((current) => ({ ...current, is_pinned: Boolean(checked) }))} />
              <span className="text-sm text-purple-800">Sematkan pengumuman ini di urutan atas</span>
            </label>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button type="button" onClick={() => setIsModalOpen(false)} className="w-full rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 sm:w-auto">
              Batal
            </Button>
            <Button type="button" onClick={handleSubmit} disabled={isSubmitting || isProcessingMedia} className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto">
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : editingAnnouncement ? (
                "Simpan Perubahan"
              ) : (
                "Buat Pengumuman"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingAnnouncement} onOpenChange={() => setDeletingAnnouncement(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#8B0000]">Hapus pengumuman?</AlertDialogTitle>
            <AlertDialogDescription>
              Pengumuman <span className="font-medium">"{deletingAnnouncement?.title}"</span> akan dihapus dari content manager.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="rounded-xl bg-red-600 text-white hover:bg-red-700">
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
