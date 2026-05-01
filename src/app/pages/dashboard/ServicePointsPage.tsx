import { useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, Coffee, Gift, Loader2, Search, Sparkles, Users, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { servicePointsAPI } from "../../../services/api";

interface MemberPoints {
  user_id?: number;
  id?: number;
  member_profile_id?: number | null;
  full_name: string;
  email: string;
  total_earned?: number;
  total_spent?: number;
  balance?: number;
  points_earned?: number;
  points_claimed?: number;
  total_points?: number;
  last_activity_date?: string | null;
}

interface RewardRequest {
  id: number;
  member_id: number;
  full_name: string;
  email: string;
  reward_name: string;
  requested_points: number;
  status: "pending" | "approved" | "rejected";
  request_notes?: string | null;
  admin_notes?: string | null;
  requested_at: string;
  resolved_at?: string | null;
}

const LUNCH_REWARD_COST = 4;
const LUNCH_REWARD_NAME = "Lunch Reward";

const getBalance = (member: MemberPoints) => member.balance ?? member.total_points ?? 0;
const getTotalEarned = (member: MemberPoints) => member.total_earned ?? member.points_earned ?? 0;
const getTotalSpent = (member: MemberPoints) => member.total_spent ?? member.points_claimed ?? 0;

export default function ServicePointsPage() {
  const [members, setMembers] = useState<MemberPoints[]>([]);
  const [requests, setRequests] = useState<RewardRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [claimSearch, setClaimSearch] = useState("");
  const [selectedMember, setSelectedMember] = useState<MemberPoints | null>(null);
  const [claimingUserId, setClaimingUserId] = useState<number | null>(null);
  const [processingRequestId, setProcessingRequestId] = useState<number | null>(null);

  useEffect(() => {
    void loadServicePoints();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      void loadServicePoints({ silent: true });
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  const loadServicePoints = async (options?: { silent?: boolean }) => {
    try {
      if (!options?.silent) {
        setLoading(true);
      }
      const [membersResponse, requestsResponse] = await Promise.all([
        servicePointsAPI.getAllPoints({ limit: 200 }),
        servicePointsAPI.getAllRewardRequests(),
      ]);
      setMembers(Array.isArray(membersResponse) ? membersResponse : membersResponse.data || []);
      setRequests(requestsResponse || []);
    } catch (error) {
      if (!options?.silent) {
        toast.error(error instanceof Error ? error.message : "Gagal memuat service point.");
      }
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  const filteredMembers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return members;
    return members.filter(
      (member) =>
        member.full_name.toLowerCase().includes(query) ||
        member.email.toLowerCase().includes(query)
    );
  }, [members, searchQuery]);

  const claimCandidates = useMemo(() => {
    const query = claimSearch.trim().toLowerCase();
    return members.filter((member) => {
      if (!query) return true;
      return (
        member.full_name.toLowerCase().includes(query) ||
        member.email.toLowerCase().includes(query)
      );
    });
  }, [members, claimSearch]);

  const pendingRequests = requests.filter((request) => request.status === "pending");
  const totalActiveMembers = members.length;
  const totalBalance = members.reduce((sum, member) => sum + getBalance(member), 0);
  const totalClaimed = members.reduce((sum, member) => sum + getTotalSpent(member), 0);
  const eligibleClaimCount = members.filter((member) => getBalance(member) >= LUNCH_REWARD_COST).length;

  const handleSelectMember = (member: MemberPoints) => {
    setSelectedMember(member);
    setClaimSearch(member.full_name);
  };

  const handleDirectClaim = async () => {
    if (!selectedMember || !selectedMember.user_id) {
      toast.error("Pilih member terlebih dahulu.");
      return;
    }

    if (getBalance(selectedMember) < LUNCH_REWARD_COST) {
      toast.error("Point member belum cukup untuk pengambilan.");
      return;
    }

    const isConfirmed = window.confirm(
      `Potong ${LUNCH_REWARD_COST} point dari ${selectedMember.full_name} tanpa request?`
    );

    if (!isConfirmed) {
      return;
    }

    try {
      setClaimingUserId(selectedMember.user_id);
      await servicePointsAPI.adminClaimReward(
        selectedMember.user_id,
        LUNCH_REWARD_NAME,
        LUNCH_REWARD_COST
      );
      toast.success(`Point ${selectedMember.full_name} berhasil dipotong.`);
      await loadServicePoints();
      setSelectedMember(null);
      setClaimSearch("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memotong reward.");
    } finally {
      setClaimingUserId(null);
    }
  };

  const handleApproveRequest = async (request: RewardRequest) => {
    try {
      setProcessingRequestId(request.id);
      await servicePointsAPI.approveRewardRequest(request.id);
      toast.success(`Request ${request.full_name} berhasil di-ACC.`);
      await loadServicePoints();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyetujui request.");
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectRequest = async (request: RewardRequest) => {
    const isConfirmed = window.confirm(`Tolak request ${request.full_name} untuk ${request.reward_name}?`);
    if (!isConfirmed) return;

    try {
      setProcessingRequestId(request.id);
      await servicePointsAPI.rejectRewardRequest(request.id);
      toast.success(`Request ${request.full_name} berhasil ditolak.`);
      await loadServicePoints();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menolak request.");
    } finally {
      setProcessingRequestId(null);
    }
  };

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">Service Points</h1>
        <p className="text-gray-600">Kelola point mimpin, request pengambilan point, dan potong langsung bila diperlukan.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl border-amber-200 bg-gradient-to-br from-white to-amber-50 p-5 shadow-lg sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#8B2500]">Total Member Berpoint</h3>
            <Users className="h-5 w-5 text-[#F4A024]" />
          </div>
          <p className="text-3xl font-bold text-[#8B0000]">{totalActiveMembers}</p>
          <p className="mt-2 text-xs text-gray-600">Member yang punya riwayat service point</p>
        </Card>

        <Card className="rounded-2xl border-yellow-200 bg-gradient-to-br from-white to-yellow-50 p-5 shadow-lg sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#8B2500]">Total Point Aktif</h3>
            <Sparkles className="h-5 w-5 text-yellow-500" />
          </div>
          <p className="text-3xl font-bold text-yellow-600">{totalBalance}</p>
          <p className="mt-2 text-xs text-gray-600">Saldo point yang belum dipakai</p>
        </Card>

        <Card className="rounded-2xl border-orange-200 bg-gradient-to-br from-white to-orange-50 p-5 shadow-lg sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#8B2500]">Total Point Dipakai</h3>
            <Gift className="h-5 w-5 text-orange-500" />
          </div>
          <p className="text-3xl font-bold text-orange-600">{totalClaimed}</p>
          <p className="mt-2 text-xs text-gray-600">Akumulasi point yang sudah dipotong</p>
        </Card>

        <Card className="rounded-2xl border-emerald-200 bg-gradient-to-br from-white to-emerald-50 p-5 shadow-lg sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#8B2500]">Request Pending</h3>
            <Coffee className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="text-3xl font-bold text-emerald-600">{pendingRequests.length}</p>
          <p className="mt-2 text-xs text-gray-600">{eligibleClaimCount} member siap dipotong langsung</p>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_1.35fr]">
        <div className="space-y-6">
          <Card className="rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl text-[#8B0000] sm:text-2xl">Request Pengambilan</h2>
                <p className="mt-1 text-sm text-gray-600">ACC atau tolak request yang diajukan user.</p>
              </div>
              <div className="rounded-full bg-amber-100 p-3 text-[#F4A024]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>

            {pendingRequests.length > 0 ? (
              <div className="space-y-3">
                {pendingRequests.map((request) => (
                  <div key={request.id} className="rounded-2xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-gray-900">{request.full_name}</p>
                        <p className="text-sm text-gray-600">{request.email}</p>
                        <p className="mt-2 text-sm text-[#8B2500]">
                          {request.reward_name} • {request.requested_points} point
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          Request: {new Date(request.requested_at).toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700">
                        pending
                      </span>
                    </div>

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <Button
                        type="button"
                        onClick={() => handleRejectRequest(request)}
                        disabled={processingRequestId === request.id}
                        className="flex-1 rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50"
                      >
                        {processingRequestId === request.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <XCircle className="mr-2 h-4 w-4" />
                            Tolak
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        onClick={() => handleApproveRequest(request)}
                        disabled={processingRequestId === request.id}
                        className="flex-1 rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                      >
                        {processingRequestId === request.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                            ACC
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                Belum ada request pending.
              </div>
            )}
          </Card>

          <Card className="rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl text-[#8B0000] sm:text-2xl">Potong Langsung</h2>
                <p className="mt-1 text-sm text-gray-600">Gunakan ini kalau user lupa membuat request.</p>
              </div>
              <div className="rounded-full bg-amber-100 p-3 text-[#F4A024]">
                <Gift className="h-5 w-5" />
              </div>
            </div>

            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={claimSearch}
                  onChange={(e) => {
                    setClaimSearch(e.target.value);
                    setSelectedMember(null);
                  }}
                  placeholder="Cari member untuk potong 4 point"
                  className="rounded-xl pl-10"
                />
              </div>

              {claimSearch && !selectedMember && (
                <div className="max-h-72 overflow-y-auto rounded-2xl border border-gray-200 bg-white">
                  {claimCandidates.length > 0 ? (
                    claimCandidates.map((member) => (
                      <button
                        key={member.user_id ?? member.id}
                        type="button"
                        onClick={() => handleSelectMember(member)}
                        className="flex w-full items-center justify-between border-b border-gray-100 px-4 py-3 text-left transition-colors hover:bg-amber-50 last:border-b-0"
                      >
                        <div>
                          <p className="font-medium text-gray-900">{member.full_name}</p>
                          <p className="text-xs text-gray-500">{member.email}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-[#F4A024]">{getBalance(member)} pt</p>
                          <p className="text-xs text-gray-500">saldo</p>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="px-4 py-4 text-sm text-gray-500">Tidak ada member yang cocok.</div>
                  )}
                </div>
              )}

              {selectedMember ? (
                <div className="rounded-2xl border border-amber-200 bg-[#F6F4EC] p-5">
                  <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] text-lg font-bold text-white">
                      {selectedMember.full_name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-lg font-semibold text-gray-900">{selectedMember.full_name}</p>
                      <p className="text-sm text-gray-600">{selectedMember.email}</p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-white p-4 text-center">
                      <p className="text-xs text-gray-500">Saldo</p>
                      <p className="mt-1 text-2xl font-bold text-[#F4A024]">{getBalance(selectedMember)}</p>
                    </div>
                    <div className="rounded-xl bg-white p-4 text-center">
                      <p className="text-xs text-gray-500">Total Dapat</p>
                      <p className="mt-1 text-2xl font-bold text-emerald-600">{getTotalEarned(selectedMember)}</p>
                    </div>
                    <div className="rounded-xl bg-white p-4 text-center">
                      <p className="text-xs text-gray-500">Total Dipakai</p>
                      <p className="mt-1 text-2xl font-bold text-[#8B0000]">{getTotalSpent(selectedMember)}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <Button
                      type="button"
                      onClick={() => {
                        setSelectedMember(null);
                        setClaimSearch("");
                      }}
                      className="flex-1 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                    >
                      Reset
                    </Button>
                    <Button
                      type="button"
                      onClick={handleDirectClaim}
                      disabled={!selectedMember.user_id || getBalance(selectedMember) < LUNCH_REWARD_COST || claimingUserId === selectedMember.user_id}
                      className="flex-1 rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {claimingUserId === selectedMember.user_id ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Memproses...
                        </>
                      ) : (
                        "Potong 4 Point"
                      )}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/50 p-8 text-center text-sm text-gray-600">
                  Cari lalu pilih member untuk potong point tanpa request.
                </div>
              )}
            </div>
          </Card>
        </div>

        <Card className="rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
          <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-xl text-[#8B0000] sm:text-2xl">Ringkasan Member</h2>
              <p className="mt-1 text-sm text-gray-600">Pantau saldo point mimpin, total dapat, dan total pengambilan.</p>
            </div>
            <div className="relative w-full lg:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau email"
                className="rounded-xl pl-10"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-[#F4A024]" />
            </div>
          ) : filteredMembers.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border border-gray-100">
              <div className="hidden grid-cols-[1.7fr_0.8fr_0.8fr_0.8fr] bg-gradient-to-r from-[#F4A024] to-[#d88e1f] px-5 py-4 text-sm font-medium text-white md:grid">
                <span>Member</span>
                <span>Saldo</span>
                <span>Total Dapat</span>
                <span>Total Dipakai</span>
              </div>
              <div className="max-h-[760px] overflow-y-auto bg-white">
                {filteredMembers.map((member) => (
                  <button
                    key={member.user_id ?? member.id}
                    type="button"
                    onClick={() => handleSelectMember(member)}
                    className="w-full border-b border-gray-100 px-4 py-4 text-left transition-colors hover:bg-[#F6F4EC] md:grid md:grid-cols-[1.7fr_0.8fr_0.8fr_0.8fr] md:items-center md:px-5"
                  >
                    <div>
                      <p className="font-medium text-gray-900">{member.full_name}</p>
                      <p className="text-xs text-gray-500">{member.email}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-3 text-sm md:mt-0 md:contents">
                      <div className="md:hidden">
                        <p className="text-[11px] text-gray-500">Saldo</p>
                        <p className="font-semibold text-[#F4A024]">{getBalance(member)}</p>
                      </div>
                      <span className="hidden font-semibold text-[#F4A024] md:block">{getBalance(member)}</span>
                      <div className="md:hidden">
                        <p className="text-[11px] text-gray-500">Total Dapat</p>
                        <p className="font-semibold text-emerald-600">{getTotalEarned(member)}</p>
                      </div>
                      <span className="hidden font-semibold text-emerald-600 md:block">{getTotalEarned(member)}</span>
                      <div className="md:hidden">
                        <p className="text-[11px] text-gray-500">Total Dipakai</p>
                        <p className="font-semibold text-[#8B0000]">{getTotalSpent(member)}</p>
                      </div>
                      <span className="hidden font-semibold text-[#8B0000] md:block">{getTotalSpent(member)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-200 p-10 text-center text-gray-500">
              Belum ada data service point yang cocok.
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
