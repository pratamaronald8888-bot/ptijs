import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Card } from "../../components/ui/card";
import { Lock, Mail, User, Phone, Loader2, Calendar } from "lucide-react";
import { toast } from "sonner";
import { authAPI } from "../../../services/api";

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MIN_MEMBER_AGE = 5;
const MAX_MEMBER_AGE = 120;

const validateBirthDateInput = (value: string) => {
  const normalizedValue = value.trim();

  if (!normalizedValue) {
    return "Tanggal lahir wajib diisi.";
  }

  if (!DATE_ONLY_PATTERN.test(normalizedValue)) {
    return "Tanggal lahir tidak valid.";
  }

  const [year, month, day] = normalizedValue.split("-").map(Number);
  const birthDate = new Date(Date.UTC(year, month - 1, day));
  const isSameDate =
    birthDate.getUTCFullYear() === year &&
    birthDate.getUTCMonth() === month - 1 &&
    birthDate.getUTCDate() === day;

  if (!isSameDate) {
    return "Tanggal lahir tidak valid.";
  }

  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  if (birthDate.getTime() > todayUtc.getTime()) {
    return "Tanggal lahir tidak boleh di masa depan.";
  }

  let age = todayUtc.getUTCFullYear() - birthDate.getUTCFullYear();
  const hasBirthdayPassed =
    todayUtc.getUTCMonth() > birthDate.getUTCMonth() ||
    (todayUtc.getUTCMonth() === birthDate.getUTCMonth() && todayUtc.getUTCDate() >= birthDate.getUTCDate());

  if (!hasBirthdayPassed) {
    age -= 1;
  }

  if (age < MIN_MEMBER_AGE) {
    return `Umur minimal ${MIN_MEMBER_AGE} tahun untuk membuat akun member.`;
  }

  if (age > MAX_MEMBER_AGE) {
    return "Tanggal lahir tidak masuk akal. Mohon periksa kembali.";
  }

  return null;
};

