import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ChevronLeft, ChevronRight, Heart, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { donorAPI, donationAPI } from '../../../services/api';
import { broadcastDonationsUpdated, subscribeDonationsUpdates } from '../../lib/content-sync';
import { formatAppDateTime, getAppTimestamp, parseAppDateTime } from '../../lib/app-date-time';
import { prepareDonationProofImage, type PreparedUploadFile } from '../../lib/upload-media';

interface DonationStats {
  total_amount: number;
  total_donations: number;
  average_donation: number;
  largest_donation: number;
}

interface DonationHistoryItem {
  id: number;
  donation_date: string;
  amount: number;
  notes?: string;
}

interface DonorOverview {
  user: {
    id: number;
    full_name: string;
    email: string;
    is_donor: boolean;
  };
  pending_request?: {
    id: number;
    request_type: 'become_donor' | 'stop_donor';
    status: string;
    requester_note?: string | null;
    created_at?: string | null;
  } | null;
  latest_request?: {
    id: number;
    request_type: 'become_donor' | 'stop_donor';
    status: 'pending' | 'approved' | 'rejected';
    requester_note?: string | null;
    admin_note?: string | null;
    created_at?: string | null;
    resolved_at?: string | null;
  } | null;
  reminder_settings?: {
    reminder_enabled: boolean;
    reminder_type: 'monthly' | 'yearly';
    day_of_month?: number | null;
    month_of_year?: number | null;
    reminder_time?: string | null;
  } | null;
  recent_submissions?: DonorSubmission[];
  submission_history_count?: number;
}

interface DonorSubmission {
  id: number;
  user_id?: number;
  submission_thread_id?: number | null;
  appeal_parent_submission_id?: number | null;
  amount: number;
  payment_date: string;
  proof_image: string;
  note?: string | null;
  status: 'waiting_verification' | 'approved' | 'rejected' | 'need_confirmation';
  admin_note?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
  linked_donation_id?: number | null;
  submission_number?: number;
  submission_count?: number;
  donation_number?: number;
  appeal_number?: number | null;
  is_appeal?: boolean;
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount || 0);

const formatDate = (value?: string | null) => {
  return formatAppDateTime(value);
};

const submissionStatusLabel: Record<DonorSubmission['status'], string> = {
  waiting_verification: 'Menunggu Review',
  approved: 'Approved',
  rejected: 'Rejected',
  need_confirmation: 'Butuh Konfirmasi',
};

