import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Skeleton } from "../../components/ui/skeleton";
import { galleryAPI, getAssetUrl } from "../../../services/api";
import { toast } from "sonner";
import GalleryPostSlideshow from "../../components/gallery/GalleryPostSlideshow";
import { logClientError } from "../../lib/client-logger";
import { groupGalleryItemsByPost, type GalleryMediaItem, type GalleryPost } from "../../lib/gallery-posts";
import { subscribeGalleryUpdates } from "../../lib/gallery-sync";

const formatDate = (value?: string | null) => {
  if (!value) {
    return "-";
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Bangkok",
  }).format(parsedDate);
};

export default function GalleryPage() {
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPost, setSelectedPost] = useState<GalleryPost | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [isSearchActive, setIsSearchActive] = useState(false);

  useEffect(() => {
    void loadGallery();
  }, [page]);

  useEffect(() => {
    const reloadGallery = () => {
      void loadGallery(searchQuery);
    };

    const unsubscribe = subscribeGalleryUpdates(reloadGallery);
    const handleFocus = () => reloadGallery();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        reloadGallery();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubscribe();
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [page, searchQuery]);

  useEffect(() => {
    if (!selectedPost) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedPost(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedPost]);

  const loadGallery = async (query = "") => {
    try {
      setLoading(true);

      const data = query.trim()
        ? await galleryAPI.searchGallery(query, { page: 1, limit: 48 })
        : await galleryAPI.getGalleryImages({ page, limit: 48, status: "published" });

      const items = Array.isArray(data) ? data : data?.data || [];
      setGalleryItems(items);
    } catch (error) {
      logClientError("Gagal memuat galeri:", error);
      toast.error(error instanceof Error ? error.message : "Gagal memuat galeri.");
      setGalleryItems([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);

    if (!query.trim()) {
      setPage(1);
      await loadGallery();
      return;
    }

    await loadGallery(query);
  };

  const publishedPosts = useMemo(() => {
    const groupedPosts = groupGalleryItemsByPost(galleryItems);
    return groupedPosts.filter((post) => post.status === "published" || searchQuery.trim());
  }, [galleryItems, searchQuery]);

  const openPostModal = (post: GalleryPost) => {
    setSelectedPost(post);
    setSelectedImageIndex(0);
  };

  const activeModalImage = selectedPost?.images[selectedImageIndex];

  return (
    <div className="min-h-screen overflow-x-hidden">
      <div className="relative overflow-hidden bg-[linear-gradient(135deg,rgba(99,20,7,0.96),rgba(139,0,0,0.9),rgba(203,118,12,0.78))] py-20 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.12),transparent_24%),radial-gradient(circle_at_bottom_right,rgba(255,220,160,0.18),transparent_22%)]" />
        <div className="container relative mx-auto px-4">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-4 inline-flex items-center rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm text-white/90 backdrop-blur-sm">
              Dokumentasi Kegiatan Vihara
            </div>
            <h1 className="mb-4 text-4xl text-white drop-shadow-sm md:text-6xl">Gallery</h1>
            <p className="mx-auto max-w-2xl text-lg leading-8 text-white/90">
              Satu post sekarang bisa berisi banyak foto, lalu slideshow-nya akan berputar otomatis dari konten gallery yang tersimpan di database aktif.
            </p>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 sm:py-10">
        <div className="mx-auto max-w-2xl">
          <div
            className={`group relative overflow-hidden rounded-[22px] border bg-white shadow-[0_18px_45px_rgba(126,78,26,0.12)] transition-all duration-300 ${
              isSearchActive || searchQuery
                ? "border-amber-300 ring-4 ring-amber-100/80"
                : "border-amber-100 hover:border-amber-200"
            }`}
          >
            <div
              className={`pointer-events-none absolute inset-y-0 flex items-center gap-3 text-gray-400 transition-all duration-300 ${
                isSearchActive || searchQuery ? "left-5" : "left-1/2 -translate-x-1/2"
              }`}
            >
              <Search
                size={20}
                className={`transition-all duration-300 ${
                  isSearchActive || searchQuery ? "text-[#B57916]" : "text-gray-400"
                }`}
              />
              {!(isSearchActive || searchQuery) ? (
                <span className="text-base text-gray-500">Cari judul atau deskripsi gallery...</span>
              ) : null}
            </div>
            <Input
              placeholder={isSearchActive || searchQuery ? "Cari judul atau deskripsi gallery..." : ""}
              value={searchQuery}
              onChange={(e) => void handleSearch(e.target.value)}
              onFocus={() => setIsSearchActive(true)}
              onBlur={() => setIsSearchActive(false)}
              className={`h-16 border-0 bg-transparent text-base shadow-none transition-all duration-300 focus-visible:ring-0 ${
                isSearchActive || searchQuery
                  ? "pl-14 pr-5 text-left placeholder:text-gray-400"
                  : "pl-5 pr-5 text-center text-transparent caret-[#8B0000]"
              }`}
            />
          </div>
          {searchQuery && (
            <p className="mt-3 text-center text-sm text-gray-600">
              Hasil pencarian untuk: <strong>{searchQuery}</strong>
            </p>
          )}
        </div>
      </div>

      <div className="container mx-auto px-4 pb-14 sm:pb-16">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />
            ))}
          </div>
        ) : publishedPosts.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {publishedPosts.map((post) => (
              <div
                key={post.group_key}
                className="group overflow-hidden rounded-[28px] border border-amber-100 bg-white shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl"
              >
                <div
                  role="button"
                  tabIndex={0}
                  className="block w-full cursor-pointer text-left"
                  onClick={() => openPostModal(post)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openPostModal(post);
                    }
                  }}
                >
                  <GalleryPostSlideshow
                    images={post.images}
                    title={post.title}
                    className="aspect-[4/5] bg-[#F6F4EC]"
                    dotsInteractive={false}
                  />
                </div>
                <div className="space-y-3 p-5">
                  <p className="text-sm uppercase tracking-[0.18em] text-[#B57916]">{post.category || "general"}</p>
                  <div
                    role="button"
                    tabIndex={0}
                    className="block cursor-pointer text-left"
                    onClick={() => openPostModal(post)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openPostModal(post);
                      }
                    }}
                  >
                    <h3 className="text-xl text-[#8B0000] line-clamp-2">{post.title}</h3>
                  </div>
                  <p className="text-sm leading-6 text-gray-600 line-clamp-3">
                    {post.description || "Dokumentasi kegiatan vihara yang tersimpan di gallery aktif."}
                  </p>
                  <div className="flex items-center justify-between text-sm text-gray-500">
                    <span>{formatDate(post.created_at)}</span>
                    <span>{post.uploaded_by_name || "Admin"}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-16 text-center">
            <p className="text-gray-500">
              {searchQuery ? "Tidak ada post galeri yang cocok." : "Belum ada galeri yang dipublikasikan di database saat ini."}
            </p>
          </div>
        )}

        {!searchQuery && publishedPosts.length > 0 && (
          <div className="mt-12 flex flex-wrap justify-center gap-3 sm:gap-4">
            <Button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1 || loading}
              variant="outline"
            >
              Sebelumnya
            </Button>
            <span className="flex min-h-10 items-center text-sm text-gray-600 sm:text-base">Halaman {page}</span>
            <Button
              onClick={() => setPage(page + 1)}
              disabled={publishedPosts.length < 48 || loading}
              variant="outline"
            >
              Berikutnya
            </Button>
          </div>
        )}
      </div>

      {selectedPost && activeModalImage ? (
        <div
          className="fixed inset-0 z-50 overflow-hidden bg-black/90 p-3 sm:p-4 md:p-6"
          onClick={() => setSelectedPost(null)}
        >
          <button
            className="fixed right-3 top-3 z-10 rounded-full bg-black/40 p-2 text-white transition-colors hover:bg-black/60 hover:text-gray-200 sm:right-4 sm:top-4"
            onClick={() => setSelectedPost(null)}
          >
            <X size={32} />
          </button>
          <div className="flex h-full items-start justify-center py-12 sm:py-10 md:items-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-full max-w-6xl overflow-hidden rounded-[28px] bg-white shadow-2xl md:max-h-[92vh] md:rounded-3xl">
              <div className="relative bg-black">
                <img
                  src={getAssetUrl(activeModalImage.file_url)}
                  alt={`${selectedPost.title} ${selectedImageIndex + 1}`}
                  className="max-h-[42vh] w-full object-contain sm:max-h-[50vh] md:max-h-[54vh] lg:max-h-[58vh]"
                />

                {selectedPost.images.length > 1 ? (
                  <>
                    <button
                      type="button"
                      className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/60 sm:left-4 sm:h-11 sm:w-11"
                      onClick={() =>
                        setSelectedImageIndex((current) =>
                          current === 0 ? selectedPost.images.length - 1 : current - 1
                        )
                      }
                    >
                      <ChevronLeft size={22} />
                    </button>
                    <button
                      type="button"
                      className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/60 sm:right-4 sm:h-11 sm:w-11"
                      onClick={() =>
                        setSelectedImageIndex((current) => (current + 1) % selectedPost.images.length)
                      }
                    >
                      <ChevronRight size={22} />
                    </button>
                  </>
                ) : null}
              </div>

              <div className="max-h-[calc(100vh-48vh)] overflow-y-auto overscroll-contain p-4 sm:p-5 md:max-h-[calc(92vh-54vh)] md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl text-[#8B0000] sm:text-2xl">{selectedPost.title}</h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Foto {selectedImageIndex + 1} dari {selectedPost.images.length}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs text-[#8B2500] sm:px-4 sm:py-2 sm:text-sm">
                    {selectedPost.category || "general"}
                  </span>
                </div>

                {selectedPost.description ? <p className="mt-4 text-sm leading-7 text-gray-600 sm:text-base">{selectedPost.description}</p> : null}

                {selectedPost.images.length > 1 ? (
                  <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 md:grid-cols-6">
                    {selectedPost.images.map((image, index) => (
                      <button
                        key={image.id}
                        type="button"
                        onClick={() => setSelectedImageIndex(index)}
                        className={`overflow-hidden rounded-2xl border-2 transition ${
                          index === selectedImageIndex ? "border-[#F4A024]" : "border-transparent"
                        }`}
                      >
                        <img
                          src={getAssetUrl(image.file_url)}
                          alt={`${selectedPost.title} thumbnail ${index + 1}`}
                          className="aspect-square w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="mt-5 space-y-1 text-sm text-gray-500">
                  <p>Uploader: {selectedPost.uploaded_by_name || "-"}</p>
                  <p>Tanggal: {formatDate(selectedPost.created_at)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
