import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CircleHelp, Flame, HeartPulse, RefreshCcw, ShieldCheck, TrendingUp, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Skeleton } from '../../components/ui/skeleton';
import { streaksAPI } from '../../../services/api';
import { getTierInfo, STREAK_TIERS } from '../../lib/streak-tier';

interface PendingLifePointUsage {
  id: number;
  missed_session_id: number;
  session_date: string | null;
  session_type: string | null;
  streak_before_miss: number;
  expires_at: string | null;
  created_at: string | null;
}

interface StreakData {
  current_streak: number;
  longest_streak: number;
  last_attendance_date: string | null;
  life_points_balance: number;
  tier: string;
  life_point_enabled: boolean;
  late_streak_mode?: 'stuck' | 'lose_point' | 'reset_to_zero';
  pending_life_point_usage: PendingLifePointUsage | null;
}

interface LeaderboardEntry {
  id: number;
  email: string;
  full_name: string;
  current_streak: number;
  longest_streak: number;
  life_points_balance: number;
  last_attendance_date: string | null;
  rank_position: number;
}

interface LeaderboardSummary {
  top: LeaderboardEntry[];
  my_rank: number | null;
  my_entry: LeaderboardEntry | null;
  total_members: number;
}

const getInitials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'U';

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeZone: 'Asia/Bangkok',
      }).format(new Date(value))
    : 'Belum ada';

const formatSessionLabel = (value: string | null) =>
  value
    ? value
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase())
    : 'Sesi terakhir';

const getLateModeCopy = (mode: 'stuck' | 'lose_point' | 'reset_to_zero' | undefined) => {
  if (mode === 'lose_point') {
    return 'Datang terlambat: streak berkurang 1 poin, tetapi tidak langsung putus kecuali turun ke 0.';
  }

  if (mode === 'reset_to_zero') {
    return 'Datang terlambat: streak langsung putus dan current streak menjadi 0.';
  }

  return 'Datang terlambat: streak tetap aman, tapi tidak bertambah.';
};

type DecisionAction = 'use' | 'decline' | null;

