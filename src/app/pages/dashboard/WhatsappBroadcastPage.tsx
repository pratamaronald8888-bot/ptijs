import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Eye,
  ListChecks,
  Loader2,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { adminAPI } from "../../../services/api";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { formatAppDateTime } from "../../lib/app-date-time";

type WhatsappStatus = {
  enabled?: boolean;
  queue_enabled?: boolean;
  status?: string;
  ready?: boolean;
  qr_data_url?: string | null;
  last_error?: string | null;
};

type WhatsappBroadcast = {
  id: number;
  title: string;
  audience: string;
  status: string;
  total_count: number;
  queued_count?: number;
  sent_count: number;
  failed_count: number;
  skipped_count: number;
  created_at?: string;
};

type WhatsappMessage = {
  id: number;
  broadcast_id?: number | null;
  target_name?: string | null;
  target_phone: string;
  normalized_phone?: string | null;
  message: string;
  status: string;
  attempt_count: number;
  last_error?: string | null;
  sent_at?: string | null;
  created_at?: string;
};

type WhatsappRecipient = {
  id: number;
  full_name: string;
  email?: string | null;
  phone: string;
  role?: string | null;
};

const audienceLabels: Record<string, string> = {
  admins: "Admin",
  members: "Member aktif",
  donors: "Donatur aktif",
  all_active: "Semua akun aktif",
  selected_users: "Orang tertentu",
  custom: "Nomor custom",
};

const getStatusBadgeClass = (value?: string | null) => {
  const status = String(value || "").toLowerCase();
  if (["ready", "sent", "completed", "authenticated"].includes(status)) {
    return "border-green-200 bg-green-50 text-green-700";
  }
  if (["queued", "sending", "processing", "qr", "initializing"].includes(status)) {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  if (["failed", "error", "auth_failure", "disconnected"].includes(status)) {
    return "border-red-200 bg-red-50 text-red-700";
  }
  return "border-gray-200 bg-gray-50 text-gray-700";
};

const StatusBadge = ({ value }: { value?: string | null }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(value)}`}>
    {value || "-"}
  </span>
);

const SummaryCard = ({
  icon: Icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: typeof MessageCircle;
  label: string;
  value: string | number;
  tone?: "neutral" | "green" | "red" | "amber";
}) => {
  const toneClass = {
    neutral: "bg-white text-[#8B0000] ring-[#F0E1B8]",
    green: "bg-green-50 text-green-700 ring-green-100",
    red: "bg-red-50 text-red-700 ring-red-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
  }[tone];

  return (
    <div className={`rounded-2xl p-4 shadow-sm ring-1 ${toneClass}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-gray-600">{label}</p>
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-3 text-2xl font-bold">{value}</p>
    </div>
  );
};

