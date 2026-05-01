import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bell, BookOpen, Calendar, Camera, Clock, Flame, Gift, HeartHandshake, ScanLine, Trophy, Users } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Calendar as CalendarComponent } from "../../components/ui/calendar";
import { userAPI } from "../../../services/api";
import { getMyDhammapadaStats, type DhammapadaBadge } from "../../../services/dhammapada";
import { logClientError } from "../../lib/client-logger";

interface RecentActivityItem {
  id: number;
  event?: string;
  session_date: string;
  session_type?: string;
  attendance_type: string;
  recorded_at: string;
}

interface EventItem {
  id: number;
  title: string;
  date: string;
  start_time?: string;
  end_time?: string;
  location?: string;
  category?: string;
  registration_status?: string;
}

interface MemberSummary {
  attendance?: {
    total?: number;
    on_time?: number;
    late?: number;
    last?: string | null;
    recent?: RecentActivityItem[];
  };
  streak?: {
    current_streak?: number;
    longest_streak?: number;
    life_points_balance?: number;
  };
  service_points?: {
    total_earned?: number;
    total_spent?: number;
    balance?: number;
  };
  events?: {
    total_registered?: number;
    upcoming_registered?: number;
    upcoming?: EventItem[];
  };
  donations?: {
    total_amount?: number;
    total_count?: number;
    latest?: string | null;
  };
  notifications?: {
    unread_count?: number;
  };
}

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(date);
};

const formatTime = (value?: string | null) => {
  if (!value) return "-";
  return String(value).slice(0, 5);
};

