import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeft, BarChart3, CalendarRange, Clock3, Loader2, TrendingUp, Users } from "lucide-react";
import { toast } from "sonner";
import { attendanceAPI } from "../../../services/api";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "../../components/ui/chart";
import { formatSessionTypeLabel } from "../../lib/terminology";

type GroupByOption = "day" | "week" | "month";
type QuickRangeKey = "today" | "last7" | "last30" | "thisMonth" | "lastMonth" | "thisYear" | "custom";

interface AnalyticsOverview {
  filters: {
    start_date: string;
    end_date: string;
    session_id: number | null;
    group_by: GroupByOption;
    previous_period: {
      start_date: string;
      end_date: string;
    } | null;
  };
  summary: {
    total_attendance: number;
    unique_attendees: number;
    total_sessions: number;
    average_attendance_per_session: number;
    on_time_count: number;
    late_count: number;
    on_time_rate: number;
    on_time_rate_label: string;
    average_arrival_time: string | null;
    average_arrival_time_label: string;
    comparison: {
      total_attendance: ComparisonItem;
      unique_attendees: ComparisonItem;
      average_attendance_per_session: ComparisonItem;
      on_time_rate: ComparisonItem;
    } | null;
  };
  trend: Array<{
    period_start: string;
    label: string;
    total_attendance: number;
    unique_attendees: number;
  }>;
  arrival_distribution: Array<{
    bucket_index: number;
    label: string;
    total_attendance: number;
  }>;
  on_time_breakdown: Array<{
    key: string;
    label: string;
    value: number;
  }>;
  top_members: Array<{
    full_name: string;
    email: string;
    total_attendance: number;
    current_streak: number;
    longest_streak: number;
    average_arrival_time: string | null;
    average_arrival_time_label: string;
  }>;
  peak_session: {
    id: number;
    session_date: string;
    session_type: string;
    session_label: string;
    total_attendance: number;
  } | null;
  session_options: Array<{
    id: number;
    session_date: string;
    session_type: string;
    status: string;
    label: string;
  }>;
  insights: string[];
}

interface ComparisonItem {
  current: number;
  previous: number;
  delta: number | null;
  change_percent: number | null;
  direction: "up" | "down" | "flat";
  label: string;
}

const QUICK_RANGES: Array<{ key: QuickRangeKey; label: string }> = [
  { key: "today", label: "Hari Ini" },
  { key: "last7", label: "7 Hari Terakhir" },
  { key: "last30", label: "30 Hari Terakhir" },
  { key: "thisMonth", label: "Bulan Ini" },
  { key: "lastMonth", label: "Bulan Lalu" },
  { key: "thisYear", label: "Tahun Ini" },
];

const PIE_COLORS = ["#F4A024", "#8B0000"];

const toDateInputValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getDateRangeFromQuickFilter = (key: Exclude<QuickRangeKey, "custom">) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (key === "today") {
    const value = toDateInputValue(today);
    return { start: value, end: value };
  }

  if (key === "last7") {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return { start: toDateInputValue(start), end: toDateInputValue(today) };
  }

  if (key === "last30") {
    const start = new Date(today);
    start.setDate(start.getDate() - 29);
    return { start: toDateInputValue(start), end: toDateInputValue(today) };
  }

  if (key === "thisMonth") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { start: toDateInputValue(start), end: toDateInputValue(today) };
  }

  if (key === "lastMonth") {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { start: toDateInputValue(start), end: toDateInputValue(end) };
  }

  const start = new Date(today.getFullYear(), 0, 1);
  return { start: toDateInputValue(start), end: toDateInputValue(today) };
};

const formatNumber = (value: number) => new Intl.NumberFormat("id-ID").format(value || 0);

const getSessionDisplayLabel = (sessionDate: string, sessionType: string) =>
  `${sessionDate} - ${formatSessionTypeLabel(sessionType)}`;

const formatComparisonTone = (comparison?: ComparisonItem | null) => {
  if (!comparison) return "text-gray-500";
  if (comparison.direction === "up") return "text-green-700";
  if (comparison.direction === "down") return "text-red-700";
  return "text-gray-500";
};

const getComparisonText = (comparison?: ComparisonItem | null) => {
  if (!comparison) {
    return "Tidak ada pembanding";
  }

  return comparison.label;
};

const chartConfig = {
  total_attendance: { label: "Kehadiran", color: "#F4A024" },
  unique_attendees: { label: "Peserta unik", color: "#8B0000" },
  value: { label: "Jumlah", color: "#F4A024" },
  on_time: { label: "Tepat waktu", color: "#F4A024" },
  late: { label: "Terlambat", color: "#8B0000" },
};