export default function WhatsappBroadcastPage() {
  const [status, setStatus] = useState<WhatsappStatus>({});
  const [broadcasts, setBroadcasts] = useState<WhatsappBroadcast[]>([]);
  const [messages, setMessages] = useState<WhatsappMessage[]>([]);
  const [recipients, setRecipients] = useState<WhatsappRecipient[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<WhatsappMessage | null>(null);
  const [form, setForm] = useState({
    title: "",
    audience: "admins",
    customPhone: "",
    selectedUserIds: [] as number[],
    message: "",
  });

  const loadWhatsapp = async () => {
    try {
      setLoading(true);
      const [statusData, broadcastData, messageData, recipientData] = await Promise.all([
        adminAPI.getWhatsappStatus(),
        adminAPI.getWhatsappBroadcasts(),
        adminAPI.getWhatsappMessages(),
        adminAPI.getWhatsappRecipients({ limit: 200 }),
      ]);

      setStatus(statusData || {});
      setBroadcasts(Array.isArray(broadcastData?.broadcasts) ? broadcastData.broadcasts : []);
      setMessages(Array.isArray(messageData?.messages) ? messageData.messages : []);
      setRecipients(Array.isArray(recipientData?.recipients) ? recipientData.recipients : []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memuat WhatsApp");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWhatsapp();
  }, []);

  const stats = useMemo(() => ({
    queued: messages.filter((message) => message.status === "queued").length,
    sent: messages.filter((message) => message.status === "sent").length,
    failed: messages.filter((message) => message.status === "failed").length,
    skipped: messages.filter((message) => message.status === "skipped").length,
  }), [messages]);

  const filteredRecipients = recipients.filter((recipient) => {
    const keyword = recipientSearch.trim().toLowerCase();
    if (!keyword) return true;
    return [recipient.full_name, recipient.email, recipient.phone, recipient.role]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(keyword));
  });

  const toggleRecipient = (userId: number) => {
    setForm((current) => {
      const selected = current.selectedUserIds.includes(userId);
      return {
        ...current,
        selectedUserIds: selected
          ? current.selectedUserIds.filter((id) => id !== userId)
          : [...current.selectedUserIds, userId],
      };
    });
  };

  const handleCreateBroadcast = async () => {
    if (!form.message.trim()) {
      toast.error("Isi pesan WhatsApp dulu.");
      return;
    }

    if (form.audience === "selected_users" && form.selectedUserIds.length === 0) {
      toast.error("Pilih minimal satu penerima WhatsApp.");
      return;
    }

    try {
      setSending(true);
      await adminAPI.createWhatsappBroadcast({
        title: form.title || "Broadcast WhatsApp",
        audience: form.audience,
        custom_phone: form.customPhone,
        selected_user_ids: form.selectedUserIds,
        message: form.message,
      });
      setForm((current) => ({ ...current, title: "", message: "" }));
      await loadWhatsapp();
      toast.success("Broadcast WhatsApp masuk antrean.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membuat broadcast WhatsApp.");
    } finally {
      setSending(false);
    }
  };

  const handleProcessQueue = async () => {
    try {
      setSending(true);
      const result = await adminAPI.processWhatsappQueue();
      await loadWhatsapp();
      toast.success(`Queue diproses: ${result?.processed || 0} pesan.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memproses queue WhatsApp.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#F4A024]">Operasional</p>
          <h1 className="mt-1 text-3xl font-bold text-[#8B0000]">WhatsApp Broadcast</h1>
          <p className="mt-2 text-gray-600">
            Kirim pengumuman, reminder donatur, dan pantau status pengiriman dari satu tempat.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={loadWhatsapp} disabled={loading} className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
          <Button type="button" onClick={handleProcessQueue} disabled={sending || !status.ready} className="rounded-xl bg-[#8B0000] text-white hover:bg-[#660000]">
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ListChecks className="mr-2 h-4 w-4" />}
            Proses Queue
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard icon={MessageCircle} label="Status WA" value={status.status || "unknown"} tone={status.ready ? "green" : "amber"} />
        <SummaryCard icon={Clock3} label="Queue" value={stats.queued} tone="amber" />
        <SummaryCard icon={CheckCircle2} label="Terkirim" value={stats.sent} tone="green" />
        <SummaryCard icon={AlertCircle} label="Gagal / Skip" value={stats.failed + stats.skipped} tone={stats.failed + stats.skipped > 0 ? "red" : "neutral"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="overflow-hidden rounded-2xl bg-white shadow-lg">
            <div className="border-b border-[#F0E1B8] bg-[#FFF8E6] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-white p-2 text-[#8B0000] shadow-sm">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-bold text-[#8B0000]">Koneksi WhatsApp</h2>
                  <p className="text-sm text-[#8B2500]">Session browser lokal</p>
                </div>
              </div>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-gray-600">Status</span>
                <StatusBadge value={status.status || "unknown"} />
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Service</p>
                  <p className="mt-1 font-semibold text-gray-900">{status.enabled ? "Aktif" : "Nonaktif"}</p>
                </div>
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Queue</p>
                  <p className="mt-1 font-semibold text-gray-900">{status.queue_enabled ? "Aktif" : "Nonaktif"}</p>
                </div>
              </div>
              {status.last_error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {status.last_error}
                </div>
              ) : null}
            </div>
          </Card>

          {status.qr_data_url ? (
            <Card className="rounded-2xl bg-white p-5 text-center shadow-lg">
              <p className="text-sm font-semibold text-[#8B2500]">Scan QR WhatsApp</p>
              <img src={status.qr_data_url} alt="WhatsApp QR" className="mx-auto mt-3 h-56 w-56 rounded-xl border border-gray-200" />
              <p className="mt-3 text-xs text-gray-500">Scan pakai WhatsApp yang dipakai untuk broadcast.</p>
            </Card>
          ) : null}
        </div>

        <Card className="overflow-hidden rounded-2xl bg-white shadow-lg">
          <div className="border-b border-[#F0E1B8] px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-[#FFF8E6] p-2 text-[#8B0000]">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-bold text-[#8B0000]">Buat Broadcast</h2>
                <p className="text-sm text-gray-600">Pesan akan masuk antrean dan dikirim bertahap.</p>
              </div>
            </div>
          </div>

          <div className="space-y-5 p-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="wa-title">Judul Broadcast</Label>
                <Input
                  id="wa-title"
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  placeholder="Reminder kebaktian Minggu"
                  className="mt-2 rounded-xl"
                />
              </div>
              <div>
                <Label htmlFor="wa-audience">Audience</Label>
                <select
                  id="wa-audience"
                  value={form.audience}
                  onChange={(event) => setForm((current) => ({ ...current, audience: event.target.value }))}
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm"
                >
                  <option value="admins">Admin</option>
                  <option value="members">Member aktif</option>
                  <option value="donors">Donatur aktif</option>
                  <option value="all_active">Semua akun aktif</option>
                  <option value="selected_users">Pilih orang tertentu</option>
                  <option value="custom">Nomor custom</option>
                </select>
              </div>
            </div>

            {form.audience === "custom" ? (
              <div>
                <Label htmlFor="wa-custom-phone">Nomor Custom</Label>
                <Input
                  id="wa-custom-phone"
                  value={form.customPhone}
                  onChange={(event) => setForm((current) => ({ ...current, customPhone: event.target.value }))}
                  placeholder="08123456789"
                  className="mt-2 rounded-xl"
                />
              </div>
            ) : null}

            {form.audience === "selected_users" ? (
              <div className="rounded-2xl border border-[#F0E1B8] bg-[#FCFAF3] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-[#8B2500]">
                    <Users className="h-5 w-5" />
                    <div>
                      <p className="text-sm font-semibold">Pilih Penerima</p>
                      <p className="text-xs text-gray-600">{form.selectedUserIds.length} orang dipilih</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, selectedUserIds: [] }))}
                    disabled={form.selectedUserIds.length === 0}
                    className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                  >
                    Bersihkan
                  </Button>
                </div>

                <div className="relative mt-4">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    value={recipientSearch}
                    onChange={(event) => setRecipientSearch(event.target.value)}
                    placeholder="Cari nama, email, nomor, atau role"
                    className="rounded-xl pl-10"
                  />
                </div>

                <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-[#F5E8C6] bg-white">
                  {filteredRecipients.length === 0 ? (
                    <div className="px-4 py-6 text-center text-sm text-gray-600">Tidak ada penerima dengan nomor WhatsApp.</div>
                  ) : (
                    <div className="divide-y divide-[#F5E8C6]">
                      {filteredRecipients.map((recipient) => {
                        const selected = form.selectedUserIds.includes(recipient.id);
                        return (
                          <label key={recipient.id} className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-[#FFF8E6]">
                            <input type="checkbox" checked={selected} onChange={() => toggleRecipient(recipient.id)} className="mt-1 h-4 w-4 rounded border-gray-300 text-[#8B0000]" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-gray-900">{recipient.full_name || "Tanpa nama"}</span>
                              <span className="block truncate text-xs text-gray-500">{recipient.phone} {recipient.email ? `| ${recipient.email}` : ""}</span>
                            </span>
                            <span className="shrink-0 rounded-full bg-[#FFF8E6] px-2 py-1 text-xs text-[#8B2500]">{recipient.role || "user"}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            <div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="wa-message">Pesan</Label>
                <span className="text-xs text-gray-500">{form.message.length}/3000</span>
              </div>
              <textarea
                id="wa-message"
                value={form.message}
                onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))}
                placeholder="Namo Buddhaya, mengingatkan kegiatan..."
                className="mt-2 min-h-40 w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#F4A024] focus:ring-2 focus:ring-[#F4A024]/20"
              />
              <p className="mt-2 text-xs text-gray-500">Pastikan penerima sudah memberi izin menerima pesan WhatsApp.</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-gray-600">
                Target: <span className="font-semibold text-gray-900">{audienceLabels[form.audience] || form.audience}</span>
              </p>
              <Button type="button" onClick={handleCreateBroadcast} disabled={sending} className="rounded-xl bg-[#8B0000] text-white hover:bg-[#660000]">
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Masukkan Queue
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden rounded-2xl bg-white shadow-lg">
        <div className="border-b border-[#F0E1B8] px-5 py-4">
          <h2 className="text-lg font-bold text-[#8B0000]">Riwayat Broadcast</h2>
          <p className="text-sm text-gray-600">Ringkasan batch broadcast yang pernah dibuat.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-[#FFF8E6] text-xs uppercase tracking-wide text-[#8B0000]">
              <tr>
                <th className="px-5 py-3 text-left">Broadcast</th>
                <th className="px-5 py-3 text-left">Audience</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Terkirim</th>
                <th className="px-5 py-3 text-right">Gagal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5E8C6]">
              {broadcasts.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-gray-600">Belum ada broadcast WhatsApp.</td></tr>
              ) : broadcasts.map((broadcast) => (
                <tr key={broadcast.id} className="hover:bg-amber-50/30">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-gray-900">{broadcast.title}</p>
                    <p className="text-xs text-gray-500">{broadcast.created_at ? formatAppDateTime(broadcast.created_at) : "-"}</p>
                  </td>
                  <td className="px-5 py-4 text-gray-700">{audienceLabels[broadcast.audience] || broadcast.audience}</td>
                  <td className="px-5 py-4"><StatusBadge value={broadcast.status} /></td>
                  <td className="px-5 py-4 text-right">{broadcast.total_count || 0}</td>
                  <td className="px-5 py-4 text-right text-green-700">{broadcast.sent_count || 0}</td>
                  <td className="px-5 py-4 text-right text-red-700">{broadcast.failed_count || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden rounded-2xl bg-white shadow-lg">
        <div className="border-b border-[#F0E1B8] px-5 py-4">
          <div className="flex items-center gap-3">
            <MessageSquareText className="h-5 w-5 text-[#F4A024]" />
            <div>
              <h2 className="text-lg font-bold text-[#8B0000]">Riwayat Pesan</h2>
              <p className="text-sm text-gray-600">Pesan queued, terkirim, gagal, dan reminder donor otomatis.</p>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="bg-[#FFF8E6] text-xs uppercase tracking-wide text-[#8B0000]">
              <tr>
                <th className="px-5 py-3 text-left">Penerima</th>
                <th className="px-5 py-3 text-left">Isi Pesan</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-left">Dibuat</th>
                <th className="px-5 py-3 text-left">Terkirim</th>
                <th className="px-5 py-3 text-left">Error</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5E8C6]">
              {messages.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-8 text-center text-gray-600">Belum ada pesan WhatsApp.</td></tr>
              ) : messages.map((message) => (
                <tr key={message.id} className="align-top hover:bg-amber-50/30">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-gray-900">{message.target_name || "Tanpa nama"}</p>
                    <p className="text-xs text-gray-500">{message.target_phone || message.normalized_phone}</p>
                  </td>
                  <td className="max-w-[360px] px-5 py-4">
                    <p className="line-clamp-2 leading-6 text-gray-700">{message.message || "-"}</p>
                  </td>
                  <td className="px-5 py-4"><StatusBadge value={message.status} /></td>
                  <td className="px-5 py-4 text-gray-600">{message.created_at ? formatAppDateTime(message.created_at) : "-"}</td>
                  <td className="px-5 py-4 text-gray-600">{message.sent_at ? formatAppDateTime(message.sent_at) : "-"}</td>
                  <td className="max-w-[220px] truncate px-5 py-4 text-red-700">{message.last_error || "-"}</td>
                  <td className="px-5 py-4 text-right">
                    <Button type="button" onClick={() => setSelectedMessage(message)} className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
                      <Eye className="mr-2 h-4 w-4" />
                      Detail
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedMessage ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSelectedMessage(null)}>
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="border-b border-[#F0E1B8] bg-[#FFF8E6] px-5 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wide text-[#F4A024]">Isi Pesan WhatsApp</p>
                  <h3 className="mt-1 text-xl font-bold text-[#8B0000]">{selectedMessage.target_name || "Tanpa nama"}</h3>
                  <p className="text-sm text-gray-600">{selectedMessage.target_phone || selectedMessage.normalized_phone}</p>
                </div>
                <Button type="button" onClick={() => setSelectedMessage(null)} className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
                  Tutup
                </Button>
              </div>
            </div>

            <div className="p-5">
              <div className="grid gap-3 rounded-xl bg-[#FCFAF3] p-4 text-sm text-gray-700 sm:grid-cols-3">
                <p><span className="font-semibold text-gray-900">Status:</span> {selectedMessage.status}</p>
                <p><span className="font-semibold text-gray-900">Dibuat:</span> {selectedMessage.created_at ? formatAppDateTime(selectedMessage.created_at) : "-"}</p>
                <p><span className="font-semibold text-gray-900">Terkirim:</span> {selectedMessage.sent_at ? formatAppDateTime(selectedMessage.sent_at) : "-"}</p>
              </div>

              <div className="mt-4 max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#F0E1B8] bg-white p-4 text-sm leading-6 text-gray-800">
                {selectedMessage.message || "-"}
              </div>

              {selectedMessage.last_error ? (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {selectedMessage.last_error}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
