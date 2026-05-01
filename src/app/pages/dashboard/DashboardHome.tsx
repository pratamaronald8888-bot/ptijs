import { useEffect, useMemo, useState } from "react";
import {
  Users,
  TrendingUp,
  UserCheck,
  Flame,
  Award,
  Calendar,
  Loader2,
  CheckCircle,
  Gift,
} from "lucide-react";
import { motion } from "motion/react";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { adminAPI, attendanceAPI, eventsAPI, servicePointsAPI, streaksAPI, userAPI } from "../../../services/api";
import { logClientError } from "../../lib/client-logger";
import { formatSessionTypeLabel } from "../../lib/terminology";

interface DashboardUser {
  id: number;
  role?: string;
  status?: string;
}

interface DashboardSession {
  id: number;
  session_date?: string;
  session_type?: string;
  total_attended?: number;
  total_members_attended?: number;
  status?: string;
}

interface DashboardStreak {
  id?: number;
  full_name?: string;
  current_streak?: number;
  longest_streak?: number;
}

interface DashboardPoint {
  id?: number;
  full_name?: string;
  total_earned?: number;
  total_spent?: number;
  balance?: number;
  points_earned?: number;
  points_claimed?: number;
  total_points?: number;
}

interface DashboardEvent {
  id: number;
  title?: string;
  date?: string | null;
  start_time?: string | null;
  status?: string;
  is_routine?: boolean | number;
  is_holiday?: boolean | number;
}

interface UpcomingBirthday {
  id: number;
  full_name?: string;
  birthday_label?: string;
  days_until_birthday?: number;
  next_age?: number;
}

const formatDate = (value?: string | null) => {
  if (!value) {
    return "Jadwal fleksibel";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
  }).format(date);
};

const formatTime = (value?: string | null) => {
  if (!value) {
    return "-";
  }

  return value.slice(0, 5);
};

const getSessionAttendanceCount = (session: DashboardSession) =>
  session.total_attended ?? session.total_members_attended ?? 0;

const getPointBalance = (row: DashboardPoint) => row.balance ?? row.total_points ?? 0;
const getPointEarned = (row: DashboardPoint) => row.total_earned ?? row.points_earned ?? 0;
const getPointSpent = (row: DashboardPoint) => row.total_spent ?? row.points_claimed ?? 0;

