import { Suspense, createElement, lazy, type ComponentType } from "react";
import { createBrowserRouter } from "react-router";

const AppRouterLayout = lazy(() => import("./layouts/AppRouterLayout"));
const PublicLayout = lazy(() => import("./layouts/PublicLayout"));
const DashboardLayout = lazy(() => import("./layouts/DashboardLayout"));
const MemberLayout = lazy(() => import("./layouts/MemberLayout"));
const ProtectedRoute = lazy(() => import("./components/auth/ProtectedRoute"));
const PublicOnlyRoute = lazy(() => import("./components/auth/PublicOnlyRoute"));
const Homepage = lazy(() => import("./pages/public/Homepage"));
const GalleryPage = lazy(() => import("./pages/public/GalleryPage"));
const EventsPage = lazy(() => import("./pages/public/EventsPage"));
const DonationPage = lazy(() => import("./pages/public/DonationPage"));
const DhammapadaHubPage = lazy(() => import("./pages/public/DhammapadaHubPage"));
const DhammapadaDailyPage = lazy(() => import("./pages/public/DhammapadaDailyPage"));
const DhammapadaChapterPage = lazy(() => import("./pages/public/DhammapadaChapterPage"));
const DhammapadaVersePage = lazy(() => import("./pages/public/DhammapadaVersePage"));
const DhammapadaSearchPage = lazy(() => import("./pages/public/DhammapadaSearchPage"));
const DhammapadaMyReflectionsPage = lazy(() => import("./pages/public/DhammapadaMyReflectionsPage"));
const DhammapadaBookmarksPage = lazy(() => import("./pages/public/DhammapadaBookmarksPage"));
const LoginPage = lazy(() => import("./pages/auth/LoginPage"));
const DashboardHome = lazy(() => import("./pages/dashboard/DashboardHome"));
const AdminAttendancePage = lazy(() => import("./pages/dashboard/AdminAttendancePage"));
const AttendanceAnalyticsPage = lazy(() => import("./pages/dashboard/AttendanceAnalyticsPage"));
const AdminMonitoringPage = lazy(() => import("./pages/dashboard/AdminMonitoringPage"));
const UsersPage = lazy(() => import("./pages/dashboard/UsersPage"));
const DonorManagementPage = lazy(() => import("./pages/dashboard/DonorManagementPage"));
const WhatsappBroadcastPage = lazy(() => import("./pages/dashboard/WhatsappBroadcastPage"));
const SettingsPage = lazy(() => import("./pages/dashboard/SettingsPage"));
const ContentManager = lazy(() => import("./pages/dashboard/ContentManager"));
const AdminDhammapadaLibraryPage = lazy(() => import("./pages/dashboard/dhammapada/AdminDhammapadaLibraryPage"));
const AdminDhammapadaPostNewPage = lazy(() => import("./pages/dashboard/dhammapada/AdminDhammapadaPostNewPage"));
const AdminDhammapadaPostEditPage = lazy(() => import("./pages/dashboard/dhammapada/AdminDhammapadaPostEditPage"));
const AdminDhammapadaModerationPage = lazy(() => import("./pages/dashboard/dhammapada/AdminDhammapadaModerationPage"));
const MemberDashboard = lazy(() => import("./pages/member/MemberDashboard"));
const AttendancePage = lazy(() => import("./pages/member/AttendancePage"));
const ScanQRPage = lazy(() => import("./pages/member/ScanQRPage"));
const MemberEventsPage = lazy(() => import("./pages/member/MemberEventsPage"));
const CommunityPage = lazy(() => import("./pages/member/CommunityPage"));
const ProfilePage = lazy(() => import("./pages/member/ProfilePage"));
const SadhuStreakPage = lazy(() => import("./pages/dashboard/SadhuStreakPage"));
const MemberSadhuStreakPage = lazy(() => import("./pages/member/SadhuStreakPage"));
const SadhuStreakGuidePage = lazy(() => import("./pages/member/SadhuStreakGuidePage"));
const AdminServicePointsPage = lazy(() => import("./pages/dashboard/ServicePointsPage"));
const MemberServicePointsPage = lazy(() => import("./pages/member/ServicePointsPage"));
const DonationsPage = lazy(() => import("./pages/member/DonationsPage"));
const NotificationsPage = lazy(() => import("./pages/member/NotificationsPage"));
const NotFound = lazy(() => import("./pages/NotFound"));

const RouteFallback = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#F6F4EC] px-4">
    <div className="rounded-2xl bg-white px-5 py-4 text-sm text-[#8B2500] shadow-md">
      Memuat halaman...
    </div>
  </div>
);

const withSuspense = (Component: ComponentType) => () => (
  <Suspense fallback={<RouteFallback />}>
    <Component />
  </Suspense>
);

