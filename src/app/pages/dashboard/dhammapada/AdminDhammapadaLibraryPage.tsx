import { useEffect, useMemo, useState } from "react";
import { BookOpen, MessageSquareText, PlusCircle, RefreshCcw, Search } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import type { AdminDhammapadaLibraryItem } from "../../../../services/dhammapada-admin";
import { getAdminDhammapadaLibrary } from "../../../../services/dhammapada-admin";
import DhammapadaStatusBadge from "../../../components/dhammapada/DhammapadaStatusBadge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Skeleton } from "../../../components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";

const chapterOptions = Array.from({ length: 26 }, (_, index) => index + 1);

const storyStatusOptions = [
  { value: "", label: "Semua status cerita" },
  { value: "success", label: "Cerita lengkap" },
  { value: "resolved_by_fallback", label: "Fallback berhasil" },
  { value: "redirected", label: "Redirected" },
  { value: "failed", label: "Cerita belum tersedia" },
  { value: "skipped_no_story_url", label: "Tanpa cerita sumber" },
];

const tableHeaderCellClass =
  "h-12 whitespace-nowrap px-4 py-0 align-middle text-[11px] font-bold uppercase tracking-[0.14em] text-[#6F3F12]";

export default function AdminDhammapadaLibraryPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<AdminDhammapadaLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chapterFilter, setChapterFilter] = useState("");
  const [storyStatusFilter, setStoryStatusFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const loadLibrary = async (silent = false) => {
    try {
      if (silent) {
        setSearching(true);
      } else {
        setLoading(true);
      }

      setError(null);
      const result = await getAdminDhammapadaLibrary({
        chapter_number: chapterFilter || undefined,
        story_status: storyStatusFilter || undefined,
        q: searchQuery || undefined,
      });
      setItems(Array.isArray(result.items) ? result.items : []);
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Gagal memuat library Dhammapada.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
      setSearching(false);
    }
  };

  useEffect(() => {
    void loadLibrary();
  }, [chapterFilter, storyStatusFilter, searchQuery]);

  const chapterSummary = useMemo(() => {
    const uniqueChapters = new Set(items.map((item) => item.chapter_number));
    const failedCount = items.filter((item) => item.story_status === "failed").length;
    return {
      totalVerses: items.length,
      totalChapters: uniqueChapters.size,
      failedCount,
    };
  }, [items]);

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  const handleCreatePost = (item: AdminDhammapadaLibraryItem) => {
    navigate(`/admin/dhammapada/posts/new?verseId=${item.id}`, {
      state: {
        selectedVerse: item,
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-lg border border-amber-100 bg-gradient-to-br from-[#FFF8E6] via-white to-[#F9F4EA] p-5 shadow-sm lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-amber-700">Dhammapada Admin</p>
          <h1 className="text-2xl font-semibold text-[#8B2500]">Library Ayat Dhammapada</h1>
          <p className="max-w-3xl text-sm leading-6 text-gray-600">
            Pilih ayat dari library untuk membuat draft post harian. Filter ini membantu admin melihat chapter, status cerita, dan kesiapan fallback link dengan cepat.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild className="rounded-md bg-[#8B2500] text-white hover:bg-[#6f1e00]">
            <Link to="/admin/dhammapada/posts/new">
              <PlusCircle className="mr-2 h-4 w-4" />
              Buat Post Baru
            </Link>
          </Button>
          <Button asChild className="rounded-md border border-amber-200 bg-white text-[#8B2500] hover:bg-amber-50">
            <Link to="/admin/dhammapada/moderation">
              <MessageSquareText className="mr-2 h-4 w-4" />
              Moderasi
            </Link>
          </Button>
          <Button
            type="button"
            onClick={() => void loadLibrary(true)}
            className="rounded-md border border-amber-200 bg-white text-[#8B2500] hover:bg-amber-50"
          >
            <RefreshCcw className={`mr-2 h-4 w-4 ${searching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="rounded-lg border-amber-100 shadow-sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-[#8B2500]">Verse aktif di hasil filter</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-2xl font-semibold text-[#8B0000]">{chapterSummary.totalVerses}</p>
          </CardContent>
        </Card>
        <Card className="rounded-lg border-amber-100 shadow-sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-[#8B2500]">Chapter terwakili</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-2xl font-semibold text-[#8B0000]">{chapterSummary.totalChapters}</p>
          </CardContent>
        </Card>
        <Card className="rounded-lg border-amber-100 shadow-sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-[#8B2500]">Story status failed</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-2xl font-semibold text-[#8B0000]">{chapterSummary.failedCount}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-lg border-amber-100 shadow-sm">
        <CardContent className="space-y-4 p-4">
          <div className="grid gap-3 lg:grid-cols-[180px_220px_minmax(0,1fr)]">
            <label className="space-y-2 text-sm text-gray-600">
              <span className="block text-sm font-medium text-[#8B2500]">Filter chapter</span>
              <select
                value={chapterFilter}
                onChange={(event) => setChapterFilter(event.target.value)}
                className="h-10 w-full rounded-md border border-amber-100 bg-white px-3 text-sm"
              >
                <option value="">Semua chapter</option>
                {chapterOptions.map((chapterNumber) => (
                  <option key={chapterNumber} value={chapterNumber}>
                    Chapter {chapterNumber}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm text-gray-600">
              <span className="block text-sm font-medium text-[#8B2500]">Story status</span>
              <select
                value={storyStatusFilter}
                onChange={(event) => setStoryStatusFilter(event.target.value)}
                className="h-10 w-full rounded-md border border-amber-100 bg-white px-3 text-sm"
              >
                {storyStatusOptions.map((option) => (
                  <option key={option.value || "all"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <form className="space-y-2" onSubmit={handleSearchSubmit}>
              <span className="block text-sm font-medium text-[#8B2500]">Cari ayat atau judul cerita</span>
              <div className="flex gap-2">
                <Input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Cari verse text, story title, atau chapter title"
                  className="h-10 rounded-md border-amber-100"
                />
                <Button type="submit" className="h-10 shrink-0 rounded-md bg-[#F4A024] text-white hover:bg-[#d88e1f]">
                  <Search className="mr-2 h-4 w-4" />
                  Cari
                </Button>
              </div>
            </form>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-lg border-amber-100 shadow-sm">
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-16 rounded-md" />
              ))}
            </div>
          ) : error ? (
            <div className="space-y-3 p-8 text-center">
              <p className="text-lg font-medium text-[#8B2500]">Library belum bisa dimuat</p>
              <p className="text-sm text-gray-600">{error}</p>
              <Button
                type="button"
                onClick={() => void loadLibrary()}
                className="rounded-md bg-[#8B2500] text-white hover:bg-[#6f1e00]"
              >
                Coba lagi
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="space-y-3 p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <BookOpen className="h-6 w-6" />
              </div>
              <p className="text-lg font-medium text-[#8B2500]">Belum ada ayat pada filter ini</p>
              <p className="text-sm text-gray-600">Coba ganti chapter, status cerita, atau kata kunci pencarian.</p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <Table className="min-w-[1120px] table-fixed">
                  <colgroup>
                    <col className="w-[210px]" />
                    <col className="w-[120px]" />
                    <col className="w-[230px]" />
                    <col className="w-[150px]" />
                    <col />
                    <col className="w-[150px]" />
                  </colgroup>
                  <TableHeader className="sticky top-0 z-10">
                    <TableRow className="h-12 border-b border-amber-200 bg-[#FFF7DF] shadow-[inset_0_-1px_0_rgba(245,158,11,0.18)] hover:bg-[#FFF7DF]">
                      <TableHead className={tableHeaderCellClass}>Chapter</TableHead>
                      <TableHead className={tableHeaderCellClass}>Verse</TableHead>
                      <TableHead className={tableHeaderCellClass}>Judul cerita</TableHead>
                      <TableHead className={tableHeaderCellClass}>Status</TableHead>
                      <TableHead className={tableHeaderCellClass}>Teks ayat</TableHead>
                      <TableHead className={`${tableHeaderCellClass} text-right`}>Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id} className="border-amber-50 align-top hover:bg-amber-50/35">
                        <TableCell className="px-4 py-3">
                          <div className="space-y-1">
                            <p className="font-semibold text-gray-900">Bab {item.chapter_number}</p>
                            <p className="line-clamp-2 text-sm leading-5 text-gray-600">{item.chapter_title}</p>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <div className="space-y-1">
                            <p className="font-semibold text-gray-900">Ayat {item.verse_number}</p>
                            <p className="text-sm text-gray-500">{item.verse_label || "-"}</p>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <p className="line-clamp-2 text-sm leading-5 text-gray-700">
                            {item.story_title || "Cerita belum memiliki judul"}
                          </p>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <DhammapadaStatusBadge status={item.story_status} />
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <p className="line-clamp-3 text-sm leading-6 text-gray-700">{item.verse_text}</p>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            onClick={() => handleCreatePost(item)}
                            className="h-9 rounded-md bg-[#F4A024] px-4 text-white hover:bg-[#d88e1f]"
                          >
                            Pilih Verse
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-amber-100 lg:hidden">
                {items.map((item) => (
                  <article key={item.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          Bab {item.chapter_number} · Ayat {item.verse_number}
                        </p>
                        <p className="mt-1 text-sm leading-5 text-gray-600">{item.chapter_title}</p>
                      </div>
                      <DhammapadaStatusBadge status={item.story_status} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#8B2500]">{item.story_title || "Cerita belum memiliki judul"}</p>
                      <p className="mt-2 line-clamp-3 text-sm leading-6 text-gray-700">{item.verse_text}</p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => handleCreatePost(item)}
                      className="h-9 w-full rounded-md bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                    >
                      Pilih Verse
                    </Button>
                  </article>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
