import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Calendar, Clock, Edit, Loader2, MapPin, MessageSquareQuote, Plus, Search, Star, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { eventsAPI, getAssetUrl } from "../../../../services/api";
import { formatEventDateOrRoutine, formatEventTimeRange, type EndTimeMode, type RoutineType } from "../../../lib/event-schedule";
import { logClientError } from "../../../lib/client-logger";
import { broadcastEventsUpdated } from "../../../lib/content-sync";
import { isVideoUrl } from "../../../lib/media";
import { prepareStandardMediaUpload, type PreparedUploadFile } from "../../../lib/upload-media";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Checkbox } from "../../../components/ui/checkbox";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Textarea } from "../../../components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../../../components/ui/alert-dialog";

type EventStatus = "draft" | "published" | "cancelled" | "archived";

interface AdminEventItem {
  id: number;
  title: string;
  description?: string | null;
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  end_time_mode?: EndTimeMode | null;
  location?: string | null;
  category?: string | null;
  capacity?: number | null;
  use_capacity?: boolean | number | null;
  hide_participant_count?: boolean | number | null;
  minimum_participants?: number | null;
  is_holiday?: boolean | number | null;
  holiday_note?: string | null;
  speaker?: string | null;
  topic?: string | null;
  has_speaker?: boolean | number | null;
  is_routine?: boolean | number | null;
  routine_type?: RoutineType | null;
  day_of_week?: number | null;
  week_of_month?: number | null;
  day_of_month?: number | null;
  status: EventStatus;
  cover_image?: string | null;
  registered_count?: number;
  sort_order?: number | null;
  review_count?: number;
  average_rating?: number;
}

interface AdminEventReview {
  id: number;
  rating: number;
  comment?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  full_name: string;
  email: string;
}

const DAY_OPTIONS = [
  { value: "0", label: "Minggu" },
  { value: "1", label: "Senin" },
  { value: "2", label: "Selasa" },
  { value: "3", label: "Rabu" },
  { value: "4", label: "Kamis" },
  { value: "5", label: "Jumat" },
  { value: "6", label: "Sabtu" },
];

const WEEK_OPTIONS = [
  { value: "1", label: "Minggu ke-1" },
  { value: "2", label: "Minggu ke-2" },
  { value: "3", label: "Minggu ke-3" },
  { value: "4", label: "Minggu ke-4" },
  { value: "5", label: "Minggu ke-5" },
];

const emptyForm = {
  title: "",
  description: "",
  date: "",
  start_time: "",
  end_time: "",
  end_time_mode: "fixed" as EndTimeMode,
  location: "",
  category: "general",
  routine_type: "weekly" as RoutineType,
  day_of_week: "0",
  week_of_month: "1",
  day_of_month: "1",
  use_capacity: false,
  hide_participant_count: false,
  is_holiday: false,
  holiday_note: "",
  capacity: "",
  minimum_participants: "",
  has_speaker: false,
  speaker: "",
  topic: "",
  status: "draft" as EventStatus,
  cover_image: "",
};

const normalizeDateInputValue = (value?: string | null) => {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return "";
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return normalized;
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return normalized.slice(0, 10);
  }

  return parsed.toISOString().slice(0, 10);
};

const getStatusBadge = (status: EventStatus) => {
  if (status === "published") return <Badge className="rounded-lg bg-green-100 text-green-700">Dipublikasikan</Badge>;
  if (status === "cancelled") return <Badge className="rounded-lg bg-red-100 text-red-700">Dibatalkan</Badge>;
  if (status === "archived") return <Badge className="rounded-lg bg-slate-100 text-slate-700">Diarsipkan</Badge>;
  return <Badge className="rounded-lg bg-yellow-100 text-yellow-700">Draft</Badge>;
};

