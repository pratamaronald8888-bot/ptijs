import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Calendar, Clock, MapPin, Star, Users } from "lucide-react";
import { eventsAPI } from "../../../services/api";
import { subscribeEventsUpdates } from "../../lib/content-sync";
import { logClientError } from "../../lib/client-logger";
import { formatEventDateOrRoutine, formatEventTimeRange, type EndTimeMode, type RoutineType } from "../../lib/event-schedule";
import { Textarea } from "../../components/ui/textarea";
import { toast } from "sonner";

interface EventItem {
  id: number;
  title: string;
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  end_time_mode?: EndTimeMode | null;
  location?: string | null;
  description?: string | null;
  attendees?: number;
  capacity?: number | null;
  use_capacity?: boolean | null;
  hide_participant_count?: boolean | null;
  minimum_participants?: number | null;
  registered?: boolean;
  category?: string | null;
  is_routine?: boolean | null;
  routine_type?: RoutineType | null;
  day_of_week?: number | null;
  week_of_month?: number | null;
  day_of_month?: number | null;
  speaker?: string | null;
  topic?: string | null;
  is_holiday?: boolean | null;
  holiday_note?: string | null;
  review_count?: number;
  average_rating?: number;
  registration_status?: string | null;
}

interface ReviewState {
  can_review: boolean;
  attendance_id?: number | null;
  review?: {
    id: number;
    rating: number;
    comment?: string | null;
    updated_at?: string | null;
  } | null;
}

interface EventRegistrationSummary {
  id: number;
  registration_status?: string | null;
}

type EventApiRecord = Record<string, unknown>;

const toEventRegistrationSummary = (event: EventApiRecord): EventRegistrationSummary => ({
  id: Number(event.id),
  registration_status:
    typeof event.registration_status === "string" ? event.registration_status : null,
});

const toEventItem = (
  event: EventApiRecord,
  registrationByEventId: Map<number, EventRegistrationSummary>
): EventItem => ({
  id: Number(event.id),
  title: String(event.title || ""),
  date: typeof event.date === "string" ? event.date : null,
  start_time: typeof event.start_time === "string" ? event.start_time : null,
  end_time: typeof event.end_time === "string" ? event.end_time : null,
  location: typeof event.location === "string" ? event.location : null,
  description: typeof event.description === "string" ? event.description : null,
  attendees: Number(event.attendees || 0),
  capacity: typeof event.capacity === "number" ? event.capacity : event.capacity == null ? null : Number(event.capacity),
  use_capacity: Boolean(event.use_capacity),
  hide_participant_count: Boolean(event.hide_participant_count),
  minimum_participants:
    typeof event.minimum_participants === "number"
      ? event.minimum_participants
      : event.minimum_participants == null
        ? null
        : Number(event.minimum_participants),
  registered: registrationByEventId.has(Number(event.id)),
  registration_status: registrationByEventId.get(Number(event.id))?.registration_status || null,
  category: typeof event.category === "string" ? event.category : null,
  is_routine: typeof event.is_routine === "boolean" ? event.is_routine : Boolean(event.is_routine),
  routine_type: (event.routine_type as RoutineType | null | undefined) ?? null,
  day_of_week: typeof event.day_of_week === "number" ? event.day_of_week : event.day_of_week == null ? null : Number(event.day_of_week),
  week_of_month: typeof event.week_of_month === "number" ? event.week_of_month : event.week_of_month == null ? null : Number(event.week_of_month),
  day_of_month: typeof event.day_of_month === "number" ? event.day_of_month : event.day_of_month == null ? null : Number(event.day_of_month),
  end_time_mode: (event.end_time_mode as EndTimeMode | null | undefined) ?? null,
  speaker: typeof event.speaker === "string" ? event.speaker : null,
  topic: typeof event.topic === "string" ? event.topic : null,
  is_holiday: typeof event.is_holiday === "boolean" ? event.is_holiday : Boolean(event.is_holiday),
  holiday_note: typeof event.holiday_note === "string" ? event.holiday_note : null,
  review_count: Number(event.review_count || 0),
  average_rating: Number(event.average_rating || 0),
});

const mergeMemberEvents = (publishedEvents: unknown, myEvents: { events?: unknown } | null | undefined): EventItem[] => {
  const publishedEventList = Array.isArray(publishedEvents) ? publishedEvents : [];
  const myEventList = Array.isArray(myEvents?.events) ? myEvents.events : [];
  const registrationByEventId = new Map(
    myEventList.map((event) => toEventRegistrationSummary(event as EventApiRecord)).map((event) => [event.id, event])
  );

  return publishedEventList.map((event) => toEventItem(event as EventApiRecord, registrationByEventId));
};