export default function AttendanceAnalyticsPage() {
  const defaultRange = getDateRangeFromQuickFilter("last30");
  const [quickRange, setQuickRange] = useState<QuickRangeKey>("last30");
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [sessionId, setSessionId] = useState<string>("all");
  const [groupBy, setGroupBy] = useState<GroupByOption>("day");
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const loadOverview = async () => {
      try {
        setLoading(true);
        const data = await attendanceAPI.getAnalyticsOverview({
          start_date: startDate,
          end_date: endDate,
          session_id: sessionId !== "all" ? sessionId : undefined,
          group_by: groupBy,
        });

        if (!cancelled) {
          setOverview(data);
          setLoadError("");
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "Gagal memuat analitik kehadiran");
          toast.error(error instanceof Error ? error.message : "Gagal memuat analitik kehadiran");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadOverview();

    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, sessionId, groupBy]);

  const handleQuickRange = (key: Exclude<QuickRangeKey, "custom">) => {
    const range = getDateRangeFromQuickFilter(key);
    setQuickRange(key);
    setStartDate(range.start);
    setEndDate(range.end);
    setSessionId("all");
  };

  const summaryCards = useMemo(() => {
    if (!overview) return [];

    return [
      {
        title: "Total Kehadiran",
        value: formatNumber(overview.summary.total_attendance),
        note: getComparisonText(overview.summary.comparison?.total_attendance),
        tone: formatComparisonTone(overview.summary.comparison?.total_attendance),
      },
      {
        title: "Peserta Unik",
        value: formatNumber(overview.summary.unique_attendees),
        note: getComparisonText(overview.summary.comparison?.unique_attendees),
        tone: formatComparisonTone(overview.summary.comparison?.unique_attendees),
      },
      {
        title: "Rata-rata / Sesi",
        value: overview.summary.average_attendance_per_session.toFixed(1),
        note: getComparisonText(overview.summary.comparison?.average_attendance_per_session),
        tone: formatComparisonTone(overview.summary.comparison?.average_attendance_per_session),
      },
      {
        title: "Rate Tepat Waktu",
        value: overview.summary.on_time_rate_label,
        note: getComparisonText(overview.summary.comparison?.on_time_rate),
        tone: formatComparisonTone(overview.summary.comparison?.on_time_rate),
      },
      {
        title: "Rata-rata Jam Datang",
        value: overview.summary.average_arrival_time_label,
        note: `${formatNumber(overview.summary.total_sessions)} sesi dianalisis`,
        tone: "text-gray-500",
      },
    ];
  }, [overview]);

  const topSessionLabel = useMemo(() => {
    if (!overview?.peak_session) return "Belum ada sesi yang memenuhi filter ini.";
    return `${getSessionDisplayLabel(
      overview.peak_session.session_date,
      overview.peak_session.session_type
    )} paling ramai dengan ${formatNumber(overview.peak_session.total_attendance)} kehadiran.`;
  }, [overview]);

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-7 w-7 text-[#F4A024]" />
            <div>
              <h1 className="text-2xl text-[#8B0000] sm:text-3xl">Analitik Kehadiran</h1>
              <p className="mt-1 text-sm text-gray-600">
                Ringkasan kehadiran admin untuk membaca pola hadir, tren waktu datang, dan member paling konsisten.
              </p>
            </div>
          </div>
        </div>
        <Link to="/dashboard/attendance">
          <Button className="w-full rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 sm:w-auto">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali ke Kehadiran
          </Button>
        </Link>
      </div>

      <Card className="rounded-2xl border-amber-100 shadow-lg">
        <CardHeader className="gap-3">
          <CardTitle className="text-xl text-[#8B0000]">Filter</CardTitle>
          <CardDescription>Pilih periode, sesi, dan grouping yang paling relevan untuk admin review.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_RANGES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleQuickRange(item.key)}
                className={`rounded-full px-4 py-2 text-sm transition ${
                  quickRange === item.key
                    ? "bg-[#8B0000] text-white"
                    : "bg-[#F6F4EC] text-gray-700 hover:bg-amber-100"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-2 text-sm text-gray-700">
              <span className="inline-flex items-center gap-2">
                <CalendarRange className="h-4 w-4 text-[#F4A024]" />
                Tanggal mulai
              </span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => {
                  setQuickRange("custom");
                  setStartDate(event.target.value);
                }}
                className="w-full rounded-xl border border-gray-200 px-4 py-3"
              />
            </label>

            <label className="space-y-2 text-sm text-gray-700">
              <span className="inline-flex items-center gap-2">
                <CalendarRange className="h-4 w-4 text-[#F4A024]" />
                Tanggal akhir
              </span>
              <input
                type="date"
                value={endDate}
                onChange={(event) => {
                  setQuickRange("custom");
                  setEndDate(event.target.value);
                }}
                className="w-full rounded-xl border border-gray-200 px-4 py-3"
              />
            </label>

            <label className="space-y-2 text-sm text-gray-700">
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4 text-[#F4A024]" />
                Sesi
              </span>
              <select
                value={sessionId}
                onChange={(event) => setSessionId(event.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3"
              >
                <option value="all">Semua sesi</option>
                {(overview?.session_options || []).map((session) => (
                  <option key={session.id} value={session.id}>
                    {getSessionDisplayLabel(session.session_date, session.session_type)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm text-gray-700">
              <span className="inline-flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#F4A024]" />
                Kelompokkan
              </span>
              <select
                value={groupBy}
                onChange={(event) => setGroupBy(event.target.value as GroupByOption)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3"
              >
                <option value="day">Hari</option>
                <option value="week">Minggu</option>
                <option value="month">Bulan</option>
              </select>
            </label>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl bg-white py-16 shadow-lg">
          <Loader2 className="mr-3 h-6 w-6 animate-spin text-[#F4A024]" />
          <span className="text-gray-600">Memuat rekap kehadiran...</span>
        </div>
      ) : overview ? (
        <>
          {loadError ? (
            <Card className="rounded-2xl border-red-200 bg-red-50 shadow-sm">
              <CardContent className="p-4 text-sm text-red-700">
                {loadError} Tampilan akan kembali normal setelah koneksi API pulih.
              </CardContent>
            </Card>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {summaryCards.map((card) => (
              <Card key={card.title} className="rounded-2xl border-amber-100 shadow-lg">
                <CardContent className="p-5">
                  <p className="text-sm text-gray-500">{card.title}</p>
                  <p className="mt-3 text-3xl font-semibold text-[#8B0000]">{card.value}</p>
                  <p className={`mt-3 text-xs ${card.tone}`}>{card.note}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="rounded-2xl border-amber-100 shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl text-[#8B0000]">Trend Kehadiran</CardTitle>
              <CardDescription>
                Tren kehadiran berdasarkan grouping {overview.filters.group_by}. {topSessionLabel}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {overview.trend.length > 0 ? (
                <ChartContainer config={chartConfig} className="h-[300px] w-full">
                  <AreaChart data={overview.trend}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis allowDecimals={false} width={40} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Area
                      type="monotone"
                      dataKey="total_attendance"
                      stroke="var(--color-total_attendance)"
                      fill="var(--color-total_attendance)"
                      fillOpacity={0.24}
                      strokeWidth={2.5}
                    />
                    <Area
                      type="monotone"
                      dataKey="unique_attendees"
                      stroke="var(--color-unique_attendees)"
                      fill="var(--color-unique_attendees)"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ChartContainer>
              ) : (
                <div className="flex h-[300px] items-center justify-center rounded-2xl border border-dashed border-amber-200 bg-[#F6F4EC] text-sm text-gray-500">
                  Belum ada sesi pada filter ini, jadi grafik tren belum bisa ditampilkan.
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card className="rounded-2xl border-amber-100 shadow-lg">
              <CardHeader>
                <CardTitle className="text-xl text-[#8B0000]">Distribusi Jam Datang</CardTitle>
                <CardDescription>Bucket 30 menit dari waktu check-in yang tercatat.</CardDescription>
              </CardHeader>
              <CardContent>
                {overview.arrival_distribution.length > 0 ? (
                  <ChartContainer config={chartConfig} className="h-[300px] w-full">
                    <BarChart data={overview.arrival_distribution}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} angle={-35} textAnchor="end" height={70} />
                      <YAxis allowDecimals={false} width={40} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="total_attendance" radius={[10, 10, 0, 0]} fill="var(--color-value)" />
                    </BarChart>
                  </ChartContainer>
                ) : (
                  <div className="flex h-[300px] items-center justify-center rounded-2xl border border-dashed border-amber-200 bg-[#F6F4EC] text-sm text-gray-500">
                    Belum ada data jam datang pada filter ini.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-amber-100 shadow-lg">
              <CardHeader>
                <CardTitle className="text-xl text-[#8B0000]">Tepat Waktu vs Terlambat</CardTitle>
                <CardDescription>
                  {formatNumber(overview.summary.on_time_count)} tepat waktu dan {formatNumber(overview.summary.late_count)} terlambat.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-center">
                <div className="space-y-3">
                  {overview.on_time_breakdown.map((item, index) => (
                    <div key={item.key} className="flex items-center justify-between rounded-2xl bg-[#F6F4EC] px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: PIE_COLORS[index] }} />
                        <span className="text-sm text-gray-700">{item.label}</span>
                      </div>
                      <span className="font-medium text-[#8B0000]">
                        {formatNumber(item.value)} ({overview.summary.on_time_count + overview.summary.late_count > 0
                          ? `${(((item.value / (overview.summary.on_time_count + overview.summary.late_count)) * 100) || 0).toFixed(1)}%`
                          : "0.0%"})
                      </span>
                    </div>
                  ))}
                  <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/60 p-4 text-sm text-[#8B2500]">
                    Persentase hadir tepat waktu saat ini {overview.summary.on_time_rate_label}.
                  </div>
                </div>

                <ChartContainer config={chartConfig} className="mx-auto h-[220px] w-full max-w-[220px]">
                  <PieChart>
                    <Pie
                      data={overview.on_time_breakdown}
                      dataKey="value"
                      nameKey="label"
                      innerRadius={58}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {overview.on_time_breakdown.map((entry, index) => (
                        <Cell key={entry.key} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <ChartTooltip content={<ChartTooltipContent nameKey="label" />} />
                  </PieChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl border-amber-100 shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl text-[#8B0000]">Member Paling Konsisten</CardTitle>
              <CardDescription>Ranking berdasarkan total hadir dalam periode filter saat ini.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="min-w-[760px] w-full">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-sm text-gray-500">
                      <th className="px-4 py-3">Nama</th>
                      <th className="px-4 py-3">Total hadir</th>
                      <th className="px-4 py-3">Streak saat ini</th>
                      <th className="px-4 py-3">Streak terpanjang</th>
                      <th className="px-4 py-3">Rata-rata datang</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.top_members.map((member) => (
                      <tr key={`${member.full_name}-${member.email}`} className="border-b border-gray-100 last:border-b-0">
                        <td className="px-4 py-4">
                          <p className="font-medium text-gray-900">{member.full_name}</p>
                          <p className="text-xs text-gray-500">{member.email || "-"}</p>
                        </td>
                        <td className="px-4 py-4 text-[#8B0000]">{formatNumber(member.total_attendance)}</td>
                        <td className="px-4 py-4">{formatNumber(member.current_streak)}</td>
                        <td className="px-4 py-4">{formatNumber(member.longest_streak)}</td>
                        <td className="px-4 py-4">{member.average_arrival_time_label}</td>
                      </tr>
                    ))}
                    {overview.top_members.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-sm text-gray-500">
                          Belum ada record kehadiran pada filter ini.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <Card className="rounded-2xl border-amber-100 shadow-lg">
              <CardHeader>
                <CardTitle className="text-xl text-[#8B0000]">Insight</CardTitle>
                <CardDescription>Insight otomatis yang dirangkum dari filter aktif.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {overview.insights.length > 0 ? (
                  overview.insights.map((insight, index) => (
                    <div key={`${insight}-${index}`} className="rounded-2xl bg-[#F6F4EC] px-4 py-3 text-sm text-gray-700">
                      {insight}
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                    Belum cukup data untuk membuat insight otomatis.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-amber-100 shadow-lg">
              <CardHeader>
                <CardTitle className="text-xl text-[#8B0000]">Konteks</CardTitle>
                <CardDescription>Ringkasan cepat untuk sesi dan periode yang sedang dibaca.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-gray-700">
                <div className="rounded-2xl bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">Periode aktif</p>
                  <p>{overview.filters.start_date} sampai {overview.filters.end_date}</p>
                </div>
                <div className="rounded-2xl bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">Filter sesi</p>
                  <p>
                    {sessionId === "all"
                      ? "Semua sesi"
                      : (() => {
                          const selectedSession = overview.session_options.find(
                            (session) => String(session.id) === sessionId
                          );
                          return selectedSession
                            ? getSessionDisplayLabel(selectedSession.session_date, selectedSession.session_type)
                            : "Sesi terpilih";
                        })()}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">Sesi terpadat</p>
                  <p>
                    {overview.peak_session
                      ? `${overview.peak_session.session_date} - ${formatSessionTypeLabel(overview.peak_session.session_type)}`
                      : "Belum ada data"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">Rata-rata datang</p>
                  <p className="inline-flex items-center gap-2">
                    <Clock3 className="h-4 w-4 text-[#F4A024]" />
                    {overview.summary.average_arrival_time_label}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      ) : (
        <div className="rounded-2xl bg-white py-16 text-center text-gray-500 shadow-lg">
          Data analitik belum tersedia.
        </div>
      )}
    </div>
  );
}
