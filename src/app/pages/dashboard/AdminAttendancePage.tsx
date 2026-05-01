import { useState, useEffect, useRef } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  QrCode,
  UserPlus,
  Clock,
  CheckCircle,
  Search,
  Calendar,
  Users,
  Loader2,
  Trash2,
  AlertTriangle,
  History,
  PencilLine,
} from "lucide-react";
import { toast } from "sonner";
import { attendanceAPI, userAPI } from "../../../services/api";
import { logClientError } from "../../lib/client-logger";
import { formatSessionTypeLabel, normalizeAttendanceSessionTypeInput } from "../../lib/terminology";

interface AttendanceRecord {
  id: number;
  member_id: number;
  user_id: number;
  full_name: string;
  email: string;
  recorded_at: string;
  attendance_type: "present" | "absent" | "late" | "on_time";
  original_attendance_type?: "present" | "absent" | "late" | "on_time";
  admin_override_type?: "late" | "on_time" | null;
  check_in_method?: "qr" | "manual";
}

interface AttendanceSession {
  id: number;
  session_code: string;
  session_date: string;
  session_type: string;
  status: "active" | "closed";
  cutoff_time?: string | null;
  qr_expires_at?: string | null;
  total_members_attended?: number;
  qr_code?: string;
}

interface User {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
}

interface LeaderCandidate {
  user_id: number;
  full_name: string;
  email: string;
}

interface HistorySession {
  id: number;
  session_date: string;
  session_type: string;
  total_attended: number;
  status: string;
}

const ATTENDANCE_LOG_POLL_INTERVAL_MS = 10000;
const USER_PAGE_SIZE = 100;