export default function LoginPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Sign In fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Sign Up fields
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [signUpEmail, setSignUpEmail] = useState("");
  const [signUpPassword, setSignUpPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const getSafePostLoginRoute = (role?: string) => {
    const from = (location.state as {
      from?: { pathname?: string; search?: string; hash?: string };
    } | null)?.from;

    const fallbackPath = authAPI.getHomeRoute(role);
    const requestedPathname = from?.pathname;

    if (!requestedPathname || requestedPathname === "/login") {
      return fallbackPath;
    }

    const isAllowedDashboardPath = role === "admin" && requestedPathname.startsWith("/dashboard");
    const isAllowedMemberPath = role === "member" && requestedPathname.startsWith("/member");
    const isAllowedPublicPath = requestedPathname === "/" || requestedPathname.startsWith("/gallery") || requestedPathname.startsWith("/events") || requestedPathname.startsWith("/donation");

    if (!isAllowedDashboardPath && !isAllowedMemberPath && !isAllowedPublicPath) {
      return fallbackPath;
    }

    return `${requestedPathname}${from?.search || ""}${from?.hash || ""}`;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    // Validate fields
    if (!identifier || !password) {
      toast.error("Mohon isi semua field.");
      return;
    }

    setIsLoading(true);
    try {
      const loginData = await authAPI.login(identifier, password);
      toast.success("Login berhasil.");
      navigate(getSafePostLoginRoute(loginData.user?.role), { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Login gagal.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation
    if (!fullName || !phone || !dateOfBirth || !signUpEmail || !signUpPassword || !confirmPassword) {
      toast.error("Mohon isi semua field.");
      return;
    }

    const birthDateError = validateBirthDateInput(dateOfBirth);
    if (birthDateError) {
      toast.error(birthDateError);
      return;
    }

    if (signUpPassword !== confirmPassword) {
      toast.error("Konfirmasi password tidak cocok.");
      return;
    }

    if (signUpPassword.length < 8) {
      toast.error("Password minimal 8 karakter.");
      return;
    }

    if (!/[a-z]/i.test(signUpPassword) || !/[0-9]/.test(signUpPassword)) {
      toast.error("Password harus mengandung minimal satu huruf dan satu angka.");
      return;
    }

    setIsLoading(true);
    try {
      await authAPI.register({
        email: signUpEmail,
        password: signUpPassword,
        full_name: fullName,
        phone,
        date_of_birth: dateOfBirth,
        role: "member", // Default to member role for registrations
      });
      
      toast.success("Akun berhasil dibuat. Silakan masuk.");
      setIsSignUp(false);
      resetSignUpForm();
      resetLoginForm();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Registrasi gagal.");
    } finally {
      setIsLoading(false);
    }
  };

  const resetSignUpForm = () => {
    setFullName("");
    setPhone("");
    setDateOfBirth("");
    setSignUpEmail("");
    setSignUpPassword("");
    setConfirmPassword("");
  };

  const resetLoginForm = () => {
    setIdentifier("");
    setPassword("");
  };

  const handleToggle = () => {
    setIsSignUp(!isSignUp);
    if (isSignUp) {
      resetSignUpForm();
    } else {
      resetLoginForm();
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center overflow-x-hidden bg-[#F6F4EC] px-4 py-6 sm:p-6">
      <Card className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-8">
        <div className="mb-6 text-center sm:mb-8">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] sm:h-20 sm:w-20">
            <svg
              className="h-10 w-10 text-white sm:h-12 sm:w-12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">
            {isSignUp ? "Buat Akun" : "Masuk"}
          </h1>
          <p className="text-sm text-gray-600 sm:text-base">Pemuda Tridharma Indonesia Jakarta Selatan</p>
        </div>

        {/* SIGN IN FORM */}
        {!isSignUp && (
          <form onSubmit={handleLogin} className="space-y-5 sm:space-y-6">
            <div>
              <Label htmlFor="identifier" className="text-gray-700 mb-2 block">
                Email / Username / Nomor Telepon
              </Label>
              <div className="relative">
                <Mail
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  placeholder="ptijaksel@gmail.com / petrisiaadmin / 088888888888"
                  required
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Contoh login: <span className="font-medium">ptijaksel@gmail.com</span>, <span className="font-medium">petrisiaadmin</span>, atau <span className="font-medium">088888888888</span>.
              </p>
            </div>

            <div>
              <Label htmlFor="password" className="text-gray-700 mb-2 block">
                Password
              </Label>
              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="min-h-12 w-full rounded-xl bg-[#F4A024] py-5 text-base text-white hover:bg-[#d88e1f] disabled:cursor-not-allowed disabled:opacity-70 sm:py-6 sm:text-lg"
            >
              {isLoading ? (
                <>
                  <Loader2 className="inline mr-2 h-4 w-4 animate-spin" />
                  Sedang masuk...
                </>
              ) : (
                "Masuk"
              )}
            </Button>
          </form>
        )}

        {/* SIGN UP FORM */}
        {isSignUp && (
          <form onSubmit={handleSignUp} className="space-y-5 sm:space-y-6">
            <div>
              <Label htmlFor="fullName" className="text-gray-700 mb-2 block">
                Nama Lengkap
              </Label>
              <div className="relative">
                <User
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  placeholder="John Dharma"
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="phone" className="text-gray-700 mb-2 block">
                Nomor Telepon
              </Label>
              <div className="relative">
                <Phone
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  placeholder="+62 812 3456 7890"
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="dateOfBirth" className="text-gray-700 mb-2 block">
                Tanggal Lahir
              </Label>
              <div className="relative">
                <Calendar
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="dateOfBirth"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  required
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Tanggal lahir digunakan untuk membantu admin melihat ulang tahun anggota terdekat.
              </p>
            </div>

            <div>
              <Label htmlFor="signUpEmail" className="text-gray-700 mb-2 block">
                Alamat Email
              </Label>
              <div className="relative">
                <Mail
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="signUpEmail"
                  type="email"
                  value={signUpEmail}
                  onChange={(e) => setSignUpEmail(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  placeholder="admin@dharmaprabha.org"
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="signUpPassword" className="text-gray-700 mb-2 block">
                Password
              </Label>
              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="signUpPassword"
                  type="password"
                  value={signUpPassword}
                  onChange={(e) => setSignUpPassword(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  placeholder="••••••••"
                  required
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">Minimal 8 karakter, dengan setidaknya satu huruf dan satu angka.</p>
            </div>

            <div>
              <Label htmlFor="confirmPassword" className="text-gray-700 mb-2 block">
                Konfirmasi Password
              </Label>
              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  size={20}
                />
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-11 rounded-xl border-gray-300 pl-10 text-base focus:border-[#F4A024] focus:ring-[#F4A024]"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="min-h-12 w-full rounded-xl bg-[#F4A024] py-5 text-base text-white hover:bg-[#d88e1f] disabled:cursor-not-allowed disabled:opacity-70 sm:py-6 sm:text-lg"
            >
              {isLoading ? (
                <>
                  <Loader2 className="inline mr-2 h-4 w-4 animate-spin" />
                  Sedang membuat akun...
                </>
              ) : (
                "Buat Akun"
              )}
            </Button>
          </form>
        )}

        {/* TOGGLE SIGN IN / SIGN UP */}
        <div className="mt-6 text-center border-t border-gray-200 pt-6">
          <p className="text-gray-600 text-sm mb-3">
            {isSignUp ? "Sudah punya akun?" : "Belum punya akun?"}
          </p>
          <Button
            onClick={handleToggle}
            variant="outline"
            className="w-full rounded-xl border-[#F4A024] py-4 text-[#F4A024] hover:bg-amber-50 sm:py-5"
          >
            {isSignUp ? "Masuk Saja" : "Buat Akun Baru"}
          </Button>
        </div>

        <div className="mt-6 text-center">
          <Link
            to="/"
            className="text-[#F4A024] hover:text-[#d88e1f] text-sm transition-colors"
          >
            Kembali ke Website Publik
          </Link>
        </div>

        <div className="mt-6 rounded-xl bg-[#F6F4EC] p-4 sm:mt-8">
          <p className="text-xs text-gray-600 text-center">
            Gunakan akun yang sudah terdaftar. Login bisa memakai email, username, atau nomor telepon. Untuk nomor telepon, gunakan format seperti 088888888888.
          </p>
        </div>
      </Card>
    </div>
  );
}