const formatCurrency = (value?: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const formatSessionLabel = (value?: string) => {
  if (!value) return "Sesi kegiatan";
  return value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
};

export default function MemberDashboard() {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [summary, setSummary] = useState<MemberSummary | null>(null);
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dhammapadaStats, setDhammapadaStats] = useState({
    currentReadingStreak: 0,
    currentReflectionStreak: 0,
    totalComments: 0,
    totalReflections: 0,
    totalActiveDays: 0,
    latestBadges: [] as DhammapadaBadge[],
  });

  const loadData = async () => {
    setIsLoading(true);

    try {
      const [memberSummary, myDhammapadaStats] = await Promise.all([
        userAPI.getMySummary(),
        getMyDhammapadaStats().catch(() => null),
      ]);

      setSummary(memberSummary);
      setRecentActivity(Array.isArray(memberSummary?.attendance?.recent) ? memberSummary.attendance.recent : []);
      setEvents(Array.isArray(memberSummary?.events?.upcoming) ? memberSummary.events.upcoming : []);
      setDhammapadaStats({
        currentReadingStreak: Number(myDhammapadaStats?.current_reading_streak || 0),
        currentReflectionStreak: Number(myDhammapadaStats?.current_reflection_streak || 0),
        totalComments: Number(myDhammapadaStats?.total_comments || 0),
        totalReflections: Number(myDhammapadaStats?.total_reflections || 0),
        totalActiveDays: Number(myDhammapadaStats?.total_active_days || 0),
        latestBadges: Array.isArray(myDhammapadaStats?.recent_badges) ? myDhammapadaStats.recent_badges : [],
      });
    } catch (error) {
      logClientError("Gagal memuat dashboard member", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    const handleRefresh = () => {
      void loadData();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        handleRefresh();
      }
    };

    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const stats = [
    {
      title: "Streak Saat Ini",
      value: `${summary?.streak?.current_streak ?? 0}`,
      subtitle: `${summary?.streak?.longest_streak ?? 0} hari rekor terbaik`,
      icon: Flame,
      color: "text-orange-600",
      bgColor: "bg-orange-50",
    },
    {
      title: "Riwayat Absensi",
      value: `${summary?.attendance?.total ?? 0}`,
      subtitle: `${summary?.attendance?.on_time ?? 0} tepat waktu, ${summary?.attendance?.late ?? 0} terlambat`,
      icon: Users,
      color: "text-blue-600",
      bgColor: "bg-blue-50",
    },
    {
      title: "Event Terdaftar",
      value: `${summary?.events?.total_registered ?? 0}`,
      subtitle: `${summary?.events?.upcoming_registered ?? 0} event mendatang`,
      icon: Calendar,
      color: "text-[#F4A024]",
      bgColor: "bg-amber-50",
    },
    {
      title: "Service Point",
      value: `${summary?.service_points?.balance ?? 0}`,
      subtitle: `${summary?.service_points?.total_earned ?? 0} total diperoleh`,
      icon: Trophy,
      color: "text-green-600",
      bgColor: "bg-green-50",
    },
    {
      title: "Total Donasi",
      value: formatCurrency(summary?.donations?.total_amount),
      subtitle: `${summary?.donations?.total_count ?? 0} transaksi tercatat`,
      icon: HeartHandshake,
      color: "text-rose-600",
      bgColor: "bg-rose-50",
    },
    {
      title: "Life Point",
      value: `${summary?.streak?.life_points_balance ?? 0}`,
      subtitle: "Cadangan menjaga streak",
      icon: Gift,
      color: "text-purple-600",
      bgColor: "bg-purple-50",
    },
    {
      title: "Notifikasi",
      value: `${summary?.notifications?.unread_count ?? 0}`,
      subtitle: "Belum dibaca",
      icon: Bell,
      color: "text-indigo-600",
      bgColor: "bg-indigo-50",
    },
    {
      title: "Dhammapada",
      value: `${dhammapadaStats.currentReadingStreak}`,
      subtitle: `${dhammapadaStats.totalActiveDays} hari aktif`,
      icon: BookOpen,
      color: "text-[#8B2500]",
      bgColor: "bg-[#F6F4EC]",
    },
  ];

  const quickActions = [
    { label: "Scan QR", to: "/member/scan-qr", icon: ScanLine },
    { label: "Riwayat Absensi", to: "/member/attendance", icon: Clock },
    { label: "Event Saya", to: "/member/events", icon: Calendar },
    { label: "Community", to: "/member/community", icon: Camera },
  ];

  return (
    <div className="space-y-5 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Selamat Datang Kembali!</h1>
        <p className="mt-1 text-gray-600">Ringkasan personalmu dari attendance, event, donasi, point, dan Dhammapada.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {quickActions.map((action) => (
          <Button
            key={action.to}
            asChild
            className="h-auto justify-start rounded-xl border border-amber-100 bg-white px-4 py-3 text-[#8B2500] shadow-sm hover:bg-amber-50"
          >
            <Link to={action.to}>
              <action.icon className="mr-3 h-5 w-5 text-[#F4A024]" />
              {action.label}
            </Link>
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)]">
        <Card className="rounded-xl border-amber-100 bg-white shadow-md">
          <CardHeader className="border-b border-amber-100">
            <CardTitle className="text-[#8B2500]">Progress Dhammapada</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
            <div className="rounded-lg bg-[#F6F4EC] p-4">
              <p className="text-sm text-gray-600">Reading streak</p>
              <p className="mt-2 text-3xl font-semibold text-[#8B2500]">{dhammapadaStats.currentReadingStreak}</p>
              <p className="mt-1 text-xs text-gray-500">Hari berturut membaca Dhammapada harian</p>
            </div>
            <div className="rounded-lg bg-[#F6F4EC] p-4">
              <p className="text-sm text-gray-600">Reflection streak</p>
              <p className="mt-2 text-3xl font-semibold text-[#8B2500]">{dhammapadaStats.currentReflectionStreak}</p>
              <p className="mt-1 text-xs text-gray-500">Hari berturut menulis refleksi</p>
            </div>
            <div className="rounded-lg bg-[#F6F4EC] p-4">
              <p className="text-sm text-gray-600">Komentar</p>
              <p className="mt-2 text-2xl font-semibold text-[#8B2500]">{dhammapadaStats.totalComments}</p>
              <p className="mt-1 text-xs text-gray-500">Total komentar yang pernah dikirim</p>
            </div>
            <div className="rounded-lg bg-[#F6F4EC] p-4">
              <p className="text-sm text-gray-600">Refleksi</p>
              <p className="mt-2 text-2xl font-semibold text-[#8B2500]">{dhammapadaStats.totalReflections}</p>
              <p className="mt-1 text-xs text-gray-500">Total refleksi yang pernah ditulis</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-amber-100 bg-white shadow-md">
          <CardHeader className="border-b border-amber-100">
            <CardTitle className="text-[#8B2500]">Badge Dhammapada</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="rounded-lg bg-amber-50 p-4">
              <p className="text-sm text-gray-600">Hari aktif</p>
              <p className="mt-2 text-3xl font-semibold text-[#8B2500]">{dhammapadaStats.totalActiveDays}</p>
              <p className="mt-1 text-xs text-gray-500">Jumlah hari aktif pada aktivitas Dhammapada</p>
            </div>

            {dhammapadaStats.latestBadges.length === 0 ? (
              <p className="text-sm text-gray-500">Belum ada badge Dhammapada. Coba mulai baca harian, komentar, atau tulis refleksi.</p>
            ) : (
              <div className="space-y-3">
                {dhammapadaStats.latestBadges.map((badge) => (
                  <div key={`${badge.code}-${badge.awarded_at}`} className="rounded-lg bg-[#F6F4EC] p-4">
                    <p className="font-semibold text-[#8B2500]">{badge.name}</p>
                    <p className="mt-1 text-sm text-gray-600">{badge.description}</p>
                    <p className="mt-2 text-xs text-gray-500">{badge.awarded_at}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.title} className="rounded-xl border-amber-100 bg-white shadow-md">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="mb-1 text-sm text-gray-600">{stat.title}</p>
                  <h3 className="break-words text-lg font-semibold text-[#8B2500] sm:text-xl">
                    {isLoading ? "-" : stat.value}
                  </h3>
                  <p className="mt-1 text-xs text-gray-500">{isLoading ? "Memuat data..." : stat.subtitle}</p>
                </div>
                <div className={`rounded-xl p-2 ${stat.bgColor}`}>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-xl border-amber-100 bg-white shadow-md">
          <CardHeader className="border-b border-amber-100">
            <CardTitle className="text-[#8B2500]">Aktivitas Terbaru</CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-6">
            {isLoading ? (
              <p className="text-gray-500">Memuat aktivitas terbaru...</p>
            ) : recentActivity.length === 0 ? (
              <p className="text-gray-500">Belum ada riwayat absensi terbaru.</p>
            ) : (
              <div className="space-y-3">
                {recentActivity.map((activity) => (
                  <div
                    key={activity.id}
                    className="flex flex-col gap-3 rounded-lg bg-[#F6F4EC] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-gray-700">
                        {formatDate(activity.session_date)} - {formatSessionLabel(activity.session_type || activity.event)}
                      </p>
                      <p className="text-xs text-gray-500">
                        Dicatat {new Date(activity.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                    <div className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#8B2500]">
                      {activity.attendance_type === "late" ? "Terlambat" : "Hadir"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border-amber-100 bg-white shadow-md">
          <CardHeader className="border-b border-amber-100">
            <CardTitle className="text-[#8B2500]">Event Terdaftar Mendatang</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 p-4 sm:p-6">
            {isLoading ? (
              <p className="text-gray-500">Memuat event...</p>
            ) : events.length === 0 ? (
              <p className="text-gray-500">Belum ada event terdaftar yang akan datang.</p>
            ) : (
              <ul className="space-y-3">
                {events.map((event) => (
                  <li key={event.id} className="rounded-lg bg-[#F6F4EC] p-3">
                    <p className="font-semibold text-[#8B2500]">{event.title}</p>
                    <p className="text-sm text-gray-600">{formatDate(event.date)} - {formatTime(event.start_time)}</p>
                    <p className="text-xs text-gray-500">{event.location || "Lokasi menyusul"}</p>
                  </li>
                ))}
              </ul>
            )}

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-medium text-[#8B2500]">Kalender</p>
              <div className="mt-3 overflow-x-auto">
                <CalendarComponent
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  className="min-w-[280px] rounded-md border border-amber-200"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