export default function AdminAttendancePage() {
  const [activeSession, setActiveSession] = useState<AttendanceSession | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [allMembers, setAllMembers] = useState<User[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [qrCountdown, setQrCountdown] = useState(30);

  const [formDate, setFormDate] = useState(new Date().toISOString().split("T")[0]);
  const [formSessionType, setFormSessionType] = useState("Kebaktian");
  const [formStartTime, setFormStartTime] = useState("07:00");
  const [formEndTime, setFormEndTime] = useState("");
  const [formNotes, setFormNotes] = useState("");

  const [closingNotes, setClosingNotes] = useState("");
  const [showCloseForm, setShowCloseForm] = useState(false);
  const [awardLeaderPoints, setAwardLeaderPoints] = useState(false);
  const [leaderSelections, setLeaderSelections] = useState<string[]>(["", "", ""]);
  const [leaderSearches, setLeaderSearches] = useState(["", "", ""]);
  const [openLeaderDropdown, setOpenLeaderDropdown] = useState<number | null>(null);

  const [history, setHistory] = useState<HistorySession[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [deletingRecordId, setDeletingRecordId] = useState<number | null>(null);
  const [updatingStatusRecordId, setUpdatingStatusRecordId] = useState<number | null>(null);
  const [showManualHistoryPanel, setShowManualHistoryPanel] = useState(false);
  const liveSyncInFlightRef = useRef(false);

  const isNoActiveSessionMessage = (message: string) =>
    message.includes("Belum ada sesi absensi aktif") || message.includes("Sesi aktif tidak ditemukan");

  const isAlreadyInactiveSessionMessage = (message: string) =>
    message.includes("Hanya sesi aktif yang bisa ditutup");

  useEffect(() => {
    loadMembers();
    loadActiveSession();
  }, []);

  useEffect(() => {
    if (!activeSession || activeSession.status !== "active" || showHistory) {
      return;
    }

    const refreshLiveLog = () => {
      void syncLiveAttendanceLog(activeSession.id);
    };

    const interval = setInterval(() => {
      refreshLiveLog();
    }, ATTENDANCE_LOG_POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshLiveLog();
      }
    };

    window.addEventListener("focus", refreshLiveLog);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refreshLiveLog);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeSession?.id, activeSession?.status, showHistory]);

  useEffect(() => {
    if (showHistory) {
      loadHistory();
    }
  }, [showHistory, historyPage]);

  useEffect(() => {
    if (activeSession && activeSession.status === "active") {
      const interval = setInterval(() => {
        setQrCountdown((prev) => {
          if (prev <= 1) {
            void rotateActiveSessionQr();
            return 30;
          }

          return prev - 1;
        });
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [activeSession]);

  const loadMembers = async () => {
    try {
      const firstPage = await userAPI.getAllUsers({
        role: "member",
        status: "active",
        page: 1,
        limit: USER_PAGE_SIZE,
      });

      const initialUsers = Array.isArray(firstPage?.users) ? firstPage.users : [];
      const totalPages = Math.max(Number(firstPage?.pagination?.pages || 1), 1);

      if (totalPages <= 1) {
        setAllMembers(initialUsers);
        return;
      }

      const remainingPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) =>
          userAPI.getAllUsers({
            role: "member",
            status: "active",
            page: index + 2,
            limit: USER_PAGE_SIZE,
          })
        )
      );

      const mergedUsers = [
        ...initialUsers,
        ...remainingPages.flatMap((pageData) => (Array.isArray(pageData?.users) ? pageData.users : [])),
      ];

      setAllMembers(mergedUsers);
    } catch (error) {
      logClientError("Gagal memuat daftar member:", error);
    }
  };

  const loadActiveSession = async () => {
    try {
      const sessionData = await attendanceAPI.getActiveSession();
      if (!sessionData) {
        setActiveSession(null);
        setAttendanceRecords([]);
        return;
      }
      setActiveSession(sessionData);
      await syncLiveAttendanceLog(sessionData.id, sessionData);
    } catch (error) {
      setActiveSession(null);
      setAttendanceRecords([]);
    }
  };

  const rotateActiveSessionQr = async () => {
    try {
      const sessionData = await attendanceAPI.rotateActiveSessionQr();
      if (!sessionData) {
        return;
      }

      setActiveSession(sessionData);
      await syncLiveAttendanceLog(sessionData.id, sessionData);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gagal merotasi QR sesi aktif.";

      if (isNoActiveSessionMessage(message)) {
        setActiveSession(null);
        setAttendanceRecords([]);
        setQrCountdown(30);
        return;
      }

      logClientError("Gagal merotasi QR sesi aktif:", error);
    }
  };

  const syncLiveAttendanceLog = async (
    sessionId: number,
    sessionOverride?: AttendanceSession,
    options: { force?: boolean } = {}
  ) => {
    if (liveSyncInFlightRef.current && !options.force) {
      return;
    }

    liveSyncInFlightRef.current = true;

    try {
      const recordsData = await attendanceAPI.getSessionAttendance(sessionId, { limit: 100 });
      const records = recordsData.records || [];
      const totalAttended = Number(recordsData.pagination?.total ?? records.length);
      setAttendanceRecords(records);

      if (sessionOverride) {
        setActiveSession({
          ...sessionOverride,
          total_members_attended: totalAttended,
        });
        return;
      }

      setActiveSession((current) =>
        current && current.id === sessionId
          ? {
              ...current,
              total_members_attended: totalAttended,
            }
          : current
      );
    } finally {
      liveSyncInFlightRef.current = false;
    }
  };

  const loadHistory = async () => {
    try {
      const data = await attendanceAPI.getAllSessions({ page: historyPage, limit: 10 });
      setHistory(data.sessions || []);
    } catch (error) {
      toast.error("Gagal memuat riwayat kehadiran");
    }
  };

  const handleStartSession = async () => {
    if (!formDate || !formSessionType || !formStartTime) {
      toast.error("Tanggal, jenis kegiatan, dan jam mulai wajib diisi");
      return;
    }

    setIsLoading(true);
    try {
      const sessionData = await attendanceAPI.startSession({
        session_date: formDate,
        session_type: normalizeAttendanceSessionTypeInput(formSessionType),
        cutoff_time: formStartTime,
        end_time: formEndTime || null,
        notes: formNotes || null,
      });

      setActiveSession(sessionData.session);
      setAttendanceRecords([]);
      await syncLiveAttendanceLog(sessionData.session.id, sessionData.session);

      toast.success("Sesi kehadiran berhasil dimulai!");

      setFormDate(new Date().toISOString().split("T")[0]);
      setFormSessionType("Kebaktian");
      setFormStartTime("07:00");
      setFormEndTime("");
      setFormNotes("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memulai sesi");
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualAttendance = async () => {
    if (!selectedUser || !activeSession) {
      toast.error("Pilih member terlebih dahulu");
      return;
    }

    setIsLoading(true);
    try {
      await attendanceAPI.recordManualAttendance({
        session_id: activeSession.id,
        member_id: selectedUser.id,
        attendance_type: "present",
      });

      await syncLiveAttendanceLog(activeSession.id);

      setSelectedUser(null);
      setSearchQuery("");
      toast.success(`${selectedUser.full_name} berhasil ditandai hadir!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mencatat kehadiran");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCloseSession = async () => {
    if (!activeSession) return;

    const selectedLeaderIds = leaderSelections
      .map((value) => Number(value))
      .filter((value) => Number.isInteger(value) && value > 0);
    const uniqueLeaderIds = [...new Set(selectedLeaderIds)];
    const activeMemberCount = allMembers.length;

    if (!awardLeaderPoints) {
      const proceedWithoutLeaderPoints = window.confirm(
        "Point mimpin belum dicentang. Tutup sesi tanpa memberikan point mimpin?"
      );

      if (!proceedWithoutLeaderPoints) {
        return;
      }
    }

    if (awardLeaderPoints && uniqueLeaderIds.length !== 3) {
      toast.error("Kalau point mimpin dicentang, Anda harus memilih tepat 3 pemimpin.");
      return;
    }

    if (awardLeaderPoints && selectedLeaderIds.length !== uniqueLeaderIds.length) {
      toast.error("Nama pemimpin tidak boleh duplikat.");
      return;
    }

    if (attendanceRecords.length < activeMemberCount) {
      const proceedWithIncompleteAttendance = window.confirm(
        `Baru ${attendanceRecords.length} dari ${activeMemberCount} member aktif yang tercatat di attendance log. Tetap submit attendance?`
      );

      if (!proceedWithIncompleteAttendance) {
        return;
      }
    }

    setIsLoading(true);
    try {
      await attendanceAPI.closeSession(activeSession.id, {
        notes: closingNotes || null,
        award_leader_points: awardLeaderPoints,
        leader_user_ids: awardLeaderPoints ? uniqueLeaderIds : [],
      });

      setActiveSession(null);
      setAttendanceRecords([]);
      setShowCloseForm(false);
      setClosingNotes("");
      setAwardLeaderPoints(false);
      setLeaderSelections(["", "", ""]);
      setLeaderSearches(["", "", ""]);
      setOpenLeaderDropdown(null);

      toast.success("Sesi kehadiran berhasil ditutup!");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gagal menutup sesi";

      if (isAlreadyInactiveSessionMessage(message)) {
        await loadActiveSession();
        await loadHistory();
        setShowCloseForm(false);
        setQrCountdown(30);
        toast.info("Sesi ini ternyata sudah tidak aktif. Tampilan sudah disinkronkan ulang.");
      } else {
        toast.error(message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAttendanceRecord = async (record: AttendanceRecord) => {
    if (!activeSession) {
      return;
    }

    const isConfirmed = window.confirm(
      `Hapus log kehadiran untuk ${record.full_name}? Member ini bisa check-in ulang setelah log dihapus.`
    );

    if (!isConfirmed) {
      return;
    }

    setDeletingRecordId(record.id);

    try {
      await attendanceAPI.deleteSessionAttendanceRecord(activeSession.id, record.id);
      await syncLiveAttendanceLog(activeSession.id);
      toast.success(`Log kehadiran ${record.full_name} berhasil dihapus`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus log kehadiran");
    } finally {
      setDeletingRecordId(null);
    }
  };

  const handleOverrideAttendanceStatus = async (record: AttendanceRecord, attendanceType: "on_time" | "late") => {
    if (!activeSession) {
      return;
    }

    try {
      setUpdatingStatusRecordId(record.id);
      await attendanceAPI.overrideAttendanceStatus(activeSession.id, record.id, attendanceType);
      await syncLiveAttendanceLog(activeSession.id);
      toast.success(`Status ${record.full_name} diubah menjadi ${attendanceType === "on_time" ? "on-time" : "late"}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengubah status attendance");
    } finally {
      setUpdatingStatusRecordId(null);
    }
  };

  const handleCancelSession = async () => {
    if (!activeSession) {
      return;
    }

    const firstConfirmation = window.confirm(
      "Yakin mau membatalkan sesi kehadiran ini? Semua scan QR untuk sesi ini akan langsung berhenti."
    );

    if (!firstConfirmation) {
      return;
    }

    const secondConfirmation = window.confirm(
      "Konfirmasi terakhir: sesi yang di-cancel tidak akan dihitung ke streak dan tidak bisa dilanjutkan lagi. Tetap cancel?"
    );

    if (!secondConfirmation) {
      return;
    }

    setIsLoading(true);

    try {
      await attendanceAPI.cancelSession(activeSession.id, {
        notes: closingNotes || "Sesi dibatalkan oleh admin",
      });

      setActiveSession(null);
      setAttendanceRecords([]);
      setShowCloseForm(false);
      setClosingNotes("");
      setAwardLeaderPoints(false);
      setLeaderSelections(["", "", ""]);
      setLeaderSearches(["", "", ""]);
      setOpenLeaderDropdown(null);

      toast.success("Sesi kehadiran berhasil dibatalkan");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membatalkan sesi kehadiran");
    } finally {
      setIsLoading(false);
    }
  };

  const filteredUsers = allMembers.filter(
    (user) =>
      user.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(user.phone || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatTimeValue = (value?: string | null) => {
    if (!value) {
      return "-";
    }

    const normalized = String(value).slice(0, 5);
    return normalized || "-";
  };

  const formatDateTimeValue = (value?: string | null) => {
    if (!value) {
      return "-";
    }

    const parsedDate = new Date(value);
    if (Number.isNaN(parsedDate.getTime())) {
      return String(value);
    }

    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Bangkok",
    }).format(parsedDate);
  };

  const getAttendanceStatusLabel = (value?: string) => {
    const normalized = String(value || "").toLowerCase();

    if (normalized === "on_time" || normalized === "present") {
      return {
        label: "Tepat Waktu",
        className: "text-green-600",
      };
    }

    if (normalized === "late") {
      return {
        label: "Terlambat",
        className: "text-amber-600",
      };
    }

    return {
        label: normalized || "Tidak diketahui",
      className: "text-gray-500",
    };
  };

  const updateLeaderSelection = (index: number, value: string) => {
    setLeaderSelections((current) => current.map((item, itemIndex) => (itemIndex === index ? value : item)));
    const selectedCandidate = leaderCandidates.find((candidate) => String(candidate.user_id) === value);
    setLeaderSearches((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? selectedCandidate?.full_name || "" : item))
    );
    setOpenLeaderDropdown(null);
  };

  const updateLeaderSearch = (index: number, value: string) => {
    setLeaderSearches((current) => current.map((item, itemIndex) => (itemIndex === index ? value : item)));
    setLeaderSelections((current) => current.map((item, itemIndex) => (itemIndex === index ? "" : item)));
  };

  const leaderCandidates: LeaderCandidate[] = attendanceRecords.reduce<LeaderCandidate[]>((accumulator, record) => {
    const existingCandidate = accumulator.some((candidate) => candidate.user_id === record.user_id);

    if (!existingCandidate) {
      accumulator.push({
        user_id: record.user_id,
        full_name: record.full_name,
        email: record.email,
      });
    }

    return accumulator;
  }, []);

  const manualAttendanceRecords = attendanceRecords.filter((record) => record.check_in_method === "manual");

  const getFilteredLeaderCandidates = (index: number) => {
    const selectedValues = leaderSelections.filter((_, selectedIndex) => selectedIndex !== index);
    const query = leaderSearches[index].trim().toLowerCase();

    return leaderCandidates.filter((candidate) => {
      const isAlreadyChosen = selectedValues.includes(String(candidate.user_id));

      if (isAlreadyChosen) {
        return false;
      }

      if (!query) {
        return true;
      }

      return (
        candidate.full_name.toLowerCase().includes(query) ||
        candidate.email.toLowerCase().includes(query)
      );
    });
  };

  if (showHistory) {
    return (
      <div className="overflow-x-hidden">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl text-[#8B0000] mb-2">Riwayat Kehadiran</h1>
            <p className="text-gray-600">Lihat sesi kehadiran yang sudah selesai</p>
          </div>
          <Button
            onClick={() => setShowHistory(false)}
            className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl"
          >
            Kembali ke Kehadiran
          </Button>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-lg sm:p-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="animate-spin text-[#F4A024]" size={32} />
            </div>
          ) : history.length > 0 ? (
            <div className="space-y-4">
              {history.map((session) => (
                <div
                  key={session.id}
                  className="p-4 border border-gray-200 rounded-xl hover:border-[#F4A024] transition-colors"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <Calendar className="text-[#8B0000]" size={20} />
                        <h3 className="font-medium">{session.session_date}</h3>
                      </div>
                      <p className="text-sm text-gray-600 mb-1">
                        <span className="font-medium">Kegiatan:</span> {formatSessionTypeLabel(session.session_type)}
                      </p>
                      <span
                        className={`text-xs px-2 py-1 rounded-full ${
                          session.status === "closed"
                            ? "bg-red-100 text-red-700"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {session.status}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-2 text-[#F4A024]">
                        <Users size={20} />
                        <span className="text-2xl font-bold">{session.total_attended}</span>
                      </div>
                      <p className="text-xs text-gray-500">peserta hadir</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">Belum ada sesi kehadiran</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-hidden">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">Sistem Kehadiran</h1>
          <p className="text-gray-600">Kelola sesi kehadiran dan pantau partisipasi member</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link to="/dashboard/attendance/analytics">
            <Button className="w-full rounded-xl border border-[#F4A024]/30 bg-amber-50 text-[#8B0000] hover:bg-amber-100 sm:w-auto">
              Lihat Analitik
            </Button>
          </Link>
          <Button
            onClick={() => setShowHistory(true)}
            className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl"
          >
            Lihat Riwayat
          </Button>
        </div>
      </div>

      {!activeSession ? (
        <div className="mx-auto max-w-2xl rounded-2xl bg-white p-5 shadow-lg sm:p-8">
          <h2 className="mb-6 text-xl text-[#8B0000] sm:text-2xl">Mulai Sesi Kehadiran</h2>

          <div className="space-y-6">
            <div>
              <label className="block text-sm mb-2 text-gray-700">Tanggal</label>
              <Input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="rounded-xl"
              />
            </div>

            <div>
              <label className="block text-sm mb-2 text-gray-700">Jenis Kegiatan</label>
              <select
                value={formSessionType}
                onChange={(e) => setFormSessionType(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F4A024]"
              >
                <option value="Kebaktian">Kebaktian</option>
                <option value="Dharma Talk">Dharma Talk</option>
                <option value="Special Event">Acara spesial</option>
              </select>
              <p className="mt-2 text-xs text-gray-500">
                Kalau hari itu libur, simpan sebagai data libur di menu Event/Content, bukan sebagai sesi absensi.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm mb-2 text-gray-700">Jam Mulai Kegiatan</label>
                <Input
                  type="time"
                  value={formStartTime}
                  onChange={(e) => setFormStartTime(e.target.value)}
                  className="rounded-xl"
                />
                <p className="mt-2 text-xs text-gray-500">
                  Absensi sebelum atau tepat di jam ini akan dihitung on time dan masuk ke streak.
                </p>
              </div>

              <div>
                <label className="block text-sm mb-2 text-gray-700">Jam Selesai Scan QR</label>
                <Input
                  type="time"
                  value={formEndTime}
                  onChange={(e) => setFormEndTime(e.target.value)}
                  className="rounded-xl"
                />
                <p className="mt-2 text-xs text-gray-500">
                  Opsional. Setelah jam ini, member tidak bisa memindai QR lagi.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-sm mb-2 text-gray-700">Catatan (opsional)</label>
              <textarea
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Tambahkan catatan sesi bila perlu..."
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F4A024] min-h-[100px]"
              />
            </div>

            <Button
              onClick={handleStartSession}
              disabled={isLoading}
              className="w-full bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl py-6 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="inline mr-2 h-4 w-4 animate-spin" />
                  Memulai Sesi...
                </>
              ) : (
                "Mulai Sesi Kehadiran"
              )}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white p-4 shadow-lg sm:p-6">
            <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-2xl text-[#8B0000] mb-2">Sesi Aktif</h2>
                <div className="space-y-1 text-sm text-gray-600">
                  <p>
                    <span className="font-medium">Tanggal:</span> {activeSession.session_date}
                  </p>
                  <p>
                    <span className="font-medium">Jenis Kegiatan:</span> {formatSessionTypeLabel(activeSession.session_type)}
                  </p>
                  <p>
                    <span className="font-medium">Jam Mulai:</span> {formatTimeValue(activeSession.cutoff_time)}
                  </p>
                  <p>
                    <span className="font-medium">Scan QR Sampai:</span>{" "}
                    {activeSession.qr_expires_at ? formatDateTimeValue(activeSession.qr_expires_at) : "-"}
                  </p>
                  <p>
                    <span className="font-medium">Kode:</span> {activeSession.session_code}
                  </p>
                </div>
              </div>
              <span className="px-4 py-2 bg-green-100 text-green-700 rounded-full text-sm font-medium">
                Aktif
              </span>
            </div>

            <div className="mt-4 rounded-2xl border border-red-200 bg-red-50/70 p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 text-red-600" />
                  <div>
                    <p className="font-medium text-red-700">Butuh membatalkan sesi ini?</p>
                    <p className="text-sm text-red-600/90">
                      Gunakan cancel hanya kalau sesi ini memang salah dibuat atau harus dibatalkan total.
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={handleCancelSession}
                  disabled={isLoading}
                  className="rounded-xl bg-red-600 text-white hover:bg-red-700 disabled:opacity-70"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Membatalkan...
                    </>
                  ) : (
                    "Batalkan Sesi"
                  )}
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl bg-white p-4 shadow-lg sm:p-6">
              <div className="flex items-center gap-3 mb-4">
                <QrCode className="text-[#F4A024]" size={24} />
                <h3 className="text-xl text-[#8B0000]">QR Kehadiran</h3>
              </div>

              <div className="flex flex-col items-center">
                {activeSession.qr_code ? (
                  <>
                    <img
                      src={activeSession.qr_code}
                      alt="QR Kehadiran"
                      className="mb-4 aspect-square w-full max-w-[260px] rounded-xl border-4 border-[#F4A024] object-contain"
                    />
                    <div className="flex items-center gap-2 text-gray-600">
                      <Clock size={16} />
                      <span className="text-sm">Diperbarui dalam {qrCountdown} dtk</span>
                    </div>
                  </>
                ) : (
                  <div className="mb-4 flex aspect-square w-full max-w-[260px] items-center justify-center rounded-xl bg-gray-100">
                    <Loader2 className="animate-spin text-gray-400" size={40} />
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-lg sm:p-6">
              <div className="flex items-center gap-3 mb-4">
                <UserPlus className="text-[#F4A024]" size={24} />
                <h3 className="text-xl text-[#8B0000]">Input Kehadiran Manual</h3>
              </div>

              <div className="space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari member berdasarkan nama, email, atau nomor HP..."
                    className="pl-10 rounded-xl"
                  />
                </div>

                {searchQuery && filteredUsers.length > 0 && (
                  <div className="border border-gray-200 rounded-xl max-h-48 overflow-y-auto">
                    {filteredUsers.map((user) => (
                      <button
                        key={user.id}
                        onClick={() => {
                          setSelectedUser(user);
                          setSearchQuery(user.full_name);
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-0"
                      >
                        <p className="font-medium">{user.full_name}</p>
                        <p className="text-xs text-gray-500">{user.email}</p>
                        <p className="text-xs text-gray-500">{user.phone || "-"}</p>
                      </button>
                    ))}
                  </div>
                )}

                {selectedUser && (
                  <div className="p-4 bg-[#F6F4EC] rounded-xl">
                    <p className="text-sm text-gray-600 mb-1">Member terpilih:</p>
                    <p className="font-medium">{selectedUser.full_name}</p>
                    <p className="text-xs text-gray-600">{selectedUser.email}</p>
                  </div>
                )}

                <Button
                  onClick={handleManualAttendance}
                  disabled={!selectedUser || isLoading}
                  className="w-full bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="inline mr-2 h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    "Simpan Kehadiran"
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowManualHistoryPanel((current) => !current)}
                  className="w-full rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50"
                >
                  <History className="mr-2 h-4 w-4" />
                  {showManualHistoryPanel ? "Sembunyikan Riwayat Input Manual" : "Lihat Riwayat Input Manual"}
                </Button>
              </div>
            </div>
          </div>

          {showManualHistoryPanel ? (
            <div className="rounded-2xl bg-white p-4 shadow-lg sm:p-6">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg text-[#8B0000] sm:text-xl">Riwayat Input Manual</h3>
                  <p className="text-sm text-gray-600">
                    Khusus input yang dibuat admin pada sesi aktif ini. Bisa diedit atau dibatalkan selama sesi masih aktif.
                  </p>
                </div>
                <div className="rounded-full bg-amber-50 px-4 py-2 text-sm font-medium text-[#8B2500]">
                  {manualAttendanceRecords.length} input manual
                </div>
              </div>

              {manualAttendanceRecords.length > 0 ? (
                <div className="space-y-3">
                  {manualAttendanceRecords.map((record) => (
                    <div
                      key={record.id}
                      className="rounded-2xl border border-amber-100 bg-amber-50/40 p-4"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <PencilLine className="h-4 w-4 text-[#F4A024]" />
                            <p className="font-medium text-gray-900">{record.full_name}</p>
                          </div>
                          <p className="text-sm text-gray-600">{record.email}</p>
                          <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                            <span>Dicatat: {formatDateTimeValue(record.recorded_at)}</span>
                            <span>
                              Status:{" "}
                              <span className={getAttendanceStatusLabel(record.attendance_type).className}>
                                {getAttendanceStatusLabel(record.attendance_type).label}
                              </span>
                            </span>
                          </div>
                          {record.admin_override_type ? (
                            <p className="text-xs text-gray-500">
                              Sudah pernah diubah admin dari{" "}
                              {getAttendanceStatusLabel(record.original_attendance_type).label.toLowerCase()}.
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap gap-2 lg:justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOverrideAttendanceStatus(record, "on_time")}
                            disabled={isLoading || updatingStatusRecordId === record.id}
                            className="rounded-xl border-green-200 px-3 text-green-700 hover:bg-green-50 disabled:opacity-60"
                          >
                            {updatingStatusRecordId === record.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Tepat Waktu"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOverrideAttendanceStatus(record, "late")}
                            disabled={isLoading || updatingStatusRecordId === record.id}
                            className="rounded-xl border-amber-200 px-3 text-amber-700 hover:bg-amber-50 disabled:opacity-60"
                          >
                            {updatingStatusRecordId === record.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Terlambat"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleDeleteAttendanceRecord(record)}
                            disabled={isLoading || deletingRecordId === record.id}
                            className="rounded-xl border-red-200 px-3 text-red-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                          >
                            {deletingRecordId === record.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              "Batalkan Input"
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">
                  Belum ada input manual di sesi aktif ini.
                </div>
              )}
            </div>
          ) : null}

          <div className="rounded-2xl bg-white p-4 shadow-lg sm:p-6">
            <h3 className="mb-4 text-lg text-[#8B0000] sm:text-xl">
              Log Kehadiran Langsung ({attendanceRecords.length})
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 text-sm text-gray-600">Nama</th>
                    <th className="text-left py-3 px-4 text-sm text-gray-600">Email</th>
                    <th className="text-left py-3 px-4 text-sm text-gray-600">Jam</th>
                    <th className="text-left py-3 px-4 text-sm text-gray-600">Metode</th>
                    <th className="text-left py-3 px-4 text-sm text-gray-600">Status</th>
                    <th className="text-right py-3 px-4 text-sm text-gray-600">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceRecords.map((record) => (
                    <tr key={record.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4">{record.full_name}</td>
                      <td className="py-3 px-4 text-sm text-gray-600">{record.email}</td>
                      <td className="py-3 px-4 text-gray-600 text-sm">
                        {new Date(record.recorded_at).toLocaleTimeString()}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-1 rounded-full text-xs ${
                            record.check_in_method === "qr"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-purple-100 text-purple-700"
                          }`}
                        >
                          {record.check_in_method === "qr" ? "QR" : "Manual"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className={`flex items-center gap-1 ${getAttendanceStatusLabel(record.attendance_type).className}`}>
                          <CheckCircle size={16} />
                          <span className="text-sm">{getAttendanceStatusLabel(record.attendance_type).label}</span>
                        </div>
                        {record.admin_override_type ? (
                          <p className="mt-1 text-xs text-gray-500">
                            Override admin dari {getAttendanceStatusLabel(record.original_attendance_type).label.toLowerCase()}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOverrideAttendanceStatus(record, "on_time")}
                            disabled={isLoading || updatingStatusRecordId === record.id}
                            className="rounded-xl border-green-200 px-3 text-green-700 hover:bg-green-50 disabled:opacity-60"
                          >
                            {updatingStatusRecordId === record.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "On-time"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOverrideAttendanceStatus(record, "late")}
                            disabled={isLoading || updatingStatusRecordId === record.id}
                            className="rounded-xl border-amber-200 px-3 text-amber-700 hover:bg-amber-50 disabled:opacity-60"
                          >
                            {updatingStatusRecordId === record.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Late"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleDeleteAttendanceRecord(record)}
                            disabled={isLoading || deletingRecordId === record.id}
                            className="rounded-xl border-red-200 px-3 text-red-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                          >
                            {deletingRecordId === record.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <Trash2 className="mr-2 h-4 w-4" />
                                Hapus
                              </>
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {attendanceRecords.length === 0 && (
                <div className="text-center py-12 text-gray-500">Belum ada record kehadiran</div>
              )}
            </div>
          </div>

          {!showCloseForm ? (
            <Button
              onClick={() => setShowCloseForm(true)}
              className="w-full bg-[#8B0000] hover:bg-[#700000] text-white rounded-xl py-6"
            >
              Tutup Sesi Kehadiran
            </Button>
          ) : (
            <div className="rounded-2xl bg-white p-4 shadow-lg sm:p-6">
              <h3 className="mb-4 text-lg text-[#8B0000] sm:text-xl">Ringkasan Penutupan Sesi</h3>

              <div className="space-y-4 mb-6">
                <div className="p-4 bg-[#F6F4EC] rounded-xl">
                  <p className="text-sm text-gray-600">Total Kehadiran</p>
                  <p className="text-3xl font-bold text-[#F4A024]">{attendanceRecords.length}</p>
                </div>

                <div>
                  <label className="block text-sm mb-2 text-gray-700">Catatan Sesi</label>
                  <textarea
                    value={closingNotes}
                    onChange={(e) => setClosingNotes(e.target.value)}
                    placeholder="Tambahkan catatan sesi bila perlu..."
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F4A024] min-h-[80px]"
                  />
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                  <label className="flex items-center gap-3 text-sm font-medium text-[#8B2500]">
                    <input
                      type="checkbox"
                      checked={awardLeaderPoints}
                      onChange={(e) => setAwardLeaderPoints(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-300 text-[#F4A024] focus:ring-[#F4A024]"
                    />
                    Input point mimpin untuk 3 pemimpin hari ini
                  </label>
                  <p className="mt-2 text-xs text-[#8B2500]/80">
                    Opsional. Kalau dicentang, pilih tepat 3 nama dan masing-masing akan mendapat +1 service point.
                  </p>

                  {awardLeaderPoints && (
                    <div className="mt-4 grid gap-3">
                      {[0, 1, 2].map((index) => (
                        <div key={index}>
                          <label className="mb-1 block text-sm text-gray-700">{`Pemimpin ${index + 1}`}</label>
                          <div className="relative">
                            <Input
                              value={leaderSearches[index]}
                              onChange={(e) => updateLeaderSearch(index, e.target.value)}
                              onFocus={() => setOpenLeaderDropdown(index)}
                              placeholder="Cari dari attendance hari ini"
                              className="rounded-xl"
                            />
                            {openLeaderDropdown === index && (
                              <div className="absolute z-20 mt-2 max-h-56 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                                {getFilteredLeaderCandidates(index).length > 0 ? (
                                  getFilteredLeaderCandidates(index).map((member) => (
                                    <button
                                      key={member.user_id}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => updateLeaderSelection(index, String(member.user_id))}
                                      className="w-full border-b border-gray-100 px-4 py-3 text-left transition-colors hover:bg-amber-50 last:border-b-0"
                                    >
                                      <p className="font-medium text-gray-900">{member.full_name}</p>
                                      <p className="text-xs text-gray-500">{member.email}</p>
                                    </button>
                                  ))
                                ) : (
                                  <div className="px-4 py-3 text-sm text-gray-500">
                                    {leaderCandidates.length > 0
                                      ? "Tidak ada nama yang cocok."
                                      : "Belum ada attendance yang bisa dipilih."}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  onClick={() => setShowCloseForm(false)}
                  className="flex-1 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl"
                >
                  Batal
                </Button>
                <Button
                  onClick={handleCloseSession}
                  disabled={isLoading}
                  className="flex-1 bg-[#8B0000] hover:bg-[#700000] text-white rounded-xl disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="inline mr-2 h-4 w-4 animate-spin" />
                      Menutup...
                    </>
                  ) : (
                    "Simpan & Tutup Sesi"
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
