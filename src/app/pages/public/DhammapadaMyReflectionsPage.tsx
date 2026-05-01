import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, BookOpen, LockKeyhole, Sparkles } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { DhammapadaEmpty, DhammapadaError, DhammapadaLoading, DhammapadaPageShell } from "../../components/dhammapada/DhammapadaStates";
import { getMyReflectionJournal, type DhammapadaMyReflectionItem } from "../../../services/dhammapada";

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

const statusBadgeMap: Record<DhammapadaMyReflectionItem["status"], string> = {
  active: "Aktif",
  hidden: "Hidden",
  deleted: "Deleted",
};

export default function DhammapadaMyReflectionsPage() {
  const [items, setItems] = useState<DhammapadaMyReflectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getMyReflectionJournal();
      setItems(response.items || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat refleksi pribadi.");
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
            <Sparkles size={16} />
            Ruang pribadi untuk meninjau perjalanan refleksimu
          </div>
          <h1 className="mt-5 text-4xl text-[#8B2500]">Refleksi Saya</h1>
          <p className="mt-4 max-w-3xl text-base leading-8 text-gray-600">
            Semua refleksi yang pernah kamu tulis terkumpul di sini, baik yang public maupun private.
            Kamu tetap bisa melihat refleksi yang pernah di-hide atau deleted agar jejak perjalananmu tetap utuh.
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
          <DhammapadaError title="Refleksi belum bisa dimuat" message={error} onRetry={() => void loadData()} />
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <DhammapadaEmpty
            title="Belum ada refleksi pribadi"
            message="Kamu belum punya refleksi. Mulailah dari Dhammapada Hari Ini dan tuliskan apa yang paling menyentuhmu."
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
                      <p className="text-sm uppercase tracking-[0.24em] text-[#A66C2C]">Refleksi</p>
                      <h2 className="text-2xl text-[#8B2500]">{item.post_title}</h2>
                      <p className="text-sm text-gray-500">{formatDateTime(item.created_at)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge className="rounded-full border border-[#E8D8B7] bg-[#FFF7E8] px-3 py-1 text-[#8B2500]">
                        {item.is_public ? "Public" : "Private"}
                      </Badge>
                      {item.is_anonymous ? (
                        <Badge className="rounded-full border border-[#E8D8B7] bg-[#F8F0E0] px-3 py-1 text-[#8B2500]">
                          Anonymous
                        </Badge>
                      ) : null}
                      {item.status !== "active" ? (
                        <Badge className="rounded-full border border-[#E0D0C0] bg-[#F7F1EA] px-3 py-1 text-[#8B2500]">
                          {statusBadgeMap[item.status]}
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-[1.5rem] bg-[#FCF7EE] p-5">
                    <p className="whitespace-pre-line text-base leading-8 text-gray-700">{item.content}</p>
                  </div>

                  <div className="flex flex-col gap-4 rounded-[1.5rem] border border-[#EFE3CC] bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-[#A66C2C]">
                        <BookOpen size={16} />
                        Konteks ayat
                      </div>
                      <p className="text-base text-[#8B2500]">{item.chapter_title}</p>
                      <p className="text-sm text-gray-600">
                        Ayat {item.canonical_verse_number ?? item.verse_number}
                        {item.verse_label ? ` · ${item.verse_label}` : ""}
                      </p>
                      {item.status === "hidden" || item.status === "deleted" ? (
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <LockKeyhole size={15} />
                          Refleksi ini masih terlihat olehmu sebagai pemilik, meski tidak tampil normal di ruang publik.
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
                        <Link to="/dhammapada/daily">Kembali ke Daily</Link>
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
