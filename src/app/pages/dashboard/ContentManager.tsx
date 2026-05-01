import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Edit,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RefreshCcw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { galleryAPI } from "../../../services/api";
import GalleryPostSlideshow from "../../components/gallery/GalleryPostSlideshow";
import { logClientError } from "../../lib/client-logger";
import { groupGalleryItemsByPost, type GalleryMediaItem, type GalleryPost } from "../../lib/gallery-posts";
import { broadcastGalleryUpdated } from "../../lib/gallery-sync";
const EventsTab = lazy(() => import("./content-manager/EventsTab"));
const AnnouncementsTab = lazy(() => import("./content-manager/AnnouncementsTab"));

type ContentTab = "gallery" | "events" | "announcements";
type GalleryStatus = "draft" | "published" | "archived";
type GalleryCategory = "worship" | "youth" | "special_event" | "general" | "community";

interface GalleryStatsResponse {
  statistics?: {
    total_items?: number;
    total_images?: number;
    published_items?: number;
    draft_items?: number;
    community_items?: number;
    community_pending_items?: number;
    total_uploaders?: number;
  };
}

interface PendingNewGalleryFile {
  id: string;
  file: File;
  previewUrl: string;
}

type EditGalleryOrderItem =
  | { kind: "existing"; id: number }
  | { kind: "new"; id: string };

