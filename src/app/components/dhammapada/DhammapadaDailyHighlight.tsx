import { Link } from "react-router";
import { ArrowRight, CalendarDays } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import type { DhammapadaDailyPayload } from "../../../services/dhammapada";

const sourceLabel = {
  scheduled_post: "Terjadwal hari ini",
  rotation_fallback: "Rotasi harian",
};

export default function DhammapadaDailyHighlight({ daily }: { daily: DhammapadaDailyPayload }) {
  const verse = daily.daily.verse;

  return (
    <Card className="overflow-hidden rounded-[2rem] border-[#E7DCC8] bg-white/95 shadow-[0_20px_70px_rgba(113,83,32,0.12)]">
      <CardContent className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div className="space-y-4">
          <Badge className="rounded-full border border-[#E8D8B7] bg-[#FFF7E8] px-3 py-1 text-[#8B2500]">
            <CalendarDays size={14} />
            {sourceLabel[daily.source]}
          </Badge>
          <div className="space-y-2">
            <p className="text-sm uppercase tracking-[0.25em] text-[#A66C2C]">Dhammapada Hari Ini</p>
            <h2 className="text-2xl text-[#8B2500] sm:text-3xl">{daily.daily.title}</h2>
            <p className="text-sm text-gray-500">
              Bab {verse.chapter_number} · Ayat {verse.canonical_verse_number ?? verse.verse_number}
            </p>
          </div>
          <p className="line-clamp-5 text-base leading-relaxed text-gray-700 sm:text-lg">{verse.verse_text}</p>
        </div>
        <div className="space-y-4 rounded-[1.75rem] bg-[#FCF7EE] p-5 sm:p-6">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.25em] text-[#A66C2C]">Cerita Pengantar</p>
            <h3 className="text-xl text-[#8B2500]">{verse.story_title || "Renungan Dhamma"}</h3>
          </div>
          <p className="line-clamp-6 text-sm leading-7 text-gray-600 sm:text-base">
            {verse.story_text || "Cerita lengkap belum tersedia di perpustakaan lokal, tetapi sumber aslinya tetap bisa dibaca dari halaman sumber."}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="rounded-full bg-[#8B2500] px-5 text-white hover:bg-[#6f1e00]">
              <Link to="/dhammapada/daily">
                Buka Dhammapada Harian
                <ArrowRight size={16} />
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-full border-[#D6C4A1] bg-white/80 text-[#8B2500] hover:bg-[#FFF9EF]">
              <Link to={`/dhammapada/verse/${verse.canonical_verse_number ?? verse.verse_number}`}>Baca Ayat</Link>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
