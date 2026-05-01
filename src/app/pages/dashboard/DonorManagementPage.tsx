import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, CheckCircle2, ChevronLeft, ChevronRight, CircleHelp, HeartHandshake, Loader2, Mail, Phone, Trophy, XCircle } from "lucide-react";
import { toast } from "sonner";
import { donationAPI, donorAPI, userAPI } from "../../../services/api";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { broadcastDonationsUpdated, subscribeDonationsUpdates } from "../../lib/content-sync";
import { formatAppDateTime, getAppTimestamp } from "../../lib/app-date-time";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "../../components/ui/chart";

interface DonorRequest {
  id: number;
  user_id: number;
  request_type: "become_donor" | "stop_donor";
  status: "pending" | "approved" | "rejected";
  request_count?: number;
  requester_note?: string | null;
  admin_note?: string | null;
  created_at?: string | null;
  full_name: string;
  email: string;
  phone?: string | null;
  is_donor?: boolean;
}

interface DonorSubmission {
  id: number;
  user_id: number;
  submission_thread_id?: number | null;
  appeal_parent_submission_id?: number | null;
  amount: number;
  payment_date: string;
  proof_image: string;
  note?: string | null;
  status: "waiting_verification" | "approved" | "rejected" | "need_confirmation";
  admin_note?: string | null;
  created_at?: string | null;
  full_name: string;
  email: string;
  phone?: string | null;
  submission_number?: number;
  submission_count?: number;
  donation_number?: number;
  appeal_number?: number | null;
  is_appeal?: boolean;
}

interface DonorContact {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  status: string;
  is_donor?: boolean;
  whatsapp_link?: string | null;
}

interface UserSearchResult {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  status: string;
  is_donor: boolean;
}

interface DonorInsightLeaderboardItem {
  user_id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  whatsapp_link?: string | null;
  total_amount: number;
  donation_count: number;
  average_amount: number;
  latest_donation_at?: string | null;
}

interface DonorInsightPoint {
  key: string;
  label: string;
  total_amount: number;
  donation_count: number;
}

interface AdminDonationHistoryRow {
  id: number;
  user_id: number;
  amount: number;
  notes?: string | null;
  donation_date?: string | null;
  created_at?: string | null;
  full_name: string;
  email: string;
}

interface DonorInsights {
  filters?: {
    range?: string;
    sort_by?: string;
    start_date?: string | null;
  };
  summary: {
    total_active_donors: number;
    active_contributors: number;
    total_amount: number;
    donation_count: number;
    average_donation: number;
    top_contributor_name?: string | null;
    top_contributor_amount: number;
  };
  leaderboard: DonorInsightLeaderboardItem[];
  trend: DonorInsightPoint[];
  distribution: Array<{
    name: string;
    total_amount: number;
  }>;
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount || 0);

const DONOR_CHART_COLORS = ["#F4A024", "#8B0000", "#D88E1F", "#7C3AED", "#0EA5E9"];
const DONOR_AUTO_REFRESH_INTERVAL_MS = 15000;

const statusTone: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  waiting_verification: "bg-yellow-100 text-yellow-700",
  need_confirmation: "bg-blue-100 text-blue-700",
};

const statusLabel: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  waiting_verification: "Menunggu Review",
  need_confirmation: "Perlu Konfirmasi",
};

const requestTypeLabel: Record<DonorRequest["request_type"], string> = {
  become_donor: "Pengajuan jadi donatur",
  stop_donor: "Pengajuan berhenti donatur",
};

const formatDateLabel = (value?: string | null) => {
  return formatAppDateTime(value);
};

const getAppealNumber = (submission?: Pick<DonorSubmission, "appeal_number"> | null) =>
  Number(submission?.appeal_number || 0);

const buildDonationThreadLabel = (fullName?: string | null, donationNumber?: number | null) => {
  const base = String(fullName || "donor")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  return `${base || "donor"}-${donationNumber || 1}`;
};

