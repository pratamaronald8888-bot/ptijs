import { useEffect, useState } from "react";
import { EyeOff, RefreshCcw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  getAdminDhammapadaComments,
  getAdminDhammapadaReflections,
  moderateAdminDhammapadaComment,
  moderateAdminDhammapadaReflection,
  type AdminModerationComment,
  type AdminModerationReflection,
} from "../../../../services/dhammapada-admin";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Skeleton } from "../../../components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../components/ui/tabs";

const moderationStatuses = [
  { value: "", label: "Semua status" },
  { value: "active", label: "Active" },
  { value: "hidden", label: "Hidden" },
  { value: "deleted", label: "Deleted" },
];

const formatDateTime = (value?: string | null) => {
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

export default function AdminDhammapadaModerationPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [postIdFilter, setPostIdFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<AdminModerationComment[]>([]);
  const [reflections, setReflections] = useState<AdminModerationReflection[]>([]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [commentsResponse, reflectionsResponse] = await Promise.all([
        getAdminDhammapadaComments({
          status: statusFilter || undefined,
          post_id: postIdFilter || undefined,
        }),
        getAdminDhammapadaReflections({
          status: statusFilter || undefined,
          post_id: postIdFilter || undefined,
        }),
      ]);

      setComments(Array.isArray(commentsResponse.items) ? commentsResponse.items : []);
      setReflections(Array.isArray(reflectionsResponse.items) ? reflectionsResponse.items : []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memuat moderasi Dhammapada.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [statusFilter]);

  const applyCommentModeration = async (commentId: number, status: "active" | "hidden" | "deleted") => {
    try {
      await moderateAdminDhammapadaComment(commentId, status);
      setComments((current) => current.map((item) => (item.id === commentId ? { ...item, status } : item)));
      toast.success("Moderasi komentar berhasil diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui komentar.");
    }
  };

  const applyReflectionModeration = async (reflectionId: number, status: "active" | "hidden" | "deleted") => {
    try {
      await moderateAdminDhammapadaReflection(reflectionId, status);
      setReflections((current) => current.map((item) => (item.id === reflectionId ? { ...item, status } : item)));
      toast.success("Moderasi refleksi berhasil diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui refleksi.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-[28px] border border-amber-100 bg-gradient-to-br from-[#FFF8E6] via-white to-[#F9F4EA] p-6 shadow-sm lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-700">Moderasi Dhammapada</p>
          <h1 className="text-3xl text-[#8B2500]">Komentar dan refleksi pengguna</h1>
          <p className="max-w-3xl text-sm leading-6 text-gray-600">
            Admin bisa melihat interaksi text-only, lalu menandai komentar atau refleksi sebagai active, hidden, atau deleted tanpa menyentuh konten inti Dhammapada.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Input
            value={postIdFilter}
            onChange={(event) => setPostIdFilter(event.target.value)}
            placeholder="Filter post_id"
            className="w-44 rounded-xl border-amber-100 bg-white"
          />
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm"
          >
            {moderationStatuses.map((option) => (
              <option key={option.value || "all"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Button type="button" onClick={() => void loadData()} className="rounded-xl bg-[#8B2500] text-white hover:bg-[#6f1e00]">
            <RefreshCcw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      <Tabs defaultValue="comments" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 rounded-2xl bg-[#F7F0E2]">
          <TabsTrigger value="comments" className="rounded-2xl">Komentar</TabsTrigger>
          <TabsTrigger value="reflections" className="rounded-2xl">Refleksi</TabsTrigger>
        </TabsList>

        <TabsContent value="comments">
          <Card className="rounded-3xl border-amber-100 shadow-sm">
            <CardHeader>
              <CardTitle className="text-xl text-[#8B2500]">Daftar komentar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-28 rounded-2xl" />)
              ) : comments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-sm text-gray-500">
                  Belum ada komentar yang cocok dengan filter ini.
                </div>
              ) : (
                comments.map((comment) => (
                  <div key={comment.id} className="rounded-2xl border border-amber-100 bg-[#FFFDFC] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-medium text-[#8B2500]">{comment.author_name}</p>
                        <p className="text-sm text-gray-500">
                          Post #{comment.post_id} · Bab {comment.chapter_number} · Ayat {comment.verse_label || comment.verse_number}
                        </p>
                      </div>
                      <span className="text-xs text-gray-500">{formatDateTime(comment.created_at)}</span>
                    </div>
                    <p className="mt-3 whitespace-pre-line text-sm leading-7 text-gray-700">{comment.content}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button type="button" onClick={() => void applyCommentModeration(comment.id, "active")} className="rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
                        <ShieldCheck className="mr-2 h-4 w-4" />
                        Aktifkan
                      </Button>
                      <Button type="button" onClick={() => void applyCommentModeration(comment.id, "hidden")} className="rounded-xl bg-amber-500 text-white hover:bg-amber-600">
                        <EyeOff className="mr-2 h-4 w-4" />
                        Hide
                      </Button>
                      <Button type="button" onClick={() => void applyCommentModeration(comment.id, "deleted")} className="rounded-xl bg-red-600 text-white hover:bg-red-700">
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reflections">
          <Card className="rounded-3xl border-amber-100 shadow-sm">
            <CardHeader>
              <CardTitle className="text-xl text-[#8B2500]">Daftar refleksi</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-32 rounded-2xl" />)
              ) : reflections.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-sm text-gray-500">
                  Belum ada refleksi yang cocok dengan filter ini.
                </div>
              ) : (
                reflections.map((reflection) => (
                  <div key={reflection.id} className="rounded-2xl border border-amber-100 bg-[#FFFDFC] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-medium text-[#8B2500]">{reflection.author_name}</p>
                        <p className="text-sm text-gray-500">
                          Post #{reflection.post_id} · Bab {reflection.chapter_number} · Ayat {reflection.verse_label || reflection.verse_number}
                        </p>
                      </div>
                      <span className="text-xs text-gray-500">{formatDateTime(reflection.created_at)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-[#F7F0E2] px-3 py-1 text-[#8B2500]">
                        {reflection.is_public ? "Publik" : "Private"}
                      </span>
                      {reflection.is_anonymous ? (
                        <span className="rounded-full bg-[#EEF4FF] px-3 py-1 text-[#3154A3]">Anonymous</span>
                      ) : null}
                      <span className="rounded-full bg-white px-3 py-1 text-gray-600">Status: {reflection.status}</span>
                    </div>
                    <p className="mt-3 whitespace-pre-line text-sm leading-7 text-gray-700">{reflection.content}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button type="button" onClick={() => void applyReflectionModeration(reflection.id, "active")} className="rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
                        <ShieldCheck className="mr-2 h-4 w-4" />
                        Aktifkan
                      </Button>
                      <Button type="button" onClick={() => void applyReflectionModeration(reflection.id, "hidden")} className="rounded-xl bg-amber-500 text-white hover:bg-amber-600">
                        <EyeOff className="mr-2 h-4 w-4" />
                        Hide
                      </Button>
                      <Button type="button" onClick={() => void applyReflectionModeration(reflection.id, "deleted")} className="rounded-xl bg-red-600 text-white hover:bg-red-700">
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
