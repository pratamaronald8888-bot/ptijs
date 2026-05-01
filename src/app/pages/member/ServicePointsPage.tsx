import React, { useEffect, useState } from 'react';
import { Award, CircleHelp, Clock3, Gift, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Skeleton } from '../../components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { servicePointsAPI } from '../../../services/api';

interface PointsData {
  balance: number;
  total_earned: number;
  total_spent: number;
}

interface Reward {
  id: number;
  name: string;
  description: string;
  cost_points: number;
}

interface HistoryRecord {
  id: number;
  created_at: string;
  type: 'earn' | 'spend';
  points: number;
  reason?: string;
  description?: string;
}

interface TopEarner {
  id: number;
  full_name: string;
  email: string;
  total_earned: number;
}

interface RewardRequest {
  id: number;
  reward_name: string;
  requested_points: number;
  status: 'pending' | 'approved' | 'rejected';
  request_notes?: string | null;
  admin_notes?: string | null;
  requested_at: string;
  resolved_at?: string | null;
}

export default function ServicePointsPage() {
  const [points, setPoints] = useState<PointsData | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [topEarners, setTopEarners] = useState<TopEarner[]>([]);
  const [requests, setRequests] = useState<RewardRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestingReward, setRequestingReward] = useState<number | null>(null);
  const [streakGuideOpen, setStreakGuideOpen] = useState(false);

  useEffect(() => {
    void loadServicePointsData();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      void loadServicePointsData({ silent: true });
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  const loadServicePointsData = async (options?: { silent?: boolean }) => {
    try {
      if (!options?.silent) {
        setLoading(true);
      }

      const [myPoints, rewardCatalog, myHistory, earners, myRequests] = await Promise.all([
        servicePointsAPI.getMyPoints(),
        servicePointsAPI.getRewardCatalog(),
        servicePointsAPI.getPointsHistory(),
        servicePointsAPI.getTopEarners(5),
        servicePointsAPI.getMyRewardRequests(),
      ]);

      setPoints(myPoints);
      setRewards(rewardCatalog);
      setHistory(Array.isArray(myHistory) ? myHistory : myHistory.data || []);
      setTopEarners(earners);
      setRequests(myRequests || []);
    } catch (error) {
      if (!options?.silent) {
        const message = error instanceof Error ? error.message : 'Gagal memuat service point.';
        toast.error(message);
      }
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  const handleRequestReward = async (reward: Reward) => {
    if (!points || points.balance < reward.cost_points) {
      toast.error(`Point belum cukup. Anda butuh ${reward.cost_points} point.`);
      return;
    }

    try {
      setRequestingReward(reward.id);
      await servicePointsAPI.requestRewardClaim(reward.name, reward.cost_points);
      toast.success(`Request ${reward.name} berhasil dikirim ke admin.`);
      await loadServicePointsData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal mengirim request reward.';
      toast.error(message);
    } finally {
      setRequestingReward(null);
    }
  };

  const getRequestBadgeClass = (status: RewardRequest['status']) => {
    if (status === 'approved') return 'bg-emerald-100 text-emerald-700';
    if (status === 'rejected') return 'bg-red-100 text-red-700';
    return 'bg-amber-100 text-amber-700';
  };

  if (loading) {
    return (
      <div className="space-y-6 overflow-x-hidden">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Service Points</h1>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setStreakGuideOpen(true)}
            className="h-9 w-9 rounded-full border-[#F4A024]/40 text-[#8B2500] hover:bg-amber-50"
            aria-label="Penjelasan Sadhu Streak"
          >
            <CircleHelp className="h-4 w-4" />
          </Button>
        </div>
        <p className="mt-1 text-gray-600">Point mimpin Anda tampil di sini. Pengambilan point diajukan lewat request ke admin.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="border-blue-200 bg-blue-50 p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-blue-900">Saldo Saat Ini</h3>
            <Gift className="h-5 w-5 text-blue-500" />
          </div>
          <p className="text-3xl font-bold text-blue-600">{points?.balance || 0}</p>
          <p className="mt-2 text-xs text-blue-700">Point yang siap diajukan</p>
        </Card>

        <Card className="border-green-200 bg-green-50 p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-green-900">Total Didapat</h3>
            <TrendingUp className="h-5 w-5 text-green-500" />
          </div>
          <p className="text-3xl font-bold text-green-600">{points?.total_earned || 0}</p>
          <p className="mt-2 text-xs text-green-700">Total point mimpin yang pernah didapat</p>
        </Card>

        <Card className="border-orange-200 bg-orange-50 p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-orange-900">Total Dipakai</h3>
            <Award className="h-5 w-5 text-orange-500" />
          </div>
          <p className="text-3xl font-bold text-orange-600">{points?.total_spent || 0}</p>
          <p className="mt-2 text-xs text-orange-700">Point yang sudah dipotong</p>
        </Card>
      </div>

      <Tabs defaultValue="rewards" className="w-full">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="rewards">Request Reward</TabsTrigger>
          <TabsTrigger value="requests">Status Request</TabsTrigger>
          <TabsTrigger value="history">Riwayat</TabsTrigger>
          <TabsTrigger value="leaderboard">Peringkat</TabsTrigger>
        </TabsList>

        <TabsContent value="rewards" className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Gift className="h-5 w-5 text-[#F4A024]" />
              Request Pengambilan Point
            </h3>

            {rewards.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {rewards.map((reward) => (
                  <Card key={reward.id} className="border-2 p-4 transition hover:border-amber-200">
                    <div className="space-y-3">
                      <div>
                        <h4 className="font-semibold text-gray-900">{reward.name}</h4>
                        <p className="mt-1 text-sm text-gray-600">{reward.description}</p>
                      </div>

                      <div className="flex items-center justify-between border-t pt-3">
                        <div className="flex items-center gap-1">
                          <Gift className="h-4 w-4 text-[#F4A024]" />
                          <span className="font-bold text-[#F4A024]">{reward.cost_points}</span>
                          <span className="text-xs text-gray-500">point</span>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handleRequestReward(reward)}
                          disabled={!points || points.balance < reward.cost_points || requestingReward === reward.id}
                          className={!points || points.balance < reward.cost_points ? 'cursor-not-allowed opacity-50' : ''}
                        >
                          {requestingReward === reward.id ? 'Mengirim...' : 'Request'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-gray-500">
                <p>Belum ada reward tersedia</p>
              </div>
            )}
          </Card>

          <Card className="border-blue-200 bg-blue-50 p-5 sm:p-6">
            <h4 className="mb-3 font-semibold text-blue-900">Cara Mendapat Point</h4>
            <ul className="space-y-2 text-sm text-blue-800">
              <li>Service point saat ini hanya berasal dari point mimpin.</li>
              <li>Admin memilih 3 pemimpin saat attendance session ditutup.</li>
              <li>Setiap pemimpin yang dipilih mendapat +1 point.</li>
              <li>Saat ini 4 point bisa diajukan untuk 1 lunch reward.</li>
            </ul>
          </Card>

          <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <CircleHelp className="mt-0.5 h-5 w-5 text-[#8B2500]" />
              <div>
                <h4 className="font-semibold text-[#8B2500]">Bagaimana Sadhu Streak Bekerja</h4>
                <p className="mt-2 text-sm leading-6 text-gray-700">
                  Kehadiran dan service point adalah dua hal berbeda. Service point menghargai pelayanan, sedangkan streak menghargai konsistensi hadir.
                  Klik ikon `?` di judul halaman ini kalau ingin lihat aturan streak dan Life Point dalam popup.
                </p>
              </div>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="requests" className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Clock3 className="h-5 w-5 text-[#F4A024]" />
              Status Request Anda
            </h3>

            {requests.length > 0 ? (
              <div className="space-y-3">
                {requests.map((request) => (
                  <div key={request.id} className="rounded-2xl border border-gray-200 p-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="font-semibold text-gray-900">{request.reward_name}</p>
                        <p className="mt-1 text-sm text-gray-600">{request.requested_points} point</p>
                        <p className="mt-2 text-xs text-gray-500">
                          Diajukan {new Date(request.requested_at).toLocaleString()}
                        </p>
                        {request.admin_notes && (
                          <p className="mt-2 text-xs text-gray-600">Catatan admin: {request.admin_notes}</p>
                        )}
                      </div>
                      <Badge className={getRequestBadgeClass(request.status)}>
                        {request.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-gray-500">
                <p>Belum ada request pengambilan point</p>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card className="p-6">
            <h3 className="mb-4 text-lg font-semibold">Riwayat Service Point</h3>

            {history.length > 0 ? (
              <div className="overflow-x-auto">
                <Table className="min-w-[640px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Tipe</TableHead>
                      <TableHead>Point</TableHead>
                      <TableHead>Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell className="text-sm">
                          {new Date(record.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={record.type === 'earn' ? 'default' : 'secondary'}
                            className={
                              record.type === 'earn'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-red-100 text-red-800'
                            }
                          >
                            {record.type === 'earn' ? '+' : '-'} {record.points}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">{record.points}</TableCell>
                        <TableCell className="text-sm text-gray-600">{record.reason || record.description || '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="py-8 text-center text-gray-500">
                <p>Belum ada riwayat transaksi</p>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="leaderboard" className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Award className="h-5 w-5 text-yellow-500" />
              Peringkat Point Mimpin
            </h3>

            {topEarners.length > 0 ? (
              <div className="space-y-3">
                {topEarners.map((earner, index) => (
                  <div
                    key={earner.id}
                    className="flex flex-col gap-3 rounded-lg bg-gray-50 p-4 transition hover:bg-gray-100 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-100">
                        <span className="font-bold text-yellow-600">#{index + 1}</span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{earner.full_name}</p>
                        <p className="text-sm text-gray-500">{earner.email}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-[#F4A024]">{earner.total_earned}</p>
                      <p className="text-xs text-gray-500">point didapat</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-gray-500">
                <p>Belum ada data</p>
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={streakGuideOpen} onOpenChange={setStreakGuideOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bagaimana Sadhu Streak Bekerja</DialogTitle>
            <DialogDescription>
              Ringkasan hubungan attendance, streak, dan Life Point.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-gray-200 p-4">
              <p className="font-semibold text-gray-900">Kehadiran dan streak</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
                <li>Hadir beruntun membuat current streak terus naik.</li>
                <li>Miss satu sesi akan mereset current streak ke 0 saat sesi ditutup.</li>
                <li>Longest streak tetap menyimpan rekor terbaikmu.</li>
              </ul>
            </Card>

            <Card className="border-gray-200 p-4">
              <p className="font-semibold text-gray-900">Service point</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
                <li>Service point saat ini berasal dari point mimpin.</li>
                <li>Admin memilih 3 pemimpin saat attendance session ditutup.</li>
                <li>Setiap pemimpin yang dipilih mendapat +1 point.</li>
              </ul>
            </Card>

            <Card className="border-gray-200 p-4 sm:col-span-2">
              <p className="font-semibold text-gray-900">Life Point</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
                <li>Life Point didapat sekali saat pertama mencapai Sprout, Tree, dan Bodhi.</li>
                <li>Life Point hanya bisa dipakai untuk miss sesi terakhir.</li>
                <li>Kalau dipakai lalu hadir di sesi berikutnya, streak tersambung lagi.</li>
                <li>Kalau tidak dipakai saat ada miss, semua Life Point hangus.</li>
              </ul>
            </Card>
          </div>

          <DialogFooter>
            <Button type="button" onClick={() => setStreakGuideOpen(false)} className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]">
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
