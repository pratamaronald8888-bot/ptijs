import { useEffect, useState } from "react";
import { Calendar as CalendarIcon, Clock, MapPin, Image as ImageIcon } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { eventsAPI, getAssetUrl } from "../../../services/api";
import { subscribeEventsUpdates } from "../../lib/content-sync";
import { logClientError } from "../../lib/client-logger";
import { formatEventDateOrRoutine, formatEventTimeRange, isRoutineEvent, type EndTimeMode, type RoutineType } from "../../lib/event-schedule";
import { isVideoUrl } from "../../lib/media";
import { toast } from "sonner";

interface EventItem {
  id: number;
  title: string;
  description?: string | null;
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  end_time_mode?: EndTimeMode | null;
  location?: string | null;
  category?: string | null;
  cover_image?: string | null;
  status?: string | null;
  is_routine?: boolean | null;
  routine_type?: RoutineType | null;
  day_of_week?: number | null;
  week_of_month?: number | null;
  day_of_month?: number | null;
  speaker?: string | null;
  topic?: string | null;
  has_speaker?: boolean | null;
  capacity?: number | null;
  use_capacity?: boolean | null;
  hide_participant_count?: boolean | null;
  minimum_participants?: number | null;
  is_holiday?: boolean | null;
  holiday_note?: string | null;
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadEvents();
  }, []);

  useEffect(() => {
    const reloadEvents = () => {
      void loadEvents();
    };

    const unsubscribe = subscribeEventsUpdates(reloadEvents);
    const handleFocus = () => reloadEvents();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        reloadEvents();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubscribe();
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const loadEvents = async () => {
    try {
      setLoading(true);
      const data = await eventsAPI.getPublishedEvents();
      setEvents(Array.isArray(data) ? data : []);
    } catch (error) {
      logClientError("Gagal memuat event publik:", error);
      toast.error(error instanceof Error ? error.message : "Gagal memuat event.");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden py-10 sm:py-12">
      <div className="container mx-auto px-4">
        <div className="mb-10 text-center sm:mb-12">
          <h1 className="mb-4 text-3xl text-[#8B0000] sm:text-4xl md:text-5xl">Kalender Event</h1>
          <p className="text-base text-gray-600 sm:text-lg">
            Halaman ini menampilkan event yang sudah dipublikasikan dan benar-benar berasal dari database aktif.
          </p>
        </div>

        {loading ? (
          <div className="py-20 text-center text-gray-500">Memuat event...</div>
        ) : events.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => (
              <Card key={event.id} className="overflow-hidden rounded-2xl bg-white shadow-lg">
                <div className="h-44 bg-[#F6F4EC] sm:h-48">
                  {event.cover_image ? (
                    isVideoUrl(getAssetUrl(event.cover_image)) ? (
                      <video
                        src={getAssetUrl(event.cover_image)}
                        className="h-full w-full object-cover"
                        autoPlay
                        muted
                        loop
                        playsInline
                      />
                    ) : (
                      <img
                        src={getAssetUrl(event.cover_image)}
                        alt={event.title}
                        className="h-full w-full object-cover"
                      />
                    )
                  ) : (
                    <div className="flex h-full items-center justify-center text-gray-400">
                      <ImageIcon size={40} />
                    </div>
                  )}
                </div>

                <div className="space-y-4 p-4 sm:p-6">
                  <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
                    <h3 className="text-lg text-[#8B0000] sm:text-xl">{event.title}</h3>
                    <Badge className="bg-green-100 text-green-700 rounded-lg">
                      {event.is_holiday ? "libur" : isRoutineEvent(event) ? "routine" : (event.category || "event")}
                    </Badge>
                  </div>

                  <div className="space-y-2 text-sm text-gray-600">
                    <div className="flex items-start">
                      <CalendarIcon size={16} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" />
                      <span>{formatEventDateOrRoutine(event)}</span>
                    </div>
                    <div className="flex items-start">
                      <Clock size={16} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" />
                      <span>{formatEventTimeRange(event)}</span>
                    </div>
                    <div className="flex items-start">
                      <MapPin size={16} className="mr-2 mt-0.5 shrink-0 text-[#F4A024]" />
                      <span>{event.location || "Lokasi belum tersedia"}</span>
                    </div>
                    {event.has_speaker || event.speaker || event.topic ? (
                      <div className="text-xs text-gray-500">
                      {event.speaker ? `Pembicara: ${event.speaker}` : "Ada sesi pembicara"}
                        {event.topic ? ` | Tema: ${event.topic}` : ""}
                      </div>
                    ) : null}
                    {event.use_capacity && event.capacity && !event.hide_participant_count ? (
                      <div className="text-xs text-gray-500">Kapasitas: {event.capacity} peserta</div>
                    ) : null}
                    {event.hide_participant_count ? (
                      <div className="text-xs text-gray-500">Jumlah peserta disembunyikan</div>
                    ) : null}
                    {Number(event.minimum_participants || 0) > 0 ? (
                      <div className="text-xs text-gray-500">Minimal {Number(event.minimum_participants)} peserta</div>
                    ) : null}
                    {event.is_holiday ? (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {event.holiday_note || "Data ini ditandai sebagai libur. Tidak ada kegiatan atau absensi di hari tersebut."}
                      </div>
                    ) : null}
                  </div>

                  <p className="text-sm leading-relaxed text-gray-600">
                    {event.description || "Belum ada deskripsi untuk event ini."}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="mx-auto max-w-3xl rounded-2xl border-amber-100 p-6 text-center shadow-sm sm:p-10">
            <h2 className="mb-3 text-xl text-[#8B0000] sm:text-2xl">Belum Ada Event Dipublikasikan</h2>
            <p className="mb-6 text-sm text-gray-600 sm:text-base">
              Database aktif Anda saat ini belum punya data event yang dipublikasikan dan bisa ditampilkan ke halaman publik.
            </p>
            <Button onClick={() => void loadEvents()} className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl">
              Coba Muat Lagi
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
}
