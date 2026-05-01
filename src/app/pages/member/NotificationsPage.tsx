import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronRight, Loader2, Megaphone } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { getAssetUrl, notificationAPI } from "../../../services/api";
import { formatAppDateTime } from "../../lib/app-date-time";
import { subscribeAnnouncementsUpdates, subscribeDonationsUpdates } from "../../lib/content-sync";
import { markNotificationsSeen } from "../../lib/notification-state";
import { isVideoUrl } from "../../lib/media";
import { toast } from "sonner";

interface NotificationItem {
  id: string;
  type: "announcement" | "donor_reminder" | string;
  title: string;
  message: string;
  summary?: string;
  content?: string;
  cover_image?: string;
  created_at: string;
  source_id?: number | string;
  metadata?: Record<string, unknown> | null;
}

const formatDateTime = (value?: string | null) => {
  return formatAppDateTime(value);
};

const getNotificationTone = (type: string) => {
  if (type === "donor_reminder") {
    return {
      icon: Megaphone,
      badge: "Reminder Donor",
      badgeClass: "bg-red-50 text-red-700 border-red-100",
      iconClass: "text-red-500",
    };
  }

  return {
    icon: Megaphone,
    badge: "Announcement",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-100",
    iconClass: "text-amber-500",
  };
};

