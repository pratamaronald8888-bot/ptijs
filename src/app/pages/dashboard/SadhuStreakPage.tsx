import { Flame, Award, TrendingUp, ShieldCheck, RefreshCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Switch } from "../../components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { streaksAPI } from "../../../services/api";
import { logClientError } from "../../lib/client-logger";
import { getTierInfo, STREAK_TIERS } from "../../lib/streak-tier";

interface StreakUser {
  id: number;
  full_name: string;
  current_streak: number;
  longest_streak: number;
  last_attendance_date?: string;
}

const getRankBadge = (index: number) => {
  if (index === 0) return "Top 1";
  if (index === 1) return "Top 2";
  if (index === 2) return "Top 3";
  return null;
};

export default function SadhuStreakPage() {
  const [myStreak, setMyStreak] = useState({ current_streak: 0, longest_streak: 0, last_attendance_date: null });
  const [leaderboard, setLeaderboard] = useState<StreakUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lifePointEnabled, setLifePointEnabled] = useState(true);
  const [savingLifePoint, setSavingLifePoint] = useState(false);
  const [lateStreakMode, setLateStreakMode] = useState<"stuck" | "lose_point" | "reset_to_zero">("stuck");
  const [savingLateMode, setSavingLateMode] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [showRecalculateHint, setShowRecalculateHint] = useState(false);

  const getLateModeDescription = (mode: "stuck" | "lose_point" | "reset_to_zero") => {
    if (mode === "lose_point") {
      return "Lose Point: keterlambatan mengurangi streak 1 poin.";
    }

    if (mode === "reset_to_zero") {
      return "Reset to Zero: keterlambatan langsung memutus streak dan membuat current streak menjadi 0.";
    }

    return "Stuck: keterlambatan tidak menambah streak, tapi juga tidak menguranginya.";
  };

  const loadStreakData = async () => {
    setIsLoading(true);
    try {
      const [myData, topData, settingsData] = await Promise.all([
        streaksAPI.getMyStreak(),
        streaksAPI.getTopStreaks(10),
        streaksAPI.getLifePointSettings(),
      ]);

      setMyStreak(myData || { current_streak: 0, longest_streak: 0, last_attendance_date: null });
      setLeaderboard(topData || []);
      setLifePointEnabled(Boolean(settingsData?.life_point_enabled));
      setLateStreakMode(
        settingsData?.late_streak_mode === "lose_point"
          ? "lose_point"
          : settingsData?.late_streak_mode === "reset_to_zero"
            ? "reset_to_zero"
            : "stuck"
      );
    } catch (error) {
      logClientError("Gagal memuat data streak:", error);
      toast.error(error instanceof Error ? error.message : "Gagal memuat data Sadhu Streak");
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleLifePoint = async (checked: boolean) => {
    try {
      setSavingLifePoint(true);
      setLifePointEnabled(checked);
      await streaksAPI.updateLifePointSettings({ life_point_enabled: checked });
      toast.success(`Life Point ${checked ? "aktif" : "nonaktif"}.`);
    } catch (error) {
      setLifePointEnabled((current) => !current);
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan pengaturan Life Point");
    } finally {
      setSavingLifePoint(false);
    }
  };

  const handleChangeLateMode = async (nextMode: "stuck" | "lose_point" | "reset_to_zero") => {
    try {
      setSavingLateMode(true);
      setLateStreakMode(nextMode);
      await streaksAPI.updateLifePointSettings({ late_streak_mode: nextMode });
      setShowRecalculateHint(true);
      toast.success(
        `Mode keterlambatan diubah ke ${
          nextMode === "stuck" ? "Stuck" : nextMode === "lose_point" ? "Lose Point" : "Reset to Zero"
        }.`
      );
      await loadStreakData();
    } catch (error) {
      void loadStreakData();
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan mode keterlambatan");
    } finally {
      setSavingLateMode(false);
    }
  };

  const handleRecalculate = async () => {
    try {
      setRecalculating(true);
      await streaksAPI.recalculateStreaks();
      setShowRecalculateHint(false);
      await loadStreakData();
      toast.success("Sadhu Streak berhasil dihitung ulang.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghitung ulang Sadhu Streak");
    } finally {
      setRecalculating(false);
    }
  };

  useEffect(() => {
    void loadStreakData();

    const handleFocus = () => {
      void loadStreakData();
    };

    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const sortedUsers = [...leaderboard].sort((a, b) => b.current_streak - a.current_streak);
  const highestStreak = sortedUsers.length > 0 ? sortedUsers[0].current_streak : 0;
  const averageStreak =
    sortedUsers.length > 0 ? Math.round(sortedUsers.reduce((sum, user) => sum + user.current_streak, 0) / sortedUsers.length) : 0;
  const bodhiCount = sortedUsers.filter((user) => getTierInfo(user.current_streak).label === "Bodhi").length;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="mb-2 text-3xl text-[#8B0000]">Papan Peringkat Sadhu Streak</h1>
          <p className="text-gray-600">Merayakan konsistensi hadir dan partisipasi anggota.</p>
        </div>

        <div className="w-full max-w-sm rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-4 shadow-md">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[#FFF2D6] p-2">
              <ShieldCheck className="h-5 w-5 text-[#D48806]" />
            </div>
            <div className="flex-1">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#8B0000]">Pengaturan Sadhu Streak</p>
                  <p className="mt-1 text-xs text-gray-600">
                    Atur Life Point dan perilaku streak saat status member terlambat.
                  </p>
                </div>
                <Switch checked={lifePointEnabled} onCheckedChange={handleToggleLifePoint} disabled={savingLifePoint} />
              </div>

              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs text-gray-500">Status Life Point</span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    lifePointEnabled ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                  }`}
                >
                  {savingLifePoint ? "Menyimpan..." : lifePointEnabled ? "Aktif" : "Nonaktif"}
                </span>
              </div>

              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Mode keterlambatan</p>
                <Select
                  value={lateStreakMode}
                  onValueChange={(value: "stuck" | "lose_point" | "reset_to_zero") => void handleChangeLateMode(value)}
                  disabled={savingLateMode}
                >
                  <SelectTrigger className="h-10 rounded-xl border-amber-200 bg-white">
                    <SelectValue placeholder="Pilih mode keterlambatan" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="stuck">Stuck</SelectItem>
                    <SelectItem value="lose_point">Lose Point</SelectItem>
                    <SelectItem value="reset_to_zero">Reset to Zero</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-gray-600">{getLateModeDescription(lateStreakMode)}</p>
              </div>

              <button
                type="button"
                onClick={handleRecalculate}
                disabled={recalculating || isLoading}
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-medium text-[#8B0000] transition hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCcw className={`h-3.5 w-3.5 ${recalculating ? "animate-spin" : ""}`} />
                {recalculating ? "Menghitung ulang..." : "Hitung Ulang Sekarang"}
              </button>

              {showRecalculateHint ? (
                <p className="mt-2 text-xs text-amber-700">
                  Mode baru sudah tersimpan. Klik <span className="font-semibold">Hitung Ulang Sekarang</span> kalau kamu
                  ingin leaderboard dan streak lama ikut disinkronkan.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {STREAK_TIERS.map((tier) => (
          <div key={tier.label} className={`rounded-xl border-2 bg-white p-4 shadow-md ${tier.borderClassName}`}>
            <div className="mb-2 flex items-center gap-3">
              <span className={`text-2xl font-semibold ${tier.textClassName}`}>{tier.abbreviation}</span>
              <div>
                <h3 className={`font-medium ${tier.textClassName}`}>{tier.label}</h3>
                <p className="text-xs text-gray-500">{tier.description}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gradient-to-r from-[#F4A024] to-[#d88e1f] text-white">
              <tr>
                <th className="px-6 py-4 text-left text-sm">Peringkat</th>
                <th className="px-6 py-4 text-left text-sm">Nama</th>
                <th className="px-6 py-4 text-left text-sm">Streak Saat Ini</th>
                <th className="px-6 py-4 text-left text-sm">Streak Terpanjang</th>
                <th className="px-6 py-4 text-left text-sm">Tier</th>
              </tr>
            </thead>
            <tbody>
              {sortedUsers.map((user, index) => {
                const badge = getTierInfo(user.current_streak);
                const rankBadge = getRankBadge(index);
                const isTop3 = index < 3;
                const avatar = user.full_name
                  ? user.full_name
                      .split(" ")
                      .map((part) => part.charAt(0).toUpperCase())
                      .join("")
                  : "U";

                return (
                  <tr
                    key={user.id}
                    className={`border-b border-gray-100 transition-colors hover:bg-[#F6F4EC] ${
                      isTop3 ? "bg-gradient-to-r from-[#FFF8E7] to-white" : ""
                    }`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {rankBadge ? (
                          <span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-[#8B0000] shadow-sm">
                            {rankBadge}
                          </span>
                        ) : null}
                        <span className={`${isTop3 ? "text-lg font-bold" : ""}`}>#{index + 1}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] font-medium text-white">
                          {avatar}
                        </div>
                        <span className={`${isTop3 ? "font-medium" : ""}`}>{user.full_name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Flame className="text-[#F4A024]" size={20} />
                        <span className="text-xl font-bold text-[#F4A024]">{user.current_streak}</span>
                        <span className="text-sm text-gray-500">event</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="text-gray-400" size={18} />
                        <span className="text-gray-700">{user.longest_streak}</span>
                        <span className="text-sm text-gray-500">event</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${badge.badgeClassName}`}>
                        <span className="text-xs font-semibold">{badge.abbreviation}</span>
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl bg-white p-6 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-gray-600">Streak Tertinggi</h3>
            <Flame className="text-[#F4A024]" size={24} />
          </div>
          <p className="text-3xl font-bold text-[#8B0000]">{highestStreak} event</p>
          <p className="mt-1 text-sm text-gray-500">{sortedUsers[0]?.full_name || "Belum ada data"}</p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-gray-600">Rata-rata Streak</h3>
            <TrendingUp className="text-green-500" size={24} />
          </div>
          <p className="text-3xl font-bold text-[#8B0000]">{averageStreak} event</p>
          <p className="mt-1 text-sm text-gray-500">Di seluruh member</p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-gray-600">Pencapai Bodhi</h3>
            <Award className="text-[#F4A024]" size={24} />
          </div>
          <p className="text-3xl font-bold text-[#8B0000]">{bodhiCount}</p>
          <p className="mt-1 text-sm text-gray-500">Streak 30+ event</p>
        </div>
      </div>
    </div>
  );
}
