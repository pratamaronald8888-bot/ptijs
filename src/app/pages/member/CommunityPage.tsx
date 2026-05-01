import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { Archive, Camera, CheckCircle2, Clock3, ImagePlus, Loader2, RefreshCcw, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { galleryAPI } from "../../../services/api";
import GalleryPostSlideshow from "../../components/gallery/GalleryPostSlideshow";
import { groupGalleryItemsByPost, type GalleryMediaItem, type GalleryPost } from "../../lib/gallery-posts";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

interface CommunitySummary {
  total_posts?: number;
  pending_posts?: number;
  published_posts?: number;
  total_images?: number;
}

const getStatusBadge = (status: GalleryPost["status"]) => {
  if (status === "published") {
    return <Badge className="rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Published</Badge>;
  }

  if (status === "archived") {
    return <Badge className="rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-100">Archived</Badge>;
  }

  return <Badge className="rounded-lg bg-yellow-100 text-yellow-700 hover:bg-yellow-100">Review</Badge>;
};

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

export default function CommunityPage() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(true);
  const [communityItems, setCommunityItems] = useState<GalleryMediaItem[]>([]);
  const [summary, setSummary] = useState<CommunitySummary>({});

  const previews = useMemo(
    () =>
      files.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [files]
  );

  useEffect(() => {
    return () => {
      previews.forEach((preview) => URL.revokeObjectURL(preview.url));
    };
  }, [previews]);

  const communityPosts = useMemo(() => groupGalleryItemsByPost(communityItems), [communityItems]);

  const loadSubmissions = async (silent = false) => {
    try {
      if (!silent) {
        setIsLoadingSubmissions(true);
      }

      const data = await galleryAPI.getMyCommunityPosts();
      setCommunityItems(Array.isArray(data?.items) ? data.items : []);
      setSummary(data?.summary || {});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memuat submission komunitas.");
    } finally {
      if (!silent) {
        setIsLoadingSubmissions(false);
      }
    }
  };

  useEffect(() => {
    void loadSubmissions();
  }, []);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFiles = Array.from(event.target.files || []);
    event.target.value = "";

    const validFiles = nextFiles.filter((file) => {
      if (!file.type.startsWith("image/")) {
        toast.error(`${file.name} bukan file gambar.`);
        return false;
      }

      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} lebih besar dari 5 MB.`);
        return false;
      }

      return true;
    });

    setFiles((current) => [...current, ...validFiles].slice(0, MAX_FILES));
  };

  const removeFile = (index: number) => {
    setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error("Judul post wajib diisi.");
      return;
    }

    if (files.length === 0) {
      toast.error("Pilih minimal satu foto.");
      return;
    }

    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("description", description.trim());
    formData.append("category", "community");
    files.forEach((file) => formData.append("images", file));

    try {
      setIsSubmitting(true);
      await galleryAPI.submitCommunityPost(formData);
      setTitle("");
      setDescription("");
      setFiles([]);
      await loadSubmissions(true);
      toast.success("Foto komunitas terkirim. Admin akan review sebelum dipublikasikan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengirim foto komunitas.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Community</h1>
        <p className="mt-1 text-gray-600">Bagikan dokumentasi kegiatan. Submission akan masuk review admin sebelum tampil di galeri publik.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="rounded-xl border-amber-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-600">Total Kiriman</p>
            <ImagePlus className="h-4 w-4 text-[#F4A024]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#8B0000]">{summary.total_posts || 0}</p>
        </Card>
        <Card className="rounded-xl border-yellow-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-600">Menunggu Review</p>
            <Clock3 className="h-4 w-4 text-yellow-500" />
          </div>
          <p className="mt-3 text-3xl font-bold text-yellow-600">{summary.pending_posts || 0}</p>
        </Card>
        <Card className="rounded-xl border-emerald-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-600">Sudah Tampil</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-600">{summary.published_posts || 0}</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="rounded-xl border-amber-100 bg-white shadow-md">
          <CardHeader className="border-b border-amber-100">
            <CardTitle className="flex items-center gap-2 text-[#8B2500]">
              <ImagePlus className="h-5 w-5 text-[#F4A024]" />
              Submit Foto Komunitas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 p-4 sm:p-6">
            <div className="space-y-2">
              <Label htmlFor="community-title">Judul</Label>
              <Input
                id="community-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Contoh: Bakti sosial Minggu pagi"
                className="rounded-xl border-amber-200 focus:border-[#F4A024]"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="community-description">Cerita Singkat</Label>
              <Textarea
                id="community-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Tambahkan konteks kegiatan, lokasi, atau momen yang ingin dibagikan."
                className="min-h-28 rounded-xl border-amber-200 focus:border-[#F4A024]"
              />
            </div>

            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-5 text-center">
              <Camera className="mx-auto h-8 w-8 text-[#F4A024]" />
              <p className="mt-3 text-sm text-gray-700">Pilih sampai {MAX_FILES} foto. Maksimal 5 MB per foto.</p>
              <label className="mt-4 inline-flex cursor-pointer items-center rounded-xl bg-[#F4A024] px-4 py-2 text-sm font-medium text-white hover:bg-[#d88e1f]">
                Pilih Foto
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} />
              </label>
            </div>

            {previews.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {previews.map((preview, index) => (
                  <div key={`${preview.file.name}-${index}`} className="group relative overflow-hidden rounded-xl border border-amber-100">
                    <img src={preview.url} alt={preview.file.name} className="aspect-square w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeFile(index)}
                      className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white opacity-100 transition hover:bg-black/80 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full rounded-xl bg-[#8B0000] text-white hover:bg-[#660000] sm:w-auto"
            >
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Kirim ke Admin
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-amber-100 bg-white shadow-md">
          <CardHeader className="border-b border-amber-100">
            <CardTitle className="text-[#8B2500]">Alur Review</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-4 text-sm text-gray-700 sm:p-6">
            <div className="rounded-xl bg-[#F6F4EC] p-4">
              <p className="font-semibold text-[#8B2500]">1. Member submit</p>
              <p className="mt-1">Foto tersimpan sebagai draft komunitas.</p>
            </div>
            <div className="rounded-xl bg-[#F6F4EC] p-4">
              <p className="font-semibold text-[#8B2500]">2. Admin review</p>
              <p className="mt-1">Admin bisa edit judul/deskripsi dan publish lewat Content Manager.</p>
            </div>
            <div className="rounded-xl bg-[#F6F4EC] p-4">
              <p className="font-semibold text-[#8B2500]">3. Tampil publik</p>
              <p className="mt-1">Setelah publish, post muncul di Gallery publik.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-xl border-amber-100 bg-white shadow-md">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-amber-100">
          <CardTitle className="text-[#8B2500]">Riwayat Kiriman Saya</CardTitle>
          <Button
            type="button"
            onClick={() => void loadSubmissions()}
            disabled={isLoadingSubmissions}
            className="rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
          >
            <RefreshCcw className={`mr-2 h-4 w-4 ${isLoadingSubmissions ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {isLoadingSubmissions ? (
            <div className="flex items-center justify-center py-12 text-gray-500">
              <Loader2 className="mr-3 h-5 w-5 animate-spin text-[#F4A024]" />
              Memuat submission komunitas...
            </div>
          ) : communityPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-amber-200 bg-[#FCFAF3] px-4 py-10 text-center">
              <Archive className="mx-auto h-8 w-8 text-[#F4A024]" />
              <p className="mt-3 font-medium text-[#8B2500]">Belum ada kiriman</p>
              <p className="mt-1 text-sm text-gray-600">Foto yang kamu submit akan muncul di sini beserta status review-nya.</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {communityPosts.map((post) => (
                <Card key={post.group_key} className="overflow-hidden rounded-xl border-amber-100 shadow-sm">
                  <GalleryPostSlideshow
                    images={post.images}
                    title={post.title}
                    className="aspect-[16/10] bg-[#F6F4EC]"
                  />
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="line-clamp-2 font-semibold text-gray-900">{post.title}</h2>
                        <p className="mt-1 text-xs text-gray-500">{formatDateTime(post.created_at)}</p>
                      </div>
                      {getStatusBadge(post.status)}
                    </div>
                    {post.description ? (
                      <p className="line-clamp-2 text-sm text-gray-600">{post.description}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                      <Badge className="rounded-lg bg-amber-50 text-[#8B2500] hover:bg-amber-50">
                        {post.images.length} foto
                      </Badge>
                      <Badge className="rounded-lg bg-[#F6F4EC] text-gray-700 hover:bg-[#F6F4EC]">
                        {post.status === "draft" ? "Admin review" : post.status === "published" ? "Gallery publik" : "Diarsipkan"}
                      </Badge>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