export const router = createBrowserRouter([
  {
    Component: withSuspense(AppRouterLayout),
    children: [
      {
        path: "/",
        Component: withSuspense(PublicLayout),
        children: [
          { index: true, Component: withSuspense(Homepage) },
          { path: "gallery", Component: withSuspense(GalleryPage) },
          { path: "events", Component: withSuspense(EventsPage) },
          { path: "donation", Component: withSuspense(DonationPage) },
          { path: "dhammapada", Component: withSuspense(DhammapadaHubPage) },
          { path: "dhammapada/search", Component: withSuspense(DhammapadaSearchPage) },
          { path: "dhammapada/daily", Component: withSuspense(DhammapadaDailyPage) },
          { path: "dhammapada/chapter/:chapterNumber", Component: withSuspense(DhammapadaChapterPage) },
          { path: "dhammapada/verse/:verseNumber", Component: withSuspense(DhammapadaVersePage) },
        ],
      },
      {
        path: "/dhammapada/my-reflections",
        Component: () => createElement(withSuspense(ProtectedRoute), { allowedRoles: ["admin", "member"] }),
        children: [
          {
            Component: withSuspense(PublicLayout),
            children: [{ index: true, Component: withSuspense(DhammapadaMyReflectionsPage) }],
          },
        ],
      },
      {
        path: "/dhammapada/bookmarks",
        Component: () => createElement(withSuspense(ProtectedRoute), { allowedRoles: ["admin", "member"] }),
        children: [
          {
            Component: withSuspense(PublicLayout),
            children: [{ index: true, Component: withSuspense(DhammapadaBookmarksPage) }],
          },
        ],
      },
      {
        path: "/login",
        Component: withSuspense(PublicOnlyRoute),
        children: [{ index: true, Component: withSuspense(LoginPage) }],
      },
      {
        path: "/dashboard",
        Component: () => createElement(withSuspense(ProtectedRoute), { allowedRoles: ["admin"] }),
        children: [
          {
            Component: withSuspense(DashboardLayout),
            children: [
              { index: true, Component: withSuspense(DashboardHome) },
              { path: "attendance", Component: withSuspense(AdminAttendancePage) },
              { path: "attendance/analytics", Component: withSuspense(AttendanceAnalyticsPage) },
              { path: "monitoring", Component: withSuspense(AdminMonitoringPage) },
              { path: "sadhu-streak", Component: withSuspense(SadhuStreakPage) },
              { path: "service-points", Component: withSuspense(AdminServicePointsPage) },
              { path: "users", Component: withSuspense(UsersPage) },
              { path: "donors", Component: withSuspense(DonorManagementPage) },
              { path: "whatsapp", Component: withSuspense(WhatsappBroadcastPage) },
              { path: "content", Component: withSuspense(ContentManager) },
              { path: "settings", Component: withSuspense(SettingsPage) },
            ],
          },
        ],
      },
      {
        path: "/admin",
        Component: () => createElement(withSuspense(ProtectedRoute), { allowedRoles: ["admin"] }),
        children: [
          {
            Component: withSuspense(DashboardLayout),
            children: [
              { path: "dhammapada/library", Component: withSuspense(AdminDhammapadaLibraryPage) },
              { path: "dhammapada/posts/new", Component: withSuspense(AdminDhammapadaPostNewPage) },
              { path: "dhammapada/posts/:id/edit", Component: withSuspense(AdminDhammapadaPostEditPage) },
              { path: "dhammapada/moderation", Component: withSuspense(AdminDhammapadaModerationPage) },
            ],
          },
        ],
      },
      {
        path: "/member",
        Component: () => createElement(withSuspense(ProtectedRoute), { allowedRoles: ["member"] }),
        children: [
          {
            Component: withSuspense(MemberLayout),
            children: [
              { index: true, Component: withSuspense(MemberDashboard) },
              { path: "attendance", Component: withSuspense(AttendancePage) },
              { path: "scan-qr", Component: withSuspense(ScanQRPage) },
              { path: "events", Component: withSuspense(MemberEventsPage) },
              { path: "community", Component: withSuspense(CommunityPage) },
              { path: "profile", Component: withSuspense(ProfilePage) },
              { path: "streaks", Component: withSuspense(MemberSadhuStreakPage) },
              { path: "streaks/how-it-works", Component: withSuspense(SadhuStreakGuidePage) },
              { path: "service-points", Component: withSuspense(MemberServicePointsPage) },
              { path: "donations", Component: withSuspense(DonationsPage) },
              { path: "notifications", Component: withSuspense(NotificationsPage) },
            ],
          },
        ],
      },
      {
        path: "*",
        Component: withSuspense(NotFound),
      },
    ],
  },
]);