export default function NotificationsPage() {
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [selectedNotification, setSelectedNotification] = useState<NotificationItem | null>(null);

  const getNotificationImageUrl = (item?: NotificationItem | null) => {
    if (!item || item.type !== "announcement") return "";
    const coverImage =
      item.cover_image ||
      (typeof item.metadata?.cover_image === "string" ? item.metadata.cover_image : "");
    return getAssetUrl(coverImage);
  };

  const isNotificationVideo = (item?: NotificationItem | null) => {
    if (!item || item.type !== "announcement") return false;
    const mediaType = typeof item.metadata?.media_type === "string" ? item.metadata.media_type : "";
    const assetUrl = getNotificationImageUrl(item);
    return mediaType === "video" || isVideoUrl(assetUrl);
  };

  const selectedSummary = useMemo(() => {
    if (!selectedNotification) return "";
    if (selectedNotification.type !== "announcement") {
      return selectedNotification.message?.trim() || "";
    }

    const summary = selectedNotification.summary?.trim();
    if (summary) return summary;
    return "";
  }, [selectedNotification]);

  const selectedContent = useMemo(() => {
    if (!selectedNotification) return "";
    if (selectedNotification.type !== "announcement") {
      return selectedNotification.message?.trim() || "";
    }

    const content = selectedNotification.content?.trim();
    if (content) return content;

    return "";
  }, [selectedNotification]);

  const selectedImageUrl = useMemo(
    () => getNotificationImageUrl(selectedNotification),
    [selectedNotification],
  );

  const loadNotifications = async (options: { silent?: boolean } = {}) => {
    try {
      if (!options.silent) {
        setLoading(true);
      }
      const data = await notificationAPI.getMyNotifications();
      setNotifications(Array.isArray(data) ? data : []);
    } catch (error) {
      if (!options.silent) {
        toast.error(error instanceof Error ? error.message : "Gagal memuat notifikasi");
      }
    } finally {
      if (!options.silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadNotifications();
    markNotificationsSeen();
  }, []);

  useEffect(() => {
    const unsubscribeAnnouncements = subscribeAnnouncementsUpdates(() => {
      void loadNotifications({ silent: true });
    });
    const unsubscribeDonations = subscribeDonationsUpdates(() => {
      void loadNotifications({ silent: true });
    });

    return () => {
      unsubscribeAnnouncements();
      unsubscribeDonations();
    };
  }, []);

  useEffect(() => {
    const handleRefresh = () => {
      if (document.visibilityState === "visible") {
        void loadNotifications({ silent: true });
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications({ silent: true });
      }
    }, 10000);

    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleRefresh);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleRefresh);
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 overflow-x-hidden">
        <Card className="p-8 text-center text-gray-500">
          <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin" />
          Memuat notifikasi...
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      <div>
        <h1 className="mb-2 text-2xl text-[#8B0000] sm:text-3xl">Notifications</h1>
        <p className="max-w-3xl text-sm text-gray-600 sm:text-base">
          Announcement terbaru dan reminder donor akan muncul di sini.
        </p>
      </div>

      {notifications.length === 0 ? (
        <Card className="rounded-2xl border border-dashed border-amber-100 p-8 text-center text-sm text-gray-500">
          Belum ada notifikasi untuk sekarang.
        </Card>
      ) : (
        <div className="space-y-4">
          {notifications.map((item) => {
            const tone = getNotificationTone(item.type);
            const Icon = tone.icon;
            const itemImageUrl = getNotificationImageUrl(item);
            const itemIsVideo = isNotificationVideo(item);

            return (
              <Card
                key={item.id}
                className="rounded-2xl border-amber-100 p-5 shadow-sm transition hover:border-amber-200 hover:shadow-md sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedNotification(item)}
                    className="flex min-w-0 flex-1 gap-4 text-left"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF4DD]">
                      <Icon className={`h-6 w-6 ${tone.iconClass}`} />
                    </div>
                    <div className="min-w-0">
                      <div className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${tone.badgeClass}`}>
                        {tone.badge}
                      </div>
                      <h2 className="mt-3 break-words text-lg font-semibold text-[#8B0000]">
                        {item.title}
                      </h2>
                      <p className="mt-2 break-words text-sm leading-6 text-gray-600">
                        {item.type === "announcement"
                          ? item.summary?.trim() || item.message || "-"
                          : item.message || "-"}
                      </p>
                      {itemImageUrl ? (
                        <div className="mt-4 overflow-hidden rounded-2xl border border-amber-100 bg-[#FCFAF3]">
                          {itemIsVideo ? (
                            <video
                              src={itemImageUrl}
                              className="h-40 w-full object-cover"
                              controls
                              preload="metadata"
                            />
                          ) : (
                            <img
                              src={itemImageUrl}
                              alt={item.title}
                              className="h-40 w-full object-cover"
                              loading="lazy"
                            />
                          )}
                        </div>
                      ) : null}
                      <div className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-amber-700">
                        Lihat detail
                        <ChevronRight className="h-4 w-4" />
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2 text-xs text-gray-500">
                    <CalendarDays className="h-4 w-4" />
                    <span>{formatDateTime(item.created_at)}</span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!selectedNotification} onOpenChange={(open) => !open && setSelectedNotification(null)}>
        <DialogContent className="flex max-h-[85vh] w-[calc(100vw-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-[#8B0000]">
              {selectedNotification?.title || "Detail Notifikasi"}
            </DialogTitle>
            <DialogDescription>
              {selectedNotification ? formatDateTime(selectedNotification.created_at) : "-"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 overflow-y-auto pr-1 text-sm text-gray-700">
            {selectedImageUrl ? (
              <div className="overflow-hidden rounded-2xl border border-amber-100 bg-[#FCFAF3]">
                {isNotificationVideo(selectedNotification) ? (
                  <video
                    src={selectedImageUrl}
                    className="max-h-[320px] w-full object-cover"
                    controls
                    preload="metadata"
                  />
                ) : (
                  <img
                    src={selectedImageUrl}
                    alt={selectedNotification?.title || "Gambar pengumuman"}
                    className="max-h-[320px] w-full object-cover"
                  />
                )}
              </div>
            ) : null}

            <div className="rounded-2xl bg-amber-50/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                Ringkasan
              </p>
              <p className="mt-2 whitespace-pre-wrap leading-6 text-gray-700">
                {selectedNotification?.type === "announcement"
                  ? selectedSummary || "-"
                  : selectedNotification?.message || "-"}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-100 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8B0000]">
                {selectedNotification?.type === "announcement" ? "Isi Pengumuman" : "Detail Notifikasi"}
              </p>
              <p className="mt-2 whitespace-pre-wrap leading-7 text-gray-700">
                {selectedContent || "-"}
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
