import { ChangeEvent, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../components/ui/alert-dialog";
import { User, Mail, Phone, IdCard, Save, Edit2, Camera, Trash2, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { getAssetUrl, userAPI, servicePointsAPI } from "../../../services/api";

interface ProfileUser {
  id: number;
  full_name?: string;
  email?: string;
  phone?: string;
  member_id?: string;
  joined_date?: string;
  date_of_birth?: string;
  status?: string;
  profile_picture?: string | null;
}

export default function ProfilePage() {
  const [isEditing, setIsEditing] = useState(false);
  const [userId, setUserId] = useState<number | null>(null);
  const [joinedDate, setJoinedDate] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [status, setStatus] = useState("");
  const [profilePicture, setProfilePicture] = useState("");
  const [hasProfilePicture, setHasProfilePicture] = useState(false);
  const [isUploadingPicture, setIsUploadingPicture] = useState(false);
  const [isDeletingPicture, setIsDeletingPicture] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    memberId: "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [servicePoints, setServicePoints] = useState({
    total_earned: 0,
    total_spent: 0,
    balance: 0,
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyUserData = (user: ProfileUser) => {
    setUserId(user.id);
    setFormData({
      name: user.full_name || "",
      email: user.email || "",
      phone: user.phone || "",
      memberId: user.member_id || "",
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
    setJoinedDate(user.joined_date || "");
    setDateOfBirth(user.date_of_birth || "");
    setStatus(user.status || "");
    setProfilePicture(getAssetUrl(user.profile_picture));
    setHasProfilePicture(Boolean(user.profile_picture));
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const user = await userAPI.getMyProfile();
        applyUserData(user);

        const points = await servicePointsAPI.getMyPoints();
        setServicePoints({
          total_earned: points.total_earned || 0,
          total_spent: points.total_spent || 0,
          balance: points.balance || 0,
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Gagal memuat profil.");
      }
    };

    loadProfile();
  }, []);

  const handleSave = async () => {
    try {
      if (!userId) {
        throw new Error("User ID not available");
      }

      if (formData.newPassword && !formData.currentPassword) {
        throw new Error("Password saat ini wajib diisi untuk mengganti password");
      }

      if (formData.newPassword && formData.newPassword.length < 8) {
        throw new Error("Password baru minimal 8 karakter");
      }

      if (formData.newPassword !== formData.confirmPassword) {
        throw new Error("Konfirmasi password tidak cocok");
      }

      const payload = {
        full_name: formData.name,
        phone: formData.phone,
      };
      const response = await userAPI.updateUser(userId, payload);

      if (formData.newPassword) {
        await userAPI.updateMyPassword(formData.currentPassword, formData.newPassword);
      }

      if (response?.user) {
        applyUserData(response.user as ProfileUser);
      }

      setFormData((prev) => ({
        ...prev,
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      }));
      setIsEditing(false);
      toast.success(formData.newPassword ? "Profil dan password berhasil diperbarui!" : "Profil berhasil diperbarui.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan profil.");
    }
  };

  const handleChoosePicture = () => {
    fileInputRef.current?.click();
  };

  const handlePictureChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = "";

    if (!selectedFile || !userId) {
      return;
    }

    if (!selectedFile.type.startsWith("image/")) {
      toast.error("Pilih file gambar yang valid.");
      return;
    }

    if (selectedFile.size > 2 * 1024 * 1024) {
      toast.error("Foto profil harus berukuran 2 MB atau kurang.");
      return;
    }

    try {
      setIsUploadingPicture(true);
      const response = await userAPI.uploadProfilePicture(userId, selectedFile);

      if (response?.user) {
        applyUserData(response.user as ProfileUser);
      } else if (response?.profile_picture) {
        setProfilePicture(getAssetUrl(response.profile_picture as string));
        setHasProfilePicture(true);
      }

      toast.success(hasProfilePicture ? "Foto profil berhasil diperbarui!" : "Foto profil berhasil diunggah!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengunggah foto profil.");
    } finally {
      setIsUploadingPicture(false);
    }
  };

  const handleDeletePicture = async () => {
    try {
      if (!userId) {
        throw new Error("User ID not available");
      }

      setIsDeletingPicture(true);
      const response = await userAPI.deleteProfilePicture(userId);

      if (response?.user) {
        applyUserData(response.user as ProfileUser);
      } else {
        setProfilePicture("");
        setHasProfilePicture(false);
      }

      toast.success("Foto profil berhasil dihapus!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus foto profil.");
    } finally {
      setIsDeletingPicture(false);
    }
  };

  const avatarFallback = formData.name
    .split(" ")
    .filter(Boolean)
    .map((name) => name[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const formatDisplayDate = (value?: string) => {
    if (!value) {
      return "-";
    }

    const parsedDate = new Date(value);
    if (Number.isNaN(parsedDate.getTime())) {
      return value;
    }

    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Bangkok",
    }).format(parsedDate);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setFormData((prev) => ({
      ...prev,
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    }));
  };

  return (
    <div className="space-y-4 overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-bold text-[#8B2500] sm:text-3xl">Profil Saya</h1>
        <p className="text-gray-600 mt-1">Kelola informasi pribadi Anda</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="bg-white rounded-xl shadow-md border-amber-100">
          <CardContent className="p-5 sm:p-6">
            <div className="flex flex-col items-center text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePictureChange}
              />

              <Avatar className="mb-4 h-24 w-24 bg-[#F4A024]">
                <AvatarImage src={profilePicture} alt={formData.name || "Profile picture"} className="object-cover" />
                <AvatarFallback className="text-2xl font-bold text-white">
                  {avatarFallback || "U"}
                </AvatarFallback>
              </Avatar>

              <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  onClick={handleChoosePicture}
                  disabled={isUploadingPicture || isDeletingPicture}
                  className="bg-[#F4A024] text-white hover:bg-[#d68d1f]"
                >
                  {isUploadingPicture ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  {hasProfilePicture ? "Ganti Foto" : "Unggah Foto"}
                </Button>

                {hasProfilePicture && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isUploadingPicture || isDeletingPicture}
                        className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        {isDeletingPicture ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        Hapus
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus foto profil?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Foto profil akan dihapus dan avatar akan kembali ke inisial nama.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={handleDeletePicture}
                          className="bg-red-600 text-white hover:bg-red-700"
                        >
                          Hapus
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>

              <p className="mb-4 text-xs text-gray-500">Format JPG, PNG, GIF, atau WebP. Maksimal 2 MB.</p>
              <h2 className="text-xl font-bold text-[#8B2500]">{formData.name}</h2>
              <p className="mt-1 text-sm text-gray-600">{formData.memberId}</p>

              <div className="mt-4 w-full space-y-2">
                <div className="flex items-center justify-center gap-2 break-all text-center text-sm text-gray-600">
                  <Mail className="h-4 w-4 text-[#F4A024]" />
                  <span>{formData.email}</span>
                </div>
                <div className="flex items-center justify-center gap-2 break-all text-center text-sm text-gray-600">
                  <Phone className="h-4 w-4 text-[#F4A024]" />
                  <span>{formData.phone}</span>
                </div>
              </div>

              <div className="mt-6 w-full border-t border-amber-100 pt-6">
                <div className="grid grid-cols-1 gap-4 text-center sm:grid-cols-2">
                  <div>
                    <p className="text-2xl font-bold text-[#8B2500]">{servicePoints.balance}</p>
                    <p className="text-xs text-gray-600">Saldo Poin</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[#8B2500]">{servicePoints.total_earned}</p>
                    <p className="text-xs text-gray-600">Total Diperoleh</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 text-center">
                  <div>
                    <p className="text-sm text-gray-600">
                      Total Digunakan: <span className="font-medium text-[#8B2500]">{servicePoints.total_spent}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white rounded-xl shadow-md border-amber-100 lg:col-span-2">
          <CardHeader className="border-b border-amber-100">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-[#8B2500]">Informasi Pribadi</CardTitle>
              {!isEditing ? (
                <Button
                  onClick={() => setIsEditing(true)}
                  variant="outline"
                  className="border-[#F4A024] text-[#F4A024] hover:bg-amber-50"
                >
                  <Edit2 className="mr-2 h-4 w-4" />
                  Edit Profil
                </Button>
              ) : (
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button
                    onClick={handleCancelEdit}
                    variant="outline"
                    className="border-gray-300"
                  >
                    Batal
                  </Button>
                  <Button
                    onClick={handleSave}
                    className="bg-[#F4A024] text-white hover:bg-[#d68d1f]"
                  >
                    <Save className="mr-2 h-4 w-4" />
                    Simpan Perubahan
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="space-y-1">
              <Label htmlFor="name" className="flex items-center gap-2 text-[#8B2500]">
                <User className="h-4 w-4" />
                Nama Lengkap
              </Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange("name", e.target.value)}
                disabled={!isEditing}
                className="border-amber-200 focus:border-[#F4A024] disabled:bg-[#F6F4EC] disabled:text-gray-700"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="email" className="flex items-center gap-2 text-[#8B2500]">
                <Mail className="h-4 w-4" />
                Alamat Email
              </Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                disabled
                className="border-amber-200 bg-[#F6F4EC] text-gray-700"
              />
              <p className="text-xs text-gray-500">Email login tidak dapat diubah dari halaman profil.</p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="phone" className="flex items-center gap-2 text-[#8B2500]">
                <Phone className="h-4 w-4" />
                Phone Number
              </Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone}
                onChange={(e) => handleInputChange("phone", e.target.value)}
                disabled={!isEditing}
                className="border-amber-200 focus:border-[#F4A024] disabled:bg-[#F6F4EC] disabled:text-gray-700"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="memberId" className="flex items-center gap-2 text-[#8B2500]">
                <IdCard className="h-4 w-4" />
                Member ID
              </Label>
              <Input
                id="memberId"
                value={formData.memberId}
                disabled
                className="cursor-not-allowed border-amber-200 bg-gray-100 text-gray-600"
              />
              <p className="text-xs text-gray-500">Member ID cannot be changed</p>
            </div>

            {isEditing && (
              <div className="rounded-xl border border-amber-200 bg-[#FFFCF5] p-4">
                <h3 className="mb-3 text-sm font-semibold text-[#8B2500]">Ganti Password</h3>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <Label htmlFor="currentPassword" className="flex items-center gap-2 text-[#8B2500]">
                      <Lock className="h-4 w-4" />
                      Password Saat Ini
                    </Label>
                    <Input
                      id="currentPassword"
                      type="password"
                      value={formData.currentPassword}
                      onChange={(e) => handleInputChange("currentPassword", e.target.value)}
                      placeholder="Wajib diisi jika ingin mengganti password"
                      className="border-amber-200 focus:border-[#F4A024]"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="newPassword" className="flex items-center gap-2 text-[#8B2500]">
                      <Lock className="h-4 w-4" />
                      Password Baru
                    </Label>
                    <Input
                      id="newPassword"
                      type="password"
                      value={formData.newPassword}
                      onChange={(e) => handleInputChange("newPassword", e.target.value)}
                      placeholder="Kosongkan jika tidak ingin mengubah password"
                      className="border-amber-200 focus:border-[#F4A024]"
                    />
                    <p className="text-xs text-gray-500">Minimal 8 karakter dan membutuhkan password saat ini.</p>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="confirmPassword" className="flex items-center gap-2 text-[#8B2500]">
                      <Lock className="h-4 w-4" />
                      Konfirmasi Password Baru
                    </Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={formData.confirmPassword}
                      onChange={(e) => handleInputChange("confirmPassword", e.target.value)}
                      placeholder="Ulangi password baru"
                      className="border-amber-200 focus:border-[#F4A024]"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-amber-100 pt-6">
              <h3 className="mb-3 text-sm font-semibold text-[#8B2500]">Detail Keanggotaan</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs text-gray-600">Joined Date</p>
                  <p className="text-sm font-medium text-[#8B2500]">{formatDisplayDate(joinedDate)}</p>
                </div>
                <div className="rounded-lg bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs text-gray-600">Membership Status</p>
                  <p className="text-sm font-medium text-green-700">{status || "Active"}</p>
                </div>
                <div className="rounded-lg bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs text-gray-600">Birthday</p>
                  <p className="text-sm font-medium text-[#8B2500]">{formatDisplayDate(dateOfBirth)}</p>
                </div>
                <div className="rounded-lg bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs text-gray-600">Last Activity</p>
                  <p className="text-sm font-medium text-[#8B2500]">Ikuti ringkasan terbaru di Dashboard Member</p>
                </div>
                <div className="rounded-lg bg-[#F6F4EC] p-4">
                  <p className="mb-1 text-xs text-gray-600">Membership Type</p>
                  <p className="text-sm font-medium text-[#8B2500]">Member PTIJS</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
