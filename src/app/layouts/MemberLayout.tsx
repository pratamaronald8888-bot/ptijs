import { Outlet, NavLink, useNavigate, useLocation } from "react-router";
import {
  LayoutDashboard,
  Calendar,
  QrCode,
  CalendarDays,
  Flame,
  User,
  LogOut,
  Award,
  Menu,
  X,
  Heart,
  Bell,
  ImagePlus,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../components/ui/button";
import { authAPI, notificationAPI } from "../../services/api";
import { formatAppDateTime } from "../lib/app-date-time";
import { subscribeAnnouncementsUpdates, subscribeDonationsUpdates } from "../lib/content-sync";
import { countUnreadNotifications, markNotificationsSeen } from "../lib/notification-state";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { useCurrentUserProfile } from "../lib/current-user";

interface NotificationItem {
  id: string;
  type: "announcement" | "donor_reminder" | string;
  title: string;
  message: string;
  created_at: string;
}

const formatDateTime = (value?: string | null) => {
  return formatAppDateTime(value);
};

export default function MemberLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationCount, setNotificationCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const navigate = useNavigate();
  const location = useLocation();
  const notificationRef = useRef<HTMLDivElement | null>(null);
  const currentUser = useCurrentUserProfile();

  const handleLogout = () => {
    authAPI.logout();
    navigate("/login", { replace: true });
  };

  const navItems = [
    { icon: LayoutDashboard, label: "Dashboard", path: "/member" },
    { icon: Calendar, label: "Attendance", path: "/member/attendance" },
    { icon: QrCode, label: "Scan QR", path: "/member/scan-qr" },
    { icon: CalendarDays, label: "Events", path: "/member/events" },
    { icon: ImagePlus, label: "Community", path: "/member/community" },
    { icon: Flame, label: "Sadhu Streak", path: "/member/streaks" },
    { icon: Award, label: "Service Points", path: "/member/service-points" },
    { icon: Heart, label: "Donations", path: "/member/donations" },
    { icon: Bell, label: "Notifications", path: "/member/notifications" },
    { icon: User, label: "Profile", path: "/member/profile" },
  ];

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

    const unsubscribeAnnouncements = subscribeAnnouncementsUpdates(() => {
      void loadNotifications();
    });

    const unsubscribeDonations = subscribeDonationsUpdates(() => {
      void loadNotifications();
    });

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      unsubscribeAnnouncements();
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

  const handleOpenNotificationsPage = () => {
    markNotificationsSeen();
    setNotificationCount(0);
    setNotificationOpen(false);
    navigate("/member/notifications");
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F6F4EC]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-screen w-72 max-w-[88vw] bg-white shadow-lg transform transition-transform duration-300 lg:w-64 lg:max-w-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="border-b border-gray-200 p-5 lg:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000]">
                  <svg
                    className="h-6 w-6 text-white"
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
                  <p className="text-xs text-gray-600">Member Portal</p>
                </div>
              </div>
              <button
                className="lg:hidden text-gray-600"
                onClick={() => setSidebarOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto p-4">
            <div className="space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === "/member"}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center space-x-3 rounded-xl px-4 py-3 transition-colors ${
                      isActive
                        ? "bg-gradient-to-r from-[#F4A024] to-[#d88e1f] text-white shadow-md"
                        : "text-gray-700 hover:bg-gray-100"
                    }`
                  }
                >
                  <item.icon size={20} />
                  <span className="text-sm">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </nav>

          <div className="border-t border-gray-200 p-4">
            <button
              onClick={handleLogout}
              className="flex w-full items-center space-x-3 rounded-xl px-4 py-3 text-gray-700 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <LogOut size={20} />
              <span className="text-sm">Logout</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-64">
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
                    location.pathname.startsWith("/member/notifications") || notificationOpen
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
                          <h2 className="text-sm font-semibold text-[#8B2500]">Notifications</h2>
                          <p className="text-xs text-gray-500">5 notifikasi terbaru</p>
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
                          Belum ada notifikasi.
                        </div>
                      ) : (
                        latestNotifications.map((item) => (
                          <div key={item.id} className="border-b border-amber-50 px-4 py-4 last:border-b-0">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
                                  {item.type === "donor_reminder" ? "Reminder Donor" : "Announcement"}
                                </p>
                                <p className="mt-1 break-words text-sm font-semibold text-[#8B2500]">
                                  {item.title}
                                </p>
                                <p className="mt-1 break-words text-xs leading-5 text-gray-600">
                                  {item.message}
                                </p>
                              </div>
                              <span className="shrink-0 text-[11px] text-gray-400">
                                {formatDateTime(item.created_at)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="border-t border-amber-100 p-3">
                      <Button
                        type="button"
                        onClick={handleOpenNotificationsPage}
                        className="w-full rounded-xl bg-[#F4A024] text-white hover:bg-[#d88e1f]"
                      >
                        Lihat Semua Notifikasi
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="hidden min-w-0 text-right sm:block">
                <p className="text-xs text-gray-700 sm:text-sm">Welcome back,</p>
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

        <div className="h-16 shrink-0 sm:h-20 lg:h-24" />
        <main className="responsive-page min-w-0 flex-1 overflow-x-hidden p-3 sm:p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