const buildEventFormData = (form: typeof emptyForm, coverImageFile: File | null) => {
  const isRoutine = form.category === "routine";
  const formData = new FormData();
  formData.append("title", form.title.trim());
  formData.append("description", form.description.trim());
  formData.append("category", form.category);
  formData.append("is_routine", String(isRoutine));
  formData.append("routine_type", isRoutine ? form.routine_type : "");
  formData.append("day_of_week", isRoutine ? form.day_of_week : "");
  formData.append("week_of_month", isRoutine && form.routine_type === "monthly_weekday" ? form.week_of_month : "");
  formData.append("day_of_month", isRoutine && form.routine_type === "monthly_date" ? form.day_of_month : "");
  formData.append("date", isRoutine ? "" : form.date);
  formData.append("start_time", form.start_time || "");
  formData.append("end_time_mode", form.end_time_mode);
  formData.append("end_time", form.end_time_mode === "until_finished" ? "" : form.end_time || "");
  formData.append("location", form.location.trim());
  formData.append("use_capacity", String(form.use_capacity));
  formData.append("hide_participant_count", String(form.hide_participant_count));
  formData.append("is_holiday", String(form.is_holiday));
  formData.append("holiday_note", form.is_holiday ? form.holiday_note.trim() : "");
  formData.append("capacity", form.use_capacity ? form.capacity || "" : "");
  formData.append("minimum_participants", form.minimum_participants || "");
  formData.append("has_speaker", String(form.has_speaker));
  formData.append("speaker", form.has_speaker ? form.speaker.trim() : "");
  formData.append("topic", form.has_speaker ? form.topic.trim() : "");
  formData.append("status", form.status);
  formData.append("cover_image", form.cover_image.trim());
  if (coverImageFile) formData.append("cover_image_file", coverImageFile);
  return formData;
};

const getCapacitySummary = (event: AdminEventItem) => {
  if (event.is_holiday) return "Libur";
  const minimumParticipants = Number(event.minimum_participants || 0);
  const useCapacity = Boolean(event.use_capacity) || Boolean(event.capacity);
  if (Boolean(event.hide_participant_count)) {
    return minimumParticipants > 0 ? `Jumlah peserta disembunyikan | Minimal ${minimumParticipants} peserta` : "Jumlah peserta disembunyikan";
  }
  if (useCapacity) {
    const capacityLabel = `${event.registered_count || 0}${event.capacity ? ` / ${event.capacity}` : ""} peserta`;
    return minimumParticipants > 0 ? `${capacityLabel} | Minimal ${minimumParticipants}` : capacityLabel;
  }
  return minimumParticipants > 0 ? `${event.registered_count || 0} peserta | Minimal ${minimumParticipants}` : `${event.registered_count || 0} peserta`;
};

const getSpeakerSummary = (event: AdminEventItem) => {
  if (event.is_holiday) return event.holiday_note || "Hari libur / info tidak ada kegiatan";
  const hasSpeaker = Boolean(event.has_speaker) || Boolean(event.speaker || event.topic);
  if (!hasSpeaker) return "Tanpa speaker khusus";
  const parts = [event.speaker, event.topic].filter(Boolean);
  return parts.length > 0 ? parts.join(" | ") : "Speaker akan diumumkan";
};

