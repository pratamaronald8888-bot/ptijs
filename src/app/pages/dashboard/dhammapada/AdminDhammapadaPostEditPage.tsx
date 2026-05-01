import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarClock, Loader2, Save } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import type { AdminDhammapadaPost, AdminDhammapadaPostStatus } from "../../../../services/dhammapada-admin";
import {
  getDhammapadaAdminPostById,
  getPersistedAdminDhammapadaPost,
  persistAdminDhammapadaPost,
  scheduleAdminDhammapadaPost,
  updateAdminDhammapadaPost,
} from "../../../../services/dhammapada-admin";
import DhammapadaStatusBadge from "../../../components/dhammapada/DhammapadaStatusBadge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Skeleton } from "../../../components/ui/skeleton";
import { Textarea } from "../../../components/ui/textarea";

type LocationState = {
  post?: AdminDhammapadaPost;
};

const postStatusOptions: Array<{ value: AdminDhammapadaPostStatus; label: string }> = [
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Scheduled" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
];

const toDateTimeLocalValue = (value?: string | null) => {
  if (!value) {
    return "";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  const timezoneOffset = parsed.getTimezoneOffset() * 60000;
  return new Date(parsed.getTime() - timezoneOffset).toISOString().slice(0, 16);
};

const formatMetaTime = (value?: string | null) => {
  if (!value) {
    return "-";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(parsed);
};

const applyPostToForm = (
  nextPost: AdminDhammapadaPost,
  setters: {
    setPost: (value: AdminDhammapadaPost) => void;
    setTitleOverride: (value: string) => void;
    setReflectionText: (value: string) => void;
    setStatus: (value: AdminDhammapadaPostStatus) => void;
    setScheduleAt: (value: string) => void;
  }
) => {
  setters.setPost(nextPost);
  setters.setTitleOverride(nextPost.title_override || "");
  setters.setReflectionText(nextPost.caption || "");
  setters.setStatus(nextPost.status);
  setters.setScheduleAt(toDateTimeLocalValue(nextPost.scheduled_for));
  persistAdminDhammapadaPost(nextPost);
};

export default function AdminDhammapadaPostEditPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const locationState = (location.state as LocationState | null) || null;
  const persistedPost = id ? getPersistedAdminDhammapadaPost(id) : null;
  const optimisticPost = locationState?.post || persistedPost || null;

  const [post, setPost] = useState<AdminDhammapadaPost | null>(optimisticPost);
  const [titleOverride, setTitleOverride] = useState(optimisticPost?.title_override || "");
  const [reflectionText, setReflectionText] = useState(optimisticPost?.caption || "");
  const [status, setStatus] = useState<AdminDhammapadaPostStatus>(optimisticPost?.status || "draft");
  const [scheduleAt, setScheduleAt] = useState(toDateTimeLocalValue(optimisticPost?.scheduled_for));
  const [loading, setLoading] = useState(!optimisticPost);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const postId = Number(id || 0);
    if (!postId) {
      setLoadError("ID post Dhammapada tidak valid.");
      setLoading(false);
      return () => {
        isMounted = false;
      };
    }

    if (locationState?.post) {
      applyPostToForm(locationState.post, {
        setPost,
        setTitleOverride,
        setReflectionText,
        setStatus,
        setScheduleAt,
      });
    } else if (persistedPost) {
      applyPostToForm(persistedPost, {
        setPost,
        setTitleOverride,
        setReflectionText,
        setStatus,
        setScheduleAt,
      });
    }

    const loadPost = async () => {
      try {
        setLoading(true);
        setLoadError(null);
        const fetchedPost = await getDhammapadaAdminPostById(postId);
        if (!isMounted) {
          return;
        }

        applyPostToForm(fetchedPost, {
          setPost,
          setTitleOverride,
          setReflectionText,
          setStatus,
          setScheduleAt,
        });
      } catch (error) {
        if (!isMounted) {
          return;
        }

        const message = error instanceof Error ? error.message : "Gagal memuat data post Dhammapada.";
        setLoadError(message);
        if (!optimisticPost) {
          setPost(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void loadPost();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const previewTitle = useMemo(() => {
    if (!post) {
      return "";
    }

    return titleOverride.trim() || post.story_title || `Dhammapada Ayat ${post.verse_label || post.verse_number}`;
  }, [post, titleOverride]);

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!post) {
      toast.error("Data post belum tersedia.");
      return;
    }

    try {
      setSaving(true);
      const updatedPost = await updateAdminDhammapadaPost(post.id, {
        title_override: titleOverride.trim() || null,
        caption: reflectionText.trim() || null,
        status,
        scheduled_for: scheduleAt || null,
      });

      applyPostToForm(updatedPost, {
        setPost,
        setTitleOverride,
        setReflectionText,
        setStatus,
        setScheduleAt,
      });
      setLoadError(null);
      toast.success("Post Dhammapada berhasil diperbarui.");
      navigate(`/admin/dhammapada/posts/${updatedPost.id}/edit`, {
        replace: true,
        state: {
          post: updatedPost,
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui post.");
    } finally {
      setSaving(false);
    }
  };

  const handleSchedule = async () => {
    if (!post) {
      toast.error("Data post belum tersedia.");
      return;
    }

    if (!scheduleAt) {
      toast.error("Isi jadwal publikasi dulu sebelum scheduling.");
      return;
    }

    try {
      setScheduling(true);
      const scheduledPost = await scheduleAdminDhammapadaPost({
        post_id: post.id,
        scheduled_for: scheduleAt,
      });

      applyPostToForm(scheduledPost, {
        setPost,
        setTitleOverride,
        setReflectionText,
        setStatus,
        setScheduleAt,
      });
      setLoadError(null);
      toast.success("Post Dhammapada berhasil dijadwalkan.");
      navigate(`/admin/dhammapada/posts/${scheduledPost.id}/edit`, {
        replace: true,
        state: {
          post: scheduledPost,
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menjadwalkan post.");
    } finally {
      setScheduling(false);
    }
  };

  if (loading && !post) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-10 w-48 rounded-xl" />
          <Skeleton className="h-40 rounded-[28px]" />
        </div>
        <div className="grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(340px,0.8fr)]">
          <Skeleton className="h-[440px] rounded-3xl" />
          <div className="space-y-6">
            <Skeleton className="h-[320px] rounded-3xl" />
            <Skeleton className="h-[220px] rounded-3xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="space-y-6">
        <Button asChild className="rounded-xl border border-amber-200 bg-white text-[#8B2500] hover:bg-amber-50">
          <Link to="/admin/dhammapada/library">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali ke Library
          </Link>
        </Button>

        <Card className="rounded-3xl border-amber-100 shadow-sm">
          <CardContent className="space-y-4 p-8 text-center">
            <p className="text-2xl text-[#8B2500]">Post Dhammapada tidak tersedia</p>
            <p className="text-sm leading-6 text-gray-600">
              {loadError || "Post ini tidak ditemukan atau belum bisa dimuat dari backend testing."}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild className="rounded-xl bg-[#8B2500] text-white hover:bg-[#6f1e00]">
                <Link to="/admin/dhammapada/library">Buka Library</Link>
              </Button>
              <Button
                type="button"
                onClick={() => void navigate(0)}
                className="rounded-xl border border-amber-200 bg-white text-[#8B2500] hover:bg-amber-50"
              >
                Coba Lagi
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Button asChild className="rounded-xl border border-amber-200 bg-white text-[#8B2500] hover:bg-amber-50">
          <Link to="/admin/dhammapada/library">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali ke Library
          </Link>
        </Button>
        <div className="rounded-[28px] border border-amber-100 bg-gradient-to-br from-[#FFF7E4] via-white to-[#F9F3E8] p-6 shadow-sm">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-700">Admin Dhammapada</p>
          <h1 className="mt-2 text-3xl text-[#8B2500]">Edit Post Dhammapada</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
            Perbarui judul, refleksi, dan status post. Gunakan tombol schedule untuk menjadwalkan publikasi harian tanpa menyentuh data production.
          </p>
          {loadError ? (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Data awal sempat ditampilkan dari cache lokal, lalu refresh backend gagal: {loadError}
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(340px,0.8fr)]">
        <Card className="rounded-3xl border-amber-100 shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl text-[#8B2500]">Detail Post #{post.id}</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={handleSave}>
              <div className="space-y-2">
                <Label htmlFor="title-override">Title override</Label>
                <Input
                  id="title-override"
                  value={titleOverride}
                  onChange={(event) => setTitleOverride(event.target.value)}
                  placeholder="Judul yang tampil di post admin"
                  className="rounded-xl border-amber-100"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="reflection-text">Reflection text opsional</Label>
                <Textarea
                  id="reflection-text"
                  value={reflectionText}
                  onChange={(event) => setReflectionText(event.target.value)}
                  placeholder="Catatan refleksi admin. Disimpan ke field caption di backend."
                  className="min-h-36 rounded-2xl border-amber-100"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="status">Status post</Label>
                  <select
                    id="status"
                    value={status}
                    onChange={(event) => setStatus(event.target.value as AdminDhammapadaPostStatus)}
                    className="w-full rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm"
                  >
                    {postStatusOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="schedule-at">Schedule post</Label>
                  <Input
                    id="schedule-at"
                    type="datetime-local"
                    value={scheduleAt}
                    onChange={(event) => setScheduleAt(event.target.value)}
                    className="rounded-xl border-amber-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#8B2500] text-white hover:bg-[#6f1e00]"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Simpan Perubahan
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleSchedule()}
                  disabled={scheduling}
                  className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                >
                  {scheduling ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Menjadwalkan...
                    </>
                  ) : (
                    <>
                      <CalendarClock className="mr-2 h-4 w-4" />
                      Schedule Post
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-3xl border-amber-100 shadow-sm">
            <CardHeader>
              <CardTitle className="text-xl text-[#8B2500]">Ringkasan Verse</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
                  Bab {post.chapter_number}
                </span>
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700">
                  Ayat {post.verse_number}
                </span>
                {post.canonical_verse_number ? (
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-stone-700 shadow-sm">
                    Kanonis {post.canonical_verse_number}
                  </span>
                ) : null}
                <DhammapadaStatusBadge status={post.story_status || "failed"} />
              </div>

              <div>
                <p className="text-sm text-gray-500">{post.chapter_title}</p>
                <h2 className="mt-1 text-2xl text-[#8B0000]">{previewTitle}</h2>
              </div>

              <div className="rounded-2xl bg-[#FCFAF3] p-5 text-sm leading-7 text-gray-700">
                {post.verse_text}
              </div>

              {post.story_title ? (
                <div className="rounded-2xl border border-amber-100 bg-white p-5">
                  <p className="text-sm font-medium text-[#8B2500]">Judul cerita sumber</p>
                  <p className="mt-2 text-sm leading-6 text-gray-700">{post.story_title}</p>
                </div>
              ) : null}

              {post.story_has_fallback_link ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  Cerita utama belum lengkap. Frontend public tetap akan menerima fallback link ke sumber cerita.
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-amber-100 shadow-sm">
            <CardHeader>
              <CardTitle className="text-xl text-[#8B2500]">Metadata Operasional</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-gray-700">
              <div className="flex items-center justify-between gap-4 border-b border-amber-50 pb-3">
                <span className="text-gray-500">Status aktif</span>
                <span className="font-medium text-[#8B2500]">{post.status}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-amber-50 pb-3">
                <span className="text-gray-500">Scheduled for</span>
                <span>{formatMetaTime(post.scheduled_for)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-amber-50 pb-3">
                <span className="text-gray-500">Published at</span>
                <span>{formatMetaTime(post.published_at)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-amber-50 pb-3">
                <span className="text-gray-500">Story source</span>
                <span>{post.story_source_name || "-"}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-amber-50 pb-3">
                <span className="text-gray-500">Fallback link</span>
                <span className="max-w-[220px] truncate text-right">{post.story_fallback_url || "-"}</span>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-amber-50 pb-3">
                <span className="text-gray-500">Dibuat</span>
                <span>{formatMetaTime(post.created_at)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-gray-500">Terakhir diupdate</span>
                <span>{formatMetaTime(post.updated_at)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