const statusOptions: Array<{ value: "all" | GalleryStatus; label: string }> = [
  { value: "all", label: "Semua Status" },
  { value: "published", label: "Dipublikasikan" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Diarsipkan" },
];

const categoryOptions: Array<{ value: "all" | GalleryCategory; label: string }> = [
  { value: "all", label: "Semua Kategori" },
  { value: "general", label: "Umum" },
  { value: "worship", label: "Kebaktian" },
  { value: "youth", label: "Pemuda" },
  { value: "special_event", label: "Event Spesial" },
  { value: "community", label: "Community" },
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

const formatFileSize = (value?: number | null) => {
  if (!value || value <= 0) {
    return "-";
  }

  if (value >= 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }

  if (value >= 1024) {
    return `${Math.round(value / 1024)} KB`;
  }

  return `${value} B`;
};

const getStatusBadge = (status: GalleryStatus) => {
  if (status === "published") {
    return <Badge className="bg-green-100 text-green-700 rounded-lg">Dipublikasikan</Badge>;
  }

  if (status === "archived") {
    return <Badge className="bg-gray-100 text-gray-700 rounded-lg">Diarsipkan</Badge>;
  }

  return <Badge className="bg-yellow-100 text-yellow-700 rounded-lg">Draft</Badge>;
};

const getEditOrderKey = (item: EditGalleryOrderItem) =>
  item.kind === "existing" ? `existing-${item.id}` : `new-${item.id}`;

export default function ContentManager() {
  const [activeTab, setActiveTab] = useState<ContentTab>("gallery");
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>([]);
  const [galleryStats, setGalleryStats] = useState<GalleryStatsResponse["statistics"]>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | GalleryStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | GalleryCategory>("all");
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [deletingPost, setDeletingPost] = useState<GalleryPost | null>(null);
  const [editingPost, setEditingPost] = useState<GalleryPost | null>(null);
  const [editImages, setEditImages] = useState<GalleryMediaItem[]>([]);
  const [editPostOrder, setEditPostOrder] = useState(0);
  const [pendingDeletedImageIds, setPendingDeletedImageIds] = useState<number[]>([]);
  const [editNewFiles, setEditNewFiles] = useState<PendingNewGalleryFile[]>([]);
  const [editImageOrder, setEditImageOrder] = useState<EditGalleryOrderItem[]>([]);
  const [draggedOrderItemId, setDraggedOrderItemId] = useState<string | null>(null);

  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadStatus, setUploadStatus] = useState<GalleryStatus>("draft");
  const [uploadCategory, setUploadCategory] = useState<GalleryCategory>("general");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);

  const loadGalleryData = async (silent = false) => {
    try {
      if (!silent) {
        setIsLoading(true);
      }

      const [items, stats] = await Promise.all([
        galleryAPI.getAdminGalleryImages({ limit: 200 }),
        galleryAPI.getGalleryStats(),
      ]);

      setGalleryItems(Array.isArray(items?.data) ? items.data : Array.isArray(items) ? items : []);
      setGalleryStats(stats?.statistics || {});
    } catch (error) {
      logClientError("Gagal memuat data content manager:", error);
      toast.error(error instanceof Error ? error.message : "Gagal memuat content manager");
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadGalleryData();
  }, []);

  useEffect(() => {
    return () => {
      editNewFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, [editNewFiles]);

  const groupedPosts = useMemo(() => groupGalleryItemsByPost(galleryItems), [galleryItems]);

  const filteredPosts = useMemo(() => {
    return groupedPosts.filter((post) => {
      const matchesSearch =
        post.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(post.description || "").toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === "all" || post.status === statusFilter;
      const matchesCategory = categoryFilter === "all" || post.category === categoryFilter;
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [categoryFilter, groupedPosts, searchTerm, statusFilter]);

  const editImageMap = useMemo(
    () => new Map(editImages.map((image) => [image.id, image])),
    [editImages]
  );

  const editNewFileMap = useMemo(
    () => new Map(editNewFiles.map((item) => [item.id, item])),
    [editNewFiles]
  );

  const orderedPreviewItems = useMemo(() => {
    return editImageOrder
      .map((item) => {
        if (item.kind === "existing") {
          const image = editImageMap.get(item.id);
          return image ? { item, image, pendingDelete: pendingDeletedImageIds.includes(image.id) } : null;
        }

        const fileItem = editNewFileMap.get(item.id);
        return fileItem ? { item, fileItem, pendingDelete: false } : null;
      })
      .filter(
        (
          entry
        ): entry is
          | { item: Extract<EditGalleryOrderItem, { kind: "existing" }>; image: GalleryMediaItem; pendingDelete: boolean }
          | { item: Extract<EditGalleryOrderItem, { kind: "new" }>; fileItem: PendingNewGalleryFile; pendingDelete: false } =>
          Boolean(entry)
      );
  }, [editImageMap, editImageOrder, editNewFileMap, pendingDeletedImageIds]);

  const resetUploadForm = () => {
    setEditNewFiles((current) => {
      current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
    setUploadTitle("");
    setUploadDescription("");
    setUploadStatus("draft");
    setUploadCategory("general");
    setUploadFiles([]);
    setEditImages([]);
    setEditPostOrder(0);
    setPendingDeletedImageIds([]);
    setEditImageOrder([]);
    setDraggedOrderItemId(null);
  };

  const handleOpenUploadModal = () => {
    resetUploadForm();
    setIsUploadModalOpen(true);
  };

  const handleOpenEditModal = (post: GalleryPost) => {
    setEditingPost(post);
    setUploadTitle(post.title || "");
    setUploadDescription(post.description || "");
    setUploadStatus(post.status || "draft");
    setUploadCategory((post.category as GalleryCategory) || "general");
    setEditImages([...post.images]);
    setEditPostOrder(Number(post.post_order || 0));
    setPendingDeletedImageIds([]);
    setEditNewFiles([]);
    setEditImageOrder(post.images.map((image) => ({ kind: "existing" as const, id: image.id })));
    setUploadFiles([]);
    setIsEditModalOpen(true);
  };

  const handleMoveEditImage = (index: number, direction: -1 | 1) => {
    setEditImageOrder((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) {
        return current;
      }

      const next = [...current];
      const [target] = next.splice(index, 1);
      next.splice(nextIndex, 0, target);
      return next;
    });
  };

  const handleDeleteSingleImageFromPost = (imageId: number) => {
    setPendingDeletedImageIds((current) => (current.includes(imageId) ? current : [...current, imageId]));

    const remainingImages = editImages.filter(
      (image) => image.id !== imageId && !pendingDeletedImageIds.includes(image.id)
    );

    if (remainingImages.length === 0 && editNewFiles.length === 0) {
      toast.info("Semua foto ditandai untuk dihapus. Simpan perubahan untuk menghapus postingan ini.");
      return;
    }

    toast.info("Foto ditandai untuk dihapus. Perubahan baru tersimpan setelah klik Simpan Perubahan.");
  };

  const handleUndoDeleteSingleImage = (imageId: number) => {
    setPendingDeletedImageIds((current) => current.filter((id) => id !== imageId));
    toast.success("Tanda hapus dibatalkan.");
  };

  const handleSelectEditNewFiles = (files: FileList | null) => {
    const incomingFiles = Array.from(files || []);
    if (incomingFiles.length === 0) {
      return;
    }

    const nextItems = incomingFiles.map((file, index) => ({
      id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setEditNewFiles((current) => [...current, ...nextItems]);
    setEditImageOrder((current) => [
      ...current,
      ...nextItems.map((item) => ({ kind: "new" as const, id: item.id })),
    ]);
  };

  const handleRemoveNewFile = (fileId: string) => {
    setEditNewFiles((current) => {
      const target = current.find((item) => item.id === fileId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }

      return current.filter((item) => item.id !== fileId);
    });

    setEditImageOrder((current) => current.filter((item) => !(item.kind === "new" && item.id === fileId)));
  };

  const handleDragStartOrderItem = (orderKey: string) => {
    setDraggedOrderItemId(orderKey);
  };

  const handleDropOrderItem = (targetOrderKey: string) => {
    if (!draggedOrderItemId || draggedOrderItemId === targetOrderKey) {
      return;
    }

    setEditImageOrder((current) => {
      const sourceIndex = current.findIndex((item) => getEditOrderKey(item) === draggedOrderItemId);
      const targetIndex = current.findIndex((item) => getEditOrderKey(item) === targetOrderKey);

      if (sourceIndex < 0 || targetIndex < 0) {
        return current;
      }

      const next = [...current];
      const [moved] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });

    setDraggedOrderItemId(null);
  };

  const handleMovePost = async (post: GalleryPost, direction: -1 | 1) => {
    const currentIndex = groupedPosts.findIndex((item) => item.group_key === post.group_key);
    const targetIndex = currentIndex + direction;

    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= groupedPosts.length) {
      return;
    }

    const targetPost = groupedPosts[targetIndex];

    try {
      setIsSubmitting(true);
      await Promise.all([
        galleryAPI.updateImage(post.id, { post_order: Number(targetPost.post_order || 0) }),
        galleryAPI.updateImage(targetPost.id, { post_order: Number(post.post_order || 0) }),
      ]);

      await loadGalleryData(true);
      broadcastGalleryUpdated();
      toast.success("Urutan postingan berhasil diperbarui.");
    } catch (error) {
      logClientError("Gagal memindahkan urutan post galeri:", error);
      toast.error(error instanceof Error ? error.message : "Gagal mengubah urutan postingan");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadGalleryItem = async () => {
    if (uploadFiles.length === 0) {
      toast.error("Minimal pilih 1 file gambar");
      return;
    }

    try {
      setIsSubmitting(true);

      const formData = new FormData();
      uploadFiles.forEach((file) => formData.append("images", file));
      formData.append("title", uploadTitle.trim() || uploadFiles[0].name);
      formData.append("description", uploadDescription.trim());
      formData.append("status", uploadStatus);
      formData.append("category", uploadCategory);

      await galleryAPI.uploadImage(formData);

      toast.success(
        uploadFiles.length > 1
          ? `Post gallery dengan ${uploadFiles.length} foto berhasil diupload`
          : "Item gallery berhasil diupload"
      );
      setIsUploadModalOpen(false);
      resetUploadForm();
      await loadGalleryData(true);
      broadcastGalleryUpdated();
    } catch (error) {
      logClientError("Gagal mengunggah item galeri:", error);
      toast.error(error instanceof Error ? error.message : "Gagal upload gallery");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateGalleryItem = async () => {
    if (!editingPost) {
      return;
    }

    try {
      setIsSubmitting(true);
      const keptExistingImages = editImageOrder
        .filter((item): item is Extract<EditGalleryOrderItem, { kind: "existing" }> => item.kind === "existing")
        .map((item) => editImageMap.get(item.id))
        .filter((image): image is GalleryMediaItem => Boolean(image))
        .filter((image) => !pendingDeletedImageIds.includes(image.id));

      const orderedNewFiles = editImageOrder
        .filter((item): item is Extract<EditGalleryOrderItem, { kind: "new" }> => item.kind === "new")
        .map((item) => editNewFileMap.get(item.id))
        .filter((file): file is PendingNewGalleryFile => Boolean(file));
      const updateTargetId =
        keptExistingImages[0]?.id ??
        editImages.find((image) => !pendingDeletedImageIds.includes(image.id))?.id ??
        editImages[0]?.id ??
        editingPost.id;

      if (keptExistingImages.length === 0 && orderedNewFiles.length === 0) {
        await galleryAPI.deleteImage(editingPost.id);
        setGalleryItems((current) =>
          current.filter((item) => !editingPost.images.some((image) => image.id === item.id))
        );
        toast.success("Postingan gallery berhasil dihapus.");
      } else {
        let appendedImages: GalleryMediaItem[] = [];

        await galleryAPI.updateImage(updateTargetId, {
          title: uploadTitle.trim(),
          description: uploadDescription.trim(),
          status: uploadStatus,
          category: uploadCategory,
          post_order: editPostOrder,
          image_orders: keptExistingImages.map((image, index) => ({
            id: image.id,
            display_order: index,
          })),
        });

        if (pendingDeletedImageIds.length > 0) {
          await Promise.all(pendingDeletedImageIds.map((imageId) => galleryAPI.deleteSinglePostImage(imageId)));
        }

        if (orderedNewFiles.length > 0) {
          const formData = new FormData();
          orderedNewFiles.forEach((item) => formData.append("images", item.file));
          formData.append("title", uploadTitle.trim());
          formData.append("description", uploadDescription.trim());
          formData.append("status", uploadStatus);
          formData.append("category", uploadCategory);
          formData.append("append_to_post_id", String(updateTargetId));

          const uploadResult = await galleryAPI.uploadImage(formData);
          appendedImages = Array.isArray(uploadResult?.items) ? uploadResult.items : [];
        }

        const appendedQueue = [...appendedImages];
        const mergedImages = editImageOrder
          .map((item) => {
            if (item.kind === "existing") {
              const image = editImageMap.get(item.id);
              return image && !pendingDeletedImageIds.includes(image.id) ? image : null;
            }

            return appendedQueue.shift() || null;
          })
          .filter((image): image is GalleryMediaItem => Boolean(image));

        if (mergedImages.length > 0) {
          await galleryAPI.updateImage(mergedImages[0]?.id || updateTargetId, {
            title: uploadTitle.trim(),
            description: uploadDescription.trim(),
            status: uploadStatus,
            category: uploadCategory,
            post_order: editPostOrder,
            image_orders: mergedImages.map((image, index) => ({
              id: image.id,
              display_order: index,
            })),
          });
        }

        applyEditedPostToGalleryState(editingPost, mergedImages);
        toast.success("Postingan gallery berhasil diperbarui");
      }

      setIsEditModalOpen(false);
      setEditingPost(null);
      resetUploadForm();
      void loadGalleryData(true);
      broadcastGalleryUpdated();
    } catch (error) {
      logClientError("Gagal memperbarui item galeri:", error);
      toast.error(error instanceof Error ? error.message : "Gagal update postingan");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteGalleryItem = async () => {
    if (!deletingPost) {
      return;
    }

    try {
      setIsSubmitting(true);
      await galleryAPI.deleteImage(deletingPost.id);
      toast.success("Postingan gallery berhasil dihapus");
      setDeletingPost(null);
      await loadGalleryData(true);
      broadcastGalleryUpdated();
    } catch (error) {
      logClientError("Gagal menghapus item galeri:", error);
      toast.error(error instanceof Error ? error.message : "Gagal menghapus postingan gallery");
    } finally {
      setIsSubmitting(false);
    }
  };

  const applyEditedPostToGalleryState = (
    post: GalleryPost,
    nextImages: GalleryMediaItem[],
    appendedImages: GalleryMediaItem[] = []
  ) => {
    const normalizedTitle = uploadTitle.trim();
    const normalizedDescription = uploadDescription.trim();
    const originalImageIds = new Set(post.images.map((image) => image.id));

    setGalleryItems((current) => {
      const preservedItems = current.filter((item) => !originalImageIds.has(item.id));

      const updatedItems = [...nextImages, ...appendedImages].map((image, index) => ({
        ...image,
        title: normalizedTitle,
        description: normalizedDescription,
        status: uploadStatus,
        category: uploadCategory,
        post_order: editPostOrder,
        display_order: index,
      }));

      return [...preservedItems, ...updatedItems];
    });
  };

  const headerTitle =
    activeTab === "gallery"
      ? "Manajer Konten"
      : activeTab === "events"
        ? "Manajer Event"
        : "Manajer Pengumuman";

  const headerDescription =
    activeTab === "gallery"
      ? "Sekarang gallery sudah mendukung satu post berisi banyak foto. Sistem akan menampilkan slideshow otomatis di halaman gallery public."
      : activeTab === "events"
        ? "Kelola event biasa dan event rutin untuk halaman public dan member tanpa terganggu action gallery."
        : "Kelola pengumuman untuk public, member, atau keduanya dengan area kerja yang fokus ke announcement.";

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">{headerTitle}</h1>
          <p className="text-gray-600">{headerDescription}</p>
        </div>

        <div className="flex flex-wrap gap-3">
          {activeTab === "gallery" ? (
            <>
              <Button
                type="button"
                onClick={() => void loadGalleryData()}
                className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl"
              >
                <RefreshCcw size={16} className="mr-2" />
                Muat Ulang
              </Button>
              <Button
                type="button"
                onClick={handleOpenUploadModal}
                className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl"
              >
                <Upload size={16} className="mr-2" />
                Upload Gallery
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as ContentTab)} className="space-y-6">
        <TabsList className="grid w-full grid-cols-1 rounded-2xl border border-amber-100 bg-white p-1 sm:max-w-xl sm:grid-cols-3">
          <TabsTrigger value="gallery" className="rounded-xl">Galeri</TabsTrigger>
          <TabsTrigger value="events" className="rounded-xl">Event</TabsTrigger>
          <TabsTrigger value="announcements" className="rounded-xl">Pengumuman</TabsTrigger>
        </TabsList>

        <TabsContent value="gallery" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Card className="rounded-2xl border-amber-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[#8B2500] text-base">Total Post</h2>
                <FolderOpen className="w-5 h-5 text-[#F4A024]" />
              </div>
              <p className="text-4xl font-bold text-[#8B0000]">{galleryStats?.total_items || 0}</p>
              <p className="text-sm text-gray-500 mt-2">Jumlah postingan gallery aktif</p>
            </Card>

            <Card className="rounded-2xl border-emerald-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[#8B2500] text-base">Dipublikasikan</h2>
                <ImageIcon className="w-5 h-5 text-emerald-500" />
              </div>
              <p className="text-4xl font-bold text-emerald-600">{galleryStats?.published_items || 0}</p>
              <p className="text-sm text-gray-500 mt-2">Post yang sudah siap tampil</p>
            </Card>

            <Card className="rounded-2xl border-sky-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[#8B2500] text-base">Total Foto</h2>
                <ImageIcon className="w-5 h-5 text-sky-500" />
              </div>
              <p className="text-4xl font-bold text-sky-600">{galleryStats?.total_images || 0}</p>
              <p className="text-sm text-gray-500 mt-2">Semua file gambar yang tersimpan</p>
            </Card>

            <Card className="rounded-2xl border-yellow-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[#8B2500] text-base">Review Community</h2>
                <Upload className="w-5 h-5 text-yellow-500" />
              </div>
              <p className="text-4xl font-bold text-yellow-600">{galleryStats?.community_pending_items || 0}</p>
              <p className="text-sm text-gray-500 mt-2">Submission member menunggu review</p>
            </Card>

            <Card className="rounded-2xl border-purple-100 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[#8B2500] text-base">Uploader</h2>
                <Upload className="w-5 h-5 text-purple-500" />
              </div>
              <p className="text-4xl font-bold text-purple-600">{galleryStats?.total_uploaders || 0}</p>
              <p className="text-sm text-gray-500 mt-2">Akun yang pernah upload</p>
            </Card>
          </div>

          <Card className="rounded-2xl border-amber-100 p-5 shadow-sm">
            <div className="grid gap-3 lg:grid-cols-[1fr_220px_220px_auto]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari judul atau deskripsi gallery..."
                  className="rounded-xl pl-10"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | GalleryStatus)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3"
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as "all" | GalleryCategory)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3"
              >
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                onClick={() => {
                  setStatusFilter("draft");
                  setCategoryFilter("community");
                }}
                className="rounded-xl bg-[#8B0000] text-white hover:bg-[#660000]"
              >
                Review Community
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden rounded-2xl border-amber-100 p-0 shadow-sm">
            {isLoading ? (
              <div className="flex items-center justify-center py-20 text-gray-500">
                <Loader2 className="mr-3 h-6 w-6 animate-spin text-[#F4A024]" />
                Memuat galeri dari database...
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="mb-4 rounded-full bg-[#F6F4EC] p-4">
                  <ImageIcon className="h-8 w-8 text-[#F4A024]" />
                </div>
                <h3 className="text-lg text-gray-800 mb-2">Belum ada postingan galeri</h3>
                <p className="text-gray-600 mb-6">Upload postingan pertama, lalu kamu bisa langsung isi lebih dari satu foto sekaligus.</p>
                <Button onClick={handleOpenUploadModal} className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl">
                  <Upload size={16} className="mr-2" />
                  Upload Galeri
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-2 xl:grid-cols-3">
                {filteredPosts.map((post) => (
                  <Card key={post.group_key} className="overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-sm">
                    <GalleryPostSlideshow
                      images={post.images}
                      title={post.title}
                      className="aspect-[16/10] bg-[#F6F4EC]"
                    />

                    <div className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-medium text-gray-900">{post.title}</h3>
                          <p className="text-sm text-gray-500 mt-1">{post.category || "umum"}</p>
                        </div>
                        {getStatusBadge(post.status)}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Badge className="rounded-lg bg-amber-50 text-[#8B2500] hover:bg-amber-50">
                          {post.images.length} foto
                        </Badge>
                        <Badge className="rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-100">
                          {formatFileSize(post.images.reduce((total, image) => total + (image.file_size || 0), 0))}
                        </Badge>
                      </div>

                      <p className="min-h-[48px] text-sm text-gray-600">
                        {post.description || "Tidak ada deskripsi."}
                      </p>

                      <div className="space-y-1 text-xs text-gray-500">
                        <p>Pengunggah: {post.uploaded_by_name || "-"}</p>
                        <p>Dibuat: {formatDateTime(post.created_at)}</p>
                        <p>Urutan post: {post.post_order || 0}</p>
                      </div>

                      <div className="flex flex-wrap justify-between gap-2 pt-2">
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            onClick={() => void handleMovePost(post, -1)}
                            disabled={isSubmitting}
                            className="rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                          >
                            <ArrowUp size={16} className="mr-2" />
                            Naik
                          </Button>
                          <Button
                            type="button"
                            onClick={() => void handleMovePost(post, 1)}
                            disabled={isSubmitting}
                            className="rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                          >
                            <ArrowDown size={16} className="mr-2" />
                            Turun
                          </Button>
                        </div>
                        <Button
                          type="button"
                          onClick={() => handleOpenEditModal(post)}
                          className="mr-2 rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                        >
                          <Edit size={16} className="mr-2" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          onClick={() => setDeletingPost(post)}
                          className="rounded-xl bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                        >
                          <Trash2 size={16} className="mr-2" />
                          Hapus
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="events">
          <Suspense fallback={<div className="py-8 text-sm text-gray-500">Memuat tab event...</div>}>
            <EventsTab />
          </Suspense>
        </TabsContent>

        <TabsContent value="announcements">
          <Suspense fallback={<div className="py-8 text-sm text-gray-500">Memuat tab pengumuman...</div>}>
            <AnnouncementsTab />
          </Suspense>
        </TabsContent>
      </Tabs>

      <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-[#8B0000]">Upload Galeri</DialogTitle>
            <DialogDescription>
              Satu post sekarang bisa berisi banyak foto sekaligus. Setelah tampil di public gallery, fotonya akan berganti slide otomatis.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="gallery-title">Judul</Label>
              <Input
                id="gallery-title"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Judul post galeri"
                className="rounded-xl"
              />
            </div>

            <div>
              <Label htmlFor="gallery-description">Deskripsi</Label>
              <Textarea
                id="gallery-description"
                value={uploadDescription}
                onChange={(e) => setUploadDescription(e.target.value)}
                placeholder="Deskripsi singkat"
                className="rounded-xl"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Status</Label>
                <select
                  value={uploadStatus}
                  onChange={(e) => setUploadStatus(e.target.value as GalleryStatus)}
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Dipublikasikan</option>
                  <option value="archived">Diarsipkan</option>
                </select>
              </div>

              <div>
                <Label>Kategori</Label>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value as GalleryCategory)}
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                >
                  <option value="general">Umum</option>
                  <option value="worship">Kebaktian</option>
                  <option value="youth">Pemuda</option>
                  <option value="special_event">Event Spesial</option>
                  <option value="community">Community</option>
                </select>
              </div>
            </div>

            <div>
              <Label>File Gambar</Label>
              <Input
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                multiple
                onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
                className="mt-2 rounded-xl"
              />
              <p className="mt-2 text-xs text-gray-500">Pilih JPG, PNG, GIF, atau WEBP. Maksimal 5 MB per file.</p>
              {uploadFiles.length > 0 ? (
                <div className="mt-3 rounded-xl bg-[#F6F4EC] px-4 py-3 text-sm text-[#8B2500]">
                  {uploadFiles.length} file siap diunggah: {uploadFiles.map((file) => file.name).join(", ")}
                </div>
              ) : null}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              onClick={() => setIsUploadModalOpen(false)}
              className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleUploadGalleryItem}
              disabled={isSubmitting}
              className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Mengunggah...
                </>
              ) : (
                "Unggah"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isEditModalOpen}
        onOpenChange={(open) => {
          setIsEditModalOpen(open);
          if (!open) {
            setEditingPost(null);
            resetUploadForm();
          }
        }}
      >
        <DialogContent className="flex max-h-[92vh] w-[min(96vw,1280px)] max-w-[96vw] sm:max-w-[96vw] lg:max-w-[1200px] flex-col overflow-hidden rounded-2xl p-0">
          <DialogHeader className="shrink-0 border-b border-amber-100 bg-[#FCFAF3] px-5 py-4 sm:px-6">
            <DialogTitle className="text-[#8B0000]">Edit Postingan Gallery</DialogTitle>
            <DialogDescription>
              Update metadata post, atur urutan tampil, lalu rapikan foto-foto di dalamnya tanpa harus hapus seluruh post.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-hidden px-5 py-4 sm:px-6">
            <div className="grid h-full min-h-0 gap-6 xl:grid-cols-[minmax(360px,0.92fr)_minmax(0,1.38fr)]">
              <div className="min-h-0 overflow-hidden xl:max-h-[calc(92vh-220px)]">
                <div className="h-full space-y-3 overflow-y-auto pr-2">
                <div>
                  <Label htmlFor="edit-gallery-title">Title</Label>
                  <Input
                    id="edit-gallery-title"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="Judul gallery"
                    className="mt-2 rounded-xl"
                  />
                </div>

                <div>
                  <Label htmlFor="edit-gallery-description">Description</Label>
                  <Textarea
                    id="edit-gallery-description"
                    value={uploadDescription}
                    onChange={(e) => setUploadDescription(e.target.value)}
                    placeholder="Deskripsi singkat"
                    className="mt-2 min-h-24 rounded-xl"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                  <div>
                    <Label>Status</Label>
                    <select
                      value={uploadStatus}
                      onChange={(e) => setUploadStatus(e.target.value as GalleryStatus)}
                      className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Dipublikasikan</option>
                      <option value="archived">Diarsipkan</option>
                    </select>
                  </div>

                  <div>
                    <Label>Category</Label>
                    <select
                      value={uploadCategory}
                      onChange={(e) => setUploadCategory(e.target.value as GalleryCategory)}
                      className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3"
                    >
                      <option value="general">Umum</option>
                      <option value="worship">Kebaktian</option>
                      <option value="youth">Pemuda</option>
                      <option value="special_event">Special Event</option>
                      <option value="community">Community</option>
                    </select>
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4 shadow-sm">
                  <div className="mb-2">
                    <p className="text-sm font-semibold text-[#8B2500]">Tambah Foto Baru</p>
                    <p className="mt-1 text-xs leading-5 text-gray-600">
                      Pilih foto di sini. File baru masuk setelah klik Simpan Perubahan.
                    </p>
                  </div>
                  <Label htmlFor="edit-gallery-files" className="text-[#8B2500]">Pilih Foto</Label>
                  <Input
                    id="edit-gallery-files"
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                    multiple
                    onChange={(e) => {
                      handleSelectEditNewFiles(e.target.files);
                      e.currentTarget.value = "";
                    }}
                    className="mt-2 rounded-xl bg-white"
                  />
                  {editNewFiles.length > 0 ? (
                    <div className="mt-3 rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm text-[#8B2500]">
                      {editNewFiles.length} foto baru siap ditambahkan: {editNewFiles.map((item) => item.file.name).join(", ")}
                    </div>
                  ) : null}
                </div>

                <div className="rounded-2xl border border-amber-100 bg-[#FCFAF3] p-4">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px] xl:grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_140px] 2xl:items-start">
                    <div>
                      <Label htmlFor="edit-gallery-post-order">Urutan Post</Label>
                      <p className="mt-1 text-xs leading-5 text-gray-500">
                        Angka lebih besar tampil lebih atas di gallery.
                      </p>
                    </div>
                    <Input
                      id="edit-gallery-post-order"
                      type="number"
                      value={editPostOrder}
                      onChange={(e) => setEditPostOrder(Number(e.target.value || 0))}
                      className="rounded-xl bg-white"
                    />
                  </div>
                </div>
                </div>
              </div>

              <div className="min-h-0 overflow-hidden xl:max-h-[calc(92vh-220px)]">
                <div className="h-full space-y-4 overflow-y-auto pr-2 pb-6">
                <div className="sticky top-0 z-10 rounded-2xl border border-amber-100 bg-[#FCFAF3]/95 p-4 backdrop-blur">
                  <Label>Urutan Foto Dalam Post</Label>
                  <p className="mt-1 text-xs leading-5 text-gray-500">
                    Atur urutan dari kiri ke kanan sesuai tampilan slideshow. Kamu juga bisa hapus satu foto saja dari post ini.
                  </p>
                  {pendingDeletedImageIds.length > 0 ? (
                    <p className="mt-2 text-xs font-medium text-red-600">
                      {pendingDeletedImageIds.length} foto ditandai untuk dihapus. Perubahan belum tersimpan sebelum klik Simpan Perubahan.
                    </p>
                  ) : null}
                </div>

                {orderedPreviewItems.length > 0 ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {orderedPreviewItems.map((entry, index) => {
                      const orderKey = getEditOrderKey(entry.item);
                      const isExisting = entry.item.kind === "existing";
                      const image = isExisting ? entry.image : undefined;
                      const fileItem = !isExisting ? entry.fileItem : undefined;

                      return (
                        <div
                          key={orderKey}
                          draggable={!isSubmitting}
                          onDragStart={() => handleDragStartOrderItem(orderKey)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={() => handleDropOrderItem(orderKey)}
                          onDragEnd={() => setDraggedOrderItemId(null)}
                          className={[
                            "overflow-hidden rounded-2xl border bg-[#FCFAF3] shadow-sm transition",
                            entry.pendingDelete
                              ? "border-red-200 opacity-45 saturate-50"
                              : draggedOrderItemId === orderKey
                                ? "border-amber-300 ring-2 ring-amber-100"
                                : "border-amber-100",
                          ].join(" ")}
                        >
                          {isExisting && image ? (
                            <GalleryPostSlideshow
                              images={[image]}
                              title={image.title || uploadTitle || "Gallery image"}
                              className="aspect-[4/3] bg-[#F6F4EC]"
                              showDots={false}
                            />
                          ) : fileItem ? (
                            <div className="aspect-[4/3] overflow-hidden bg-[#F6F4EC]">
                              <img
                                src={fileItem.previewUrl}
                                alt={fileItem.file.name}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : null}

                          <div className="space-y-3 p-4">
                            <div className="flex items-center justify-between gap-3 text-sm text-gray-600">
                              <span className="font-medium text-[#8B2500]">
                                {isExisting ? `Foto #${index + 1}` : `Foto Baru #${index + 1}`}
                              </span>
                              <span>{isExisting ? `ID ${image?.id}` : "Belum disimpan"}</span>
                            </div>
                            {!isExisting && fileItem ? (
                              <p className="text-xs text-gray-500">{fileItem.file.name}</p>
                            ) : null}
                            {entry.pendingDelete ? (
                              <p className="text-xs font-medium text-red-600">
                                Foto ini akan dihapus setelah Simpan Perubahan.
                              </p>
                            ) : null}
                            <div className="grid grid-cols-2 gap-2">
                              <Button
                                type="button"
                                onClick={() => handleMoveEditImage(index, -1)}
                                disabled={index === 0 || isSubmitting}
                                className="rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                              >
                                <ChevronLeft size={16} className="mr-2" />
                                Kiri
                              </Button>
                              <Button
                                type="button"
                                onClick={() => handleMoveEditImage(index, 1)}
                                disabled={index === orderedPreviewItems.length - 1 || isSubmitting}
                                className="rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                              >
                                <ChevronRight size={16} className="mr-2" />
                                Kanan
                              </Button>
                            </div>
                            {isExisting && image ? (
                              entry.pendingDelete ? (
                                <Button
                                  type="button"
                                  onClick={() => handleUndoDeleteSingleImage(image.id)}
                                  disabled={isSubmitting}
                                  className="w-full rounded-xl bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50"
                                >
                                  Batalkan Hapus
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  onClick={() => void handleDeleteSingleImageFromPost(image.id)}
                                  disabled={isSubmitting}
                                  className="w-full rounded-xl bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                                >
                                  <Trash2 size={16} className="mr-2" />
                                  Hapus Foto Ini
                                </Button>
                              )
                            ) : fileItem ? (
                              <Button
                                type="button"
                                onClick={() => handleRemoveNewFile(fileItem.id)}
                                disabled={isSubmitting}
                                className="w-full rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                              >
                                <Trash2 size={16} className="mr-2" />
                                Hapus File Baru
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-gray-300 px-4 py-6 text-sm text-gray-500">
                    Postingan ini belum punya foto aktif.
                  </div>
                )}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t border-amber-100 bg-white px-5 py-4 sm:px-6">
            <Button
              type="button"
              onClick={() => {
                setIsEditModalOpen(false);
                setEditingPost(null);
                resetUploadForm();
              }}
              className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleUpdateGalleryItem}
              disabled={isSubmitting}
              className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Memperbarui...
                </>
              ) : (
                "Simpan Perubahan"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingPost} onOpenChange={() => setDeletingPost(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#8B0000]">Hapus postingan gallery?</AlertDialogTitle>
            <AlertDialogDescription>
              Post <span className="font-medium">"{deletingPost?.title}"</span> beserta seluruh fotonya akan disembunyikan dari gallery aktif.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteGalleryItem}
              className="bg-red-600 hover:bg-red-700 text-white rounded-xl"
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
