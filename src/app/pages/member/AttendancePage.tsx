import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Search, Loader2, CalendarDays, Clock3, Sparkles } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { toast } from "sonner";
import { attendanceAPI } from "../../../services/api";
import { logClientError } from "../../lib/client-logger";
import { formatSessionTypeLabel } from "../../lib/terminology";

interface AttendanceRecord {
  id: number;
  session_date: string;
  session_type: string;
  attendance_type: "present" | "absent" | "late" | "on_time";
  recorded_at: string;
}

const normalizeAttendanceType = (value?: string) => {
  const normalized = String(value || "").toLowerCase();

  if (normalized === "on_time") {
    return "present";
  }

  return normalized;
};

export default function AttendancePage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("current");
  const [isLoading, setIsLoading] = useState(true);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    onTime: 0,
    late: 0,
    latest: "",
  });

  useEffect(() => {
    loadAttendanceHistory();
  }, [selectedMonth]);

  const loadAttendanceHistory = async () => {
    setIsLoading(true);
    try {
      let month: number | undefined;
      let year: number | undefined;

      if (selectedMonth !== "current") {
        const [monthStr, yearStr] = selectedMonth.split("-");
        month = parseInt(monthStr, 10) + 1;
        year = parseInt(yearStr, 10);
      }

      const data = await attendanceAPI.getMemberHistory({
        month,
        year,
        limit: 100,
      });

      const nextRecords = Array.isArray(data?.records) ? data.records : Array.isArray(data) ? data : [];
      setRecords(nextRecords);

      const joinedRecords = nextRecords.filter(
        (record: AttendanceRecord) => {
          const attendanceType = normalizeAttendanceType(record.attendance_type);
          return attendanceType === "present" || attendanceType === "late";
        }
      );

      const sortedRecords = [...joinedRecords].sort(
        (a, b) => new Date(b.recorded_at || b.session_date).getTime() - new Date(a.recorded_at || a.session_date).getTime()
      );

      setSummary({
        total: joinedRecords.length,
        onTime: nextRecords.filter(
          (record: AttendanceRecord) => normalizeAttendanceType(record.attendance_type) === "present"
        ).length,
        late: nextRecords.filter(
          (record: AttendanceRecord) => normalizeAttendanceType(record.attendance_type) === "late"
        ).length,
        latest: sortedRecords[0]?.session_date || "",
      });
    } catch (error) {
      toast.error("Gagal memuat riwayat absensi.");
      logClientError("Gagal memuat riwayat absensi", error);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredRecords = [...records]
    .filter((record) =>
      formatSessionTypeLabel(record.session_type).toLowerCase().includes(searchTerm.toLowerCase())
    )
    .sort(
      (a, b) => new Date(b.recorded_at || b.session_date).getTime() - new Date(a.recorded_at || a.session_date).getTime()
    );
  const onTimePercentage = summary.total > 0 ? Math.round((summary.onTime / summary.total) * 100) : 0;
  const donutData = [
    { name: "Tepat waktu", value: summary.onTime, color: "#16A34A" },
    { name: "Terlambat", value: summary.late, color: "#F4A024" },
  ];
  const monthOptions = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setMonth(date.getMonth() - index);
    return {
      value: `${date.getMonth()}-${date.getFullYear()}`,
      label: new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(date),
    };
  });

  const formatDate = (dateString: string) => {
    try {
      return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Bangkok",
      }).format(new Date(dateString));
    } catch {
      return dateString;
    }
  };

  const formatTime = (dateString: string) => {
    try {
      return new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Bangkok",
      }).format(new Date(dateString));
    } catch {
      return "-";
    }
  };

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Riwayat Absensi</h1>
        <p className="mt-1 text-gray-600">Riwayat kehadiranmu ditampilkan lebih ringkas dan mudah dibaca.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card className="border-amber-100 bg-white shadow-md">
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Total Kehadiran</p>
              <p className="mt-1 text-3xl font-bold text-[#8B2500]">{summary.total}</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-3">
              <CalendarDays className="h-5 w-5 text-[#F4A024]" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-100 bg-white shadow-md">
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Hadir Tepat Waktu</p>
              <p className="mt-1 text-3xl font-bold text-[#8B2500]">{summary.onTime}</p>
            </div>
            <div className="rounded-2xl bg-green-50 p-3">
              <Sparkles className="h-5 w-5 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-100 bg-white shadow-md">
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Datang Terlambat</p>
              <p className="mt-1 text-3xl font-bold text-[#8B2500]">{summary.late}</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-3">
              <Clock3 className="h-5 w-5 text-amber-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-100 bg-white shadow-md">
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Kehadiran Terakhir</p>
              <p className="mt-1 text-sm font-semibold text-[#8B2500]">{summary.latest ? formatDate(summary.latest) : "-"}</p>
            </div>
            <div className="rounded-2xl bg-orange-50 p-3">
              <Clock3 className="h-5 w-5 text-orange-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-xl border-amber-100 bg-white shadow-md">
        <CardHeader className="border-b border-amber-100">
          <CardTitle className="text-[#8B2500]">Ringkasan Ketepatan Waktu</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-center">
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#F6F4EC] px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-700">Tepat waktu</span>
                <span className="font-medium text-green-700">{summary.onTime}</span>
              </div>
            </div>
            <div className="rounded-2xl bg-[#F6F4EC] px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-700">Terlambat</span>
                <span className="font-medium text-amber-700">{summary.late}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/60 p-4 text-sm text-[#8B2500]">
              Persentase tepat waktu: <span className="font-semibold">{onTimePercentage}%</span>
            </div>
          </div>

          <div className="mx-auto h-[220px] w-full max-w-[240px]">
            {summary.total > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={2}>
                    {donutData.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-amber-200 bg-[#F6F4EC] text-sm text-gray-500">
                Belum ada data absensi.
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border-amber-100 bg-white shadow-md">
        <CardHeader className="border-b border-amber-100">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <CardTitle className="text-[#8B2500]">Riwayat Kehadiran</CardTitle>

            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  placeholder="Cari nama kegiatan..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full border-amber-200 pl-9 focus:border-[#F4A024] sm:w-72"
                />
              </div>

              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="w-full border-amber-200 sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="current">Bulan Ini</SelectItem>
                  {monthOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          {isLoading ? (
            <div className="flex items-center justify-center py-14">
              <Loader2 className="h-8 w-8 animate-spin text-[#F4A024]" />
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-amber-200 bg-[#F6F4EC] px-6 py-12 text-center text-gray-500">
              Belum ada riwayat kehadiran yang cocok dengan pencarianmu.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((record) => (
                <div
                  key={record.id}
                  className="flex flex-col gap-4 rounded-2xl border border-amber-100 bg-[#FFFCF5] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-[#8B2500]">{formatSessionTypeLabel(record.session_type)}</p>
                    <p className="mt-1 text-sm text-gray-600">{formatDate(record.session_date)}</p>
                    <span
                      className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                        normalizeAttendanceType(record.attendance_type) === "late"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-green-100 text-green-700"
                      }`}
                    >
                      {normalizeAttendanceType(record.attendance_type) === "late" ? "Terlambat" : "Tepat waktu / Hadir"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 rounded-full bg-white px-3 py-2 text-sm text-gray-700 shadow-sm">
                    <Clock3 className="h-4 w-4 text-[#F4A024]" />
                    <span>Check-in {formatTime(record.recorded_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