export default function MemberEventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reviewStates, setReviewStates] = useState<Record<number, ReviewState>>({});
  const [reviewDrafts, setReviewDrafts] = useState<Record<number, { rating: string; comment: string }>>({});
  const [savingReviewEventId, setSavingReviewEventId] = useState<number | null>(null);

  useEffect(() => {
    const loadEvents = async () => {
      setIsLoading(true);
      try {
        const [publishedEvents, myEvents] = await Promise.all([
          eventsAPI.getPublishedEvents(),
          eventsAPI.getMyRegisteredEvents().catch(() => ({ events: [] })),
        ]);
        const mergedEvents = mergeMemberEvents(publishedEvents, myEvents);

        setEvents(mergedEvents);

        const attendedEvents = mergedEvents.filter((event) => event.registration_status === "attended");
        const reviewEntries = await Promise.all(
          attendedEvents.map(async (event) => {
            try {
              const reviewData = await eventsAPI.getMyEventReview(event.id);
              return [event.id, reviewData] as const;
            } catch {
              return [event.id, { can_review: false, review: null }] as const;
            }
          })
        );
        const nextReviewStates = Object.fromEntries(reviewEntries);
        setReviewStates(nextReviewStates);
        setReviewDrafts((current) => {
          const nextDrafts = { ...current };
          attendedEvents.forEach((event) => {
            const reviewState = nextReviewStates[event.id];
            const existingDraft = current[event.id];
            nextDrafts[event.id] = existingDraft || {
              rating: reviewState?.review?.rating ? String(reviewState.review.rating) : "5",
              comment: reviewState?.review?.comment || "",
            };
          });
          return nextDrafts;
        });
      } catch (error) {
        logClientError("Gagal memuat event member", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadEvents();
  }, []);

  useEffect(() => {
    const reloadEvents = async () => {
      try {
        const [publishedEvents, myEvents] = await Promise.all([
          eventsAPI.getPublishedEvents(),
          eventsAPI.getMyRegisteredEvents().catch(() => ({ events: [] })),
        ]);
        setEvents(mergeMemberEvents(publishedEvents, myEvents));
      } catch (error) {
        logClientError("Gagal memuat ulang event member", error);
      }
    };

    const unsubscribe = subscribeEventsUpdates(() => {
      void reloadEvents();
    });

    return () => unsubscribe();
  }, []);

  const attendedEventsCount = useMemo(
    () => events.filter((event) => event.registration_status === "attended").length,
    [events]
  );

  const handleSaveReview = async (eventId: number) => {
    const draft = reviewDrafts[eventId];
    const rating = Number(draft?.rating || 0);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      toast.error("Rating harus antara 1 sampai 5");
      return;
    }

    try {
      setSavingReviewEventId(eventId);
      const previousReview = reviewStates[eventId]?.review || null;
      const savedReview = await eventsAPI.saveMyEventReview(eventId, {
        rating,
        comment: draft?.comment || "",
      });
      toast.success("Review event berhasil disimpan");
      setReviewStates((current) => ({
        ...current,
        [eventId]: {
          ...(current[eventId] || { can_review: true }),
          review: savedReview,
        },
      }));
      setEvents((current) =>
        current.map((event) => {
          if (event.id !== eventId) return event;
          const previousCount = Number(event.review_count || 0);
          const previousAverage = Number(event.average_rating || 0);
          const nextCount = previousReview ? previousCount : previousCount + 1;
          const nextAverage = previousReview
            ? ((previousAverage * previousCount) - Number(previousReview.rating || 0) + Number(savedReview.rating || 0)) / Math.max(nextCount, 1)
            : ((previousAverage * previousCount) + Number(savedReview.rating || 0)) / Math.max(nextCount, 1);
          return {
            ...event,
            review_count: nextCount,
            average_rating: Number(nextAverage.toFixed(1)),
          };
        })
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan review event");
    } finally {
      setSavingReviewEventId(null);
    }
  };
  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Event</h1>
        <p className="mt-1 text-gray-600">Lihat dan daftar ke event vihara yang akan datang.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="rounded-xl border-amber-200 bg-gradient-to-br from-amber-50 to-amber-100 shadow-md">
          <CardContent className="p-6 text-center">
            <p className="mb-1 text-sm text-[#8B2500]">Event Mendatang</p>
            <h3 className="text-3xl font-bold text-[#8B2500]">{events.length}</h3>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-green-200 bg-gradient-to-br from-green-50 to-green-100 shadow-md">
          <CardContent className="p-6 text-center">
            <p className="mb-1 text-sm text-green-800">Event Terdaftar</p>
            <h3 className="text-3xl font-bold text-green-800">{events.filter((e) => e.registered).length}</h3>
          </CardContent>
        </Card>
        <Card className="rounded-xl border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 shadow-md">
          <CardContent className="p-6 text-center">
            <p className="mb-1 text-sm text-purple-800">Event Dihadiri</p>
            <h3 className="text-3xl font-bold text-purple-800">{attendedEventsCount}</h3>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <p className="text-gray-500">Memuat event...</p>
      ) : events.length === 0 ? (
        <p className="text-gray-500">Belum ada event yang tersedia saat ini.</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {events.map((event) => (
            <Card key={event.id} className="bg-white rounded-xl shadow-md border-amber-100 hover:shadow-lg transition-shadow">
              <CardHeader className="border-b border-amber-100">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <CardTitle className="text-[#8B2500] text-xl">{event.title}</CardTitle>
                  {event.registered && (
                    <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">
                      {event.registration_status === "attended" ? "Hadir" : "Terdaftar"}
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <p className="text-gray-700">{event.description || "Deskripsi belum tersedia."}</p>
                {event.is_holiday ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {event.holiday_note || "Ini adalah data libur. Tidak ada kegiatan atau absensi di hari tersebut."}
                  </div>
                ) : null}

                <div className="space-y-2">
                  <div className="flex items-start gap-2 text-gray-600">
                    <Calendar className="w-4 h-4 text-[#F4A024]" />
                    <span className="text-sm">{formatEventDateOrRoutine(event)}</span>
                  </div>
                  <div className="flex items-start gap-2 text-gray-600">
                    <Clock className="w-4 h-4 text-[#F4A024]" />
                    <span className="text-sm">{formatEventTimeRange(event)}</span>
                  </div>
                  <div className="flex items-start gap-2 text-gray-600">
                    <MapPin className="w-4 h-4 text-[#F4A024]" />
                    <span className="text-sm">{event.location || "Lokasi belum tersedia"}</span>
                  </div>
                  {event.speaker || event.topic ? (
                    <div className="text-xs text-gray-500">
                      {event.speaker ? `Pembicara: ${event.speaker}` : "Ada pembicara"}
                      {event.topic ? ` | Tema: ${event.topic}` : ""}
                    </div>
                  ) : null}
                  {event.hide_participant_count ? (
                    <div className="flex items-start gap-2 text-gray-600">
                      <Users className="w-4 h-4 text-[#F4A024]" />
                      <span className="text-sm">Jumlah peserta disembunyikan</span>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 text-gray-600">
                      <Users className="w-4 h-4 text-[#F4A024]" />
                      <span className="text-sm">
                        {event.use_capacity && event.capacity
                          ? `${event.attendees || 0} / ${event.capacity} peserta`
                          : `${event.attendees || 0} peserta`}
                      </span>
                    </div>
                  )}
                  {Number(event.minimum_participants || 0) > 0 ? (
                    <div className="text-xs text-gray-500">
                      Minimal {Number(event.minimum_participants)} peserta
                    </div>
                  ) : null}
                  <div className="flex items-start gap-2 text-gray-600">
                    <Star className="w-4 h-4 text-[#F4A024]" />
                    <span className="text-sm">
                      {event.review_count ? `${Number(event.average_rating || 0).toFixed(1)}/5 dari ${event.review_count} review` : "Belum ada review"}
                    </span>
                  </div>
                </div>

                {event.registration_status === "attended" ? (
                  <div className="rounded-2xl border border-amber-100 bg-amber-50/40 p-4 space-y-3">
                    <div>
                      <p className="text-sm font-medium text-[#8B2500]">Review Event</p>
                      <p className="text-xs text-gray-500 mt-1">
                        Kamu sudah hadir di event ini, jadi kamu bisa kirim review satu kali dan update lagi kapan pun.
                      </p>
                    </div>
                    <div>
                      <label className="mb-2 block text-sm text-gray-700">Rating</label>
                      <select
                        value={reviewDrafts[event.id]?.rating || "5"}
                        onChange={(e) => setReviewDrafts((current) => ({
                          ...current,
                          [event.id]: { rating: e.target.value, comment: current[event.id]?.comment || "" },
                        }))}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                      >
                        <option value="5">5 - Sangat baik</option>
                        <option value="4">4 - Baik</option>
                        <option value="3">3 - Cukup</option>
                        <option value="2">2 - Kurang</option>
                        <option value="1">1 - Buruk</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-2 block text-sm text-gray-700">Komentar</label>
                      <Textarea
                        value={reviewDrafts[event.id]?.comment || ""}
                        onChange={(e) => setReviewDrafts((current) => ({
                          ...current,
                          [event.id]: { rating: current[event.id]?.rating || "5", comment: e.target.value },
                        }))}
                        placeholder="Tulis pengalaman atau feedback kamu..."
                        className="min-h-[110px]"
                      />
                    </div>
                    <Button
                      className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d68d1f] sm:w-auto"
                      disabled={savingReviewEventId === event.id || !reviewStates[event.id]?.can_review}
                      onClick={() => handleSaveReview(event.id)}
                    >
                      {savingReviewEventId === event.id ? "Menyimpan..." : reviewStates[event.id]?.review ? "Perbarui Review" : "Simpan Review"}
                    </Button>
                  </div>
                ) : event.registered ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                    Review baru bisa dikirim setelah attendance event ini tercatat valid.
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

    </div>
  );
}
