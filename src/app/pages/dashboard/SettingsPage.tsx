import { useEffect, useState } from "react";
import { Bell, Download, Globe, History, Loader2, Lock, RefreshCw, RotateCcw, Save, ShieldAlert, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Separator } from "../../components/ui/separator";
import { Switch } from "../../components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { adminAPI, userAPI } from "../../../services/api";

type AdminAuditEntry = {
  timestamp?: string;
  action?: string;
  entity_type?: string | null;
  entity_id?: string | null;
  status?: string;
  actor_email?: string | null;
  actor_role?: string | null;
};

type AdminSettings = {
  temple: {
    name: string;
    address: string;
    phone: string;
    email: string;
  };
  notifications: {
    email_enabled: boolean;
    event_reminder_enabled: boolean;
    donation_notification_enabled: boolean;
    inventory_alert_enabled: boolean;
  };
};

const defaultSettings: AdminSettings = {
  temple: {
    name: "Pemuda Tridharma Indonesia Jakarta Selatan",
    address: "",
    phone: "",
    email: "",
  },
  notifications: {
    email_enabled: true,
    event_reminder_enabled: true,
    donation_notification_enabled: true,
    inventory_alert_enabled: false,
  },
};

export default function SettingsPage() {
  const [isExporting, setIsExporting] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [exportingCsv, setExportingCsv] = useState<string | null>(null);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [settings, setSettings] = useState<AdminSettings>(defaultSettings);
  const [auditEntries, setAuditEntries] = useState<AdminAuditEntry[]>([]);
  const [dangerAction, setDangerAction] = useState<"export" | "reset" | null>(null);
  const [dangerPassword, setDangerPassword] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  const loadAuditLog = async () => {
    try {
      setIsLoadingAudit(true);
      const data = await adminAPI.getAuditLog({ days: 14, limit: 20 });
      setAuditEntries(Array.isArray(data?.audits) ? data.audits : []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memuat aktivitas admin");
    } finally {
      setIsLoadingAudit(false);
    }
  };

  useEffect(() => {
    const loadInitialSettings = async () => {
      try {
        const [profile, settingsData] = await Promise.all([
          userAPI.getMyProfile(),
          adminAPI.getSettings(),
        ]);

        const fullName = String(profile?.full_name || "").trim();
        const [firstName, ...lastNameParts] = fullName.split(/\s+/).filter(Boolean);
        setCurrentUserId(Number(profile?.id || 0) || null);
        setProfileForm({
          firstName: firstName || "",
          lastName: lastNameParts.join(" "),
          email: profile?.email || "",
          phone: profile?.phone || "",
        });

        if (settingsData?.settings) {
          setSettings(settingsData.settings);
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Gagal memuat pengaturan");
      }
    };

    loadInitialSettings();
    loadAuditLog();
  }, []);

  const handleSaveProfile = async () => {
    if (!currentUserId) {
      toast.error("Profil admin belum termuat.");
      return;
    }

    const fullName = `${profileForm.firstName} ${profileForm.lastName}`.trim();
    if (!fullName) {
      toast.error("Nama admin wajib diisi.");
      return;
    }

    try {
      setIsSavingProfile(true);
      await userAPI.updateUser(currentUserId, {
        full_name: fullName,
        phone: profileForm.phone,
      });
      toast.success("Profil admin berhasil diperbarui.");
      loadAuditLog();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan profil");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!passwordForm.currentPassword || !passwordForm.newPassword) {
      toast.error("Password saat ini dan password baru wajib diisi.");
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("Konfirmasi password baru belum sama.");
      return;
    }

    try {
      setIsChangingPassword(true);
      await userAPI.updateMyPassword(passwordForm.currentPassword, passwordForm.newPassword);
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast.success("Password berhasil diperbarui.");
      loadAuditLog();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui password");
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSaveSettings = async () => {
    try {
      setIsSavingSettings(true);
      const data = await adminAPI.updateSettings(settings);
      if (data?.settings) {
        setSettings(data.settings);
      }
      toast.success("Pengaturan vihara berhasil disimpan.");
      loadAuditLog();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan pengaturan");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleExportCsv = async (resource: string) => {
    try {
      setExportingCsv(resource);
      const result = await adminAPI.exportOperationalCsv(resource);
      const downloadUrl = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = result.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
      toast.success("CSV berhasil diunduh.");
      loadAuditLog();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal export CSV");
    } finally {
      setExportingCsv(null);
    }
  };

  const closeDangerDialog = () => {
    if (isExporting || isResetting) {
      return;
    }
    setDangerAction(null);
    setDangerPassword("");
    setConfirmReset(false);
  };

  const handleExportData = async () => {
    try {
      setIsExporting(true);
      const result = await userAPI.exportApplicationData(dangerPassword);
      const downloadUrl = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = result.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
      toast.success("Backup data berhasil diunduh.");
      closeDangerDialog();
      loadAuditLog();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal export data aplikasi");
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetApplication = async () => {
    if (!dangerPassword.trim()) {
      toast.error("Masukkan password admin terlebih dahulu.");
      return;
    }

    if (!confirmReset) {
      toast.error("Centang konfirmasi reset dulu sebelum lanjut.");
      return;
    }

    const isConfirmed = window.confirm(
      "Reset akan menghapus data operasional seperti event, attendance, donasi, galeri, review, dan notifikasi. Akun admin/user tetap dipertahankan. Lanjutkan?"
    );

    if (!isConfirmed) {
      return;
    }

    try {
      setIsResetting(true);
      await userAPI.resetApplicationData(dangerPassword);
      toast.success("Reset data aplikasi selesai. Akun admin/user tetap aman.");
      closeDangerDialog();
      loadAuditLog();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal reset data aplikasi");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="mb-2 text-3xl text-[#8B0000]">Pengaturan</h1>
        <p className="text-gray-600">
          Kelola akun dan preferensi aplikasi Anda
        </p>
      </div>

      <Card className="rounded-2xl bg-white p-6 shadow-lg">
        <div className="mb-6 flex items-center space-x-3">
          <User className="text-[#F4A024]" size={24} />
          <h2 className="text-xl text-[#8B0000]">Pengaturan Profil</h2>
        </div>
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="firstName">Nama Depan</Label>
              <Input
                id="firstName"
                value={profileForm.firstName}
                onChange={(event) => setProfileForm((current) => ({ ...current, firstName: event.target.value }))}
                className="rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="lastName">Nama Belakang</Label>
              <Input
                id="lastName"
                value={profileForm.lastName}
                onChange={(event) => setProfileForm((current) => ({ ...current, lastName: event.target.value }))}
                className="rounded-xl"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="email">Alamat Email</Label>
            <Input id="email" type="email" value={profileForm.email} disabled className="rounded-xl bg-gray-50" />
          </div>
          <div>
            <Label htmlFor="phone">Nomor Telepon</Label>
            <Input
              id="phone"
              value={profileForm.phone}
              onChange={(event) => setProfileForm((current) => ({ ...current, phone: event.target.value }))}
              className="rounded-xl"
            />
          </div>
          <Button onClick={handleSaveProfile} disabled={isSavingProfile} className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]">
            {isSavingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save size={20} className="mr-2" />}
            Simpan Perubahan
          </Button>
        </div>
      </Card>

      <Card className="rounded-2xl bg-white p-6 shadow-lg">
        <div className="mb-6 flex items-center space-x-3">
          <Lock className="text-[#F4A024]" size={24} />
          <h2 className="text-xl text-[#8B0000]">Pengaturan Keamanan</h2>
        </div>
        <div className="space-y-4">
          <div>
            <Label htmlFor="currentPassword">Password Saat Ini</Label>
            <Input
              id="currentPassword"
              type="password"
              value={passwordForm.currentPassword}
              onChange={(event) => setPasswordForm((current) => ({ ...current, currentPassword: event.target.value }))}
              placeholder="********"
              className="rounded-xl"
            />
          </div>
          <div>
            <Label htmlFor="newPassword">Password Baru</Label>
            <Input
              id="newPassword"
              type="password"
              value={passwordForm.newPassword}
              onChange={(event) => setPasswordForm((current) => ({ ...current, newPassword: event.target.value }))}
              placeholder="********"
              className="rounded-xl"
            />
          </div>
          <div>
            <Label htmlFor="confirmPassword">Konfirmasi Password Baru</Label>
            <Input
              id="confirmPassword"
              type="password"
              value={passwordForm.confirmPassword}
              onChange={(event) => setPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))}
              placeholder="********"
              className="rounded-xl"
            />
          </div>
          <Button onClick={handleChangePassword} disabled={isChangingPassword} className="rounded-xl bg-[#8B0000] text-white hover:bg-[#660000]">
            {isChangingPassword ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock size={20} className="mr-2" />}
            Perbarui Password
          </Button>
        </div>
      </Card>

      <Card className="rounded-2xl bg-white p-6 shadow-lg">
        <div className="mb-6 flex items-center space-x-3">
          <Bell className="text-[#F4A024]" size={24} />
          <h2 className="text-xl text-[#8B0000]">Preferensi Notifikasi</h2>
        </div>
        <div className="space-y-4">
          {[
            ["email_enabled", "Notifikasi Email", "Terima notifikasi melalui email"],
            ["event_reminder_enabled", "Pengingat Event", "Dapatkan pengingat untuk event mendatang"],
            ["donation_notification_enabled", "Notifikasi Donasi", "Pemberitahuan saat ada donasi baru"],
            ["inventory_alert_enabled", "Peringatan Inventaris", "Notifikasi stok menipis dan peminjaman"],
          ].map(([key, title, description]) => (
            <div key={title} className="flex items-center justify-between rounded-xl bg-[#F6F4EC] p-4">
              <div>
                <p className="text-gray-800">{title}</p>
                <p className="text-sm text-gray-600">{description}</p>
              </div>
              <Switch
                checked={Boolean(settings.notifications[key as keyof AdminSettings["notifications"]])}
                onCheckedChange={(checked) =>
                  setSettings((current) => ({
                    ...current,
                    notifications: {
                      ...current.notifications,
                      [key]: Boolean(checked),
                    },
                  }))
                }
              />
            </div>
          ))}
          <Button onClick={handleSaveSettings} disabled={isSavingSettings} className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]">
            {isSavingSettings ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save size={20} className="mr-2" />}
            Simpan Preferensi
          </Button>
        </div>
      </Card>

      <Card className="rounded-2xl bg-white p-6 shadow-lg">
        <div className="mb-6 flex items-center space-x-3">
          <Globe className="text-[#F4A024]" size={24} />
          <h2 className="text-xl text-[#8B0000]">Informasi Vihara</h2>
        </div>
        <div className="space-y-4">
          <div>
            <Label htmlFor="templeName">Nama Vihara</Label>
            <Input
              id="templeName"
              value={settings.temple.name}
              onChange={(event) => setSettings((current) => ({ ...current, temple: { ...current.temple, name: event.target.value } }))}
              className="rounded-xl"
            />
          </div>
          <div>
            <Label htmlFor="address">Alamat</Label>
            <Input
              id="address"
              value={settings.temple.address}
              onChange={(event) => setSettings((current) => ({ ...current, temple: { ...current.temple, address: event.target.value } }))}
              className="rounded-xl"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="templePhone">Nomor Kontak</Label>
              <Input
                id="templePhone"
                value={settings.temple.phone}
                onChange={(event) => setSettings((current) => ({ ...current, temple: { ...current.temple, phone: event.target.value } }))}
                className="rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="templeEmail">Email Kontak</Label>
              <Input
                id="templeEmail"
                type="email"
                value={settings.temple.email}
                onChange={(event) => setSettings((current) => ({ ...current, temple: { ...current.temple, email: event.target.value } }))}
                className="rounded-xl"
              />
            </div>
          </div>
          <Button onClick={handleSaveSettings} disabled={isSavingSettings} className="rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]">
            {isSavingSettings ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save size={20} className="mr-2" />}
            Perbarui Informasi
          </Button>
        </div>
      </Card>

      <Card className="rounded-2xl bg-white p-6 shadow-lg">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <History className="text-[#F4A024]" size={24} />
            <div>
              <h2 className="text-xl text-[#8B0000]">Aktivitas Admin</h2>
              <p className="text-sm text-gray-600">Log aksi sensitif 14 hari terakhir</p>
            </div>
          </div>
          <Button
            type="button"
            onClick={loadAuditLog}
            disabled={isLoadingAudit}
            className="w-full rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 sm:w-auto"
          >
            {isLoadingAudit ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#F0E1B8]">
          <div className="hidden grid-cols-[1.3fr_1fr_1fr_1fr] gap-4 border-b border-[#F0E1B8] bg-[#FFF8E6] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#8B0000] md:grid">
            <span>Aksi</span>
            <span>Target</span>
            <span>Admin</span>
            <span>Waktu</span>
          </div>

          {isLoadingAudit ? (
            <div className="flex items-center justify-center px-4 py-8 text-sm text-gray-600">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Memuat aktivitas...
            </div>
          ) : auditEntries.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-600">
              Belum ada aktivitas admin yang tercatat.
            </div>
          ) : (
            <div className="divide-y divide-[#F5E8C6]">
              {auditEntries.map((entry, index) => {
                const timeLabel = entry.timestamp
                  ? new Intl.DateTimeFormat("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(entry.timestamp))
                  : "-";
                const targetLabel = [entry.entity_type, entry.entity_id].filter(Boolean).join(" #") || "-";

                return (
                  <div key={`${entry.timestamp || "audit"}-${index}`} className="grid gap-2 px-4 py-4 text-sm text-gray-700 md:grid-cols-[1.3fr_1fr_1fr_1fr] md:gap-4">
                    <div>
                      <p className="font-semibold text-gray-900">{entry.action || "-"}</p>
                      <p className="text-xs text-gray-500 md:hidden">{timeLabel}</p>
                    </div>
                    <div>
                      <span className="md:hidden text-xs font-semibold uppercase text-gray-500">Target: </span>
                      {targetLabel}
                    </div>
                    <div>
                      <span className="md:hidden text-xs font-semibold uppercase text-gray-500">Admin: </span>
                      {entry.actor_email || entry.actor_role || "-"}
                    </div>
                    <div className="hidden md:block">{timeLabel}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      <Card className="rounded-2xl bg-white p-6 shadow-lg">
        <div className="mb-6 flex items-center space-x-3">
          <Download className="text-[#F4A024]" size={24} />
          <div>
            <h2 className="text-xl text-[#8B0000]">Export Operasional</h2>
            <p className="text-sm text-gray-600">Download CSV ringan untuk kerja harian admin.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["users", "User"],
            ["attendance-sessions", "Attendance"],
            ["events", "Event"],
            ["donations", "Donasi"],
          ].map(([resource, label]) => (
            <Button
              key={resource}
              type="button"
              onClick={() => handleExportCsv(resource)}
              disabled={Boolean(exportingCsv)}
              className="rounded-xl border border-[#F0E1B8] bg-white text-[#8B0000] hover:bg-[#FFF8E6]"
            >
              {exportingCsv === resource ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              {label}
            </Button>
          ))}
        </div>
      </Card>

      <Card className="rounded-2xl border border-red-200 bg-red-50 p-6 shadow-lg">
        <div className="mb-4 flex items-center gap-3">
          <ShieldAlert className="text-red-700" size={24} />
          <h2 className="text-xl text-red-800">Zona Berbahaya</h2>
        </div>
        <p className="mb-4 text-sm text-red-700">
          Semua aksi di bawah wajib konfirmasi password admin. Export aman untuk backup. Reset hanya menghapus data operasional aplikasi dan tidak menghapus akun login.
        </p>
        <Separator className="my-4 bg-red-200" />

        <div className="mt-4 space-y-4">
          <div className="flex flex-col gap-4 rounded-2xl border border-red-200 bg-white p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-red-800">Ekspor Semua Data</p>
              <p className="text-sm text-red-600">
                Download backup JSON lengkap dari semua tabel yang tersedia.
              </p>
            </div>
            <Button
              onClick={() => setDangerAction("export")}
              disabled={isExporting || isResetting}
              className="rounded-xl bg-red-600 text-white hover:bg-red-700"
            >
              {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Ekspor Data
            </Button>
          </div>

          <div className="rounded-2xl border border-red-300 bg-white p-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-red-800">Reset Application</p>
                <p className="text-sm text-red-600">
                  Hapus data operasional seperti event, attendance, donasi, galeri, notifikasi, dan data aktivitas lain. Akun admin/user tetap dipertahankan.
                </p>
              </div>
              <Button
                onClick={() => setDangerAction("reset")}
                disabled={isResetting || isExporting}
                className="rounded-xl bg-red-700 text-white hover:bg-red-800"
              >
                {isResetting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
                Reset
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Dialog open={dangerAction !== null} onOpenChange={(open) => !open && closeDangerDialog()}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-800">
              {dangerAction === "export" ? "Konfirmasi Ekspor Data" : "Konfirmasi Reset Aplikasi"}
            </DialogTitle>
            <DialogDescription>
              {dangerAction === "export"
                ? "Masukkan password admin untuk download backup data aplikasi."
                : "Masukkan password admin untuk reset data operasional aplikasi. Akun login tetap dipertahankan."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="danger-password-dialog">Password Admin</Label>
              <Input
                id="danger-password-dialog"
                type="password"
                value={dangerPassword}
                onChange={(event) => setDangerPassword(event.target.value)}
                placeholder="Masukkan password admin"
                className="mt-2 rounded-xl"
              />
            </div>

            {dangerAction === "reset" ? (
              <label className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <input
                  type="checkbox"
                  checked={confirmReset}
                  onChange={(event) => setConfirmReset(event.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span>
                  Saya paham reset ini akan menghapus data operasional aplikasi dan sebaiknya dilakukan setelah export backup.
                </span>
              </label>
            ) : null}

            <p className="text-xs text-red-600">
              Password ini diverifikasi lagi di backend sebelum aksi dijalankan.
            </p>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              onClick={closeDangerDialog}
              disabled={isExporting || isResetting}
              className="w-full rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 sm:w-auto"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={dangerAction === "export" ? handleExportData : handleResetApplication}
              disabled={isExporting || isResetting}
              className="w-full rounded-xl bg-red-700 text-white hover:bg-red-800 sm:w-auto"
            >
              {isExporting || isResetting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : dangerAction === "export" ? (
                <Download className="mr-2 h-4 w-4" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              {dangerAction === "export" ? "Ekspor Data" : "Reset Aplikasi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
