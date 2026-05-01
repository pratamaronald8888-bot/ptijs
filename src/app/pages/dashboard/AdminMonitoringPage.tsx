import { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Database, Loader2, RefreshCcw, Server, ShieldAlert, TimerReset } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { adminAPI } from "../../../services/api";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { logClientError } from "../../lib/client-logger";

type MonitoringSummary = {
  backend_status: string;
  database_status: string;
  uptime_seconds: number;
  total_requests_today: number;
  total_errors_today: number;
  failed_logins_today: number;
  successful_logins_today: number;
  average_response_time_ms: number;
  average_response_time_label: string;
  request_daily: Array<{ day: string; value: number }>;
  error_daily: Array<{ day: string; value: number }>;
  login_daily: Array<{ day: string; success: number; failed: number }>;
  endpoint_stats: Array<{ endpoint: string; total_requests: number }>;
  last_updated: string;
};

type MonitoringIssue = {
  time: string;
  category: string;
  endpoint: string;
  status: number;
  message: string;
};

type MonitoringHealth = {
  backend_running: boolean;
  database_connected: boolean;
  timestamp: string;
  environment: string;
  memory_usage: {
    rss_mb: number;
    heap_used_mb: number;
    heap_total_mb: number;
  };
  cpu_usage: {
    load_average_1m: number;
    load_average_5m: number;
    cpu_count: number;
  };
  uptime_seconds: number;
};

const formatNumber = (value: number) => new Intl.NumberFormat("id-ID").format(Number(value || 0));

const formatDateTime = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
};

const formatUptime = (seconds: number) => {
  const totalSeconds = Math.max(0, Number(seconds || 0));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (days > 0) {
    return `${days}h ${hours}j ${minutes}m`;
  }

  return `${hours}j ${minutes}m`;
};

const getStatusTone = (mode: "good" | "warning" | "error") => {
  if (mode === "error") {
    return "border-red-200 bg-red-50 text-red-700";
  }

  if (mode === "warning") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }

  return "border-emerald-200 bg-emerald-50 text-emerald-700";
};