export default function EventsTab() {
  const [events, setEvents] = useState<AdminEventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | EventStatus>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AdminEventItem | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<AdminEventItem | null>(null);
  const [reviewingEvent, setReviewingEvent] = useState<AdminEventItem | null>(null);
  const [eventReviews, setEventReviews] = useState<AdminEventReview[]>([]);
  const [reviewSummary, setReviewSummary] = useState<{ review_count: number; average_rating: number }>({ review_count: 0, average_rating: 0 });
  const [form, setForm] = useState(emptyForm);
  const [coverImageFile, setCoverImageFile] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState("");
  const [coverImagePreviewIsVideo, setCoverImagePreviewIsVideo] = useState(false);
  const [coverMediaInfo, setCoverMediaInfo] = useState<PreparedUploadFile | null>(null);
  const [isProcessingCoverMedia, setIsProcessingCoverMedia] = useState(false);
  const isRoutineForm = form.category === "routine";

  const loadEvents = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const response = await eventsAPI.getAllEventsAdmin();
      setEvents(Array.isArray(response?.events) ? response.events : []);
    } catch (error) {
      logClientError("Gagal memuat event:", error);
      toast.error(error instanceof Error ? error.message : "Gagal memuat event");
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadEvents();
  }, []);

  const filteredEvents = useMemo(() => events.filter((event) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch = event.title.toLowerCase().includes(q) || String(event.description || "").toLowerCase().includes(q) || String(event.location || "").toLowerCase().includes(q) || String(event.topic || "").toLowerCase().includes(q);
    return matchesSearch && (statusFilter === "all" || event.status === statusFilter);
  }), [events, searchTerm, statusFilter]);

  const upcomingEvents = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return events.filter((event) => (event.category === "routine" || event.is_routine) ? true : Boolean(event.date) && new Date(event.date as string).getTime() >= today.getTime()).length;
  }, [events]);

  const resetForm = () => {
    if (coverImagePreview.startsWith("blob:")) URL.revokeObjectURL(coverImagePreview);
    setForm(emptyForm);
    setEditingEvent(null);
    setCoverImageFile(null);
    setCoverImagePreview("");
    setCoverImagePreviewIsVideo(false);
    setCoverMediaInfo(null);
    setIsProcessingCoverMedia(false);
  };

  const openCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (event: AdminEventItem) => {
    setEditingEvent(event);
    setForm({
      title: event.title || "",
      description: event.description || "",
      date: normalizeDateInputValue(event.date),
      start_time: event.start_time ? String(event.start_time).slice(0, 5) : "",
      end_time: event.end_time ? String(event.end_time).slice(0, 5) : "",
      end_time_mode: event.end_time_mode === "until_finished" ? "until_finished" : "fixed",
      location: event.location || "",
      category: event.category || "general",
      routine_type: event.routine_type || "weekly",
      day_of_week: typeof event.day_of_week === "number" ? String(event.day_of_week) : "0",
      week_of_month: typeof event.week_of_month === "number" ? String(event.week_of_month) : "1",
      day_of_month: typeof event.day_of_month === "number" ? String(event.day_of_month) : "1",
      use_capacity: Boolean(event.use_capacity) || Boolean(event.capacity),
      hide_participant_count: Boolean(event.hide_participant_count),
      is_holiday: Boolean(event.is_holiday),
      holiday_note: event.holiday_note || "",
      capacity: event.capacity ? String(event.capacity) : "",
      minimum_participants: event.minimum_participants ? String(event.minimum_participants) : "",
      has_speaker: Boolean(event.has_speaker) || Boolean(event.speaker || event.topic),
      speaker: event.speaker || "",
      topic: event.topic || "",
      status: event.status || "draft",
      cover_image: event.cover_image || "",
    });
    setCoverImageFile(null);
    setCoverImagePreview(event.cover_image ? getAssetUrl(event.cover_image) : "");
    setCoverImagePreviewIsVideo(isVideoUrl(event.cover_image ? getAssetUrl(event.cover_image) : ""));
    setCoverMediaInfo(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      toast.error("Judul event wajib diisi");
      return;
    }
    if (!isRoutineForm && !form.date) {
      toast.error("Tanggal event wajib diisi untuk event non-rutin");
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = buildEventFormData(form, coverImageFile);
      if (editingEvent) {
        await eventsAPI.updateEvent(editingEvent.id, payload);
        toast.success("Event berhasil diperbarui");
      } else {
        await eventsAPI.createEvent(payload);
        toast.success("Event berhasil dibuat");
      }
      broadcastEventsUpdated();
      setIsModalOpen(false);
      resetForm();
      await loadEvents(true);
    } catch (error) {
      logClientError("Gagal menyimpan event:", error);
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan event");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingEvent) return;
    try {
      setIsSubmitting(true);
      await eventsAPI.deleteEvent(deletingEvent.id);
      toast.success("Event berhasil dihapus");
      broadcastEventsUpdated();
      setDeletingEvent(null);
      await loadEvents(true);
    } catch (error) {
      logClientError("Gagal menghapus event:", error);
      toast.error(error instanceof Error ? error.message : "Gagal menghapus event");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openReviewsModal = async (event: AdminEventItem) => {
    try {
      setReviewingEvent(event);
      setEventReviews([]);
      setReviewSummary({ review_count: Number(event.review_count || 0), average_rating: Number(event.average_rating || 0) });
      const response = await eventsAPI.getEventReviewsAdmin(event.id);
      setEventReviews(Array.isArray(response?.reviews) ? response.reviews : []);
      setReviewSummary({
        review_count: Number(response?.summary?.review_count || 0),
        average_rating: Number(response?.summary?.average_rating || 0),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memuat review event");
    }
  };

  const handleMoveEvent = async (eventId: number, direction: "up" | "down") => {
    const currentIndex = events.findIndex((event) => event.id === eventId);
    if (currentIndex === -1) {
      return;
    }

    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= events.length) {
      return;
    }

    const nextEvents = [...events];
    const [movedEvent] = nextEvents.splice(currentIndex, 1);
    nextEvents.splice(targetIndex, 0, movedEvent);

    setEvents(nextEvents);

    try {
      setIsSubmitting(true);
      const response = await eventsAPI.reorderEvents(nextEvents.map((event) => event.id));
      setEvents(Array.isArray(response?.events) ? response.events : nextEvents);
      broadcastEventsUpdated();
      toast.success("Urutan event berhasil diperbarui");
    } catch (error) {
      setEvents(events);
      logClientError("Gagal mengubah urutan event:", error);
      toast.error(error instanceof Error ? error.message : "Gagal mengubah urutan event");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectCoverImage = (file: File | null) => {
    if (coverImagePreview.startsWith("blob:")) URL.revokeObjectURL(coverImagePreview);
    if (!file) {
      setCoverImageFile(null);
      setCoverImagePreview(form.cover_image ? getAssetUrl(form.cover_image) : "");
      setCoverImagePreviewIsVideo(isVideoUrl(form.cover_image ? getAssetUrl(form.cover_image) : ""));
      setCoverMediaInfo(null);
      return;
    }
    setIsProcessingCoverMedia(true);
    void prepareStandardMediaUpload(file)
      .then((preparedFile) => {
        const previewUrl = URL.createObjectURL(preparedFile.file);
        setCoverImageFile(preparedFile.file);
        setCoverMediaInfo(preparedFile);
        setCoverImagePreview(previewUrl);
        setCoverImagePreviewIsVideo(preparedFile.kind === "video");
        toast.success(preparedFile.note);
      })
      .catch((error) => {
        setCoverImageFile(null);
        setCoverMediaInfo(null);
        setCoverImagePreview(form.cover_image ? getAssetUrl(form.cover_image) : "");
        setCoverImagePreviewIsVideo(isVideoUrl(form.cover_image ? getAssetUrl(form.cover_image) : ""));
        toast.error(error instanceof Error ? error.message : "Gagal memproses media event");
      })
      .finally(() => {
        setIsProcessingCoverMedia(false);
      });
  };

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl text-[#8B0000] sm:text-2xl">Event</h2>
          <p className="text-gray-600">Kelola event biasa dan event rutin yang akan tampil di halaman public dan member.</p>
        </div>
        <Button onClick={openCreateModal} className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto">
          <Plus size={16} className="mr-2" />
          Tambah Event
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl border-amber-100 p-5 shadow-sm"><p className="text-sm text-[#8B2500]">Total Event</p><p className="mt-3 text-4xl font-bold text-[#8B0000]">{events.length}</p></Card>
        <Card className="rounded-2xl border-green-100 p-5 shadow-sm"><p className="text-sm text-[#8B2500]">Dipublikasikan</p><p className="mt-3 text-4xl font-bold text-green-600">{events.filter((event) => event.status === "published").length}</p></Card>
        <Card className="rounded-2xl border-yellow-100 p-5 shadow-sm"><p className="text-sm text-[#8B2500]">Draft</p><p className="mt-3 text-4xl font-bold text-yellow-600">{events.filter((event) => event.status === "draft").length}</p></Card>
        <Card className="rounded-2xl border-sky-100 p-5 shadow-sm"><p className="text-sm text-[#8B2500]">Mendatang / Rutin</p><p className="mt-3 text-4xl font-bold text-sky-600">{upcomingEvents}</p></Card>
      </div>

      <Card className="rounded-2xl border-amber-100 p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <Input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Cari judul, deskripsi, lokasi, atau tema event..." className="rounded-xl pl-10" />
          </div>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | EventStatus)} className="w-full rounded-xl border border-gray-200 px-4 py-3">
            <option value="all">Semua Status</option><option value="published">Dipublikasikan</option><option value="draft">Draft</option><option value="cancelled">Dibatalkan</option><option value="archived">Diarsipkan</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden rounded-2xl border-amber-100 p-0 shadow-sm">
        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-gray-500"><Loader2 className="mr-3 h-6 w-6 animate-spin text-[#F4A024]" />Memuat event dari database...</div>
        ) : filteredEvents.length === 0 ? (
          <div className="py-20 text-center text-gray-500">Belum ada event yang cocok.</div>
        ) : (
          <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredEvents.map((event) => (
              <Card key={event.id} className="rounded-2xl border border-amber-100 p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-lg text-[#8B0000]">{event.title}</h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {(event.category || "general")} | Urutan #{events.findIndex((item) => item.id === event.id) + 1}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:items-end">
                    {getStatusBadge(event.status)}
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        onClick={() => handleMoveEvent(event.id, "up")}
                        disabled={isSubmitting || events.findIndex((item) => item.id === event.id) === 0}
                        className="rounded-xl border border-gray-200 bg-white px-3 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        <ArrowUp size={16} />
                      </Button>
                      <Button
                        type="button"
                        onClick={() => handleMoveEvent(event.id, "down")}
                        disabled={isSubmitting || events.findIndex((item) => item.id === event.id) === events.length - 1}
                        className="rounded-xl border border-gray-200 bg-white px-3 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        <ArrowDown size={16} />
                      </Button>
                    </div>
                  </div>
                </div>
                <p className="mt-4 min-h-[48px] text-sm text-gray-600">{event.description || "Tidak ada deskripsi event."}</p>
                <div className="mt-4 space-y-2 text-sm text-gray-600">
                  <div className="flex items-start"><Calendar size={15} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" /><span>{formatEventDateOrRoutine(event)}</span></div>
                  <div className="flex items-start"><Clock size={15} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" /><span>{formatEventTimeRange(event)}</span></div>
                  <div className="flex items-start"><MapPin size={15} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" /><span>{event.location || "Lokasi belum diisi"}</span></div>
                  <div className="flex items-start"><UserRound size={15} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" /><span>{getSpeakerSummary(event)}</span></div>
                  <div className="flex items-start"><Users size={15} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" /><span>{getCapacitySummary(event)}</span></div>
                  <div className="flex items-start"><Star size={15} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" /><span>{event.review_count ? `${Number(event.average_rating || 0).toFixed(1)}/5 dari ${event.review_count} review` : "Belum ada review"}</span></div>
                </div>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" onClick={() => void openReviewsModal(event)} className="rounded-xl border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"><MessageSquareQuote size={16} className="mr-2" />Review</Button>
                  <Button type="button" onClick={() => openEditModal(event)} className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"><Edit size={16} className="mr-2" />Edit</Button>
                  <Button type="button" onClick={() => setDeletingEvent(event)} className="rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"><Trash2 size={16} className="mr-2" />Hapus</Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Dialog open={isModalOpen} onOpenChange={(open) => {
        setIsModalOpen(open);
        if (!open) resetForm();
      }}>
        <DialogContent className="flex max-h-[92vh] w-[min(96vw,960px)] max-w-[96vw] flex-col overflow-hidden rounded-2xl sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-[#8B0000]">{editingEvent ? "Edit Event" : "Tambah Event"}</DialogTitle>
            <DialogDescription>Event rutin tidak perlu tanggal spesifik. Kamu bisa pilih pola mingguan, tiap tanggal tertentu, atau minggu ke-berapa dalam sebulan.</DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1 sm:pr-2">
            <div className="space-y-4 pb-2">
              <div><Label>Judul</Label><Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className="rounded-xl" /></div>
              <div><Label>Deskripsi</Label><Textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className="rounded-xl" /></div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Kategori</Label>
                  <select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3">
                    <option value="general">Umum</option><option value="routine">Rutin</option><option value="ceremony">Upacara</option><option value="dharma_talk">Dharma Talk</option><option value="meditation">Meditasi</option><option value="youth">Pemuda</option><option value="social">Sosial</option>
                  </select>
                </div>
                <div>
                  <Label>Status</Label>
                  <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as EventStatus }))} className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3">
                    <option value="draft">Draft</option><option value="published">Dipublikasikan</option><option value="cancelled">Dibatalkan</option><option value="archived">Diarsipkan</option>
                  </select>
                </div>
              </div>

              {isRoutineForm ? (
                <div className="space-y-4 rounded-2xl border border-amber-100 bg-[#FCFAF3] p-4">
                  <div>
                    <Label>Pola Event Rutin</Label>
                    <select value={form.routine_type} onChange={(event) => setForm((current) => ({ ...current, routine_type: event.target.value as RoutineType }))} className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-4 py-3">
                      <option value="weekly">Setiap hari tertentu</option><option value="monthly_date">Setiap tanggal tertentu</option><option value="monthly_weekday">Setiap minggu ke-berapa dalam sebulan</option>
                    </select>
                  </div>
                  {form.routine_type === "weekly" ? (
                    <div>
                      <Label>Hari</Label>
                      <select value={form.day_of_week} onChange={(event) => setForm((current) => ({ ...current, day_of_week: event.target.value }))} className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-4 py-3">
                        {DAY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                  ) : null}
                  {form.routine_type === "monthly_date" ? (
                    <div><Label>Tiap Tanggal Berapa</Label><Input type="number" min={1} max={31} value={form.day_of_month} onChange={(event) => setForm((current) => ({ ...current, day_of_month: event.target.value }))} className="rounded-xl bg-white" /></div>
                  ) : null}
                  {form.routine_type === "monthly_weekday" ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label>Minggu Ke-Berapa</Label>
                        <select value={form.week_of_month} onChange={(event) => setForm((current) => ({ ...current, week_of_month: event.target.value }))} className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-4 py-3">
                          {WEEK_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label>Hari</Label>
                        <select value={form.day_of_week} onChange={(event) => setForm((current) => ({ ...current, day_of_week: event.target.value }))} className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-4 py-3">
                          {DAY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </div>
                    </div>
                  ) : null}
                  <p className="text-xs text-gray-500">Contoh: `Setiap Minggu`, `Setiap tanggal 15`, atau `Setiap minggu ke-2 Minggu`.</p>
                </div>
              ) : (
                <div><Label>Tanggal</Label><Input type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} className="rounded-xl" /></div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div><Label>Jam Mulai</Label><Input type="time" value={form.start_time} onChange={(event) => setForm((current) => ({ ...current, start_time: event.target.value }))} className="rounded-xl" /></div>
                <div className="space-y-3 sm:col-span-2">
                  <label className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
                    <Checkbox checked={form.end_time_mode === "until_finished"} onCheckedChange={(checked) => setForm((current) => ({ ...current, end_time_mode: Boolean(checked) ? "until_finished" : "fixed", end_time: Boolean(checked) ? "" : current.end_time }))} />
                    <span className="text-sm text-gray-700">Jam selesai pakai format `- selesai`</span>
                  </label>
                  {form.end_time_mode === "fixed" ? (
                    <div><Label>Jam Selesai</Label><Input type="time" value={form.end_time} onChange={(event) => setForm((current) => ({ ...current, end_time: event.target.value }))} className="rounded-xl" /></div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Event akan tampil sebagai `jam mulai - selesai`.</div>
                  )}
                </div>
              </div>

              <div><Label>Lokasi</Label><Input value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} className="rounded-xl" /></div>

              <div className="space-y-3 rounded-2xl border border-red-100 bg-red-50/60 p-4">
                <label className="flex items-center gap-3">
                  <Checkbox checked={form.is_holiday} onCheckedChange={(checked) => setForm((current) => ({ ...current, is_holiday: Boolean(checked) }))} />
                  <span className="text-sm text-red-800">Tandai ini sebagai data libur, bukan sesi absensi</span>
                </label>
                {form.is_holiday ? (
                  <div>
                    <Label>Catatan Libur</Label>
                    <Input value={form.holiday_note} onChange={(event) => setForm((current) => ({ ...current, holiday_note: event.target.value }))} className="rounded-xl bg-white" placeholder="Contoh: Libur nasional / vihara tutup / kebaktian ditiadakan" />
                  </div>
                ) : (
                  <p className="text-xs text-red-700/80">Kalau dicentang, data ini hanya tampil sebagai info libur dan alasan liburnya, bukan untuk absensi.</p>
                )}
              </div>

              <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
                <label className="flex items-center gap-3"><Checkbox checked={form.has_speaker} onCheckedChange={(checked) => setForm((current) => ({ ...current, has_speaker: Boolean(checked) }))} /><span className="text-sm text-gray-700">Event ini ada speaker / pembicara</span></label>
                {form.has_speaker ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div><Label>Nama Speaker</Label><Input value={form.speaker} onChange={(event) => setForm((current) => ({ ...current, speaker: event.target.value }))} className="rounded-xl" disabled={form.is_holiday} /></div>
                    <div><Label>Tema yang Dibawakan</Label><Input value={form.topic} onChange={(event) => setForm((current) => ({ ...current, topic: event.target.value }))} className="rounded-xl" disabled={form.is_holiday} /></div>
                  </div>
                ) : <p className="text-xs text-gray-500">Kalau tidak dicentang, event akan tampil tanpa info speaker khusus.</p>}
              </div>

              <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
                <label className="flex items-center gap-3"><Checkbox checked={form.use_capacity} onCheckedChange={(checked) => setForm((current) => ({ ...current, use_capacity: Boolean(checked) }))} /><span className="text-sm text-gray-700">Batasi kapasitas peserta</span></label>
                {form.use_capacity ? <div><Label>Kapasitas</Label><Input type="number" value={form.capacity} onChange={(event) => setForm((current) => ({ ...current, capacity: event.target.value }))} className="rounded-xl" disabled={form.is_holiday} /></div> : <p className="text-xs text-gray-500">Kalau tidak dicentang, event dianggap terbuka tanpa batas kapasitas khusus.</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Minimum Peserta</Label>
                    <Input
                      type="number"
                      min={1}
                      value={form.minimum_participants}
                      onChange={(event) => setForm((current) => ({ ...current, minimum_participants: event.target.value }))}
                      className="rounded-xl"
                      disabled={form.is_holiday}
                      placeholder="Opsional"
                    />
                    <p className="mt-2 text-xs text-gray-500">Isi jika event butuh jumlah minimal peserta untuk berjalan.</p>
                  </div>
                  <div className="space-y-3 rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
                    <label className="flex items-center gap-3">
                      <Checkbox
                        checked={form.hide_participant_count}
                        onCheckedChange={(checked) => setForm((current) => ({ ...current, hide_participant_count: Boolean(checked) }))}
                      />
                      <span className="text-sm text-amber-900">Sembunyikan jumlah peserta</span>
                    </label>
                    <p className="text-xs text-amber-800/80">Kalau dicentang, member/public tidak akan lihat jumlah peserta yang sudah daftar.</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-amber-100 bg-[#FCFAF3] p-4">
                <div>
                  <Label>Upload Cover Image</Label>
                  <Input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/webm"
                    onChange={(event) => {
                      handleSelectCoverImage(event.target.files?.[0] || null);
                      event.currentTarget.value = "";
                    }}
                    className="mt-2 rounded-xl bg-white"
                  />
                  <p className="mt-2 text-xs text-gray-500">Gambar akan dikompresi otomatis. Video MP4/WEBM akan diupload langsung tanpa kompresi browser.</p>
                  {isProcessingCoverMedia ? (
                    <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                      Sedang memproses media...
                    </div>
                  ) : null}
                  {coverMediaInfo ? (
                    <div className="mt-3 rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm text-[#8B2500]">
                      <p>Ukuran asli: <span className="font-semibold">{coverMediaInfo.originalSizeLabel}</span></p>
                      <p>Ukuran upload: <span className="font-semibold">{coverMediaInfo.finalSizeLabel}</span></p>
                      <p className="mt-1 text-xs text-gray-500">{coverMediaInfo.note}</p>
                    </div>
                  ) : null}
                </div>
                {coverImagePreview ? (
                  <div className="overflow-hidden rounded-2xl border border-amber-100 bg-white">
                    {coverImagePreviewIsVideo ? (
                      <video src={coverImagePreview} className="h-48 w-full object-cover" controls muted playsInline />
                    ) : (
                      <img src={coverImagePreview} alt="Preview cover event" className="h-48 w-full object-cover" />
                    )}
                  </div>
                ) : null}
                <div>
                  <Label>Cover Media URL</Label>
                  <Input value={form.cover_image} onChange={(event) => setForm((current) => ({ ...current, cover_image: event.target.value }))} className="rounded-xl bg-white" placeholder="/uploads/... atau https://..." />
                  <p className="mt-2 text-xs text-gray-500">Bisa pakai direct image URL atau direct video URL. Link post Instagram biasa tetap tidak cocok karena bukan file media langsung.</p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button type="button" onClick={() => setIsModalOpen(false)} className="w-full rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 sm:w-auto">Batal</Button>
            <Button type="button" onClick={handleSubmit} disabled={isSubmitting || isProcessingCoverMedia} className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto">
              {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Menyimpan...</> : editingEvent ? "Simpan Perubahan" : "Buat Event"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingEvent} onOpenChange={() => setDeletingEvent(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#8B0000]">Hapus event?</AlertDialogTitle>
            <AlertDialogDescription>Event <span className="font-medium">"{deletingEvent?.title}"</span> akan dihapus dari content manager.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="rounded-xl bg-red-600 text-white hover:bg-red-700">Hapus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!reviewingEvent} onOpenChange={(open) => !open && setReviewingEvent(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-[#8B0000]">Review Event</DialogTitle>
            <DialogDescription>
              {reviewingEvent?.title || "Event"} | {reviewSummary.review_count} review | Rating rata-rata {Number(reviewSummary.average_rating || 0).toFixed(1)}/5
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {eventReviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                Belum ada review untuk event ini.
              </div>
            ) : (
              eventReviews.map((review) => (
                <div key={review.id} className="rounded-2xl border border-amber-100 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{review.full_name}</p>
                      <p className="text-sm text-gray-500">{review.email}</p>
                    </div>
                    <div className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700">
                      {review.rating}/5
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-700">{review.comment || "-"}</p>
                  <p className="mt-3 text-xs text-gray-500">Update terakhir {review.updated_at ? new Date(review.updated_at).toLocaleString("id-ID") : "-"}</p>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
