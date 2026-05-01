import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Search, Edit, UserX, UserCheck, Mail, Phone, Shield, Users, Loader2, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { userAPI } from "../../../services/api";
import { logClientError } from "../../lib/client-logger";

interface UserRecord {
  id: number;
  email: string;
  full_name: string;
  phone?: string | null;
  role: "admin" | "member";
  is_donor?: boolean;
  status: "active" | "inactive";
  created_at?: string;
  last_login_at?: string | null;
}

const formatDateTime = (value?: string | null) => {
  if (!value) {
    return "-";
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsedDate);
};

export default function UsersPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const pageSize = 25;
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPasswordSubmitting, setIsPasswordSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<UserRecord | null>(null);

  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRole, setFormRole] = useState<"admin" | "member">("member");
  const [formIsDonor, setFormIsDonor] = useState(false);
  const [formPhone, setFormPhone] = useState("");
  const [formPassword, setFormPassword] = useState("");

  const loadUsers = async (query = "", nextPage = 1) => {
    try {
      setLoading(true);
      const response = await userAPI.getAllUsers({
        search: query || undefined,
        page: nextPage,
        limit: pageSize,
      });

      setUsers(Array.isArray(response?.users) ? response.users : []);
      setTotalUsers(Number(response?.total || 0));
      setPage(Number(response?.page || nextPage));
    } catch (error) {
      logClientError("Gagal memuat data user:", error);
      toast.error(error instanceof Error ? error.message : "Gagal memuat data user");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadUsers(searchQuery, 1);
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [searchQuery]);

  const resetForm = () => {
    setFormName("");
    setFormEmail("");
    setFormRole("member");
    setFormIsDonor(false);
    setFormPhone("");
    setFormPassword("");
    setEditingUser(null);
  };

  const handleOpenEditModal = (user: UserRecord) => {
    setEditingUser(user);
    setFormName(user.full_name);
    setFormEmail(user.email);
    setFormRole(user.role);
    setFormIsDonor(Boolean(user.is_donor));
    setFormPhone(user.phone || "");
    setFormPassword("");
    setShowUserModal(true);
  };

  const handleCloseModal = () => {
    setShowUserModal(false);
    resetForm();
  };

  const handleOpenPasswordModal = (user: UserRecord) => {
    setPasswordTarget(user);
    setFormPassword("");
  };

  const handleClosePasswordModal = () => {
    setPasswordTarget(null);
    setFormPassword("");
  };

  const handleSaveUser = async () => {
    if (!editingUser) {
      return;
    }

    if (!formName.trim()) {
      toast.error("Nama wajib diisi");
      return;
    }

    try {
      setIsSubmitting(true);

      await userAPI.updateUser(editingUser.id, {
        full_name: formName.trim(),
        phone: formPhone.trim(),
        is_donor: formIsDonor,
      });

      toast.success("Data user berhasil diperbarui");

      handleCloseModal();
      await loadUsers(searchQuery, page);
    } catch (error) {
      logClientError("Gagal menyimpan user:", error);
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan user");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangePassword = async () => {
    if (!passwordTarget) {
      return;
    }

    if (!formPassword.trim()) {
      toast.error("Password baru wajib diisi");
      return;
    }

    if (formPassword.trim().length < 6) {
      toast.error("Password minimal 6 karakter");
      return;
    }

    try {
      setIsPasswordSubmitting(true);
      await userAPI.updateUser(passwordTarget.id, {
        password: formPassword.trim(),
      });

      toast.success(`Password ${passwordTarget.full_name} berhasil diganti`);
      handleClosePasswordModal();
    } catch (error) {
      logClientError("Gagal mengganti password:", error);
      toast.error(error instanceof Error ? error.message : "Gagal mengganti password");
    } finally {
      setIsPasswordSubmitting(false);
    }
  };

  const handleDeactivateUser = async (user: UserRecord) => {
    if (user.status !== "active") {
      toast.info("User ini sudah inactive");
      return;
    }

    const confirmed = window.confirm(`Nonaktifkan akun ${user.full_name}?`);
    if (!confirmed) {
      return;
    }

    try {
      await userAPI.deactivateUser(user.id);
      toast.success("User berhasil dinonaktifkan");
      await loadUsers(searchQuery, page);
    } catch (error) {
      logClientError("Gagal menonaktifkan user:", error);
      toast.error(error instanceof Error ? error.message : "Gagal menonaktifkan user");
    }
  };

  const handleActivateUser = async (user: UserRecord) => {
    if (user.status === "active") {
      toast.info("User ini sudah active");
      return;
    }

    const confirmed = window.confirm(`Aktifkan kembali akun ${user.full_name}?`);
    if (!confirmed) {
      return;
    }

    try {
      await userAPI.activateUser(user.id);
      toast.success("User berhasil diaktifkan kembali");
      await loadUsers(searchQuery, page);
    } catch (error) {
      logClientError("Gagal mengaktifkan user:", error);
      toast.error(error instanceof Error ? error.message : "Gagal mengaktifkan user");
    }
  };

  const activeUsers = users.filter((user) => user.status === "active").length;
  const adminsCount = users.filter((user) => user.role === "admin").length;
  const membersCount = users.filter((user) => user.role === "member").length;
  const donorsCount = users.filter((user) => Boolean(user.is_donor)).length;
  const totalPages = Math.max(Math.ceil(totalUsers / pageSize), 1);

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">Users Management</h1>
          <p className="text-gray-600">Data user di halaman ini langsung diambil dari database, dengan fokus edit info dan ganti password akun umat.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[#8B2500] text-base">Total User</h2>
            <Users className="w-5 h-5 text-[#F4A024]" />
          </div>
          <p className="text-4xl font-bold text-[#8B0000]">{totalUsers}</p>
          <p className="text-sm text-gray-500 mt-2">Semua akun yang tercatat di database</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[#8B2500] text-base">User Aktif</h2>
            <Shield className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-4xl font-bold text-emerald-600">{activeUsers}</p>
          <p className="text-sm text-gray-500 mt-2">Akun yang masih bisa dipakai login</p>
        </div>

        <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[#8B2500] text-base">Admin</h2>
            <Shield className="w-5 h-5 text-[#8B0000]" />
          </div>
          <p className="text-4xl font-bold text-[#8B0000]">{adminsCount}</p>
          <p className="text-sm text-gray-500 mt-2">Jumlah akun admin</p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[#8B2500] text-base">Member</h2>
            <Users className="w-5 h-5 text-sky-500" />
          </div>
          <p className="text-4xl font-bold text-sky-600">{membersCount}</p>
          <p className="text-sm text-gray-500 mt-2">Jumlah akun umat / member</p>
        </div>

        <div className="rounded-2xl border border-purple-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[#8B2500] text-base">Donatur</h2>
            <Shield className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-4xl font-bold text-purple-600">{donorsCount}</p>
          <p className="text-sm text-gray-500 mt-2">User yang ditandai sebagai donor</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-lg p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama atau email user..."
            className="pl-10 rounded-xl"
          />
        </div>
        <p className="mt-3 text-sm text-gray-500">
          Menampilkan {users.length} user pada halaman {page} dari {totalPages}. Total hasil: {totalUsers}.
        </p>
      </div>

      <div className="space-y-4 md:hidden">
        {loading ? (
          <div className="rounded-2xl bg-white px-4 py-12 text-center text-gray-500 shadow-lg">
            <div className="flex items-center justify-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Memuat data user...</span>
            </div>
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-2xl bg-white px-4 py-12 text-center text-gray-500 shadow-lg">
            Belum ada user yang cocok dengan pencarian ini
          </div>
        ) : (
          users.map((user) => (
            <div
              key={user.id}
              className={`rounded-2xl bg-white p-4 shadow-lg ${user.status !== "active" ? "opacity-70" : ""}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] text-lg font-medium text-white">
                  {user.full_name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium text-gray-900">{user.full_name}</p>
                      <p className="text-sm text-gray-500">ID User: {user.id}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                        user.role === "admin"
                          ? "bg-[#8B0000] text-white"
                          : "bg-gray-100 text-gray-700"
                      }`}
                      >
                        {user.role === "admin" ? "Admin" : "Member"}
                      </span>
                      {user.is_donor ? (
                        <span className="shrink-0 rounded-full bg-purple-100 px-3 py-1 text-xs font-medium text-purple-700">
                          Donatur
                        </span>
                      ) : null}
                  </div>

                  <div className="mt-4 space-y-2 text-sm text-gray-600">
                    <div className="flex items-start gap-2">
                      <Mail size={14} className="mt-0.5 shrink-0" />
                      <span className="break-all">{user.email}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Phone size={14} className="mt-0.5 shrink-0" />
                      <span className="break-words">{user.phone || "-"}</span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        user.status === "active"
                          ? "bg-green-100 text-green-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {user.status === "active" ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1 text-xs text-gray-500">
                    <p>Terdaftar: {formatDateTime(user.created_at)}</p>
                    <p>Login terakhir: {formatDateTime(user.last_login_at)}</p>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <Button
                      onClick={() => handleOpenEditModal(user)}
                      className="rounded-lg border border-gray-200 bg-white p-2 text-gray-700 hover:bg-gray-50"
                    >
                      <Edit size={16} />
                    </Button>
                    {user.role === "member" ? (
                      <Button
                        onClick={() => handleOpenPasswordModal(user)}
                        className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-700 hover:bg-amber-100"
                      >
                        <KeyRound size={16} />
                      </Button>
                    ) : (
                      <div />
                    )}
                    {user.status === "active" ? (
                      <Button
                        onClick={() => handleDeactivateUser(user)}
                        className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100"
                      >
                        <UserX size={16} />
                      </Button>
                    ) : (
                      <Button
                        onClick={() => handleActivateUser(user)}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-600 hover:bg-emerald-100"
                      >
                        <UserCheck size={16} />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-hidden rounded-2xl bg-white shadow-lg md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead className="bg-gradient-to-r from-[#F4A024] to-[#d88e1f] text-white">
              <tr>
                <th className="text-left py-4 px-6 text-sm">User</th>
                <th className="text-left py-4 px-6 text-sm">Role</th>
                <th className="text-left py-4 px-6 text-sm">Kontak</th>
                <th className="text-left py-4 px-6 text-sm">Status</th>
                <th className="text-left py-4 px-6 text-sm">Aktivitas</th>
                <th className="text-left py-4 px-6 text-sm">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-16">
                    <div className="flex items-center justify-center gap-3 text-gray-500">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Memuat data user...</span>
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-16 text-gray-500">
                    Belum ada user yang cocok dengan pencarian ini
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr
                    key={user.id}
                    className={`border-b border-gray-100 hover:bg-[#F6F4EC] ${user.status !== "active" ? "opacity-70" : ""}`}
                  >
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] flex items-center justify-center text-white font-medium text-lg">
                          {user.full_name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{user.full_name}</p>
                          <p className="text-sm text-gray-500">ID User: {user.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex flex-wrap gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            user.role === "admin"
                              ? "bg-[#8B0000] text-white"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {user.role === "admin" ? "Admin" : "Member"}
                        </span>
                        {user.is_donor ? (
                          <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-medium text-purple-700">
                            Donatur
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="space-y-1 text-sm">
                        <div className="flex items-center gap-2 text-gray-600">
                          <Mail size={14} />
                          <span>{user.email}</span>
                        </div>
                        <div className="flex items-center gap-2 text-gray-600">
                          <Phone size={14} />
                          <span>{user.phone || "-"}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          user.status === "active"
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {user.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-sm text-gray-600">
                      <p>Terdaftar: {formatDateTime(user.created_at)}</p>
                      <p className="mt-1">Login terakhir: {formatDateTime(user.last_login_at)}</p>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-2">
                        <Button
                          onClick={() => handleOpenEditModal(user)}
                          className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-lg p-2"
                        >
                          <Edit size={16} />
                        </Button>
                        {user.role === "member" && (
                          <Button
                            onClick={() => handleOpenPasswordModal(user)}
                            className="rounded-lg p-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200"
                          >
                            <KeyRound size={16} />
                          </Button>
                        )}
                        {user.status === "active" ? (
                          <Button
                            onClick={() => handleDeactivateUser(user)}
                            className="rounded-lg p-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200"
                          >
                            <UserX size={16} />
                          </Button>
                        ) : (
                          <Button
                            onClick={() => handleActivateUser(user)}
                            className="rounded-lg p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200"
                          >
                            <UserCheck size={16} />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-lg sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-500">
          Halaman {page} / {totalPages}
        </p>
        <div className="flex items-center gap-3">
          <Button
            onClick={() => void loadUsers(searchQuery, page - 1)}
            disabled={loading || page <= 1}
            className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
          >
            Sebelumnya
          </Button>
          <Button
            onClick={() => void loadUsers(searchQuery, page + 1)}
            disabled={loading || page >= totalPages}
            className="rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
          >
            Berikutnya
          </Button>
        </div>
      </div>

      {showUserModal && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={handleCloseModal}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-2xl text-[#8B0000] mb-2">
              Edit User
            </h2>
            <p className="text-sm text-gray-500 mb-6">
              Email dan role mengikuti data akun yang sudah ada. Ganti password dilakukan lewat tombol kunci di tabel.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-sm mb-2 text-gray-700">Nama *</label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="rounded-xl"
                />
              </div>

              <div>
                <label className="block text-sm mb-2 text-gray-700">Email *</label>
                <Input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="email@example.com"
                  disabled={Boolean(editingUser)}
                  className="rounded-xl disabled:bg-gray-100 disabled:text-gray-500"
                />
              </div>

              <div>
                <label className="block text-sm mb-2 text-gray-700">Role *</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as "admin" | "member")}
                  disabled
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F4A024] disabled:bg-gray-100 disabled:text-gray-500"
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-sm mb-2 text-gray-700">Phone</label>
                <Input
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="+62 812-3456-7890"
                  className="rounded-xl"
                />
              </div>

              <label className="flex items-center gap-3 rounded-xl border border-purple-100 bg-purple-50 px-4 py-3">
                <input
                  type="checkbox"
                  checked={formIsDonor}
                  onChange={(e) => setFormIsDonor(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-[#F4A024] focus:ring-[#F4A024]"
                />
                <span className="text-sm text-purple-800">Tandai user ini sebagai donatur</span>
              </label>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button
                onClick={handleCloseModal}
                disabled={isSubmitting}
                className="flex-1 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveUser}
                disabled={isSubmitting}
                className="flex-1 bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Update User"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {passwordTarget && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={handleClosePasswordModal}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-2xl text-[#8B0000] mb-2">Ganti Password Umat</h2>
            <p className="text-sm text-gray-500 mb-6">
              Password baru untuk <span className="font-medium text-gray-700">{passwordTarget.full_name}</span> akan langsung aktif setelah disimpan.
            </p>

            <div>
              <label className="block text-sm mb-2 text-gray-700">Password Baru *</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <Input
                  type="password"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="rounded-xl pl-10"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button
                onClick={handleClosePasswordModal}
                disabled={isPasswordSubmitting}
                className="flex-1 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl"
              >
                Cancel
              </Button>
              <Button
                onClick={handleChangePassword}
                disabled={isPasswordSubmitting}
                className="flex-1 bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl"
              >
                {isPasswordSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Update Password"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