export default function AdminMonitoringPage() {
  const [summary, setSummary] = useState<MonitoringSummary | null>(null);
  const [issues, setIssues] = useState<MonitoringIssue[]>([]);
  const [health, setHealth] = useState<MonitoringHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadMonitoring = async (silent = false) => {
    try {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const [summaryResponse, issuesResponse, healthResponse] = await Promise.all([
        adminAPI.getMonitoringSummary(),
        adminAPI.getMonitoringRecentIssues(),
        adminAPI.getMonitoringHealth(),
      ]);

      setSummary(summaryResponse);
      setIssues(Array.isArray(issuesResponse?.issues) ? issuesResponse.issues : []);
      setHealth(healthResponse);
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Monitoring belum dapat dimuat.");
      logClientError("Gagal memuat monitoring admin", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadMonitoring();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadMonitoring(true);
      }
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const automaticSummary = useMemo(() => {
    if (!summary || !health) {
      return "Ringkasan monitoring belum tersedia.";
    }

    if (!health.database_connected) {
      return "Database perlu diperiksa karena koneksi sedang bermasalah.";
    }

    if (summary.total_errors_today > 10) {
      return "Ada beberapa error yang perlu ditinjau hari ini.";
    }

    if (summary.total_errors_today > 0 || summary.failed_logins_today > 0) {
      return "Sistem berjalan, tetapi ada beberapa catatan kecil hari ini.";
    }

    return "Sistem berjalan normal dan belum ada gangguan penting hari ini.";
  }, [health, summary]);

  const statusCards = useMemo(() => {
    if (!summary || !health) {
      return [];
    }

    return [
      {
        title: "Backend",
        value: health.backend_running ? "Aman" : "Bermasalah",
        note: summary.backend_status,
        icon: Server,
        tone: health.backend_running ? "good" : "error",
      },
      {
        title: "Database",
        value: health.database_connected ? "Connected" : "Disconnected",
        note: health.database_connected ? "Koneksi database aktif" : "Perlu pemeriksaan database",
        icon: Database,
        tone: health.database_connected ? "good" : "error",
      },
      {
        title: "Error Hari Ini",
        value: formatNumber(summary.total_errors_today),
        note: "Request gagal status 500",
        icon: ShieldAlert,
        tone: summary.total_errors_today > 0 ? "warning" : "good",
      },
      {
        title: "Request Hari Ini",
        value: formatNumber(summary.total_requests_today),
        note: `Rata-rata ${summary.average_response_time_label}`,
        icon: Activity,
        tone: "good",
      },
      {
        title: "Login Gagal",
        value: formatNumber(summary.failed_logins_today),
        note: `${formatNumber(summary.successful_logins_today)} login berhasil`,
        icon: AlertTriangle,
        tone: summary.failed_logins_today > 0 ? "warning" : "good",
      },
      {
        title: "Uptime",
        value: formatUptime(summary.uptime_seconds),
        note: `Update terakhir ${formatDateTime(summary.last_updated)}`,
        icon: TimerReset,
        tone: "good",
      },
    ];
  }, [health, summary]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl bg-white py-20 shadow-lg">
        <Loader2 className="mr-3 h-6 w-6 animate-spin text-[#F4A024]" />
        <span className="text-gray-600">Memuat monitoring sistem...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl text-[#8B0000] sm:text-3xl">Monitoring Sistem</h1>
          <p className="mt-1 text-sm text-gray-600">
            Ringkasan sederhana untuk memantau kondisi backend, database, request, dan kendala terbaru.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => void loadMonitoring(true)}
          className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto"
          disabled={refreshing}
        >
          <RefreshCcw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Menyegarkan..." : "Refresh"}
        </Button>
      </div>

      <Card className="rounded-2xl border-amber-100 shadow-lg">
        <CardContent className="p-5 text-sm text-[#8B2500]">
          {automaticSummary}
        </CardContent>
      </Card>

      {loadError ? (
        <Card className="rounded-2xl border-red-200 bg-red-50 shadow-sm">
          <CardContent className="p-5 text-sm text-red-700">
            {loadError} Anda tetap bisa menekan tombol refresh setelah koneksi kembali normal.
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statusCards.map((card) => (
          <Card key={card.title} className={`rounded-2xl border shadow-lg ${getStatusTone(card.tone as "good" | "warning" | "error")}`}>
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm opacity-80">{card.title}</p>
                  <p className="mt-3 text-3xl font-semibold">{card.value}</p>
                  <p className="mt-2 text-xs opacity-80">{card.note}</p>
                </div>
                <div className="rounded-2xl bg-white/80 p-3">
                  <card.icon className="h-5 w-5" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="rounded-2xl border-amber-100 shadow-lg">
          <CardHeader>
            <CardTitle className="text-[#8B0000]">Request Harian</CardTitle>
            <CardDescription>Jumlah request yang tercatat per hari.</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {summary?.request_daily?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary.request_daily}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis allowDecimals={false} width={40} />
                  <Tooltip />
                  <Area type="monotone" dataKey="value" stroke="#F4A024" fill="#F4A024" fillOpacity={0.2} strokeWidth={2.5} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-amber-200 bg-[#F6F4EC] text-sm text-gray-500">
                Belum ada data request harian.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-amber-100 shadow-lg">
          <CardHeader>
            <CardTitle className="text-[#8B0000]">Error Harian</CardTitle>
            <CardDescription>Jumlah error sistem status 500 per hari.</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {summary?.error_daily?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.error_daily}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis allowDecimals={false} width={40} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#8B0000" radius={[10, 10, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-amber-200 bg-[#F6F4EC] text-sm text-gray-500">
                Belum ada data error harian.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <Card className="rounded-2xl border-amber-100 shadow-lg">
          <CardHeader>
            <CardTitle className="text-[#8B0000]">Login Berhasil vs Gagal</CardTitle>
            <CardDescription>Perbandingan login yang berhasil dan gagal per hari.</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {summary?.login_daily?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.login_daily}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis allowDecimals={false} width={40} />
                  <Tooltip />
                  <Bar dataKey="success" fill="#16A34A" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="failed" fill="#DC2626" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-amber-200 bg-[#F6F4EC] text-sm text-gray-500">
                Belum ada data login.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-amber-100 shadow-lg">
          <CardHeader>
            <CardTitle className="text-[#8B0000]">Kondisi Server</CardTitle>
            <CardDescription>Data singkat untuk membaca kesehatan aplikasi.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-gray-700">
            <div className="rounded-2xl bg-[#F6F4EC] p-4">
              <p className="text-xs uppercase tracking-wide text-gray-500">Environment</p>
              <p className="mt-1">{health?.environment || "-"}</p>
            </div>
            <div className="rounded-2xl bg-[#F6F4EC] p-4">
              <p className="text-xs uppercase tracking-wide text-gray-500">Memory</p>
              <p className="mt-1">RSS {health?.memory_usage?.rss_mb ?? 0} MB</p>
              <p className="text-xs text-gray-500">Heap {health?.memory_usage?.heap_used_mb ?? 0} / {health?.memory_usage?.heap_total_mb ?? 0} MB</p>
            </div>
            <div className="rounded-2xl bg-[#F6F4EC] p-4">
              <p className="text-xs uppercase tracking-wide text-gray-500">CPU</p>
              <p className="mt-1">Load 1m {health?.cpu_usage?.load_average_1m ?? 0}</p>
              <p className="text-xs text-gray-500">{formatNumber(health?.cpu_usage?.cpu_count ?? 0)} core terdeteksi</p>
            </div>
            <div className="rounded-2xl bg-[#F6F4EC] p-4">
              <p className="text-xs uppercase tracking-wide text-gray-500">Endpoint Ramai</p>
              {(summary?.endpoint_stats || []).length > 0 ? (
                <div className="mt-2 space-y-2">
                  {(summary?.endpoint_stats || []).slice(0, 4).map((item) => (
                    <div key={item.endpoint} className="flex items-center justify-between gap-3">
                      <span className="truncate text-xs text-gray-600">{item.endpoint}</span>
                      <span className="shrink-0 font-medium text-[#8B0000]">{formatNumber(item.total_requests)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-1">Belum ada statistik endpoint.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-amber-100 shadow-lg">
        <CardHeader>
          <CardTitle className="text-[#8B0000]">Isu Terbaru</CardTitle>
          <CardDescription>Pesan dibuat lebih sederhana agar mudah dipahami tanpa membuka log teknis.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="min-w-[720px] w-full">
              <thead>
                <tr className="border-b border-gray-200 text-left text-sm text-gray-500">
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Endpoint</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pesan</th>
                </tr>
              </thead>
              <tbody>
                {issues.length > 0 ? (
                  issues.map((issue) => (
                    <tr key={`${issue.time}-${issue.endpoint}-${issue.status}`} className="border-b border-gray-100 last:border-b-0">
                      <td className="px-4 py-4 text-sm text-gray-600">{formatDateTime(issue.time)}</td>
                      <td className="px-4 py-4 font-medium text-[#8B2500]">{issue.category}</td>
                      <td className="px-4 py-4 text-sm text-gray-600">{issue.endpoint}</td>
                      <td className="px-4 py-4">
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${issue.status >= 500 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
                          {issue.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-700">{issue.message}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-gray-500">
                      Belum ada isu terbaru yang perlu ditampilkan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
