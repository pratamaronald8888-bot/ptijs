import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowUpRight, Download } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "../../components/ui/breadcrumb";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { getVerseDetail, type DhammapadaVerse } from "../../../services/dhammapada";
import { authAPI } from "../../../services/api";
import DhammapadaBookmarkButton from "../../components/dhammapada/DhammapadaBookmarkButton";
import DhammapadaShareCard from "../../components/dhammapada/DhammapadaShareCard";
import { downloadDhammapadaShareImage } from "../../components/dhammapada/shareVerseImage";
import DhammapadaStatusBadge from "../../components/dhammapada/DhammapadaStatusBadge";
import { DhammapadaError, DhammapadaLoading, DhammapadaPageShell } from "../../components/dhammapada/DhammapadaStates";

export default function DhammapadaVersePage() {
  const params = useParams();
  const verseNumber = params.verseNumber || "";
  const [verse, setVerse] = useState<DhammapadaVerse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isGeneratingShareImage, setIsGeneratingShareImage] = useState(false);
  const shareCardRef = useRef<HTMLDivElement | null>(null);

  const loadData = async () => {
    if (!verseNumber) {
      setError("Nomor ayat tidak ditemukan.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const response = await getVerseDetail(verseNumber);
      setVerse(response.verse);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat detail ayat.");
      setVerse(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [verseNumber]);

  const handleShareVerse = async () => {
    if (!verse || !shareCardRef.current || isGeneratingShareImage) {
      return;
    }

    try {
      setIsGeneratingShareImage(true);
      const canonicalVerseNumber = verse.canonical_verse_number ?? verse.verse_number;
      await downloadDhammapadaShareImage(shareCardRef.current, canonicalVerseNumber);
    } catch (shareError) {
      toast.error(shareError instanceof Error ? shareError.message : "Gagal membuat image ayat.");
    } finally {
      setIsGeneratingShareImage(false);
    }
  };

  return (
    <DhammapadaPageShell>
      <div className="space-y-8">
        {verse ? (
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to="/dhammapada">Dhammapada</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to={`/dhammapada/chapter/${verse.chapter_number}`}>Bab {verse.chapter_number}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Ayat {verse.canonical_verse_number ?? verse.verse_number}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) : null}

        {loading ? <DhammapadaLoading lines={5} /> : null}
        {!loading && error ? (
          <DhammapadaError title="Ayat belum bisa dibuka" message={error} onRetry={() => void loadData()} />
        ) : null}

        {!loading && !error && verse ? (
          <>
            <section className="rounded-[2rem] border border-[#E5D6BD] bg-white/92 p-6 shadow-[0_20px_60px_rgba(114,82,28,0.10)] sm:p-8">
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-full bg-[#F8F0E0] px-3 py-1 text-sm text-[#8B2500]">Bab {verse.chapter_number}</div>
                <div className="rounded-full bg-[#FFF7EA] px-3 py-1 text-sm text-[#A66C2C]">Ayat {verse.canonical_verse_number ?? verse.verse_number}</div>
                <DhammapadaStatusBadge status={verse.story_status} />
              </div>
              <h1 className="mt-5 text-4xl leading-tight text-[#8B2500]">{verse.chapter_title}</h1>
              <p className="mt-2 text-sm uppercase tracking-[0.28em] text-[#A66C2C]">{verse.verse_label || `Verse ${verse.verse_number}`}</p>
              <div className="mt-8 rounded-[1.75rem] bg-[#FCF7EE] p-6">
                <p className="text-lg leading-9 text-gray-800 sm:text-xl">{verse.verse_text}</p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button
                  type="button"
                  onClick={handleShareVerse}
                  disabled={isGeneratingShareImage}
                  variant="outline"
                  className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]"
                >
                  <Download size={16} />
                  {isGeneratingShareImage ? "Menyiapkan image..." : "Bagikan Ayat"}
                </Button>
                {authAPI.hasUsableSession() ? (
                  <>
                    <DhammapadaBookmarkButton
                      verseNumber={verse.canonical_verse_number ?? verse.verse_number}
                      className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]"
                    />
                    <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                      <Link to="/dhammapada/bookmarks">Buka Ayat Favorit</Link>
                    </Button>
                  </>
                ) : null}
              </div>
            </section>

            <section className="rounded-[2rem] border border-[#E6D7BF] bg-white/95 p-6 shadow-sm sm:p-8">
              <div className="space-y-3">
                <p className="text-sm uppercase tracking-[0.28em] text-[#A66C2C]">Cerita Pengantar</p>
                <h2 className="text-3xl text-[#8B2500]">{verse.story_title || "Cerita sumber"}</h2>
              </div>

              {verse.story_text ? (
                <div className="mt-6 whitespace-pre-line text-base leading-8 text-gray-700">{verse.story_text}</div>
              ) : (
                <div className="mt-6 space-y-4 rounded-[1.5rem] bg-[#FCF7EE] p-5">
                  <p className="text-base leading-8 text-gray-600">
                    Cerita lengkap belum tersedia di perpustakaan lokal, tetapi sumber asli tetap bisa dibuka agar bacaan tetap berlanjut dengan tenang.
                  </p>
                  {verse.story_fallback_url ? (
                    <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
                      <a href={verse.story_fallback_url} target="_blank" rel="noreferrer">
                        Baca cerita sumber
                        <ArrowUpRight size={16} />
                      </a>
                    </Button>
                  ) : null}
                </div>
              )}

              <div className="mt-8 grid gap-4 rounded-[1.5rem] border border-[#EFE2C7] bg-[#FFFDFC] p-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-[0.25em] text-[#A66C2C]">Sumber cerita</p>
                  <p className="mt-2 text-sm leading-7 text-gray-600">{verse.story_source_name || verse.source_name || "Samaggi Phala"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.25em] text-[#A66C2C]">Tautan sumber</p>
                  {(verse.story_source_url || verse.story_url) ? (
                    <a href={verse.story_source_url || verse.story_url || "#"} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-sm text-[#8B2500] underline-offset-4 hover:underline">
                      Buka halaman sumber
                    </a>
                  ) : (
                    <p className="mt-2 text-sm text-gray-500">Belum tersedia</p>
                  )}
                </div>
              </div>
            </section>
          </>
        ) : null}
      </div>
      {verse ? (
        <div className="pointer-events-none fixed left-[-9999px] top-0 opacity-0" aria-hidden="true">
          <DhammapadaShareCard
            ref={shareCardRef}
            chapterTitle={verse.chapter_title}
            verseLabel={verse.verse_label}
            verseNumber={verse.canonical_verse_number ?? verse.verse_number}
            verseText={verse.verse_text}
          />
        </div>
      ) : null}
    </DhammapadaPageShell>
  );
}