export default function DonorManagementPage() {
  const [loading, setLoading] = useState(true);
  const [managementTab, setManagementTab] = useState<"overview" | "operations" | "history" | "contacts">("operations");
  const [selectedRange, setSelectedRange] = useState<"30d" | "90d" | "180d" | "365d" | "all">("90d");
  const [leaderboardSort, setLeaderboardSort] = useState<"total" | "count" | "latest">("total");
  const [requests, setRequests] = useState<DonorRequest[]>([]);
  const [submissions, setSubmissions] = useState<DonorSubmission[]>([]);
  const [contacts, setContacts] = useState<DonorContact[]>([]);
  const [donations, setDonations] = useState<AdminDonationHistoryRow[]>([]);
  const [insights, setInsights] = useState<DonorInsights | null>(null);
  const [reviewingRequestId, setReviewingRequestId] = useState<number | null>(null);
  const [reviewingSubmissionId, setReviewingSubmissionId] = useState<number | null>(null);
  const [requestNoteDrafts, setRequestNoteDrafts] = useState<Record<number, string>>({});
  const [submissionNoteDrafts, setSubmissionNoteDrafts] = useState<Record<number, string>>({});
  const [contactSearch, setContactSearch] = useState("");
  const [submissionProofUrls, setSubmissionProofUrls] = useState<Record<number, string>>({});
  const [showAddDonorModal, setShowAddDonorModal] = useState(false);
  const [showManualDonationModal, setShowManualDonationModal] = useState(false);
  const [creatingDonor, setCreatingDonor] = useState(false);
  const [creatingManualDonation, setCreatingManualDonation] = useState(false);
  const [cancellingManualDonationId, setCancellingManualDonationId] = useState<number | null>(null);
  const [donorSearchQuery, setDonorSearchQuery] = useState("");
  const [donorSearchResults, setDonorSearchResults] = useState<UserSearchResult[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [assigningDonorId, setAssigningDonorId] = useState<number | null>(null);
  const [newDonorName, setNewDonorName] = useState("");
  const [newDonorEmail, setNewDonorEmail] = useState("");
  const [manualDonationUserId, setManualDonationUserId] = useState("");
  const [manualDonationAmount, setManualDonationAmount] = useState("");
  const [manualDonationDate, setManualDonationDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [manualDonationNote, setManualDonationNote] = useState("");
  const submissionScrollerRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const loadDataInFlightRef = useRef(false);
  const [selectedSubmissionByThread, setSelectedSubmissionByThread] = useState<Record<number, number>>({});
  const [donationHistorySourceFilter, setDonationHistorySourceFilter] = useState<"all" | "manual" | "proof">("all");
  const [donationHistoryDonorFilter, setDonationHistoryDonorFilter] = useState<string>("all");

  const areSameByJson = <T,>(current: T[], next: T[]) => JSON.stringify(current) === JSON.stringify(next);

  const loadAllAdminDonations = async (): Promise<AdminDonationHistoryRow[]> => {
    const firstPage = await donationAPI.getAllDonations({ page: 1, limit: 100 });
    const initialRows = Array.isArray(firstPage?.rows) ? firstPage.rows : [];
    const totalPages = Math.max(Number(firstPage?.pagination?.pages || 1), 1);

    if (totalPages <= 1) {
      return initialRows;
    }

    const remainingPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, index) =>
        donationAPI.getAllDonations({ page: index + 2, limit: 100 })
      )
    );

    return [
      ...initialRows,
      ...remainingPages.flatMap((pageData) => (Array.isArray(pageData?.rows) ? pageData.rows : [])),
    ];
  };

  const submissionProofKey = submissions
    .map((submission) => `${submission.id}:${submission.proof_image}:${submission.status}`)
    .join("|");

  const loadData = async (options: { silent?: boolean; includeInsights?: boolean } = {}) => {
    if (loadDataInFlightRef.current) {
      return;
    }

    loadDataInFlightRef.current = true;

    try {
      if (!options.silent) {
        setLoading(true);
      }
      const shouldLoadInsights = options.includeInsights ?? !options.silent;
      const [requestData, submissionData, contactData, donationData, insightsResult] = await Promise.allSettled([
        donorAPI.getAdminRequests(),
        donorAPI.getAdminSubmissions(),
        donorAPI.getAdminContacts(),
        loadAllAdminDonations(),
        shouldLoadInsights
          ? donorAPI.getAdminInsights({
              range: selectedRange,
              sort_by: leaderboardSort,
            })
          : Promise.resolve(null),
      ]);

      const nextRequests = requestData.status === "fulfilled" && Array.isArray(requestData.value) ? requestData.value : [];
      const nextSubmissions = submissionData.status === "fulfilled" && Array.isArray(submissionData.value) ? submissionData.value : [];
      const nextContacts = contactData.status === "fulfilled" && Array.isArray(contactData.value) ? contactData.value : [];
      const nextDonations = donationData.status === "fulfilled" && Array.isArray(donationData.value) ? donationData.value : [];
      const insightsData =
        shouldLoadInsights && insightsResult.status === "fulfilled" ? insightsResult.value : null;

      setRequests((current) => (areSameByJson(current, nextRequests) ? current : nextRequests));
      setSubmissions((current) => (areSameByJson(current, nextSubmissions) ? current : nextSubmissions));
      setContacts((current) => (areSameByJson(current, nextContacts) ? current : nextContacts));
      setDonations((current) => (areSameByJson(current, nextDonations) ? current : nextDonations));
      if (insightsData) {
        setInsights((current) => (JSON.stringify(current) === JSON.stringify(insightsData) ? current : insightsData));
      }
    } catch (error) {
      if (!options.silent) {
        toast.error(error instanceof Error ? error.message : "Gagal memuat manajemen donatur");
      }
    } finally {
      loadDataInFlightRef.current = false;
      if (!options.silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadData();
  }, [selectedRange, leaderboardSort]);

  useEffect(() => {
    const unsubscribe = subscribeDonationsUpdates(() => {
      void loadData({ silent: true, includeInsights: true });
    });

    return unsubscribe;
  }, [selectedRange, leaderboardSort]);

  useEffect(() => {
    const shouldAutoRefresh = () => {
      if (document.visibilityState !== 'visible') {
        return false;
      }

      if (reviewingRequestId !== null || reviewingSubmissionId !== null) {
        return false;
      }

      const activeElement = document.activeElement;
      if (
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement ||
        activeElement instanceof HTMLSelectElement
      ) {
        return false;
      }

      return true;
    };

    const handleVisibilityChange = () => {
      if (shouldAutoRefresh()) {
        void loadData({ silent: true, includeInsights: true });
      }
    };

    const intervalId = window.setInterval(() => {
      if (shouldAutoRefresh()) {
        void loadData({ silent: true, includeInsights: true });
      }
    }, DONOR_AUTO_REFRESH_INTERVAL_MS);

    window.addEventListener('focus', handleVisibilityChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [reviewingRequestId, reviewingSubmissionId, selectedRange, leaderboardSort]);

  useEffect(() => {
    if (!showAddDonorModal) {
      setDonorSearchResults([]);
      setSearchingUsers(false);
      return;
    }

    const query = donorSearchQuery.trim();
    if (!query) {
      setDonorSearchResults([]);
      setSearchingUsers(false);
      return;
    }

    let cancelled = false;
    setSearchingUsers(true);

    const timeoutId = window.setTimeout(async () => {
      try {
        const result = await userAPI.getAllUsers({ search: query, limit: 8 });
        if (cancelled) {
          return;
        }
        setDonorSearchResults(Array.isArray(result?.users) ? result.users : []);
      } catch (error) {
        if (!cancelled) {
          setDonorSearchResults([]);
          toast.error(error instanceof Error ? error.message : "Gagal mencari anggota");
        }
      } finally {
        if (!cancelled) {
          setSearchingUsers(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [donorSearchQuery, showAddDonorModal]);

  useEffect(() => {
    if (submissions.length === 0) {
      setSubmissionProofUrls((current) => {
        Object.values(current).forEach((url) => URL.revokeObjectURL(url));
        return {};
      });
      return;
    }

    let cancelled = false;
    const previousUrls: string[] = [];

    const loadProofUrls = async () => {
      const entries = await Promise.all(
        submissions.map(async (submission) => {
          try {
            const url = await donorAPI.getAdminSubmissionProofObjectUrl(submission.id);
            return [submission.id, url] as const;
          } catch {
            return [submission.id, ""] as const;
          }
        })
      );

      if (cancelled) {
        entries.forEach(([, url]) => {
          if (url) URL.revokeObjectURL(url);
        });
        return;
      }

      setSubmissionProofUrls((current) => {
        previousUrls.push(...Object.values(current));
        return Object.fromEntries(entries);
      });
    };

    void loadProofUrls();

    return () => {
      cancelled = true;
      previousUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [submissionProofKey]);

  const filteredContacts = useMemo(() => {
    const query = contactSearch.trim().toLowerCase();
    if (!query) return contacts;
    return contacts.filter((contact) =>
      [contact.full_name, contact.email, contact.phone || ""].some((value) =>
        value.toLowerCase().includes(query)
      )
    );
  }, [contactSearch, contacts]);

  const topThreeLeaderboard = useMemo(
    () => (insights?.leaderboard || []).slice(0, 3),
    [insights?.leaderboard]
  );

  const submissionCounts = useMemo(
    () => ({
      waiting: submissions.filter((item) => item.status === "waiting_verification").length,
      needConfirmation: submissions.filter((item) => item.status === "need_confirmation").length,
      approved: submissions.filter((item) => item.status === "approved").length,
      rejected: submissions.filter((item) => item.status === "rejected").length,
    }),
    [submissions]
  );

  const groupedSubmissionHistory = useMemo(() => {
    const groups = new Map<
      number,
      {
        thread_id: number;
        user_id: number;
        donation_number: number;
        full_name: string;
        email: string;
        phone?: string | null;
        latest_status: DonorSubmission["status"];
        items: DonorSubmission[];
      }
    >();

    submissions.forEach((submission) => {
      const threadId = Number(submission.submission_thread_id || submission.id);
      if (!groups.has(threadId)) {
        groups.set(threadId, {
          thread_id: threadId,
          user_id: submission.user_id,
          donation_number: submission.donation_number || 1,
          full_name: submission.full_name,
          email: submission.email,
          phone: submission.phone,
          latest_status: submission.status,
          items: [],
        });
      }

      const group = groups.get(threadId)!;
      group.items.push(submission);
      group.donation_number = Math.max(group.donation_number, submission.donation_number || 1);
      if (
        getAppTimestamp(submission.created_at || submission.payment_date) >=
        getAppTimestamp(group.items[0]?.created_at || group.items[0]?.payment_date || "")
      ) {
        group.latest_status = submission.status;
      }
    });

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        items: [...group.items].sort((left, right) => {
          const leftTime = getAppTimestamp(left.created_at || left.payment_date);
          const rightTime = getAppTimestamp(right.created_at || right.payment_date);
          if (leftTime !== rightTime) return rightTime - leftTime;
          return Number(right.id) - Number(left.id);
        }),
      }))
      .sort((left, right) => {
        const leftTime = getAppTimestamp(left.items[0]?.created_at || left.items[0]?.payment_date || "");
        const rightTime = getAppTimestamp(right.items[0]?.created_at || right.items[0]?.payment_date || "");
        if (leftTime !== rightTime) return rightTime - leftTime;
        return right.donation_number - left.donation_number;
      });
  }, [submissions]);

  const approvedSubmissionByDonationId = useMemo(() => {
    const lookup = new Map<number, DonorSubmission>();

    submissions.forEach((submission) => {
      if (submission.status !== "approved") {
        return;
      }

      const linkedDonationId = Number(submission.linked_donation_id || 0);
      if (!linkedDonationId) {
        return;
      }

      const current = lookup.get(linkedDonationId);
      if (
        !current ||
        getAppTimestamp(submission.created_at || submission.payment_date) >
          getAppTimestamp(current.created_at || current.payment_date)
      ) {
        lookup.set(linkedDonationId, submission);
      }
    });

    return lookup;
  }, [submissions]);

  const donorHistoryOptions = useMemo(() => {
    const lookup = new Map<number, { id: number; full_name: string; email: string }>();

    donations.forEach((donation) => {
      if (!lookup.has(donation.user_id)) {
        lookup.set(donation.user_id, {
          id: donation.user_id,
          full_name: donation.full_name,
          email: donation.email,
        });
      }
    });

    return Array.from(lookup.values()).sort((left, right) => left.full_name.localeCompare(right.full_name));
  }, [donations]);

  const donationHistoryRows = useMemo(() => {
    return donations
      .map((donation) => {
        const linkedSubmission = approvedSubmissionByDonationId.get(Number(donation.id));
        const source = linkedSubmission ? "proof" : "manual";

        return {
          ...donation,
          source,
          linkedSubmission,
        };
      })
      .filter((donation) => {
        if (donationHistorySourceFilter !== "all" && donation.source !== donationHistorySourceFilter) {
          return false;
        }

        if (donationHistoryDonorFilter !== "all" && Number(donation.user_id) !== Number(donationHistoryDonorFilter)) {
          return false;
        }

        return true;
      })
      .sort((left, right) => {
        const leftTime = getAppTimestamp(left.donation_date || left.created_at || "");
        const rightTime = getAppTimestamp(right.donation_date || right.created_at || "");
        if (leftTime !== rightTime) {
          return rightTime - leftTime;
        }
        return Number(right.id) - Number(left.id);
      });
  }, [approvedSubmissionByDonationId, donationHistoryDonorFilter, donationHistorySourceFilter, donations]);

  const donationHistorySummary = useMemo(() => {
    const totalAmount = donationHistoryRows.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const manualCount = donationHistoryRows.filter((item) => item.source === "manual").length;
    const proofCount = donationHistoryRows.filter((item) => item.source === "proof").length;

    return {
      total_amount: totalAmount,
      total_count: donationHistoryRows.length,
      manual_count: manualCount,
      proof_count: proofCount,
    };
  }, [donationHistoryRows]);

  const getSelectedSubmission = (group: (typeof groupedSubmissionHistory)[number]) => {
    const selectedId = selectedSubmissionByThread[group.thread_id];
    return group.items.find((item) => item.id === selectedId) || group.items[0];
  };

  const scrollSubmissionRow = (threadId: number, direction: "left" | "right") => {
    const element = submissionScrollerRefs.current[threadId];
    if (!element) return;
    element.scrollBy({
      left: direction === "left" ? -360 : 360,
      behavior: "smooth",
    });
  };

  const reviewRequest = async (requestId: number, action: "approve" | "reject" | "reset") => {
    try {
      setReviewingRequestId(requestId);
      await donorAPI.reviewAdminRequest(requestId, {
        action,
        admin_note: requestNoteDrafts[requestId] || null,
      });
      toast.success("Permohonan donatur berhasil diproses");
      broadcastDonationsUpdated();
      await loadData({ silent: true, includeInsights: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal review permohonan donatur");
    } finally {
      setReviewingRequestId(null);
    }
  };

  const reviewSubmission = async (
    submissionId: number,
    action: "approve" | "reject" | "need_confirmation" | "reset"
  ) => {
    try {
      setReviewingSubmissionId(submissionId);
      await donorAPI.reviewAdminSubmission(submissionId, {
        action,
        admin_note: submissionNoteDrafts[submissionId] || null,
      });
      toast.success("Bukti donasi berhasil diproses");
      broadcastDonationsUpdated();
      await loadData({ silent: true, includeInsights: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal review bukti donasi");
    } finally {
      setReviewingSubmissionId(null);
    }
  };

  const handleCreateDonor = async () => {
    if (!newDonorName.trim() && !newDonorEmail.trim()) {
      toast.error("Isi minimal nama atau email donatur");
      return;
    }

    try {
      setCreatingDonor(true);
      await userAPI.createUser({
        full_name: newDonorName.trim() || undefined,
        email: newDonorEmail.trim() || undefined,
        role: "member",
        is_donor: true,
        allow_minimal_identity: true,
      });
      toast.success("Donatur baru berhasil dibuat");
      setShowAddDonorModal(false);
      setNewDonorName("");
      setNewDonorEmail("");
      setDonorSearchQuery("");
      setDonorSearchResults([]);
      broadcastDonationsUpdated();
      await loadData({ silent: true, includeInsights: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membuat donatur baru");
    } finally {
      setCreatingDonor(false);
    }
  };

  const handleAssignExistingDonor = async (user: UserSearchResult) => {
    try {
      setAssigningDonorId(user.id);
      await userAPI.updateUser(user.id, {
        is_donor: true,
      });
      toast.success("Anggota berhasil ditandai sebagai donatur");
      setShowAddDonorModal(false);
      setDonorSearchQuery("");
      setDonorSearchResults([]);
      setNewDonorName("");
      setNewDonorEmail("");
      broadcastDonationsUpdated();
      await loadData({ silent: true, includeInsights: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menambahkan donatur");
    } finally {
      setAssigningDonorId(null);
    }
  };

  const handleCreateManualDonation = async () => {
    if (!manualDonationUserId) {
      toast.error("Pilih donatur dulu");
      return;
    }
    if (!manualDonationAmount || Number(manualDonationAmount) <= 0) {
      toast.error("Jumlah donasi wajib valid");
      return;
    }

    try {
      setCreatingManualDonation(true);
      await donorAPI.createAdminManualDonation({
        user_id: Number(manualDonationUserId),
        amount: Number(manualDonationAmount),
        payment_date: manualDonationDate,
        note: manualDonationNote || null,
      });
      toast.success("Donasi manual berhasil ditambahkan");
      setShowManualDonationModal(false);
      setManualDonationUserId("");
      setManualDonationAmount("");
      setManualDonationDate(new Date().toISOString().slice(0, 16));
      setManualDonationNote("");
      broadcastDonationsUpdated();
      await loadData({ silent: true, includeInsights: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menambahkan donasi manual");
    } finally {
      setCreatingManualDonation(false);
    }
  };

  const handleCancelManualDonation = async (donationId: number, donorName: string) => {
    const confirmed = window.confirm(
      `Batalkan input manual donasi untuk ${donorName}? Aksi ini hanya akan menghapus donasi manual admin tersebut.`
    );

    if (!confirmed) {
      return;
    }

    try {
      setCancellingManualDonationId(donationId);
      await donorAPI.cancelAdminManualDonation(donationId);
      toast.success("Donasi manual berhasil dibatalkan");
      broadcastDonationsUpdated();
      await loadData({ silent: true, includeInsights: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membatalkan donasi manual");
    } finally {
      setCancellingManualDonationId(null);
    }
  };

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">Manajemen Donatur</h1>
          <p className="max-w-3xl text-sm text-gray-600 sm:text-base">
            Review permohonan donatur, verifikasi bukti donasi, dan hubungi donatur aktif dengan cepat.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            type="button"
            onClick={() => setShowAddDonorModal(true)}
            className="rounded-xl bg-[#8B0000] text-white hover:bg-[#6e0000]"
          >
            Tambah Donatur
          </Button>
          <Button
            type="button"
            onClick={() => setShowManualDonationModal(true)}
            className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
          >
            Tambah Donasi Manual
          </Button>
        </div>
      </div>

      <Tabs value={managementTab} onValueChange={(value) => setManagementTab(value as typeof managementTab)} className="space-y-5">
        <TabsList className="grid h-auto w-full grid-cols-1 gap-2 rounded-2xl bg-transparent p-0 md:grid-cols-2 xl:grid-cols-4">
          <TabsTrigger value="overview" className="min-h-[52px] rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm">
            Rekap Donatur
          </TabsTrigger>
          <TabsTrigger value="operations" className="min-h-[52px] rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm">
            Operasional Donatur
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-[52px] rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm">
            Riwayat Donasi
          </TabsTrigger>
          <TabsTrigger value="contacts" className="min-h-[52px] rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm">
            Kontak Donatur
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-0">
      <Card className="rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl text-[#8B0000] sm:text-2xl">Rekap Donatur</h2>
            <p className="mt-1 text-sm text-gray-600">
              Pantau jumlah donatur aktif, tren kontribusi, dan siapa yang paling besar kontribusinya.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-gray-600">
              <span className="mb-2 block">Rentang Waktu</span>
              <select
                value={selectedRange}
                onChange={(event) => setSelectedRange(event.target.value as typeof selectedRange)}
                className="w-full rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm"
              >
                <option value="30d">30 hari</option>
                <option value="90d">90 hari</option>
                <option value="180d">180 hari</option>
                <option value="365d">365 hari</option>
                <option value="all">Semua waktu</option>
              </select>
            </label>
            <label className="text-sm text-gray-600">
              <span className="mb-2 block">Urutkan Top Donatur</span>
              <select
                value={leaderboardSort}
                onChange={(event) => setLeaderboardSort(event.target.value as typeof leaderboardSort)}
                className="w-full rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm"
              >
                <option value="total">Total kontribusi</option>
                <option value="count">Frekuensi donasi</option>
                <option value="latest">Donasi terbaru</option>
              </select>
            </label>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="rounded-2xl border-amber-200 bg-[#FFF8EC] p-4 shadow-sm sm:p-5">
            <p className="text-sm text-[#8B2500]">Seluruh Donatur Aktif</p>
            <p className="mt-3 text-3xl font-bold text-[#8B0000] sm:text-4xl">
              {insights?.summary.total_active_donors || 0}
            </p>
            <p className="mt-2 text-xs text-gray-500">User dengan status donatur aktif saat ini</p>
          </Card>
          <Card className="rounded-2xl border-blue-200 bg-blue-50 p-4 shadow-sm sm:p-5">
            <p className="text-sm text-[#8B2500]">Donatur Berkontribusi</p>
            <p className="mt-3 text-3xl font-bold text-blue-600 sm:text-4xl">
              {insights?.summary.active_contributors || 0}
            </p>
            <p className="mt-2 text-xs text-gray-500">Jumlah donatur yang masuk di periode terpilih</p>
          </Card>
          <Card className="rounded-2xl border-green-200 bg-green-50 p-4 shadow-sm sm:p-5">
            <p className="text-sm text-[#8B2500]">Total Kontribusi</p>
            <p className="mt-3 text-2xl font-bold text-green-600 sm:text-3xl">
              {formatCurrency(insights?.summary.total_amount || 0)}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              {insights?.summary.donation_count || 0} donasi di rentang waktu ini
            </p>
          </Card>
          <Card className="rounded-2xl border-purple-200 bg-purple-50 p-4 shadow-sm sm:p-5">
            <p className="text-sm text-[#8B2500]">Kontributor Teratas</p>
            <p className="mt-3 truncate text-xl font-bold text-purple-600 sm:text-2xl">
              {insights?.summary.top_contributor_name || "-"}
            </p>
            <p className="mt-2 text-xs text-gray-500">
              {formatCurrency(insights?.summary.top_contributor_amount || 0)}
            </p>
          </Card>
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
          <Card className="rounded-2xl border-amber-100 p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <BarChart3 className="h-5 w-5 text-[#F4A024]" />
              <div>
                <h3 className="text-lg font-semibold text-[#8B0000]">Tren Kontribusi</h3>
                <p className="text-sm text-gray-500">Pergerakan nominal donasi sesuai rentang waktu</p>
              </div>
            </div>
            {insights?.trend?.length ? (
              <ChartContainer
                className="h-[280px] w-full"
                config={{
                  total_amount: {
                    label: "Total Donasi",
                    color: "#F4A024",
                  },
                }}
              >
                <BarChart data={insights.trend}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `Rp${Math.round(Number(value) / 1000)}k`}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="total_amount" fill="var(--color-total_amount)" radius={[10, 10, 0, 0]} />
                </BarChart>
              </ChartContainer>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                Belum ada data donasi pada rentang waktu ini.
              </div>
            )}
          </Card>

          <Card className="rounded-2xl border-amber-100 p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <Trophy className="h-5 w-5 text-[#F4A024]" />
              <div>
                <h3 className="text-lg font-semibold text-[#8B0000]">Komposisi Top Donatur</h3>
                <p className="text-sm text-gray-500">5 donatur terbesar berdasarkan filter aktif</p>
              </div>
            </div>
            {insights?.distribution?.length ? (
              <ChartContainer
                className="h-[280px] w-full"
                config={{
                  total_amount: {
                    label: "Total Donasi",
                    color: DONOR_CHART_COLORS[0],
                  },
                }}
              >
                <PieChart>
                  <Pie
                    data={insights.distribution}
                    dataKey="total_amount"
                    nameKey="name"
                    innerRadius={60}
                    outerRadius={95}
                    paddingAngle={3}
                  >
                    {insights.distribution.map((entry, index) => (
                      <Cell key={`${entry.name}-${index}`} fill={DONOR_CHART_COLORS[index % DONOR_CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
                </PieChart>
              </ChartContainer>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                Belum ada donatur yang bisa ditampilkan.
              </div>
            )}
          </Card>
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
          <Card className="rounded-2xl border-amber-100 p-4 shadow-sm sm:p-5">
            <h3 className="text-lg font-semibold text-[#8B0000]">Ringkasan Periode</h3>
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl bg-[#FFF8EC] p-4">
                <p className="text-xs uppercase tracking-wide text-[#8B2500]">Rata-rata per donasi</p>
                <p className="mt-2 text-xl font-bold text-[#8B0000]">
                  {formatCurrency(insights?.summary.average_donation || 0)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-600">Mode ranking aktif</p>
                <p className="mt-2 text-base font-semibold text-slate-800">
                  {leaderboardSort === "count"
                    ? "Frekuensi donasi"
                    : leaderboardSort === "latest"
                      ? "Donasi terbaru"
                      : "Total kontribusi"}
                </p>
              </div>
              <div className="rounded-2xl bg-red-50 p-4">
                <p className="text-xs uppercase tracking-wide text-red-600">Highlight</p>
                <p className="mt-2 text-sm leading-6 text-red-700">
                  {insights?.summary.top_contributor_name
                    ? `${insights.summary.top_contributor_name} memimpin kontribusi periode ini dengan ${formatCurrency(insights.summary.top_contributor_amount || 0)}.`
                    : "Belum ada donasi yang masuk pada periode ini."}
                </p>
              </div>
            </div>
          </Card>

          <Card className="rounded-2xl border-amber-100 p-4 shadow-sm sm:p-5">
            <h3 className="text-lg font-semibold text-[#8B0000]">Top Donatur</h3>
            <div className="mt-4 space-y-4">
              {topThreeLeaderboard.length ? (
                topThreeLeaderboard.map((donor, index) => (
                  <div key={donor.user_id} className="flex flex-col gap-3 rounded-2xl border border-amber-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
                        Peringkat #{index + 1}
                      </p>
                      <p className="mt-1 break-words text-base font-semibold text-gray-900">{donor.full_name}</p>
                      <p className="break-all text-sm text-gray-500">{donor.email}</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-lg font-bold text-[#8B0000]">{formatCurrency(donor.total_amount)}</p>
                      <p className="text-xs text-gray-500">
                        {donor.donation_count} donasi • rata-rata {formatCurrency(donor.average_amount)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                  Leaderboard akan muncul setelah ada donasi masuk.
                </div>
              )}
            </div>
          </Card>
        </div>
      </Card>
        </TabsContent>

        <TabsContent value="operations" className="mt-0 space-y-6">
      <Card className="overflow-hidden rounded-2xl border-amber-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium uppercase tracking-wide text-[#8B2500]">Ringkasan Operasional</p>
            <h2 className="mt-2 text-xl font-semibold text-[#8B0000] sm:text-2xl">Pantau request dan verifikasi terbaru</h2>
            <p className="mt-2 max-w-2xl text-sm text-gray-600">
              Semua item yang butuh tindakan admin diringkas di sini supaya review harian lebih cepat dan tampilannya tetap rapi.
            </p>
          </div>
          <div className="inline-flex w-fit rounded-2xl bg-[#FFF8EC] px-4 py-3 text-sm font-medium text-[#8B2500]">
            {requests.length + submissions.length} item operasional dimuat
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="min-w-0 rounded-2xl border-amber-200 bg-gradient-to-br from-[#FFF8EC] to-white p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Request Pending</p>
            <p className="mt-3 text-3xl font-bold text-[#8B0000]">{requests.filter((item) => item.status === "pending").length}</p>
            <p className="mt-2 text-xs text-gray-500">Permohonan status donor yang menunggu keputusan.</p>
          </Card>
          <Card className="min-w-0 rounded-2xl border-yellow-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Bukti Menunggu</p>
            <p className="mt-3 text-3xl font-bold text-yellow-600">{submissionCounts.waiting}</p>
            <p className="mt-2 text-xs text-gray-500">Bukti transfer yang belum diverifikasi.</p>
          </Card>
          <Card className="min-w-0 rounded-2xl border-blue-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Perlu Konfirmasi</p>
            <p className="mt-3 text-3xl font-bold text-blue-600">{submissionCounts.needConfirmation}</p>
            <p className="mt-2 text-xs text-gray-500">Butuh tindak lanjut sebelum diputuskan.</p>
          </Card>
          <Card className="min-w-0 rounded-2xl border-green-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Sudah Approved</p>
            <p className="mt-3 text-3xl font-bold text-green-600">{submissionCounts.approved}</p>
            <p className="mt-2 text-xs text-gray-500">Bukti yang sudah masuk ke histori donasi.</p>
          </Card>
        </div>
      </Card>

      <Card className="overflow-hidden rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-xl text-[#8B0000] sm:text-2xl">Permohonan Donatur</h2>
              <p className="mt-1 text-sm text-gray-600">Approve atau reject permintaan jadi donatur / berhenti jadi donatur.</p>
            </div>
            <HeartHandshake className="h-6 w-6 shrink-0 text-[#F4A024]" />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-gray-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Memuat permohonan donatur...
            </div>
          ) : requests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
              Belum ada permohonan donatur.
            </div>
          ) : (
            <div className="max-h-[760px] space-y-4 overflow-y-auto pr-1 sm:pr-2">
              {requests.map((request) => (
                <div key={request.id} className="overflow-hidden rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                            Permohonan ke-{request.request_count || 1}
                          </span>
                          <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-medium ${statusTone[request.status] || "bg-slate-100 text-slate-700"}`}>
                            {statusLabel[request.status] || request.status}
                          </span>
                        </div>
                        <p className="mt-3 break-words text-lg font-semibold text-gray-900">{request.full_name}</p>
                        <p className="break-all text-sm text-gray-600">{request.email}</p>
                        <p className="break-all text-sm text-gray-500">{request.phone || "-"}</p>
                      </div>
                      <div className="grid w-full gap-2 rounded-2xl bg-[#F6F4EC] px-4 py-3 text-sm text-gray-600 sm:w-auto sm:min-w-[210px]">
                        <div>
                          <p className="text-xs uppercase tracking-wide text-[#8B2500]">Jenis Request</p>
                          <p className="mt-1 font-medium text-gray-900">{requestTypeLabel[request.request_type]}</p>
                        </div>
                        <div>
                          <p className="text-xs uppercase tracking-wide text-[#8B2500]">Dikirim</p>
                          <p className="mt-1">{formatDateLabel(request.created_at)}</p>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-[1fr_0.95fr]">
                      <div className="rounded-2xl border border-dashed border-gray-200 p-4">
                        <p className="text-xs uppercase tracking-wide text-[#8B2500]">Catatan Pemohon</p>
                        <p className="mt-2 break-words text-sm leading-6 text-gray-600">
                          {request.requester_note || "Tidak ada catatan dari pemohon."}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-4">
                        <p className="text-xs uppercase tracking-wide text-slate-600">Catatan Admin</p>
                        <Textarea
                          value={requestNoteDrafts[request.id] || request.admin_note || ""}
                          onChange={(event) => setRequestNoteDrafts((current) => ({ ...current, [request.id]: event.target.value }))}
                          className="mt-2 min-h-[110px] rounded-xl bg-white"
                          placeholder="Catatan admin..."
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                      {request.status === "pending" ? (
                        <>
                          <Button
                            onClick={() => reviewRequest(request.id, "reject")}
                            disabled={reviewingRequestId === request.id}
                            className="w-full rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 sm:w-auto"
                          >
                            <XCircle className="mr-2 h-4 w-4" />
                            Reject
                          </Button>
                          <Button
                            onClick={() => reviewRequest(request.id, "approve")}
                            disabled={reviewingRequestId === request.id}
                            className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto"
                          >
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                            Approve
                          </Button>
                        </>
                      ) : (
                        <Button
                          onClick={() => reviewRequest(request.id, "reset")}
                          disabled={reviewingRequestId === request.id}
                          className="w-full rounded-xl border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 sm:w-auto"
                        >
                          Set Pending
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
                ))}
            </div>
          )}
      </Card>

      <Card className="overflow-hidden rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-xl text-[#8B0000] sm:text-2xl">Bukti Donasi Donatur</h2>
              <p className="mt-1 text-sm text-gray-600">Verifikasi bukti transfer donatur dan masukkan ke histori donasi saat approved.</p>
            </div>
            <CircleHelp className="h-6 w-6 shrink-0 text-[#F4A024]" />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-gray-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Memuat pengiriman bukti donasi...
            </div>
          ) : groupedSubmissionHistory.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
              Belum ada pengiriman bukti donasi.
            </div>
          ) : (
            <div className="max-h-[760px] space-y-4 overflow-y-auto pr-1 sm:pr-2">
              {groupedSubmissionHistory.map((group) => {
                const submission = getSelectedSubmission(group);
                return (
                <div id={`submission-card-${submission.id}`} key={group.thread_id} className="overflow-hidden rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="break-words text-lg font-semibold text-gray-900">
                        {buildDonationThreadLabel(submission.full_name, submission.donation_number)}
                      </p>
                      <p className="break-all text-sm text-gray-600">{submission.email}</p>
                      <p className="break-all text-sm text-gray-500">{submission.phone || "-"}</p>
                      {getAppealNumber(submission) > 0 ? <p className="mt-2 text-sm text-amber-700">Banding {getAppealNumber(submission)}</p> : null}
                      <p className="mt-2 text-sm text-[#8B2500]">
                        Rp {Number(submission.amount || 0).toLocaleString("id-ID")} • {new Date(submission.payment_date).toLocaleDateString("id-ID")}
                      </p>
                      {submission.note ? <p className="mt-3 break-words rounded-2xl border border-dashed border-gray-200 p-3 text-sm text-gray-500">{submission.note}</p> : null}
                    </div>
                    <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-medium ${statusTone[submission.status] || "bg-slate-100 text-slate-700"}`}>
                      {statusLabel[submission.status] || submission.status}
                    </span>
                  </div>

                  {submissionProofUrls[submission.id] ? (
                    <a href={submissionProofUrls[submission.id]} target="_blank" rel="noreferrer" className="mt-4 block overflow-hidden rounded-2xl border border-amber-100 bg-[#F6F4EC] shadow-sm">
                      <div className="flex h-64 w-full items-center justify-center bg-white p-3 sm:h-72">
                        <img src={submissionProofUrls[submission.id]} alt={`Bukti donasi ${submission.full_name}`} className="h-full w-full object-contain" />
                      </div>
                    </a>
                  ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-amber-100 bg-[#F6F4EC] p-4 text-sm text-gray-500">
                      Bukti donasi tidak tersedia atau tidak bisa dimuat.
                    </div>
                  )}

                  <Textarea
                    value={submissionNoteDrafts[submission.id] || submission.admin_note || ""}
                    onChange={(event) => setSubmissionNoteDrafts((current) => ({ ...current, [submission.id]: event.target.value }))}
                    className="mt-4 min-h-[110px] rounded-xl bg-slate-50"
                    placeholder="Catatan admin..."
                  />

                  {submission.status === "waiting_verification" || submission.status === "need_confirmation" ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <Button
                        onClick={() => reviewSubmission(submission.id, "reject")}
                        disabled={reviewingSubmissionId === submission.id}
                        className="w-full rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                      >
                        Reject
                      </Button>
                      <Button
                        onClick={() => reviewSubmission(submission.id, "need_confirmation")}
                        disabled={reviewingSubmissionId === submission.id}
                        className="w-full rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                      >
                        Konfirmasi
                      </Button>
                      <Button
                        onClick={() => reviewSubmission(submission.id, "approve")}
                        disabled={reviewingSubmissionId === submission.id}
                        className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                      >
                        Approve
                      </Button>
                    </div>
                  ) : submission.status === "rejected" || submission.status === "approved" ? (
                    <div className="mt-4">
                      <Button
                        onClick={() => reviewSubmission(submission.id, "reset")}
                        disabled={reviewingSubmissionId === submission.id}
                        className="w-full rounded-xl border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 sm:w-auto"
                      >
                        Set Pending
                      </Button>
                    </div>
                  ) : null}

                  <div className="mt-5 border-t border-amber-100 pt-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-[#8B0000]">Versi Bukti Donasi Ini</p>
                      <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => scrollSubmissionRow(group.thread_id, "left")}>
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => scrollSubmissionRow(group.thread_id, "right")}>
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div
                      ref={(element) => {
                        submissionScrollerRefs.current[group.thread_id] = element;
                      }}
                      className="flex gap-3 overflow-x-auto pb-2"
                    >
                      {group.items.map((historyItem) => (
                        <button
                          key={historyItem.id}
                          type="button"
                          onClick={() => setSelectedSubmissionByThread((current) => ({ ...current, [group.thread_id]: historyItem.id }))}
                          className={`min-w-[180px] rounded-2xl border px-4 py-3 text-left transition ${
                            historyItem.id === submission.id
                              ? "border-[#F4A024] bg-amber-50"
                              : "border-gray-200 bg-white hover:border-amber-200 hover:bg-amber-50/40"
                          }`}
                        >
                          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                            {buildDonationThreadLabel(historyItem.full_name, historyItem.donation_number)}
                          </p>
                          {getAppealNumber(historyItem) > 0 ? (
                            <p className="mt-1 text-xs text-amber-700">Banding {getAppealNumber(historyItem)}</p>
                          ) : null}
                          <p className="mt-2 text-sm font-medium text-gray-900">
                            Rp {Number(historyItem.amount || 0).toLocaleString("id-ID")}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {new Date(historyItem.payment_date).toLocaleDateString("id-ID")}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {statusLabel[historyItem.status] || historyItem.status}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )})}
            </div>
          )}
      </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-0">
      <Card className="overflow-hidden rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl text-[#8B0000] sm:text-2xl">Riwayat Donasi Admin</h2>
            <p className="mt-1 text-sm text-gray-600">
              Lihat akumulasi donasi dari semua sumber, khusus bukti transfer, atau khusus input manual admin.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-gray-600">
              <span className="mb-2 block">Sumber Donasi</span>
              <select
                value={donationHistorySourceFilter}
                onChange={(event) => setDonationHistorySourceFilter(event.target.value as typeof donationHistorySourceFilter)}
                className="w-full rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm"
              >
                <option value="all">Manual + Bukti Transfer</option>
                <option value="proof">Bukti Transfer Saja</option>
                <option value="manual">Manual Saja</option>
              </select>
            </label>
            <label className="text-sm text-gray-600">
              <span className="mb-2 block">Donatur</span>
              <select
                value={donationHistoryDonorFilter}
                onChange={(event) => setDonationHistoryDonorFilter(event.target.value)}
                className="w-full rounded-xl border border-amber-100 bg-white px-4 py-3 text-sm"
              >
                <option value="all">Semua Donatur</option>
                {donorHistoryOptions.map((donor) => (
                  <option key={donor.id} value={donor.id}>
                    {donor.full_name} - {donor.email}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="rounded-2xl border-amber-200 bg-[#FFF8EC] p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Total Riwayat</p>
            <p className="mt-3 text-3xl font-bold text-[#8B0000]">{donationHistorySummary.total_count}</p>
            <p className="mt-2 text-xs text-gray-500">Baris donasi sesuai filter aktif</p>
          </Card>
          <Card className="rounded-2xl border-green-200 bg-green-50 p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Akumulasi Donasi</p>
            <p className="mt-3 text-2xl font-bold text-green-600">{formatCurrency(donationHistorySummary.total_amount)}</p>
            <p className="mt-2 text-xs text-gray-500">Gabungan semua donasi di filter ini</p>
          </Card>
          <Card className="rounded-2xl border-blue-200 bg-blue-50 p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Bukti Transfer</p>
            <p className="mt-3 text-3xl font-bold text-blue-600">{donationHistorySummary.proof_count}</p>
            <p className="mt-2 text-xs text-gray-500">Donasi yang datang dari submission bukti transfer</p>
          </Card>
          <Card className="rounded-2xl border-purple-200 bg-purple-50 p-4 shadow-sm">
            <p className="text-sm text-[#8B2500]">Input Manual</p>
            <p className="mt-3 text-3xl font-bold text-purple-600">{donationHistorySummary.manual_count}</p>
            <p className="mt-2 text-xs text-gray-500">Donasi yang diinput langsung oleh admin</p>
          </Card>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[980px]">
            <thead>
              <tr className="border-b border-amber-100 text-left">
                <th className="px-4 py-3 text-sm text-gray-600">Donatur</th>
                <th className="px-4 py-3 text-sm text-gray-600">Sumber</th>
                <th className="px-4 py-3 text-sm text-gray-600">Nominal</th>
                <th className="px-4 py-3 text-sm text-gray-600">Tanggal Donasi</th>
                <th className="px-4 py-3 text-sm text-gray-600">Dicatat</th>
                <th className="px-4 py-3 text-sm text-gray-600">Catatan</th>
                <th className="px-4 py-3 text-right text-sm text-gray-600">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {donationHistoryRows.map((donation) => (
                <tr key={donation.id} className="border-b border-gray-100 align-top hover:bg-amber-50/30">
                  <td className="px-4 py-4">
                    <p className="font-medium text-gray-900">{donation.full_name}</p>
                    <p className="text-sm text-gray-500">{donation.email}</p>
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                        donation.source === "proof"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-purple-100 text-purple-700"
                      }`}
                    >
                      {donation.source === "proof" ? "Bukti Transfer" : "Manual Admin"}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-medium text-[#8B0000]">
                    {formatCurrency(Number(donation.amount || 0))}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-600">
                    {formatDateLabel(donation.donation_date)}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-600">
                    {formatDateLabel(donation.created_at)}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-600">
                    <div className="max-w-md whitespace-pre-wrap break-words">
                      {donation.linkedSubmission?.note || donation.notes || "-"}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right">
                    {donation.source === "manual" ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleCancelManualDonation(donation.id, donation.full_name)}
                        disabled={cancellingManualDonationId === donation.id}
                        className="rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                      >
                        {cancellingManualDonationId === donation.id ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Membatalkan...
                          </>
                        ) : (
                          "Batalkan Input"
                        )}
                      </Button>
                    ) : (
                      <span className="text-xs text-gray-400">Dikelola dari bukti transfer</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && donationHistoryRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
              Belum ada riwayat donasi yang cocok dengan filter ini.
            </div>
          ) : null}
        </div>
      </Card>
        </TabsContent>

        <TabsContent value="contacts" className="mt-0">
      <Card className="rounded-2xl border-amber-100 p-5 shadow-lg sm:p-6">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl text-[#8B0000] sm:text-2xl">Kontak Donatur Aktif</h2>
            <p className="mt-1 text-sm text-gray-600">Email, telepon, dan WhatsApp donatur aktif bisa langsung diklik dari sini.</p>
          </div>
          <div className="w-full lg:max-w-xs lg:flex-shrink-0">
            <Input value={contactSearch} onChange={(event) => setContactSearch(event.target.value)} placeholder="Cari nama, email, atau nomor telepon..." className="rounded-xl" />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredContacts.map((contact) => (
            <Card key={contact.id} className="rounded-2xl border border-amber-100 p-4 shadow-sm">
              <p className="break-words font-semibold text-gray-900">{contact.full_name}</p>
              <p className="mt-1 text-sm text-gray-500">{contact.status}</p>
              <div className="mt-4 space-y-3 text-sm">
                <a href={`mailto:${contact.email}`} className="flex items-center gap-2 text-blue-700 hover:underline">
                  <Mail className="h-4 w-4 shrink-0" />
                  <span className="break-all">{contact.email}</span>
                </a>
                <a href={contact.phone ? `tel:${contact.phone}` : "#"} className="flex items-center gap-2 text-gray-700 hover:underline">
                  <Phone className="h-4 w-4 shrink-0" />
                  <span className="break-all">{contact.phone || "-"}</span>
                </a>
                {contact.whatsapp_link ? (
                  <a href={contact.whatsapp_link} target="_blank" rel="noreferrer" className="inline-flex w-full items-center justify-center rounded-xl bg-green-50 px-4 py-2 text-green-700 hover:bg-green-100 sm:w-auto">
                    WhatsApp
                  </a>
                ) : null}
              </div>
            </Card>
          ))}
        </div>

        {!loading && filteredContacts.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
            Tidak ada donatur yang cocok dengan pencarian.
          </div>
        ) : null}
      </Card>
        </TabsContent>
      </Tabs>

      {showAddDonorModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowAddDonorModal(false)}>
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h2 className="text-2xl text-[#8B0000]">Tambah Donatur</h2>
            <p className="mt-2 text-sm text-gray-500">Cari anggota lama pakai nama, email, atau nomor telepon. Kalau belum ada, admin cukup isi nama atau email untuk bikin data donatur minimal.</p>
            <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="rounded-2xl border border-amber-100 p-4">
                <h3 className="text-lg font-semibold text-[#8B0000]">Cari Anggota Yang Sudah Ada</h3>
                <p className="mt-1 text-sm text-gray-500">Kalau ketemu, tinggal tandai sebagai donatur tanpa bikin akun baru.</p>
                <Input
                  value={donorSearchQuery}
                  onChange={(event) => setDonorSearchQuery(event.target.value)}
                  placeholder="Cari nama, email, atau nomor telepon"
                  className="mt-4 rounded-xl"
                />
                <div className="mt-4 space-y-3">
                  {searchingUsers ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                      Mencari anggota...
                    </div>
                  ) : donorSearchQuery.trim() && donorSearchResults.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                      Belum ada hasil yang cocok.
                    </div>
                  ) : (
                    donorSearchResults.map((user) => (
                      <div key={user.id} className="rounded-2xl border border-gray-200 p-4">
                        <p className="font-semibold text-gray-900">{user.full_name}</p>
                        <p className="break-all text-sm text-gray-600">{user.email}</p>
                        <p className="break-all text-sm text-gray-500">{user.phone || "-"}</p>
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-medium ${user.is_donor ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-700"}`}>
                            {user.is_donor ? "Sudah donatur" : "Belum donatur"}
                          </span>
                          <Button
                            type="button"
                            disabled={Boolean(user.is_donor) || assigningDonorId === user.id}
                            className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                            onClick={() => handleAssignExistingDonor(user)}
                          >
                            {assigningDonorId === user.id ? "Menyimpan..." : "Jadikan Donatur"}
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-amber-100 p-4">
                <h3 className="text-lg font-semibold text-[#8B0000]">Buat Donatur Baru</h3>
                <p className="mt-1 text-sm text-gray-500">Isi salah satu saja juga boleh. Sistem akan lengkapi data minimal secara otomatis.</p>
                <div className="mt-4 space-y-4">
                  <Input value={newDonorName} onChange={(event) => setNewDonorName(event.target.value)} placeholder="Nama lengkap donatur" />
                  <Input value={newDonorEmail} onChange={(event) => setNewDonorEmail(event.target.value)} placeholder="Email donatur" />
                </div>
                <div className="mt-4 rounded-2xl bg-[#F6F4EC] p-4 text-sm text-gray-600">
                  Password akun dan nomor telepon tidak wajib. Kalau email atau password belum ada, sistem akan bikin data internal secukupnya supaya donatur bisa langsung masuk ke manajemen donor.
                </div>
                <Button
                  type="button"
                  className="mt-4 w-full rounded-xl bg-[#8B0000] text-white hover:bg-[#6e0000]"
                  onClick={handleCreateDonor}
                  disabled={creatingDonor}
                >
                  {creatingDonor ? "Menyimpan..." : "Buat Donatur Minimal"}
                </Button>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button type="button" variant="outline" className="w-full rounded-xl sm:flex-1" onClick={() => setShowAddDonorModal(false)}>
                Batal
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {showManualDonationModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowManualDonationModal(false)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h2 className="text-2xl text-[#8B0000]">Tambah Donasi Manual</h2>
            <p className="mt-2 text-sm text-gray-500">Input donasi langsung ke donatur tanpa perlu upload bukti.</p>
            <div className="mt-6 space-y-4">
              <select
                value={manualDonationUserId}
                onChange={(event) => setManualDonationUserId(event.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
              >
                <option value="">Pilih donatur</option>
                {contacts.map((contact) => (
                  <option key={contact.id} value={contact.id}>
                    {contact.full_name} - {contact.email}
                  </option>
                ))}
              </select>
              <Input type="number" min="0" value={manualDonationAmount} onChange={(event) => setManualDonationAmount(event.target.value)} placeholder="Jumlah donasi" />
              <Input type="datetime-local" value={manualDonationDate} onChange={(event) => setManualDonationDate(event.target.value)} />
              <Textarea value={manualDonationNote} onChange={(event) => setManualDonationNote(event.target.value)} placeholder="Catatan donasi manual (opsional)" />
            </div>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button type="button" variant="outline" className="w-full rounded-xl sm:flex-1" onClick={() => setShowManualDonationModal(false)}>
                Batal
              </Button>
              <Button type="button" className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:flex-1" onClick={handleCreateManualDonation} disabled={creatingManualDonation}>
                {creatingManualDonation ? "Menyimpan..." : "Simpan Donasi"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
