import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { DhammapadaEmpty, DhammapadaError, DhammapadaLoading, DhammapadaPageShell } from "../../components/dhammapada/DhammapadaStates";
import {
  getChapters,
  searchDhammapada,
  type DhammapadaChapterSummary,
  type DhammapadaSearchItem,
} from "../../../services/dhammapada";

const chapterValueFromParams = (value: string | null) => {
  if (!value) {
    return "";
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? String(parsed) : "";
};

const truncateText = (value: string, maxLength = 220) => {
  if (!value || value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength).trim()}...`;
};

export default function DhammapadaSearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [chapters, setChapters] = useState<DhammapadaChapterSummary[]>([]);
  const [items, setItems] = useState<DhammapadaSearchItem[]>([]);
  const [expandedTerms, setExpandedTerms] = useState<string[]>([]);
  const [suggestedTopics, setSuggestedTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingChapters, setLoadingChapters] = useState(true);
  const [error, setError] = useState("");
  const [queryInput, setQueryInput] = useState(searchParams.get("q") || "");
  const [chapterInput, setChapterInput] = useState(chapterValueFromParams(searchParams.get("chapter")));

  const activeQuery = (searchParams.get("q") || "").trim();
  const activeChapter = chapterValueFromParams(searchParams.get("chapter"));
  const hasSearched = activeQuery.length > 0;

  useEffect(() => {
    let isCancelled = false;

    const loadChapters = async () => {
      try {
        setLoadingChapters(true);
        const response = await getChapters();
        if (!isCancelled) {
          setChapters(response.chapters || []);
        }
      } catch {
        if (!isCancelled) {
          setChapters([]);
        }
      } finally {
        if (!isCancelled) {
          setLoadingChapters(false);
        }
      }
    };

    void loadChapters();

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    setQueryInput(activeQuery);
    setChapterInput(activeChapter);
  }, [activeQuery, activeChapter]);

  useEffect(() => {
    if (!hasSearched) {
      setItems([]);
      setExpandedTerms([]);
      setSuggestedTopics([]);
      setError("");
      setLoading(false);
      return;
    }

    let isCancelled = false;

    const runSearch = async () => {
      try {
        setLoading(true);
        setError("");
        const result = await searchDhammapada({
          q: activeQuery,
          chapter: activeChapter || undefined,
        });

        if (!isCancelled) {
          setItems(result.items || []);
          setExpandedTerms(result.expanded_terms || []);
          setSuggestedTopics(result.suggested_topics || []);
        }
      } catch (searchError) {
        if (!isCancelled) {
          setError(searchError instanceof Error ? searchError.message : "Pencarian belum bisa dijalankan.");
          setItems([]);
          setExpandedTerms([]);
          setSuggestedTopics([]);
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    void runSearch();

    return () => {
      isCancelled = true;
    };
  }, [activeQuery, activeChapter, hasSearched]);

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextParams = new URLSearchParams();
    const trimmedQuery = queryInput.trim();

    if (trimmedQuery) {
      nextParams.set("q", trimmedQuery);
    }

    if (chapterInput) {
      nextParams.set("chapter", chapterInput);
    }

    setSearchParams(nextParams);
  };

  return (
    <DhammapadaPageShell>
      <div className="space-y-8">
        <section className="rounded-[2rem] border border-[#E5D6BD] bg-white/92 p-6 shadow-[0_20px_60px_rgba(114,82,28,0.10)] sm:p-8">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF4DE] px-4 py-2 text-sm text-[#A66C2C]">
              <Search size={16} />
              Temukan ayat yang ingin kamu baca kembali
            </div>
            <h1 className="text-4xl text-[#8B2500]">Pencarian Dhammapada</h1>
            <p className="text-base leading-8 text-gray-600">
              Cari berdasarkan kata di ayat, judul cerita, atau nama bab. Kamu juga bisa mempersempit hasil hanya pada satu bab.
            </p>
          </div>

          <form className="mt-8 grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_auto]" onSubmit={handleSearchSubmit}>
            <Input
              value={queryInput}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="Cari misalnya: gajah, marah, kebahagiaan"
              className="h-12 rounded-xl border-[#DCC8A8]"
            />
            <select
              value={chapterInput}
              onChange={(event) => setChapterInput(event.target.value)}
              className="h-12 rounded-xl border border-[#DCC8A8] bg-white px-4 text-sm text-[#6A4A2B]"
              disabled={loadingChapters}
            >
              <option value="">Semua bab</option>
              {chapters.map((chapter) => (
                <option key={chapter.chapter_number} value={chapter.chapter_number}>
                  Bab {chapter.chapter_number}
                </option>
              ))}
            </select>
            <Button type="submit" className="h-12 rounded-xl bg-[#8B2500] px-6 text-white hover:bg-[#6f1e00]">
              <Search size={16} />
              Cari
            </Button>
          </form>
        </section>

        {loading ? <DhammapadaLoading lines={3} /> : null}
        {!loading && error ? (
          <DhammapadaError
            title="Pencarian belum bisa dijalankan"
            message={error}
            onRetry={() => setSearchParams(new URLSearchParams(searchParams))}
          />
        ) : null}

        {!loading && !error && !hasSearched ? (
          <DhammapadaEmpty
            title="Cari ayat yang ingin kamu temukan"
            message="Masukkan satu kata kunci untuk mulai menjelajahi ayat, kisah, atau bab yang ingin kamu buka kembali."
          />
        ) : null}

        {!loading && !error && hasSearched && items.length === 0 ? (
          <DhammapadaEmpty
            title="Tidak ditemukan hasil"
            message="Coba kata kunci lain, atau lepas filter bab agar pencarian lebih luas."
            actionLabel="Kembali ke Dhammapada Hub"
            actionTo="/dhammapada"
          />
        ) : null}

        {!loading && !error && items.length > 0 ? (
          <section className="space-y-5">
            {(expandedTerms.length > 0 || suggestedTopics.length > 0) ? (
              <Card className="rounded-[1.75rem] border-[#E6D7BF] bg-white/95 shadow-sm">
                <CardContent className="space-y-4 p-6">
                  {expandedTerms.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm uppercase tracking-[0.22em] text-[#A66C2C]">Pencarian diperluas ke</p>
                      <div className="flex flex-wrap gap-2">
                        {expandedTerms.map((term) => (
                          <span key={term} className="rounded-full bg-[#FFF4DE] px-3 py-1 text-sm text-[#8B2500]">
                            {term}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {suggestedTopics.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm uppercase tracking-[0.22em] text-[#A66C2C]">Topik terkait</p>
                      <div className="flex flex-wrap gap-2">
                        {suggestedTopics.map((topic) => (
                          <span key={topic} className="rounded-full bg-[#F8F0E0] px-3 py-1 text-sm text-[#8B2500]">
                            {topic}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}

            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.25em] text-[#A66C2C]">Hasil Pencarian</p>
                <h2 className="mt-2 text-3xl text-[#8B2500]">Ayat yang ditemukan</h2>
              </div>
              <p className="text-sm text-gray-500">{items.length} hasil</p>
            </div>

            <div className="space-y-4">
              {items.map((item) => (
                <Link key={item.verse_id} to={`/dhammapada/verse/${item.canonical_verse_number ?? item.verse_number}`} className="block">
                  <Card className="rounded-[1.75rem] border-[#E6D7BF] bg-white/95 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_20px_50px_rgba(126,92,29,0.16)]">
                    <CardContent className="space-y-4 p-6">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="rounded-full bg-[#F8F0E0] px-3 py-1 text-sm text-[#8B2500]">Bab {item.chapter_number}</div>
                        <div className="rounded-full bg-[#FFF7EA] px-3 py-1 text-sm text-[#A66C2C]">
                          {item.verse_label || `Ayat ${item.canonical_verse_number ?? item.verse_number}`}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-2xl text-[#8B2500]">{item.chapter_title}</h3>
                        <p className="line-clamp-3 whitespace-pre-line text-base leading-8 text-gray-700">
                          {truncateText(item.verse_preview || item.verse_text)}
                        </p>
                      </div>

                      {item.story_title ? (
                        <p className="text-sm leading-7 text-[#A66C2C]">Cerita terkait: {item.story_title}</p>
                      ) : null}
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
