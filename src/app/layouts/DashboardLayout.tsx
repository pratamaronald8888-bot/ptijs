import { Outlet, Link, useLocation, useNavigate } from "react-router";
import {
  LayoutDashboard,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  FileText,
  UserCheck,
  Flame,
  Award,
  HeartHandshake,
  BarChart3,
  Activity,
  Bell,
  BookHeart,
  MessageCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { authAPI, notificationAPI } from "../../services/api";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { useCurrentUserProfile } from "../lib/current-user";
import { Button } from "../components/ui/button";
import { formatAppDateTime } from "../lib/app-date-time";
import { countUnreadNotifications, markNotificationsSeen } from "../lib/notification-state";
import { subscribeDonationsUpdates } from "../lib/content-sync";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  created_at: string;
}

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const location = useLocation();
  const navigate = useNavigate();
  const notificationRef = useRef<HTMLDivElement | null>(null);
  const currentUser = useCurrentUserProfile();

  const navItems = [
    { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard, matchPrefixes: ["/dashboard"] },
    { path: "/dashboard/attendance", label: "Kehadiran", icon: UserCheck, matchPrefixes: ["/dashboard/attendance"] },
    { path: "/dashboard/attendance/analytics", label: "Analitik Kehadiran", icon: BarChart3, matchPrefixes: ["/dashboard/attendance/analytics"] },
    { path: "/dashboard/monitoring", label: "Monitoring", icon: Activity, matchPrefixes: ["/dashboard/monitoring"] },
    { path: "/dashboard/sadhu-streak", label: "Sadhu Streak", icon: Flame, matchPrefixes: ["/dashboard/sadhu-streak"] },
    { path: "/dashboard/service-points", label: "Poin Pelayanan", icon: Award, matchPrefixes: ["/dashboard/service-points"] },
    { path: "/dashboard/donors", label: "Manajemen Donatur", icon: HeartHandshake, matchPrefixes: ["/dashboard/donors"] },
    { path: "/dashboard/whatsapp", label: "WhatsApp", icon: MessageCircle, matchPrefixes: ["/dashboard/whatsapp"] },
    { path: "/dashboard/users", label: "Pengguna", icon: Users, matchPrefixes: ["/dashboard/users"] },
    { path: "/dashboard/content", label: "Manajer Konten", icon: FileText, matchPrefixes: ["/dashboard/content"] },
    { path: "/admin/dhammapada/library", label: "Dhammapada", icon: BookHeart, matchPrefixes: ["/admin/dhammapada"] },
    { path: "/dashboard/settings", label: "Pengaturan", icon: Settings, matchPrefixes: ["/dashboard/settings"] },
  ];

  const activePath =
    [...navItems]
      .sort((left, right) => right.path.length - left.path.length)
      .find((item) =>
        (item.matchPrefixes || [item.path]).some((prefix) =>
          prefix === "/dashboard"
            ? location.pathname === "/dashboard"
            : location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)
        )
      )?.path || "/dashboard";

  const isActive = (path: string) => activePath === path;

  const handleLogout = () => {
    authAPI.logout();
    navigate("/login", { replace: true });
  };

  const latestNotifications = useMemo(() => notifications.slice(0, 5), [notifications]);

  useEffect(() => {
    const loadNotifications = async () => {
      try {
        const nextNotifications = await notificationAPI.getMyNotifications();
        const safeNotifications = Array.isArray(nextNotifications) ? nextNotifications : [];
        setNotifications(safeNotifications);
        setNotificationCount(countUnreadNotifications(safeNotifications));
      } catch {
        // Keep header stable even if notifications fail.
      }
    };

    void loadNotifications();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }, 10000);

    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    };

    const unsubscribeDonations = subscribeDonationsUpdates(() => {
      void loadNotifications();
    });

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      unsubscribeDonations();
    };
  }, []);

  useEffect(() => {
    if (!notificationOpen) {
      return;
    }

    markNotificationsSeen();
    setNotificationCount(0);
  }, [notificationOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) {
        setNotificationOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleOpenDonorOperations = () => {
    markNotificationsSeen();
    setNotificationCount(0);
    setNotificationOpen(false);
    navigate("/dashboard/donors");
  };

  const getNotificationLabel = (type: string) => {
    if (type === "admin_donor_request") {
      return "Pengajuan Donatur";
    }
    if (type === "admin_donation_appeal") {
      return "Banding Donasi";
    }
    if (type === "admin_donation_submission") {
      return "Bukti Transfer";
    }
    return "Notifikasi Admin";
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F6F4EC]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-50 h-screen w-72 max-w-[88vw] bg-white shadow-lg transform transition-transform duration-300 lg:w-64 lg:max-w-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="border-b border-gray-200 p-5 lg:p-6">
            <div className="flex items-center justify-between">
              <Link to="/dashboard" className="flex items-center space-x-2">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] flex items-center justify-center">
                  <svg
                    className="w-6 h-6 text-white"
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
                <div>
                  <h2 className="text-sm text-[#8B0000]">Pemuda Tridharma Indonesia Jakarta Selatan</h2>
                  <p className="text-xs text-gray-600">Admin Panel</p>
                </div>
              </Link>
              <button
                className="lg:hidden text-gray-600"
                onClick={() => setSidebarOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto p-4">
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center space-x-3 px-4 py-3 rounded-xl transition-colors ${
                      isActive(item.path)
                        ? "bg-gradient-to-r from-[#F4A024] to-[#d88e1f] text-white shadow-md"
                        : "text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <Icon size={20} />
                    <span className="text-sm">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* Logout */}
          <div className="p-4 border-t border-gray-200">
            <button
              onClick={handleLogout}
              className="flex items-center space-x-3 px-4 py-3 w-full rounded-xl text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors"
            >
              <LogOut size={20} />
              <span className="text-sm">Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top Bar */}
        <header className="fixed left-0 right-0 top-0 z-30 bg-white shadow-sm lg:left-64">
          <div className="flex h-16 items-center justify-between gap-3 px-3 py-3 sm:h-20 sm:px-4 lg:h-24 lg:px-8">
            <button
              className="shrink-0 rounded-xl p-2 text-gray-600 transition hover:bg-amber-50 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi"
            >
              <Menu size={24} />
            </button>
            <div className="ml-auto flex min-w-0 items-center space-x-3 sm:space-x-4">
              <div className="relative" ref={notificationRef}>
                <button
                  type="button"
                  onClick={() => setNotificationOpen((current) => !current)}
                  className={`relative rounded-xl p-2.5 transition sm:p-3 ${
                    location.pathname.startsWith("/dashboard/donors") || notificationOpen
                      ? "bg-amber-100 text-[#8B2500]"
                      : "bg-white text-gray-700 shadow-sm"
                  }`}
                >
                  <Bell className="h-5 w-5" />
                  {notificationCount > 0 ? (
                    <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
                      {notificationCount > 9 ? "9+" : notificationCount}
                    </span>
                  ) : null}
                </button>

                {notificationOpen ? (
                  <div className="fixed left-3 right-3 top-20 z-50 overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+12px)] sm:w-[min(92vw,380px)]">
                    <div className="border-b border-amber-100 px-4 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h2 className="text-sm font-semibold text-[#8B2500]">Notifikasi Admin</h2>
                          <p className="text-xs text-gray-500">Update operasional terbaru</p>
                        </div>
                        {notificationCount > 0 ? (
                          <span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-600">
                            {notificationCount} unread
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="max-h-[360px] overflow-y-auto">
                      {latestNotifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-sm text-gray-500">
                          Belum ada notifikasi admin.
                        </div>
                      ) : (
                        latestNotifications.map((item) => (
                          <div key={item.id} className="border-b border-amber-50 px-4 py-4 last:border-b-0">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
                                  {getNotificationLabel(item.type)}
                                </p>
                                <p className="mt-1 break-words text-sm font-semibold text-[#8B2500]">
                                  {item.title}
                                </p>
                                <p className="mt-1 break-words text-xs leading-5 text-gray-600">
                                  {item.message}
                                </p>
                              </div>
                              <span className="shrink-0 text-[11px] text-gray-400">
                                {formatAppDateTime(item.created_at)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="border-t border-amber-100 p-3">
                      <Button
                        type="button"
                        onClick={handleOpenDonorOperations}
                        className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                      >
                        Buka Manajemen Donatur
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="hidden min-w-0 text-right sm:block">
                <p className="text-xs text-gray-700 sm:text-sm">Selamat datang kembali,</p>
                <p className="truncate text-xs text-gray-500">{currentUser.fullName}</p>
              </div>
              <Avatar className="h-9 w-9 shrink-0 border border-amber-100 sm:h-10 sm:w-10">
                <AvatarImage src={currentUser.profilePictureUrl} alt={currentUser.fullName} className="object-cover" />
                <AvatarFallback className="bg-gradient-to-br from-[#F4A024] to-[#8B0000] text-white">
                  {currentUser.initials}
                </AvatarFallback>
              </Avatar>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="h-16 shrink-0 sm:h-20 lg:h-24" />
        <main className="responsive-page min-w-0 flex-1 overflow-x-hidden p-3 sm:p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
