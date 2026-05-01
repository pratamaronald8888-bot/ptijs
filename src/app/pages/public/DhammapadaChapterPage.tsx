import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "../../components/ui/card";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "../../components/ui/breadcrumb";
import { getChapterVerses, type DhammapadaVerse } from "../../../services/dhammapada";
import DhammapadaStatusBadge from "../../components/dhammapada/DhammapadaStatusBadge";
import { DhammapadaEmpty, DhammapadaError, DhammapadaLoading, DhammapadaPageShell } from "../../components/dhammapada/DhammapadaStates";

export default function DhammapadaChapterPage() {
  const params = useParams();
  const chapterNumber = params.chapterNumber || "";
  const [verses, setVerses] = useState<DhammapadaVerse[]>([]);
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterUrl, setChapterUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    if (!chapterNumber) {
      setError("Nomor bab tidak ditemukan.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const response = await getChapterVerses(chapterNumber);
      setVerses(response.verses);
      setChapterTitle(response.chapter.chapter_title);
      setChapterUrl(response.chapter.chapter_url);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat daftar ayat.");
      setVerses([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [chapterNumber]);

  return (
    <DhammapadaPageShell>
      <div className="space-y-8">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/dhammapada">Dhammapada</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Bab {chapterNumber}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {loading ? <DhammapadaLoading lines={6} /> : null}
        {!loading && error ? (
          <DhammapadaError title="Bab tidak bisa dibuka" message={error} onRetry={() => void loadData()} />
        ) : null}
        {!loading && !error && verses.length === 0 ? (
          <DhammapadaEmpty
            title="Ayat belum tersedia"
            message="Belum ada ayat yang dapat ditampilkan untuk bab ini."
            actionLabel="Kembali ke daftar bab"
            actionTo="/dhammapada"
          />
        ) : null}

        {!loading && !error && verses.length > 0 ? (
          <>
            <section className="rounded-[2rem] border border-[#E5D6BD] bg-white/90 px-6 py-8 shadow-[0_20px_60px_rgba(118,83,24,0.10)]">
              <p className="text-sm uppercase tracking-[0.28em] text-[#A66C2C]">Bab {chapterNumber}</p>
              <h1 className="mt-3 text-4xl text-[#8B2500]">{chapterTitle}</h1>
              <p className="mt-4 text-base leading-8 text-gray-600">
                {verses.length} ayat tersedia dalam bab ini. Silakan pilih ayat untuk membaca teks lengkap dan kisah pengantarnya.
              </p>
              {chapterUrl ? (
                <a href={chapterUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex text-sm text-[#8B2500] underline-offset-4 hover:underline">
                  Buka sumber bab asli
                </a>
              ) : null}
            </section>

            <section className="space-y-4">
              {verses.map((verse) => (
                <Link key={verse.id} to={`/dhammapada/verse/${verse.canonical_verse_number ?? verse.verse_number}`} className="group block">
                  <Card className="rounded-[1.75rem] border-[#E6D7BF] bg-white/95 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(122,90,34,0.14)]">
                    <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="rounded-full bg-[#F8F0E0] px-3 py-1 text-sm text-[#8B2500]">Ayat {verse.verse_number}</div>
                          <div className="text-sm text-gray-500">No. kanonis {verse.canonical_verse_number ?? "-"}</div>
                        </div>
                        <div>
                          <h2 className="text-xl text-[#8B2500]">{verse.story_title || "Ayat tanpa judul cerita"}</h2>
                          <p className="mt-2 line-clamp-2 text-sm leading-7 text-gray-600">{verse.verse_text}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <DhammapadaStatusBadge status={verse.story_status} />
                        <ChevronRight className="text-[#8B2500] transition-transform group-hover:translate-x-1" size={18} />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </section>
          </>
        ) : null}
      </div>
    </DhammapadaPageShell>
  );
}
