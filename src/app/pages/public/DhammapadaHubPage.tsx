import { useEffect, useState } from "react";
import { Link } from "react-router";
import { BookOpenText, Search, Sparkles } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { getChapters, getDailyDhammapada, type DhammapadaChapterSummary, type DhammapadaDailyPayload } from "../../../services/dhammapada";
import DhammapadaDailyHighlight from "../../components/dhammapada/DhammapadaDailyHighlight";
import { DhammapadaEmpty, DhammapadaError, DhammapadaLoading, DhammapadaPageShell } from "../../components/dhammapada/DhammapadaStates";

export default function DhammapadaHubPage() {
  const [chapters, setChapters] = useState<DhammapadaChapterSummary[]>([]);
  const [daily, setDaily] = useState<DhammapadaDailyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const [chaptersResponse, dailyResponse] = await Promise.all([getChapters(), getDailyDhammapada()]);
      setChapters(chaptersResponse.chapters);
      setDaily(dailyResponse);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat Dhammapada Hub.");
      setChapters([]);
      setDaily(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  return (
    <DhammapadaPageShell>
      <div className="space-y-8 sm:space-y-10">
        <section className="rounded-[2rem] border border-[#E5D6BD] bg-white/85 px-6 py-8 shadow-[0_24px_70px_rgba(108,76,30,0.10)] backdrop-blur sm:px-8 sm:py-10">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#EBDAB8] bg-[#FFF8EA] px-4 py-2 text-sm text-[#A66C2C]">
              <Sparkles size={16} />
              Ruang baca Dhammapada untuk PTIJS
            </div>
            <h1 className="text-4xl text-[#8B2500] sm:text-5xl">Dhammapada Hub</h1>
            <p className="max-w-2xl text-base leading-8 text-gray-600 sm:text-lg">
              Temukan ayat demi ayat Dhammapada, kisah pengantar yang menyertainya, dan bacaan harian yang tenang untuk dibuka kapan saja.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
                <Link to="/dhammapada/daily">Buka Dhammapada Harian</Link>
              </Button>
              <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                <Link to="/dhammapada/search">
                  <Search size={16} />
                  Cari Ayat
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                <a href="https://samaggi-phala.or.id/tipitaka/dhammapada/" target="_blank" rel="noreferrer">
                  Sumber Samaggi Phala
                </a>
              </Button>
            </div>
          </div>
        </section>

        {loading ? <DhammapadaLoading lines={5} /> : null}
        {!loading && error ? (
          <DhammapadaError title="Dhammapada belum bisa dimuat" message={error} onRetry={() => void loadData()} />
        ) : null}
        {!loading && !error && daily ? <DhammapadaDailyHighlight daily={daily} /> : null}
        {!loading && !error && chapters.length === 0 ? (
          <DhammapadaEmpty
            title="Belum ada bab yang tersedia"
            message="Perpustakaan Dhammapada belum tersedia di sistem. Silakan coba lagi beberapa saat lagi."
          />
        ) : null}

        {!loading && !error && chapters.length > 0 ? (
          <section className="space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.25em] text-[#A66C2C]">Perpustakaan Bab</p>
                <h2 className="mt-2 text-3xl text-[#8B2500]">Daftar Bab Dhammapada</h2>
              </div>
              <p className="text-sm text-gray-500">{chapters.length} bab siap dibaca</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {chapters.map((chapter) => (
                <Link key={chapter.chapter_number} to={`/dhammapada/chapter/${chapter.chapter_number}`} className="group">
                  <Card className="h-full rounded-[1.75rem] border-[#E6D7BF] bg-white/95 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_20px_50px_rgba(126,92,29,0.16)]">
                    <CardContent className="flex h-full flex-col gap-4 p-6">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF4DF] text-[#8B2500]">
                          <BookOpenText size={22} />
                        </div>
                        <div className="rounded-full bg-[#F8F0E0] px-3 py-1 text-xs text-[#A66C2C]">Bab {chapter.chapter_number}</div>
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-xl leading-snug text-[#8B2500]">{chapter.chapter_title}</h3>
                        <p className="text-sm leading-7 text-gray-600">{chapter.total_verses} ayat tersedia untuk dibaca pada bab ini.</p>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </DhammapadaPageShell>
  );
}
