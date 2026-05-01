import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, Bookmark, Clock3 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { DhammapadaEmpty, DhammapadaError, DhammapadaLoading, DhammapadaPageShell } from "../../components/dhammapada/DhammapadaStates";
import { getMyBookmarks, type DhammapadaBookmarkItem } from "../../../services/dhammapada";

const formatDateTime = (value: string | null | undefined) => {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export default function DhammapadaBookmarksPage() {
  const [items, setItems] = useState<DhammapadaBookmarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getMyBookmarks();
      setItems(response.items || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat ayat favorit.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  return (
    <DhammapadaPageShell>
      <div className="space-y-8">
        <section className="rounded-[2rem] border border-[#E5D6BD] bg-white/92 p-6 shadow-[0_20px_60px_rgba(114,82,28,0.10)] sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF4DE] px-4 py-2 text-sm text-[#A66C2C]">
            <Bookmark size={16} />
            Ayat yang ingin kamu simpan dan baca kembali
          </div>
          <h1 className="mt-5 text-4xl text-[#8B2500]">Ayat Favorit</h1>
          <p className="mt-4 max-w-3xl text-base leading-8 text-gray-600">
            Simpan ayat yang terasa paling bermakna bagimu. Tempat ini bisa menjadi sudut tenang untuk kembali ke kalimat-kalimat yang ingin kamu renungkan lagi nanti.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
              <Link to="/dhammapada/daily">Buka Dhammapada Hari Ini</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
              <Link to="/dhammapada">
                Jelajahi Hub
                <ArrowRight size={16} />
              </Link>
            </Button>
          </div>
        </section>

        {loading ? <DhammapadaLoading lines={4} /> : null}
        {!loading && error ? (
          <DhammapadaError title="Ayat favorit belum bisa dimuat" message={error} onRetry={() => void loadData()} />
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <DhammapadaEmpty
            title="Belum ada ayat favorit"
            message="Kamu belum menyimpan ayat apa pun. Mulailah dari Dhammapada Hari Ini atau jelajahi ayat yang paling ingin kamu baca ulang nanti."
            actionLabel="Mulai dari Dhammapada Hari Ini"
            actionTo="/dhammapada/daily"
          />
        ) : null}

        {!loading && !error && items.length > 0 ? (
          <div className="space-y-5">
            {items.map((item) => (
              <Card key={item.id} className="rounded-[1.75rem] border-[#E6D7BF] bg-white/95 shadow-sm">
                <CardContent className="space-y-5 p-6 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <p className="text-sm uppercase tracking-[0.24em] text-[#A66C2C]">Ayat Favorit</p>
                      <h2 className="text-2xl text-[#8B2500]">{item.chapter_title}</h2>
                      <p className="text-sm text-gray-500">
                        Ayat {item.canonical_verse_number ?? item.verse_number}
                        {item.verse_label ? ` · ${item.verse_label}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <Clock3 size={15} />
                      Disimpan {formatDateTime(item.created_at)}
                    </div>
                  </div>

                  <div className="rounded-[1.5rem] bg-[#FCF7EE] p-5">
                    <p className="line-clamp-4 whitespace-pre-line text-base leading-8 text-gray-700">{item.verse_text}</p>
                  </div>

                  <div className="flex flex-col gap-4 rounded-[1.5rem] border border-[#EFE3CC] bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <p className="text-sm text-[#A66C2C]">Cerita terkait</p>
                      <p className="text-base text-[#8B2500]">{item.story_title || "Cerita sumber"}</p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                        <Link to={`/dhammapada/chapter/${item.chapter_number}`}>Buka Bab</Link>
                      </Button>
                      <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
                        <Link to={`/dhammapada/verse/${item.canonical_verse_number ?? item.verse_number}`}>Buka Ayat</Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : null}
      </div>
    </DhammapadaPageShell>
  );
}
