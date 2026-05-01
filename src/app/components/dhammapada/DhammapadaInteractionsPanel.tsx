import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Loader2, Lock, MessageCircleMore, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { authAPI } from "../../../services/api";
import {
  createDhammapadaComment,
  createDhammapadaReflection,
  getDhammapadaComments,
  getMyDhammapadaReflections,
  getPublicDhammapadaReflections,
  type DhammapadaComment,
  type DhammapadaReflection,
} from "../../../services/dhammapada";
import { useCurrentUserProfile } from "../../lib/current-user";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Checkbox } from "../ui/checkbox";
import { Skeleton } from "../ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Textarea } from "../ui/textarea";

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

export default function DhammapadaInteractionsPanel({
  postId,
}: {
  postId?: number | null;
}) {
  const currentUser = useCurrentUserProfile();
  const hasSession = authAPI.hasUsableSession();
  const canSubmit = hasSession && ["member", "admin"].includes(currentUser.role);

  const [comments, setComments] = useState<DhammapadaComment[]>([]);
  const [publicReflections, setPublicReflections] = useState<DhammapadaReflection[]>([]);
  const [myReflections, setMyReflections] = useState<DhammapadaReflection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [commentText, setCommentText] = useState("");
  const [reflectionText, setReflectionText] = useState("");
  const [isPublicReflection, setIsPublicReflection] = useState(true);
  const [isAnonymousReflection, setIsAnonymousReflection] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [submittingReflection, setSubmittingReflection] = useState(false);

  const visibleMyReflections = useMemo(
    () => myReflections.filter((item) => !publicReflections.some((publicItem) => publicItem.id === item.id)),
    [myReflections, publicReflections]
  );

  const loadInteractions = async () => {
    if (!postId) {
      setLoading(false);
      setError("");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const [commentsResponse, publicReflectionsResponse] = await Promise.all([
        getDhammapadaComments(postId),
        getPublicDhammapadaReflections(postId),
      ]);

      setComments(Array.isArray(commentsResponse.items) ? commentsResponse.items : []);
      setPublicReflections(Array.isArray(publicReflectionsResponse.items) ? publicReflectionsResponse.items : []);

      if (canSubmit) {
        try {
          const myResponse = await getMyDhammapadaReflections(postId);
          setMyReflections(Array.isArray(myResponse.items) ? myResponse.items : []);
        } catch {
          setMyReflections([]);
        }
      } else {
        setMyReflections([]);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Interaksi Dhammapada belum bisa dimuat.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInteractions();
  }, [postId, canSubmit]);

  const handleSubmitComment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!postId) {
      return;
    }

    if (!commentText.trim()) {
      toast.error("Isi komentar dulu sebelum mengirim.");
      return;
    }

    try {
      setSubmittingComment(true);
      const createdComment = await createDhammapadaComment(postId, {
        content: commentText.trim(),
      });

      setComments((current) => [createdComment, ...current]);
      setCommentText("");
      toast.success("Komentar berhasil dikirim.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengirim komentar.");
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSubmitReflection = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!postId) {
      return;
    }

    if (!reflectionText.trim()) {
      toast.error("Isi refleksi dulu sebelum menyimpan.");
      return;
    }

    try {
      setSubmittingReflection(true);
      const createdReflection = await createDhammapadaReflection(postId, {
        content: reflectionText.trim(),
        is_public: isPublicReflection,
        is_anonymous: isPublicReflection ? isAnonymousReflection : false,
      });

      setReflectionText("");
      setIsPublicReflection(true);
      setIsAnonymousReflection(false);
      setMyReflections((current) => [createdReflection, ...current]);
      if (createdReflection.is_public && createdReflection.status === "active") {
        setPublicReflections((current) => [
          {
            ...createdReflection,
            author_name: createdReflection.is_anonymous ? "Anonymous" : createdReflection.author_name,
          },
          ...current,
        ]);
      }
      toast.success("Refleksi berhasil disimpan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan refleksi.");
    } finally {
      setSubmittingReflection(false);
    }
  };

  if (!postId) {
    return (
      <Card className="rounded-[2rem] border-[#E6D7BF] bg-white/95 shadow-sm">
        <CardContent className="space-y-3 p-6">
          <p className="text-sm uppercase tracking-[0.28em] text-[#A66C2C]">Interaksi</p>
          <h2 className="text-2xl text-[#8B2500]">Komentar dan refleksi</h2>
          <p className="text-sm leading-7 text-gray-600">
            Interaksi akan terbuka ketika bacaan harian berasal dari post Dhammapada yang sudah dijadwalkan admin. Saat ini halaman ini masih menampilkan rotasi fallback.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-[2rem] border-[#E6D7BF] bg-white/95 shadow-sm">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.28em] text-[#A66C2C]">Interaksi Komunitas</p>
            <CardTitle className="mt-2 text-2xl text-[#8B2500]">Komentar dan refleksi</CardTitle>
          </div>
          <Badge className="rounded-full border border-[#E8D8B7] bg-[#FFF7E8] px-3 py-1 text-[#8B2500]">
            Post #{postId}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-24 rounded-2xl" />
            <Skeleton className="h-24 rounded-2xl" />
          </div>
        ) : error ? (
          <div className="rounded-[1.5rem] border border-amber-200 bg-amber-50 p-5 text-sm leading-7 text-amber-800">
            {error}
          </div>
        ) : (
          <Tabs defaultValue="comments" className="space-y-6">
            <TabsList className="grid w-full grid-cols-2 rounded-2xl bg-[#F7F0E2]">
              <TabsTrigger value="comments" className="rounded-2xl">Komentar</TabsTrigger>
              <TabsTrigger value="reflections" className="rounded-2xl">Refleksi</TabsTrigger>
            </TabsList>

            <TabsContent value="comments" className="space-y-5">
              {canSubmit ? (
                <form className="space-y-3 rounded-[1.5rem] bg-[#FCF7EE] p-5" onSubmit={handleSubmitComment}>
                  <p className="text-sm font-medium text-[#8B2500]">Tulis komentar singkat</p>
                  <Textarea
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                    placeholder="Bagikan tanggapan singkat Anda terhadap bacaan hari ini."
                    className="min-h-28 rounded-2xl border-[#E2D4BC] bg-white"
                  />
                  <div className="flex justify-end">
                    <Button type="submit" disabled={submittingComment} className="rounded-full bg-[#8B2500] text-white hover:bg-[#6f1e00]">
                      {submittingComment ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Mengirim...
                        </>
                      ) : (
                        "Kirim komentar"
                      )}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="rounded-[1.5rem] border border-[#E7D9C1] bg-[#FCF7EE] p-5 text-sm leading-7 text-gray-600">
                  <div className="flex items-center gap-2 text-[#8B2500]">
                    <Lock className="h-4 w-4" />
                    <span className="font-medium">Login sebagai member atau admin untuk menulis komentar.</span>
                  </div>
                  <Button asChild className="mt-4 rounded-full bg-[#8B2500] text-white hover:bg-[#6f1e00]">
                    <Link to="/login">Masuk untuk berinteraksi</Link>
                  </Button>
                </div>
              )}

              <div className="space-y-4">
                {comments.length === 0 ? (
                  <div className="rounded-[1.5rem] border border-dashed border-[#E3D6BF] p-5 text-sm text-gray-500">
                    Belum ada komentar untuk post ini.
                  </div>
                ) : (
                  comments.map((comment) => (
                    <div key={comment.id} className="rounded-[1.5rem] border border-[#E9DFC9] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-[#8B2500]">
                          <MessageCircleMore className="h-4 w-4" />
                          <span className="font-medium">{comment.author_name}</span>
                        </div>
                        <span className="text-xs text-gray-500">{formatDateTime(comment.created_at)}</span>
                      </div>
                      <p className="mt-3 whitespace-pre-line text-sm leading-7 text-gray-700">{comment.content}</p>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>

            <TabsContent value="reflections" className="space-y-5">
              {canSubmit ? (
                <form className="space-y-4 rounded-[1.5rem] bg-[#FCF7EE] p-5" onSubmit={handleSubmitReflection}>
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-[#8B2500]">Tulis refleksi pribadi</p>
                    <Textarea
                      value={reflectionText}
                      onChange={(event) => setReflectionText(event.target.value)}
                      placeholder="Tuliskan pemaknaan, niat praktik, atau pembelajaran yang Anda bawa dari bacaan hari ini."
                      className="min-h-32 rounded-2xl border-[#E2D4BC] bg-white"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex items-start gap-3 rounded-2xl border border-[#E7D9C1] bg-white p-4">
                      <Checkbox checked={isPublicReflection} onCheckedChange={(checked) => setIsPublicReflection(Boolean(checked))} />
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-[#8B2500]">Publik</p>
                        <p className="text-xs leading-6 text-gray-500">Jika aktif, refleksi Anda bisa dibaca pengguna lain setelah lolos status aktif.</p>
                      </div>
                    </label>
                    <label className="flex items-start gap-3 rounded-2xl border border-[#E7D9C1] bg-white p-4">
                      <Checkbox
                        checked={isAnonymousReflection}
                        onCheckedChange={(checked) => setIsAnonymousReflection(Boolean(checked))}
                        disabled={!isPublicReflection}
                      />
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-[#8B2500]">Anonymous</p>
                        <p className="text-xs leading-6 text-gray-500">Jika publik dan anonymous aktif, nama Anda akan disamarkan menjadi Anonymous.</p>
                      </div>
                    </label>
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" disabled={submittingReflection} className="rounded-full bg-[#8B2500] text-white hover:bg-[#6f1e00]">
                      {submittingReflection ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Menyimpan...
                        </>
                      ) : (
                        "Simpan refleksi"
                      )}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="rounded-[1.5rem] border border-[#E7D9C1] bg-[#FCF7EE] p-5 text-sm leading-7 text-gray-600">
                  Refleksi pribadi hanya bisa ditulis oleh member atau admin yang sudah login.
                </div>
              )}

              {canSubmit && visibleMyReflections.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-sm uppercase tracking-[0.24em] text-[#A66C2C]">Refleksi Saya</p>
                  {visibleMyReflections.map((reflection) => (
                    <div key={reflection.id} className="rounded-[1.5rem] border border-[#E9DFC9] bg-white p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="rounded-full bg-[#F7F0E2] text-[#8B2500]">{reflection.is_public ? "Publik" : "Private"}</Badge>
                        {reflection.is_anonymous && reflection.is_public ? (
                          <Badge className="rounded-full bg-[#F0F4FF] text-[#3154A3]">Anonymous</Badge>
                        ) : null}
                        <span className="ml-auto text-xs text-gray-500">{formatDateTime(reflection.created_at)}</span>
                      </div>
                      <p className="mt-3 whitespace-pre-line text-sm leading-7 text-gray-700">{reflection.content}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="space-y-4">
                <p className="text-sm uppercase tracking-[0.24em] text-[#A66C2C]">Refleksi Publik</p>
                {publicReflections.length === 0 ? (
                  <div className="rounded-[1.5rem] border border-dashed border-[#E3D6BF] p-5 text-sm text-gray-500">
                    Belum ada refleksi publik untuk post ini.
                  </div>
                ) : (
                  publicReflections.map((reflection) => (
                    <div key={reflection.id} className="rounded-[1.5rem] border border-[#E9DFC9] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-[#8B2500]">
                          <NotebookPen className="h-4 w-4" />
                          <span className="font-medium">{reflection.author_name || "Anonymous"}</span>
                        </div>
                        <span className="text-xs text-gray-500">{formatDateTime(reflection.created_at)}</span>
                      </div>
                      <p className="mt-3 whitespace-pre-line text-sm leading-7 text-gray-700">{reflection.content}</p>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