export default function DashboardHome() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<DashboardUser[]>([]);
  const [sessions, setSessions] = useState<DashboardSession[]>([]);
  const [streaks, setStreaks] = useState<DashboardStreak[]>([]);
  const [points, setPoints] = useState<DashboardPoint[]>([]);
  const [events, setEvents] = useState<DashboardEvent[]>([]);
  const [upcomingBirthdays, setUpcomingBirthdays] = useState<UpcomingBirthday[]>([]);

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setLoading(true);

        const [usersRes, sessionsRes, streaksRes, pointsRes, eventsRes, birthdaysRes] = await Promise.all([
          userAPI.getAllUsers({ limit: 100 }),
          attendanceAPI.getAllSessions({ limit: 20 }),
          streaksAPI.getAllStreaks({ limit: 50 }),
          servicePointsAPI.getAllPoints({ limit: 200 }),
          eventsAPI.getAllEventsAdmin(),
          adminAPI.getUpcomingBirthdays(7),
        ]);

        setUsers(Array.isArray(usersRes?.users) ? usersRes.users : []);
        setSessions(Array.isArray(sessionsRes?.sessions) ? sessionsRes.sessions : []);
        setStreaks(Array.isArray(streaksRes?.streaks) ? streaksRes.streaks : Array.isArray(streaksRes) ? streaksRes : []);
        setPoints(Array.isArray(pointsRes?.service_points) ? pointsRes.service_points : Array.isArray(pointsRes?.points) ? pointsRes.points : Array.isArray(pointsRes) ? pointsRes : []);
        setEvents(Array.isArray(eventsRes?.events) ? eventsRes.events : Array.isArray(eventsRes) ? eventsRes : []);
        setUpcomingBirthdays(Array.isArray(birthdaysRes?.birthdays) ? birthdaysRes.birthdays : []);
      } catch (error) {
        logClientError("Gagal memuat data dashboard:", error);
      } finally {
        setLoading(false);
      }
    };

    void loadDashboard();
  }, []);

  const dashboardData = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];
    const memberUsers = users.filter((user) => user.role === "member");
    const activeMembers = memberUsers.filter((user) => user.status === "active");
    const todaySession = sessions.find((session) => session.session_date === today) || null;
    const highestStreak = [...streaks].sort((a, b) => (b.current_streak ?? 0) - (a.current_streak ?? 0))[0] || null;
    const totalPointsAwarded = points.reduce((sum, item) => sum + getPointEarned(item), 0);
    const totalPointsSpent = points.reduce((sum, item) => sum + getPointSpent(item), 0);
    const totalBalance = points.reduce((sum, item) => sum + getPointBalance(item), 0);
    const avgStreak =
      streaks.length > 0
        ? Math.round(streaks.reduce((sum, item) => sum + (item.current_streak ?? 0), 0) / streaks.length)
        : 0;
    const strongStreakMembers = streaks.filter((item) => (item.current_streak ?? 0) >= 7).length;
    const publishedEvents = events.filter((event) => event.status === "published");
    const upcomingEvents = publishedEvents.slice(0, 3);

    return {
      activeMembersCount: activeMembers.length,
      totalUsersCount: users.length,
      todayAttendanceCount: todaySession ? getSessionAttendanceCount(todaySession) : 0,
      todayAttendanceLabel: todaySession?.session_type ? formatSessionTypeLabel(todaySession.session_type) : "Belum ada sesi hari ini",
      highestStreakValue: highestStreak?.current_streak ?? 0,
      highestStreakName: highestStreak?.full_name || "Belum ada data",
      totalPointsAwarded,
      totalPointsSpent,
      totalBalance,
      avgStreak,
      strongStreakMembers,
      upcomingEvents,
      recentSessions: sessions.slice(0, 4),
    };
  }, [events, points, sessions, streaks, users]);

  const summaryCards = [
    {
      title: "Member Aktif",
      value: dashboardData.activeMembersCount.toString(),
      change: `${dashboardData.totalUsersCount} total akun di database`,
      icon: Users,
      color: "from-[#8B0000] to-[#660000]",
    },
    {
      title: "Attendance Hari Ini",
      value: dashboardData.todayAttendanceCount.toString(),
      change: dashboardData.todayAttendanceLabel,
      icon: UserCheck,
      color: "from-blue-500 to-blue-600",
    },
    {
      title: "Streak Tertinggi",
      value: `${dashboardData.highestStreakValue} hari`,
      change: dashboardData.highestStreakName,
      icon: Flame,
      color: "from-[#F4A024] to-[#d88e1f]",
    },
    {
      title: "Point Service Diberikan",
      value: dashboardData.totalPointsAwarded.toString(),
      change: `${dashboardData.totalBalance} saldo point aktif`,
      icon: Award,
      color: "from-green-500 to-green-600",
    },
  ];

  const quickStats = [
    { label: "Member streak 7+ hari", value: `${dashboardData.strongStreakMembers}`, color: "text-[#F4A024]" },
    { label: "Rata-rata streak", value: `${dashboardData.avgStreak} hari`, color: "text-blue-600" },
    { label: "Point masih aktif", value: `${dashboardData.totalBalance}`, color: "text-green-600" },
    { label: "Point sudah dipakai", value: `${dashboardData.totalPointsSpent}`, color: "text-[#8B0000]" },
  ];

  const recentActivities = dashboardData.recentSessions.map((session) => ({
    id: session.id,
    message: `${session.session_type ? formatSessionTypeLabel(session.session_type) : "Sesi kegiatan"} pada ${formatDate(session.session_date)}`,
    time: `${getSessionAttendanceCount(session)} anggota hadir`,
    icon: session.status === "closed" ? CheckCircle : Calendar,
    color: session.status === "closed" ? "text-green-600" : "text-blue-600",
  }));

  return (
    <div className="space-y-6 overflow-x-hidden sm:space-y-8">
      <div>
        <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">Ringkasan Dashboard</h1>
        <p className="text-gray-600">
          Ringkasan ini sekarang langsung mengikuti data user, attendance, streak, event, dan service point dari database.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: index * 0.08 }}
            >
              <Card className="rounded-2xl bg-white p-5 shadow-lg transition-all hover:shadow-xl sm:p-6">
                <div className="mb-4 flex items-start justify-between">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${card.color}`}
                  >
                    <Icon size={24} className="text-white" />
                  </div>
                  {loading ? (
                    <Loader2 size={18} className="animate-spin text-gray-400" />
                  ) : (
                    <TrendingUp size={20} className="text-green-600" />
                  )}
                </div>
                <h3 className="mb-1 text-2xl text-gray-800">{loading ? "-" : card.value}</h3>
                <p className="mb-2 text-sm text-gray-600">{card.title}</p>
                <p className="text-xs text-gray-500">{loading ? "Memuat data..." : card.change}</p>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-2xl bg-white p-5 shadow-lg sm:p-6">
          <h2 className="mb-4 text-lg text-[#8B0000] sm:text-xl">Aktivitas Mendatang</h2>
          <div className="space-y-3">
            {loading ? (
              <div className="flex items-center justify-center py-8 text-gray-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Memuat event...
              </div>
            ) : dashboardData.upcomingEvents.length > 0 ? (
              dashboardData.upcomingEvents.map((activity) => (
                <div
                  key={activity.id}
                  className="flex flex-col gap-3 rounded-xl bg-[#F6F4EC] p-4 transition-colors hover:bg-[#ede9dd] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center space-x-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#F4A024] to-[#d88e1f]">
                      <Calendar size={20} className="text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-gray-800">{activity.title || "Event tanpa judul"}</p>
                      <p className="text-xs text-gray-600">
                        {formatDate(activity.date)} • {formatTime(activity.start_time)}
                      </p>
                    </div>
                  </div>
                  <Badge
                    className={`rounded-lg ${
                      activity.is_holiday
                        ? "bg-red-100 text-red-700"
                        : activity.is_routine
                          ? "bg-blue-100 text-blue-700"
                          : "bg-green-100 text-green-700"
                    }`}
                  >
                    {activity.is_holiday ? "libur" : activity.is_routine ? "rutin" : "dipublikasikan"}
                  </Badge>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-gray-200 p-6 text-sm text-gray-500">
                Belum ada event yang bisa ditampilkan.
              </div>
            )}
          </div>
        </Card>

        <Card className="rounded-2xl bg-white p-5 shadow-lg sm:p-6">
          <h2 className="mb-4 text-lg text-[#8B0000] sm:text-xl">Statistik Singkat</h2>
          <div className="space-y-3">
            {quickStats.map((stat) => (
              <div
                key={stat.label}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#F6F4EC] p-4 transition-colors hover:bg-[#ede9dd]"
              >
                <div className="flex-1">
                  <p className="text-sm text-gray-800">{stat.label}</p>
                </div>
                <p className={`ml-3 shrink-0 text-sm ${stat.color}`}>{loading ? "-" : stat.value}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="rounded-2xl bg-white p-5 shadow-lg sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#F4A024] to-[#d88e1f]">
            <Gift className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg text-[#8B0000] sm:text-xl">Ulang Tahun Terdekat</h2>
            <p className="text-sm text-gray-500">Hanya menampilkan bulan/hari dan hitung mundur, tanpa tahun lahir.</p>
          </div>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-gray-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Memuat ulang tahun terdekat...
            </div>
          ) : upcomingBirthdays.length > 0 ? (
            upcomingBirthdays.map((birthday) => (
              <div
                key={birthday.id}
                className="flex flex-col gap-2 rounded-xl bg-[#F6F4EC] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm text-gray-900">{birthday.full_name || "Anggota"}</p>
                  <p className="text-xs text-gray-600">{birthday.birthday_label || "-"}</p>
                </div>
                <div className="text-sm text-gray-600 sm:text-right">
                  <p>{birthday.days_until_birthday === 0 ? "Hari ini" : `${birthday.days_until_birthday || 0} hari lagi`}</p>
                  <p className="text-xs text-gray-500">
                    {typeof birthday.next_age === "number" ? `Usia berikutnya ${birthday.next_age} tahun` : "Usia berikutnya tidak tersedia"}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-gray-200 p-6 text-sm text-gray-500">
              Belum ada tanggal lahir anggota yang bisa ditampilkan.
            </div>
          )}
        </div>
      </Card>

      <Card className="rounded-2xl bg-white p-5 shadow-lg sm:p-6">
        <h2 className="mb-4 text-lg text-[#8B0000] sm:text-xl">Aktivitas Terbaru</h2>
        <div className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-gray-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Menyusun aktivitas terbaru...
            </div>
          ) : recentActivities.length > 0 ? (
            recentActivities.map((activity) => {
              const Icon = activity.icon;
              return (
                <div
                  key={activity.id}
                  className="flex items-start space-x-4 rounded-xl p-4 transition-colors hover:bg-[#F6F4EC]"
                >
                  <div
                    className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-gray-100 ${activity.color}`}
                  >
                    <Icon size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-gray-800">{activity.message}</p>
                    <p className="mt-1 text-xs text-gray-500">{activity.time}</p>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="rounded-xl border border-dashed border-gray-200 p-6 text-sm text-gray-500">
              Aktivitas terbaru belum ada.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
