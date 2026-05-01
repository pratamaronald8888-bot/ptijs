import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, CalendarDays, Download } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import DhammapadaBookmarkButton from "../../components/dhammapada/DhammapadaBookmarkButton";
import DhammapadaShareCard from "../../components/dhammapada/DhammapadaShareCard";
import { downloadDhammapadaShareImage } from "../../components/dhammapada/shareVerseImage";
import { getDailyDhammapada, trackDhammapadaRead, type DhammapadaDailyPayload } from "../../../services/dhammapada";
import { authAPI } from "../../../services/api";
import DhammapadaInteractionsPanel from "../../components/dhammapada/DhammapadaInteractionsPanel";
import { DhammapadaError, DhammapadaLoading, DhammapadaPageShell } from "../../components/dhammapada/DhammapadaStates";

const sourceLabel = {
  scheduled_post: "Diambil dari post terjadwal",
  rotation_fallback: "Diambil dari rotasi harian",
};

export default function DhammapadaDailyPage() {
  const [daily, setDaily] = useState<DhammapadaDailyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isGeneratingShareImage, setIsGeneratingShareImage] = useState(false);
  const shareCardRef = useRef<HTMLDivElement | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getDailyDhammapada();
      setDaily(response);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat Dhammapada harian.");
      setDaily(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!daily?.daily?.post_id || !authAPI.hasUsableSession()) {
      return;
    }

    let isCancelled = false;

    const trackRead = async () => {
      try {
        const result = await trackDhammapadaRead(daily.daily.post_id);
        if (isCancelled) {
          return;
        }

        const latestBadge = Array.isArray(result.newly_awarded_badges) ? result.newly_awarded_badges[0] : null;
        if (latestBadge) {
          toast.success(`Badge baru: ${latestBadge.name}`);
        }
      } catch {
        // Keep reading flow quiet if tracking fails.
      }
    };

    void trackRead();

    return () => {
      isCancelled = true;
    };
  }, [daily?.daily?.post_id]);

  const handleShareVerse = async () => {
    const verse = daily?.daily?.verse;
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
        {loading ? <DhammapadaLoading lines={5} /> : null}
        {!loading && error ? (
          <DhammapadaError title="Dhammapada harian belum bisa dimuat" message={error} onRetry={() => void loadData()} />
        ) : null}

        {!loading && !error && daily ? (
          <>
            <section className="rounded-[2rem] border border-[#E5D6BD] bg-white/92 p-6 shadow-[0_20px_60px_rgba(114,82,28,0.10)] sm:p-8">
              <div className="flex flex-wrap items-center gap-3">
                <Badge className="rounded-full border border-[#E8D8B7] bg-[#FFF7E8] px-3 py-1 text-[#8B2500]">
                  <CalendarDays size={14} />
                  {sourceLabel[daily.source]}
                </Badge>
                <div className="rounded-full bg-[#F8F0E0] px-3 py-1 text-sm text-[#A66C2C]">
                  Bab {daily.daily.verse.chapter_number} · Ayat {daily.daily.verse.canonical_verse_number ?? daily.daily.verse.verse_number}
                </div>
              </div>
              <h1 className="mt-5 text-4xl text-[#8B2500]">{daily.daily.title}</h1>
              {daily.daily.caption ? <p className="mt-3 max-w-3xl text-base leading-8 text-gray-600">{daily.daily.caption}</p> : null}
              <div className="mt-8 rounded-[1.75rem] bg-[#FCF7EE] p-6">
                <p className="text-lg leading-9 text-gray-800 sm:text-xl">{daily.daily.verse.verse_text}</p>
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
                      verseNumber={daily.daily.verse.canonical_verse_number ?? daily.daily.verse.verse_number}
                      className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]"
                    />
                    <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                      <Link to="/dhammapada/my-reflections">Buka Refleksi Saya</Link>
                    </Button>
                    <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                      <Link to="/dhammapada/bookmarks">Buka Ayat Favorit</Link>
                    </Button>
                  </>
                ) : null}
              </div>
            </section>

            <section className="rounded-[2rem] border border-[#E6D7BF] bg-white/95 p-6 shadow-sm sm:p-8">
              <div className="space-y-3">
                <p className="text-sm uppercase tracking-[0.28em] text-[#A66C2C]">Cerita Hari Ini</p>
                <h2 className="text-3xl text-[#8B2500]">{daily.daily.verse.story_title || "Cerita sumber"}</h2>
              </div>
              {daily.daily.verse.story_text ? (
                <div className="mt-6 whitespace-pre-line text-base leading-8 text-gray-700">{daily.daily.verse.story_text}</div>
              ) : (
                <div className="mt-6 space-y-4 rounded-[1.5rem] bg-[#FCF7EE] p-5">
                  <p className="text-base leading-8 text-gray-600">
                    Cerita lengkap belum tersedia di perpustakaan lokal, tetapi sumber bacaan tetap disediakan agar Anda bisa melanjutkan membaca dengan tenang.
                  </p>
                  {daily.daily.verse.story_fallback_url ? (
                    <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
                      <a href={daily.daily.verse.story_fallback_url} target="_blank" rel="noreferrer">
                        Baca cerita sumber
                        <ArrowUpRight size={16} />
                      </a>
                    </Button>
                  ) : null}
                </div>
              )}
            </section>

            <Card className="rounded-[1.75rem] border-[#E6D7BF] bg-white/95 shadow-sm">
              <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm uppercase tracking-[0.24em] text-[#A66C2C]">Lanjutkan membaca</p>
                  <h3 className="text-2xl text-[#8B2500]">{daily.daily.verse.chapter_title}</h3>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                    <Link to={`/dhammapada/chapter/${daily.daily.verse.chapter_number}`}>Buka Bab</Link>
                  </Button>
                  <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
                    <Link to={`/dhammapada/verse/${daily.daily.verse.canonical_verse_number ?? daily.daily.verse.verse_number}`}>Buka Detail Ayat</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>

            <DhammapadaInteractionsPanel postId={daily.daily.post_id ?? null} />
          </>
        ) : null}
      </div>
      {daily?.daily?.verse ? (
        <div className="pointer-events-none fixed left-[-9999px] top-0 opacity-0" aria-hidden="true">
          <DhammapadaShareCard
            ref={shareCardRef}
            chapterTitle={daily.daily.verse.chapter_title}
            verseLabel={daily.daily.verse.verse_label}
            verseNumber={daily.daily.verse.canonical_verse_number ?? daily.daily.verse.verse_number}
            verseText={daily.daily.verse.verse_text}
          />
        </div>
      ) : null}
    </DhammapadaPageShell>
  );
}