const getTodayDateTimeLocal = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const toDateTimeLocalValue = (value?: string | null) => {
  if (!value) return getTodayDateTimeLocal();
  const date = parseAppDateTime(value);
  if (!date || Number.isNaN(date.getTime())) return getTodayDateTimeLocal();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const getAppealNumber = (submission?: Pick<DonorSubmission, 'appeal_number'> | null) =>
  Number(submission?.appeal_number || 0);

const buildDonationThreadLabel = (fullName?: string | null, donationNumber?: number | null) => {
  const base = String(fullName || 'donor')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  return `${base || 'donor'}-${donationNumber || 1}`;
};

export default function DonationsPage() {
  const [activeTab, setActiveTab] = useState<'status' | 'proof' | 'reminder' | 'history'>('status');
  const [loading, setLoading] = useState(true);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [savingReminder, setSavingReminder] = useState(false);
  const [overview, setOverview] = useState<DonorOverview | null>(null);
  const [donationHistory, setDonationHistory] = useState<DonationHistoryItem[]>([]);
  const [donationStats, setDonationStats] = useState<DonationStats | null>(null);

  const [requestNote, setRequestNote] = useState('');
  const [proofAmount, setProofAmount] = useState('');
  const [proofDate, setProofDate] = useState(getTodayDateTimeLocal);
  const [proofNote, setProofNote] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofUploadInfo, setProofUploadInfo] = useState<PreparedUploadFile | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState('');
  const [processingProofFile, setProcessingProofFile] = useState(false);
  const [appealSubmissionId, setAppealSubmissionId] = useState<number | null>(null);

  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderType, setReminderType] = useState<'monthly' | 'yearly'>('monthly');
  const [reminderDay, setReminderDay] = useState('1');
  const [reminderMonth, setReminderMonth] = useState('1');
  const [reminderTime, setReminderTime] = useState('09:00');
  const [submissionProofUrls, setSubmissionProofUrls] = useState<Record<number, string>>({});
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<number | null>(null);
  const submissionTimelineRef = useRef<HTMLDivElement | null>(null);
  const submissionThreadListRef = useRef<HTMLDivElement | null>(null);
  const proofFormRef = useRef<HTMLDivElement | null>(null);

  const loadData = async (options: { silent?: boolean } = {}) => {
    try {
      if (!options.silent) {
        setLoading(true);
      }
      const [overviewData, historyData, statsData] = await Promise.all([
        donorAPI.getMyOverview(),
        donationAPI.getMyDonations(),
        donationAPI.getMyDonationStats(),
      ]);

      setOverview(overviewData);
      setDonationHistory(Array.isArray(historyData) ? historyData : []);
      setDonationStats(statsData);

      if (overviewData?.reminder_settings) {
        setReminderEnabled(Boolean(overviewData.reminder_settings.reminder_enabled));
        setReminderType(overviewData.reminder_settings.reminder_type || 'monthly');
        setReminderDay(String(overviewData.reminder_settings.day_of_month || 1));
        setReminderMonth(String(overviewData.reminder_settings.month_of_year || 1));
        setReminderTime(overviewData.reminder_settings.reminder_time ? String(overviewData.reminder_settings.reminder_time).slice(0, 5) : '09:00');
      }
    } catch (error) {
      if (!options.silent) {
        toast.error(error instanceof Error ? error.message : 'Gagal memuat pusat donatur');
      }
    } finally {
      if (!options.silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeDonationsUpdates(() => {
      void loadData({ silent: true });
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  const isEditingProofForm = useMemo(
    () =>
      submittingProof ||
      Boolean(proofFile) ||
      proofAmount.trim().length > 0 ||
      proofNote.trim().length > 0,
    [proofAmount, proofFile, proofNote, submittingProof]
  );

  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (
        document.visibilityState === 'visible' &&
        activeTab !== 'reminder' &&
        !(activeTab === 'proof' && isEditingProofForm)
      ) {
        void loadData({ silent: true });
      }
    };

    const intervalId = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        activeTab !== 'reminder' &&
        !(activeTab === 'proof' && isEditingProofForm)
      ) {
        void loadData({ silent: true });
      }
    }, 2000);

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [activeTab, isEditingProofForm]);

  useEffect(() => {
    const submissions = overview?.recent_submissions || [];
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
            const url = await donorAPI.getMySubmissionProofObjectUrl(submission.id);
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
  }, [overview?.recent_submissions]);

  const submissionThreads = useMemo(() => {
    const groups = new Map<
      number,
      {
        threadId: number;
        donationNumber: number;
        items: DonorSubmission[];
      }
    >();

    (overview?.recent_submissions || []).forEach((submission) => {
      const threadId = Number(submission.submission_thread_id || submission.id);
      if (!groups.has(threadId)) {
        groups.set(threadId, {
          threadId,
          donationNumber: submission.donation_number || 1,
          items: [],
        });
      }

      const group = groups.get(threadId)!;
      group.items.push(submission);
      group.donationNumber = Math.max(group.donationNumber, submission.donation_number || 1);
    });

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        items: [...group.items].sort((left, right) => {
          const rightTime = getAppTimestamp(right.created_at || right.payment_date);
          const safeLeftTime = getAppTimestamp(left.created_at || left.payment_date);
          if (safeLeftTime !== rightTime) return rightTime - safeLeftTime;
          return Number(right.id) - Number(left.id);
        }),
      }))
      .sort((left, right) => {
        const leftTime = getAppTimestamp(left.items[0]?.created_at || left.items[0]?.payment_date || "");
        const rightTime = getAppTimestamp(right.items[0]?.created_at || right.items[0]?.payment_date || "");
        if (leftTime !== rightTime) return rightTime - leftTime;
        return (right.donationNumber || 0) - (left.donationNumber || 0);
      });
  }, [overview?.recent_submissions]);

  const focusedSubmission =
    submissionThreads.flatMap((thread) => thread.items).find((item) => item.id === selectedSubmissionId) ||
    submissionThreads[0]?.items[0] ||
    null;

  const focusedThread =
    submissionThreads.find(
      (thread) => thread.threadId === Number(focusedSubmission?.submission_thread_id || focusedSubmission?.id || 0)
    ) || null;

  const focusedSubmissionIndex = focusedThread && focusedSubmission
    ? focusedThread.items.findIndex((item) => item.id === focusedSubmission.id)
    : -1;

  const appealTargetSubmission =
    submissionThreads.flatMap((thread) => thread.items).find((item) => item.id === appealSubmissionId) || null;

  useEffect(() => {
    if (!focusedSubmission && selectedSubmissionId !== null) {
      setSelectedSubmissionId(null);
      return;
    }

    if (!selectedSubmissionId && submissionThreads.length > 0) {
      setSelectedSubmissionId(submissionThreads[0].items[0].id);
    }
  }, [focusedSubmission, selectedSubmissionId, submissionThreads]);

  const scrollSubmissionTimeline = (direction: 'left' | 'right') => {
    submissionTimelineRef.current?.scrollBy({
      left: direction === 'left' ? -260 : 260,
      behavior: 'smooth',
    });
  };

  const scrollSubmissionThreads = (direction: 'left' | 'right') => {
    submissionThreadListRef.current?.scrollBy({
      left: direction === 'left' ? -260 : 260,
      behavior: 'smooth',
    });
  };

  const handleFocusAdjacentSubmission = (direction: 'left' | 'right') => {
    if (!focusedThread || focusedSubmissionIndex < 0) return;
    const nextIndex = direction === 'left' ? focusedSubmissionIndex - 1 : focusedSubmissionIndex + 1;
    const nextSubmission = focusedThread.items[nextIndex];
    if (!nextSubmission) return;
    setSelectedSubmissionId(nextSubmission.id);
  };

  const handleStartAppeal = (submission: DonorSubmission) => {
    setAppealSubmissionId(submission.id);
    setActiveTab('proof');
    setProofAmount(String(submission.amount || ''));
    setProofDate(toDateTimeLocalValue(submission.payment_date));
    setProofNote(submission.note || '');
    setProofFile(null);
    window.requestAnimationFrame(() => {
      proofFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCancelAppeal = () => {
    setAppealSubmissionId(null);
    setProofAmount('');
    setProofDate(getTodayDateTimeLocal());
    setProofNote('');
    setProofFile(null);
    setProofUploadInfo(null);
    if (proofPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setProofPreviewUrl('');
  };

  const handleSelectProofFile = async (file: File | null) => {
    if (proofPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreviewUrl);
    }

    if (!file) {
      setProofFile(null);
      setProofUploadInfo(null);
      setProofPreviewUrl('');
      return;
    }

    try {
      setProcessingProofFile(true);
      const preparedFile = await prepareDonationProofImage(file);
      setProofFile(preparedFile.file);
      setProofUploadInfo(preparedFile);
      setProofPreviewUrl(URL.createObjectURL(preparedFile.file));
      toast.success(preparedFile.note);
    } catch (error) {
      setProofFile(null);
      setProofUploadInfo(null);
      setProofPreviewUrl('');
      toast.error(error instanceof Error ? error.message : 'Gagal memproses gambar bukti donasi');
    } finally {
      setProcessingProofFile(false);
    }
  };

  const handleRequest = async (requestType: 'become_donor' | 'stop_donor') => {
    try {
      setSubmittingRequest(true);
      await donorAPI.createStatusRequest({
        request_type: requestType,
        requester_note: requestNote || null,
      });
      toast.success('Permohonan donatur berhasil dikirim');
      setRequestNote('');
      broadcastDonationsUpdated();
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal membuat permohonan donatur');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleSubmitProof = async () => {
    if (!overview?.user.is_donor) {
      toast.error('Hanya donatur aktif yang bisa kirim bukti donasi');
      return;
    }
    if (!proofAmount || Number(proofAmount) <= 0) {
      toast.error('Jumlah donasi wajib valid');
      return;
    }
    if (!proofDate) {
      toast.error('Tanggal pembayaran wajib diisi');
      return;
    }
    if (!proofFile) {
      toast.error('Upload bukti donasi dulu');
      return;
    }
    if (processingProofFile) {
      toast.error('Tunggu proses kompresi gambar selesai dulu');
      return;
    }

    try {
      setSubmittingProof(true);
      const formData = new FormData();
      formData.append('amount', proofAmount);
      formData.append('payment_date', proofDate);
      formData.append('note', proofNote);
      formData.append('proof_image', proofFile);
      if (appealTargetSubmission) {
        formData.append('appeal_parent_submission_id', String(appealTargetSubmission.id));
      }

      await donorAPI.submitDonationProof(formData);
      toast.success('Bukti donasi berhasil dikirim');
      setAppealSubmissionId(null);
      setSelectedSubmissionId(null);
      setProofAmount('');
      setProofDate(getTodayDateTimeLocal());
      setProofNote('');
      setProofFile(null);
      setProofUploadInfo(null);
      if (proofPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
      setProofPreviewUrl('');
      broadcastDonationsUpdated();
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal submit bukti donasi');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleSaveReminder = async () => {
    try {
      setSavingReminder(true);
      await donorAPI.updateMyReminderSettings({
        reminder_enabled: reminderEnabled,
        reminder_type: reminderType,
        day_of_month: Number(reminderDay),
        month_of_year: reminderType === 'yearly' ? Number(reminderMonth) : null,
        reminder_time: reminderTime || null,
      });
      toast.success('Reminder donatur berhasil disimpan');
      broadcastDonationsUpdated();
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan reminder');
    } finally {
      setSavingReminder(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 overflow-x-hidden">
        <Card className="p-8 text-center text-gray-500">
          <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin" />
          Memuat pusat donatur...
        </Card>
      </div>
    );
  }

  const pendingRequest = overview?.pending_request || null;
  const latestRequest = overview?.latest_request || null;

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-red-200 bg-red-50 p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-red-900">Total Donasi Approved</h3>
            <Heart className="h-5 w-5 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-600 sm:text-3xl">{formatCurrency(donationStats?.total_amount || 0)}</p>
          <p className="mt-2 text-xs text-red-700">Masuk dari histori donasi yang sudah approved</p>
        </Card>

        <Card className="border-purple-200 bg-purple-50 p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-purple-900">Status Donatur</h3>
            <Heart className="h-5 w-5 text-purple-500" />
          </div>
          <p className="text-2xl font-bold text-purple-600 sm:text-3xl">{overview?.user.is_donor ? 'Aktif' : 'Belum Aktif'}</p>
          <p className="mt-2 text-xs text-purple-700">{pendingRequest ? `Permohonan ${pendingRequest.request_type} masih pending` : 'Tidak ada permohonan pending'}</p>
        </Card>

        <Card className="border-blue-200 bg-blue-50 p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-blue-900">Submission Bukti</h3>
            <Upload className="h-5 w-5 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-blue-600 sm:text-3xl">{overview?.recent_submissions?.length || 0}</p>
          <p className="mt-2 text-xs text-blue-700">Total bukti transfer dan banding</p>
        </Card>

        <Card className="border-green-200 bg-green-50 p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-medium text-green-900">Reminder</h3>
            <Bell className="h-5 w-5 text-green-500" />
          </div>
          <p className="text-2xl font-bold text-green-600 sm:text-3xl">{reminderEnabled ? 'Aktif' : 'Off'}</p>
          <p className="mt-2 text-xs text-green-700">Saat ini hanya disimpan, belum dikirim otomatis</p>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as 'status' | 'proof' | 'reminder' | 'history')} className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-2 rounded-2xl bg-transparent p-0 sm:grid-cols-4">
          <TabsTrigger value="status" className="min-h-[48px] rounded-xl border border-amber-100 bg-white px-3 py-3 text-xs sm:text-sm">
            Status Donatur
          </TabsTrigger>
          <TabsTrigger value="proof" className="min-h-[48px] rounded-xl border border-amber-100 bg-white px-3 py-3 text-xs sm:text-sm">
            Submit Proof
          </TabsTrigger>
          <TabsTrigger value="reminder" className="min-h-[48px] rounded-xl border border-amber-100 bg-white px-3 py-3 text-xs sm:text-sm">
            Reminder
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-[48px] rounded-xl border border-amber-100 bg-white px-3 py-3 text-xs sm:text-sm">
            History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="status" className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 text-lg font-semibold text-[#8B0000]">Status Permohonan Donatur</h3>
            {pendingRequest ? (
              <div className="rounded-2xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
                Permohonan <span className="font-semibold">{pendingRequest.request_type === 'become_donor' ? 'jadi donatur' : 'berhenti jadi donatur'}</span> masih pending sejak {formatDate(pendingRequest.created_at)}.
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                Tidak ada permohonan donatur yang pending.
              </div>
            )}

            {latestRequest && !pendingRequest ? (
              <div
                className={`rounded-2xl border p-4 text-sm ${
                  latestRequest.status === 'approved'
                    ? 'border-green-200 bg-green-50 text-green-800'
                    : latestRequest.status === 'rejected'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-gray-200 bg-gray-50 text-gray-700'
                }`}
              >
                <p className="font-semibold">
                  Permohonan terakhir: {latestRequest.request_type === 'become_donor' ? 'jadi donatur' : 'berhenti jadi donatur'} - {latestRequest.status}
                </p>
                <p className="mt-1">
                  Dikirim pada {formatDate(latestRequest.created_at)}
                  {latestRequest.resolved_at ? `, diproses pada ${formatDate(latestRequest.resolved_at)}` : ''}
                </p>
                {latestRequest.requester_note ? (
                  <p className="mt-2 break-words">
                    Catatan kamu: {latestRequest.requester_note}
                  </p>
                ) : null}
                {latestRequest.admin_note ? (
                  <p className="mt-2 break-words">
                    Catatan admin: {latestRequest.admin_note}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-4 space-y-4">
              <div>
                <p className="mb-2 text-sm font-medium text-gray-800">Catatan untuk admin</p>
                <p className="mb-2 text-xs text-gray-500">
                  Isi alasan atau keterangan tambahan di bawah, lalu klik tombol request.
                </p>
              </div>
              <Textarea
                value={requestNote}
                onChange={(event) => setRequestNote(event.target.value)}
                className="min-h-[120px]"
                  placeholder="Contoh: Saya ingin ikut berkontribusi rutin sebagai donatur..."
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  disabled={submittingRequest || Boolean(pendingRequest) || overview?.user.is_donor}
                  onClick={() => handleRequest('become_donor')}
                  className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                >
                  Request Jadi Donatur
                </Button>
                <Button
                  disabled={submittingRequest || Boolean(pendingRequest) || !overview?.user.is_donor}
                  onClick={() => handleRequest('stop_donor')}
                  className="w-full rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                >
                  Request Berhenti Donatur
                </Button>
              </div>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="proof" className="space-y-4">
          <div ref={proofFormRef}>
            <Card className="p-5 sm:p-6">
              <h3 className="mb-4 text-lg font-semibold text-[#8B0000]">
                {appealTargetSubmission ? 'Edit dan Kirim Ulang Bukti' : 'Submit Bukti Donasi'}
              </h3>
              {!overview?.user.is_donor ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                  Fitur ini hanya aktif untuk donatur yang sudah di-approve admin.
                </div>
              ) : (
                <div className="space-y-4">
                {appealTargetSubmission ? (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                    <p className="font-semibold">
                      Mode banding aktif untuk {buildDonationThreadLabel(overview?.user.full_name, appealTargetSubmission.donation_number)}.
                    </p>
                    <p className="mt-1">
                      Ini bukan donasi baru. Kamu sedang menambahkan revisi ke bukti sebelumnya. Jumlah donasi, tanggal bayar, dan catatan bisa kamu edit sebelum kirim ulang.
                    </p>
                    {appealTargetSubmission.admin_note ? (
                      <p className="mt-2 break-words">
                        Catatan admin sebelumnya: {appealTargetSubmission.admin_note}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <Button
                        type="button"
                        onClick={handleCancelAppeal}
                        variant="outline"
                        className="rounded-xl border-red-200 bg-white text-red-700 hover:bg-red-100"
                      >
                        Batal Banding
                      </Button>
                    </div>
                  </div>
                ) : null}
                <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800">
                  Kalau bukti sebelumnya ditolak atau diminta konfirmasi, kamu bisa kirim ulang sebagai banding. Sistem akan menambahkannya ke riwayat bukti yang sama, bukan membuat donasi baru.
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm text-gray-700">Jumlah Donasi</label>
                    <Input type="number" min="0" value={proofAmount} onChange={(event) => setProofAmount(event.target.value)} placeholder="100000" />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm text-gray-700">Tanggal Pembayaran</label>
                    <Input type="datetime-local" value={proofDate} onChange={(event) => setProofDate(event.target.value)} />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm text-gray-700">Upload Bukti</label>
                  <Input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={(event) => {
                      void handleSelectProofFile(event.target.files?.[0] || null);
                      event.currentTarget.value = '';
                    }}
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    Image is automatically compressed for faster upload. Bukti donasi hanya menerima JPG, PNG, atau WEBP.
                  </p>
                  {processingProofFile ? (
                    <div className="mt-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                      Sedang memproses dan mengompresi gambar...
                    </div>
                  ) : null}
                  {proofUploadInfo ? (
                    <div className="mt-3 space-y-3 rounded-2xl border border-amber-100 bg-amber-50/50 p-4 text-sm text-amber-900">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <p>Ukuran asli: <span className="font-semibold">{proofUploadInfo.originalSizeLabel}</span></p>
                        <p>Ukuran upload: <span className="font-semibold">{proofUploadInfo.finalSizeLabel}</span></p>
                      </div>
                      <p className="text-xs text-amber-800">{proofUploadInfo.note}</p>
                      {proofPreviewUrl ? (
                        <div className="overflow-hidden rounded-2xl border border-amber-100 bg-white">
                          <img src={proofPreviewUrl} alt="Preview bukti donasi" className="max-h-[360px] w-full object-contain" />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="mb-2 block text-sm text-gray-700">Catatan</label>
                  <Textarea
                    value={proofNote}
                    onChange={(event) => setProofNote(event.target.value)}
                    placeholder={
                      appealTargetSubmission
                        ? 'Jelaskan kenapa bukti ini dikirim ulang atau apa yang sudah diperbaiki'
                        : 'Catatan tambahan (opsional)'
                    }
                  />
                </div>

                <Button disabled={submittingProof || processingProofFile} onClick={handleSubmitProof} className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto">
                  {submittingProof ? 'Mengirim...' : appealTargetSubmission ? 'Kirim Ulang Bukti / Banding' : 'Kirim Bukti Donasi'}
                </Button>
                </div>
              )}
            </Card>
          </div>

          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="font-semibold text-[#8B2500]">Riwayat Bukti dan Banding</h4>
                <p className="mt-1 text-sm text-gray-500">
                  Semua revisi bukti transfer disatukan di satu kotak. Pakai panah untuk lihat bukti awal atau banding berikutnya.
                </p>
              </div>
              {focusedThread && focusedThread.items.length > 1 ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 rounded-full"
                    onClick={() => handleFocusAdjacentSubmission('left')}
                    disabled={focusedSubmissionIndex <= 0}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 rounded-full"
                    onClick={() => handleFocusAdjacentSubmission('right')}
                    disabled={focusedSubmissionIndex === -1 || focusedSubmissionIndex >= focusedThread.items.length - 1}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
              Walaupun bukti sebelumnya ditolak, kamu tetap bisa kirim bukti transfer baru. Semua revisi akan masuk ke riwayat yang sama, dan rekap donasi baru bertambah setelah statusnya <span className="font-semibold">approved</span>.
            </div>
            <div className="space-y-4">
              {focusedSubmission ? (
                <div className="rounded-2xl border border-gray-200 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-lg font-semibold text-[#8B0000]">
                        {buildDonationThreadLabel(overview?.user.full_name, focusedSubmission.donation_number)}
                      </p>
                      {getAppealNumber(focusedSubmission) > 0 ? (
                        <p className="mt-1 text-sm text-amber-700">Banding {getAppealNumber(focusedSubmission)}</p>
                      ) : null}
                      <p className="font-medium text-gray-900">{formatCurrency(Number(focusedSubmission.amount || 0))}</p>
                      <p className="text-sm text-gray-500">{formatDate(focusedSubmission.payment_date)}</p>
                    </div>
                    <span className="inline-flex w-fit rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">{submissionStatusLabel[focusedSubmission.status]}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
                      Total revisi: {focusedThread?.items.length || focusedSubmission.submission_count || 1}
                    </span>
                    {focusedSubmission.status === 'approved' && focusedSubmission.linked_donation_id ? (
                      <span className="inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                        Sudah masuk histori donasi
                      </span>
                    ) : null}
                  </div>
                  {submissionProofUrls[focusedSubmission.id] ? (
                    <a href={submissionProofUrls[focusedSubmission.id]} target="_blank" rel="noreferrer" className="mt-4 block overflow-hidden rounded-2xl border border-amber-100">
                      <img src={submissionProofUrls[focusedSubmission.id]} alt="Donation proof" className="h-36 w-full object-cover sm:h-44" />
                    </a>
                  ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-amber-100 p-4 text-sm text-gray-500">
                      Bukti donasi tidak tersedia atau tidak bisa dimuat.
                    </div>
                  )}
                  {focusedSubmission.admin_note ? <p className="mt-3 break-words text-sm text-gray-600">Catatan admin: {focusedSubmission.admin_note}</p> : null}

                  {focusedSubmission.status === 'rejected' || focusedSubmission.status === 'need_confirmation' ? (
                    <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4">
                      <p className="text-sm font-medium text-red-800">
                        Submission ini bisa diajukan ulang sebagai banding.
                      </p>
                      <p className="mt-1 text-sm text-red-700">
                        Gunakan bukti transfer yang lebih jelas atau edit nominal dan pesan supaya admin lebih mudah review ulang.
                      </p>
                      <Button
                        type="button"
                        onClick={() => handleStartAppeal(focusedSubmission)}
                        className="mt-3 rounded-xl bg-[#8B0000] text-white hover:bg-[#6e0000]"
                      >
                        Ajukan Banding / Kirim Ulang Bukti
                      </Button>
                    </div>
                  ) : null}

                  {focusedThread && focusedThread.items.length > 1 ? (
                    <div className="mt-5 border-t border-amber-100 pt-4">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-[#8B0000]">Versi Bukti Dalam Donasi Ini</p>
                        <div className="flex items-center gap-2">
                          <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => scrollSubmissionTimeline('left')}>
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => scrollSubmissionTimeline('right')}>
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <div ref={submissionTimelineRef} className="flex gap-3 overflow-x-auto pb-2">
                        {focusedThread.items.map((submission) => (
                          <button
                            key={submission.id}
                            type="button"
                            onClick={() => setSelectedSubmissionId(submission.id)}
                            className={`min-w-[180px] rounded-2xl border px-4 py-3 text-left transition ${
                              submission.id === focusedSubmission.id
                                ? 'border-[#F4A024] bg-amber-50'
                                : 'border-gray-200 bg-white hover:border-amber-200 hover:bg-amber-50/40'
                            }`}
                          >
                            <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                              {buildDonationThreadLabel(overview?.user.full_name, submission.donation_number)}
                            </p>
                            {getAppealNumber(submission) > 0 ? (
                              <p className="mt-1 text-xs text-amber-700">Banding {getAppealNumber(submission)}</p>
                            ) : null}
                            <p className="mt-2 text-sm font-medium text-gray-900">
                              {formatCurrency(Number(submission.amount || 0))}
                            </p>
                            <p className="mt-1 text-xs text-gray-500">{formatDate(submission.payment_date)}</p>
                            <p className="mt-1 text-xs text-gray-500">{submissionStatusLabel[submission.status]}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {submissionThreads.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                  Belum ada submission bukti donasi.
                </div>
              ) : null}
            </div>
            {submissionThreads.length > 0 ? (
              <div className="mt-5 border-t border-amber-100 pt-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-[#8B0000]">Daftar Donasi Yang Pernah Dikirim</p>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => scrollSubmissionThreads('left')}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => scrollSubmissionThreads('right')}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div ref={submissionThreadListRef} className="flex gap-3 overflow-x-auto pb-2">
                  {submissionThreads.map((thread) => {
                    const latestThreadSubmission = thread.items[0];
                    const isSelectedThread = focusedThread?.threadId === thread.threadId;
                    return (
                      <button
                        key={thread.threadId}
                        type="button"
                        onClick={() => setSelectedSubmissionId(latestThreadSubmission.id)}
                        className={`min-w-[220px] rounded-2xl border px-4 py-3 text-left transition ${
                          isSelectedThread
                            ? 'border-[#F4A024] bg-amber-50'
                            : 'border-gray-200 bg-white hover:border-amber-200 hover:bg-amber-50/40'
                        }`}
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                          {buildDonationThreadLabel(overview?.user.full_name, thread.donationNumber)}
                        </p>
                        {getAppealNumber(latestThreadSubmission) > 0 ? (
                          <p className="mt-1 text-xs text-amber-700">Banding {getAppealNumber(latestThreadSubmission)}</p>
                        ) : null}
                        <p className="mt-2 text-sm font-medium text-gray-900">
                          {formatCurrency(Number(latestThreadSubmission.amount || 0))}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">{formatDate(latestThreadSubmission.payment_date)}</p>
                        <p className="mt-1 text-xs text-gray-500">{submissionStatusLabel[latestThreadSubmission.status]}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </Card>
        </TabsContent>

        <TabsContent value="reminder" className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 text-lg font-semibold text-[#8B0000]">Reminder Donatur</h3>
            {!overview?.user.is_donor ? (
              <div className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-500">
                Reminder hanya bisa diatur oleh donatur aktif.
              </div>
            ) : (
              <div className="space-y-4">
                <label className="flex items-center gap-3 rounded-xl border border-green-100 bg-green-50 px-4 py-3">
                  <input type="checkbox" checked={reminderEnabled} onChange={(event) => setReminderEnabled(event.target.checked)} />
                  <span className="text-sm text-green-900">Aktifkan reminder donatur</span>
                </label>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm text-gray-700">Tipe Reminder</label>
                    <select value={reminderType} onChange={(event) => setReminderType(event.target.value as 'monthly' | 'yearly')} className="w-full rounded-xl border border-gray-200 px-4 py-3">
                      <option value="monthly">Bulanan</option>
                      <option value="yearly">Tahunan</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-2 block text-sm text-gray-700">Jam Reminder</label>
                    <Input type="time" value={reminderTime} onChange={(event) => setReminderTime(event.target.value)} />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm text-gray-700">Tanggal</label>
                    <Input type="number" min="1" max="31" value={reminderDay} onChange={(event) => setReminderDay(event.target.value)} />
                  </div>
                  {reminderType === 'yearly' ? (
                    <div>
                      <label className="mb-2 block text-sm text-gray-700">Bulan</label>
                      <Input type="number" min="1" max="12" value={reminderMonth} onChange={(event) => setReminderMonth(event.target.value)} />
                    </div>
                  ) : null}
                </div>

                <Button disabled={savingReminder} onClick={handleSaveReminder} className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f] sm:w-auto">
                  {savingReminder ? 'Menyimpan...' : 'Simpan Reminder'}
                </Button>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 text-lg font-semibold text-[#8B0000]">Riwayat Donasi Approved</h3>
            {donationHistory.length > 0 ? (
              <div className="space-y-3">
                {donationHistory.map((donation) => (
                  <div key={donation.id} className="flex flex-col gap-2 rounded-2xl border border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{formatCurrency(donation.amount)}</p>
                      <p className="text-sm text-gray-500">{new Date(donation.donation_date).toLocaleDateString('id-ID')}</p>
                    </div>
                    <p className="break-words text-sm text-gray-600 sm:max-w-sm">{donation.notes || '-'}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                Belum ada histori donasi approved.
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
