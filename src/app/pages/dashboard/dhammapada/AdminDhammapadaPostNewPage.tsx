import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, PenSquare } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import type { AdminDhammapadaLibraryItem } from "../../../../services/dhammapada-admin";
import { createAdminDhammapadaPost, getAdminDhammapadaLibrary } from "../../../../services/dhammapada-admin";
import DhammapadaStatusBadge from "../../../components/dhammapada/DhammapadaStatusBadge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Skeleton } from "../../../components/ui/skeleton";
import { Textarea } from "../../../components/ui/textarea";

type LocationState = {
  selectedVerse?: AdminDhammapadaLibraryItem;
};

export default function AdminDhammapadaPostNewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locationState = (location.state as LocationState | null) || null;
  const verseIdFromQuery = Number(searchParams.get("verseId") || "");

  const [libraryItems, setLibraryItems] = useState<AdminDhammapadaLibraryItem[]>([]);
  const [selectedVerseId, setSelectedVerseId] = useState<number | "">(
    locationState?.selectedVerse?.id || (Number.isFinite(verseIdFromQuery) ? verseIdFromQuery : "")
  );
  const [titleOverride, setTitleOverride] = useState("");
  const [reflectionText, setReflectionText] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadLibrary = async () => {
      try {
        setLoading(true);
        const result = await getAdminDhammapadaLibrary();
        setLibraryItems(Array.isArray(result.items) ? result.items : []);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Gagal memuat library untuk membuat post.");
      } finally {
        setLoading(false);
      }
    };

    void loadLibrary();
  }, []);

  const selectedVerse = useMemo(() => {
    if (locationState?.selectedVerse && locationState.selectedVerse.id === selectedVerseId) {
      return locationState.selectedVerse;
    }

    return libraryItems.find((item) => item.id === selectedVerseId) || null;
  }, [libraryItems, locationState?.selectedVerse, selectedVerseId]);

  const handleCreateDraft = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedVerseId) {
      toast.error("Pilih verse dulu sebelum membuat draft.");
      return;
    }

    try {
      setSubmitting(true);
      const post = await createAdminDhammapadaPost({
        verse_id: Number(selectedVerseId),
        title_override: titleOverride.trim() || null,
        caption: reflectionText.trim() || null,
        status: "draft",
      });

      toast.success("Draft Dhammapada berhasil dibuat.");
      navigate(`/admin/dhammapada/posts/${post.id}/edit`, {
        replace: true,
        state: {
          post,
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membuat draft Dhammapada.");
    } finally {
      setSubmitting(false);
    }
  };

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
          <h1 className="mt-2 text-3xl text-[#8B2500]">Buat Draft Post Baru</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
            Pilih satu ayat dari library, lalu siapkan judul dan refleksi singkat untuk post admin. Status awal akan disimpan sebagai draft.
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(360px,0.8fr)]">
        <Card className="rounded-3xl border-amber-100 shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl text-[#8B2500]">Form Draft</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-4">
                <Skeleton className="h-10 rounded-xl" />
                <Skeleton className="h-10 rounded-xl" />
                <Skeleton className="h-32 rounded-2xl" />
              </div>
            ) : (
              <form className="space-y-5" onSubmit={handleCreateDraft}>
                <div className="space-y-2">
                  <Label htmlFor="verse-id">Verse pilihan</Label>
                  <select
                    id="verse-id"
                    value={selectedVerseId}
                    onChange={(event) => setSelectedVerseId(Number(event.target.value || 0) || "")}
                    className="w-full rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm"
                  >
                    <option value="">Pilih verse dari library</option>
                    {libraryItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        Bab {item.chapter_number} · Ayat {item.verse_number} · {item.story_title || item.verse_label || "Tanpa judul cerita"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="title-override">Title override</Label>
                  <Input
                    id="title-override"
                    value={titleOverride}
                    onChange={(event) => setTitleOverride(event.target.value)}
                    placeholder="Judul admin untuk post Dhammapada"
                    className="rounded-xl border-amber-100"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reflection-text">Reflection text opsional</Label>
                  <Textarea
                    id="reflection-text"
                    value={reflectionText}
                    onChange={(event) => setReflectionText(event.target.value)}
                    placeholder="Refleksi singkat admin. Field ini akan dikirim ke backend sebagai caption."
                    className="min-h-36 rounded-2xl border-amber-100"
                  />
                </div>

                <div className="rounded-2xl border border-amber-100 bg-[#FCFAF3] p-4 text-sm text-gray-600">
                  Draft akan dibuat dengan status <span className="font-medium text-[#8B2500]">draft</span>. Setelah tersimpan, Anda bisa membuka halaman edit untuk ubah status atau menjadwalkan publikasi.
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#8B2500] text-white hover:bg-[#6f1e00]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Menyimpan draft...
                    </>
                  ) : (
                    <>
                      <PenSquare className="mr-2 h-4 w-4" />
                      Buat Draft
                    </>
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-amber-100 shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl text-[#8B2500]">Preview Verse</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedVerse ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
                    Bab {selectedVerse.chapter_number}
                  </span>
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700">
                    Ayat {selectedVerse.verse_number}
                  </span>
                  <DhammapadaStatusBadge status={selectedVerse.story_status} />
                </div>
                <div>
                  <p className="text-sm text-gray-500">{selectedVerse.chapter_title}</p>
                  <h2 className="mt-1 text-2xl text-[#8B0000]">
                    {selectedVerse.story_title || selectedVerse.verse_label || "Verse Dhammapada"}
                  </h2>
                </div>
                <div className="rounded-2xl bg-[#FCFAF3] p-5 text-sm leading-7 text-gray-700">
                  {selectedVerse.verse_text}
                </div>
                {selectedVerse.story_has_fallback_link ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    Cerita utama belum lengkap. Frontend public tetap bisa menampilkan tombol fallback ke sumber cerita.
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-sm text-gray-500">
                Pilih verse untuk melihat ringkasan ayat yang akan dipakai pada draft post.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