export default function SadhuStreakPage() {
  const [myStreak, setMyStreak] = useState<StreakData | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [decisionAction, setDecisionAction] = useState<DecisionAction>(null);
  const [savingDecision, setSavingDecision] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const myRankCard =
    leaderboard?.my_entry && leaderboard.my_rank && leaderboard.my_rank > 10
      ? leaderboard.my_entry
      : null;

  const stats = useMemo(() => {
    const topEntries = leaderboard?.top ?? [];
    const highest = topEntries[0]?.current_streak ?? 0;
    const average =
      topEntries.length > 0
        ? Math.round(topEntries.reduce((sum, item) => sum + item.current_streak, 0) / topEntries.length)
        : 0;
    const bodhiCount = topEntries.filter((item) => item.current_streak >= 30).length;

    return { highest, average, bodhiCount };
  }, [leaderboard]);

  useEffect(() => {
    void loadStreakData();

    const handleFocus = () => {
      void loadStreakData({ silent: true });
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const loadStreakData = async (options?: { silent?: boolean }) => {
    try {
      if (!options?.silent) {
        setLoading(true);
      }

      const [my, board] = await Promise.all([
        streaksAPI.getMyStreak(),
        streaksAPI.getLeaderboard(10),
      ]);

      setMyStreak(my);
      setLeaderboard(board);
    } catch (error) {
      if (!options?.silent) {
        const message = error instanceof Error ? error.message : 'Gagal memuat data streak.';
        toast.error(message);
      }
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  const handleSubmitDecision = async () => {
    if (!myStreak?.pending_life_point_usage || !decisionAction) {
      return;
    }

    try {
      setSavingDecision(true);

      if (decisionAction === 'use') {
        await streaksAPI.useLifePoint(myStreak.pending_life_point_usage.missed_session_id);
        toast.success('Life Point berhasil dipakai. Hadir di sesi berikutnya supaya streak tersambung lagi.');
      } else {
        await streaksAPI.declineLifePoint(myStreak.pending_life_point_usage.missed_session_id);
        toast.success('Keputusan disimpan. Semua Life Point kamu sudah dihanguskan.');
      }

      setDecisionAction(null);
      await loadStreakData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menyimpan keputusan Life Point.';
      toast.error(message);
    } finally {
      setSavingDecision(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 overflow-x-hidden">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-semibold text-[#8B0000]">Sadhu Streak Leaderboard</h1>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setGuideOpen(true)}
              className="h-9 w-9 rounded-full border-[#F4A024]/40 text-[#8B0000] hover:bg-amber-50"
              aria-label="Cara kerja Sadhu Streak"
            >
              <CircleHelp className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-base text-gray-600">Merayakan konsistensi hadir dan partisipasi anggota.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button onClick={() => loadStreakData()} className="bg-[#F4A024] hover:bg-[#d88e1f]">
            <RefreshCcw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {myStreak?.pending_life_point_usage && myStreak.life_point_enabled ? (
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
              <div>
                <p className="font-semibold text-[#8B2500]">Kamu melewatkan sesi terakhir.</p>
                <p className="mt-1 text-sm text-gray-700">
                  Kamu melewatkan {formatSessionLabel(myStreak.pending_life_point_usage.session_type)} pada{' '}
                  {formatDate(myStreak.pending_life_point_usage.session_date)}. Gunakan 1 Life Point untuk menjaga streak?
                </p>
                <p className="mt-2 text-xs text-amber-700">
                  Jika tidak digunakan, semua Life Point kamu akan hangus. Keputusan ini hanya berlaku untuk miss terakhir yang masih valid.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                onClick={() => setDecisionAction('use')}
                className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
              >
                Gunakan Life Point
              </Button>
              <Button
                variant="outline"
                onClick={() => setDecisionAction('decline')}
                className="rounded-xl border-red-200 text-red-700 hover:bg-red-50"
              >
                Jangan Gunakan
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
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
          {leaderboard?.top.length ? (
            <table className="w-full">
              <thead className="bg-gradient-to-r from-[#F4A024] to-[#d88e1f] text-white">
                <tr>
                  <th className="px-6 py-4 text-left text-sm">Rank</th>
                  <th className="px-6 py-4 text-left text-sm">Name</th>
                  <th className="px-6 py-4 text-left text-sm">Current Streak</th>
                  <th className="px-6 py-4 text-left text-sm">Longest Streak</th>
                  <th className="px-6 py-4 text-left text-sm">Tier</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.top.map((entry, index) => {
                  const badge = getTierInfo(entry.current_streak);
                  const isTop3 = index < 3;

                  return (
                    <tr
                      key={entry.id}
                      className={`border-b border-gray-100 transition-colors hover:bg-[#F6F4EC] ${
                        isTop3 ? 'bg-gradient-to-r from-[#FFF8E7] to-white' : ''
                      }`}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className={isTop3 ? 'text-lg font-bold' : ''}>#{index + 1}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] font-medium text-white">
                            {getInitials(entry.full_name)}
                          </div>
                          <span className={isTop3 ? 'font-medium' : ''}>{entry.full_name}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Flame className="text-[#F4A024]" size={20} />
                          <span className="text-xl font-bold text-[#F4A024]">{entry.current_streak}</span>
                          <span className="text-sm text-gray-500">events</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <TrendingUp className="text-gray-400" size={18} />
                          <span className="text-gray-700">{entry.longest_streak}</span>
                          <span className="text-sm text-gray-500">events</span>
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
          ) : (
            <div className="px-6 py-12 text-center text-gray-500">
              Belum ada streak aktif di leaderboard. Hadir lagi di sesi berikutnya untuk mulai naik.
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl bg-white p-6 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-gray-600">Highest Streak</h3>
            <Flame className="text-[#F4A024]" size={24} />
          </div>
          <p className="text-3xl font-bold text-[#8B0000]">{stats.highest} event</p>
          <p className="mt-1 text-sm text-gray-500">{leaderboard?.top[0]?.full_name ?? 'N/A'}</p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-gray-600">Average Streak</h3>
            <TrendingUp className="text-green-500" size={24} />
          </div>
          <p className="text-3xl font-bold text-[#8B0000]">{stats.average} event</p>
          <p className="mt-1 text-sm text-gray-500">Di seluruh member</p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-gray-600">Bodhi Achievers</h3>
            <Trophy className="text-[#F4A024]" size={24} />
          </div>
          <p className="text-3xl font-bold text-[#8B0000]">{stats.bodhiCount}</p>
          <p className="mt-1 text-sm text-gray-500">Streak 30+ event</p>
        </div>
      </div>

      <Card className="border-[#F4A024]/20 bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Ringkasan Kamu</h2>
          <Flame className="h-5 w-5 text-orange-500" />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-orange-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Current streak</p>
            <p className="mt-2 text-3xl font-semibold text-orange-600">{myStreak?.current_streak ?? 0} event</p>
            <p className="mt-1 text-sm text-orange-700">Kehadiran terakhir: {formatDate(myStreak?.last_attendance_date ?? null)}</p>
          </div>
          <div className="rounded-2xl bg-[#FFF7E7] p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Longest</p>
            <p className="mt-2 text-3xl font-semibold text-[#8B0000]">{myStreak?.longest_streak ?? 0} event</p>
          </div>
          <div className="rounded-2xl bg-rose-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Life Point</p>
            <p className="mt-2 text-3xl font-semibold text-[#8B0000]">{myStreak?.life_points_balance ?? 0}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Tier</p>
            <div className="mt-3">
              <Badge className={getTierInfo(myStreak?.current_streak ?? 0).badgeClassName}>
                {getTierInfo(myStreak?.current_streak ?? 0).label}
              </Badge>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="border-green-200 bg-green-50 p-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-green-600" />
            <div>
              <p className="font-semibold text-green-900">Reward Life Point</p>
              <p className="text-sm text-green-800">Sprout, Tree, dan Bodhi masing-masing memberi 1 Life Point sekali seumur akun.</p>
            </div>
          </div>
        </Card>

        <Card className="border-blue-200 bg-blue-50 p-5">
          <div className="flex items-center gap-3">
            <HeartPulse className="h-5 w-5 text-blue-600" />
            <div>
              <p className="font-semibold text-blue-900">Life Point Protection</p>
              <p className="text-sm text-blue-800">Life Point hanya bisa dipakai untuk miss sesi terakhir. Status late tidak bisa memakai Life Point.</p>
            </div>
          </div>
        </Card>

        <Card className="border-red-200 bg-red-50 p-5">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <div>
              <p className="font-semibold text-red-900">Konsekuensi Menolak</p>
              <p className="text-sm text-red-800">Kalau kamu memilih tidak memakai Life Point saat ada miss, semua balance Life Point langsung hangus.</p>
            </div>
          </div>
        </Card>
      </div>

      {myRankCard && leaderboard?.my_rank && (
        <Card className="border-blue-200 bg-blue-50 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-blue-700">Posisimu di luar Top 10</p>
              <h3 className="mt-1 text-xl font-semibold text-blue-900">
                Kamu sekarang ada di rank #{leaderboard.my_rank}
              </h3>
              <p className="mt-1 text-sm text-blue-800">
                Streak saat ini {myRankCard.current_streak} event, longest streak {myRankCard.longest_streak} event, Life Point {myRankCard.life_points_balance}.
              </p>
            </div>
            <Badge className={getTierInfo(myRankCard.current_streak).badgeClassName}>
              {getTierInfo(myRankCard.current_streak).label}
            </Badge>
          </div>
        </Card>
      )}

      <Dialog open={decisionAction !== null} onOpenChange={(open) => !open && !savingDecision && setDecisionAction(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {decisionAction === 'use' ? 'Gunakan Life Point?' : 'Hanguskan semua Life Point?'}
            </DialogTitle>
            <DialogDescription>
              {decisionAction === 'use'
                ? 'Apakah kamu yakin ingin menggunakan 1 Life Point untuk menjaga peluang melanjutkan streak?'
                : 'Jika tidak digunakan, semua Life Point kamu akan hangus. Lanjutkan?'}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDecisionAction(null)}
              disabled={savingDecision}
              className="rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleSubmitDecision}
              disabled={savingDecision}
              className={decisionAction === 'use' ? 'rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]' : 'rounded-xl bg-red-600 text-white hover:bg-red-700'}
            >
              {savingDecision ? 'Menyimpan...' : decisionAction === 'use' ? 'Ya, Gunakan' : 'Ya, Hanguskan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="flex max-h-[85vh] w-[calc(100vw-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 px-6 pt-6">
            <DialogTitle>Cara Kerja Sadhu Streak</DialogTitle>
            <DialogDescription>
              Ringkas, jelas, dan langsung ke aturan yang berlaku sekarang.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 pb-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-gray-200 p-4">
                <p className="font-semibold text-gray-900">Aturan streak</p>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
                  <li>Datang tepat waktu: streak bertambah 1.</li>
                  <li>{getLateModeCopy(myStreak?.late_streak_mode)}</li>
                  <li>Tidak hadir saat sesi ditutup: current streak langsung jadi 0.</li>
                  <li>Longest streak tetap menyimpan rekor terbaikmu.</li>
                </ul>
              </Card>

              <Card className="border-gray-200 p-4">
                <p className="font-semibold text-gray-900">Tier dan reward</p>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
                  <li>Sprout: 10 event, hadiah 1 Life Point pertama.</li>
                  <li>Tree: 20 event, hadiah 1 Life Point pertama.</li>
                  <li>Bodhi: 30 event, hadiah 1 Life Point pertama.</li>
                  <li>Hadiah tier hanya bisa didapat sekali per tier.</li>
                </ul>
              </Card>

              <Card className="border-gray-200 p-4 sm:col-span-2">
                <p className="font-semibold text-gray-900">Life Point</p>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
                  <li>Life Point hanya bisa dipakai untuk miss sesi terakhir yang masih valid.</li>
                  <li>Life Point tidak bisa dipakai untuk status late.</li>
                  <li>Kalau kamu memakai Life Point lalu hadir tepat waktu di sesi berikutnya, streak kamu akan lanjut lagi.</li>
                  <li>Kalau kamu memakai Life Point tapi sesi berikutnya tidak on-time, streak tetap 0.</li>
                  <li>Kalau kamu memilih tidak memakai Life Point saat ada miss, semua Life Point yang tersisa langsung hangus.</li>
                </ul>
              </Card>
            </div>
          </div>

          <DialogFooter className="shrink-0 border-t bg-white px-6 py-4">
            <Button type="button" onClick={() => setGuideOpen(false)} className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]">
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
