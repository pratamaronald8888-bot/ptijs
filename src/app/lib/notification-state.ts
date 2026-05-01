const getStorageKey = () => {
  try {
    const rawUser = sessionStorage.getItem("user") ?? localStorage.getItem("user");
    if (!rawUser) {
      return "ptijs-notifications-last-seen";
    }

    const user = JSON.parse(rawUser);
    const userId = user?.id;
    return userId ? `ptijs-notifications-last-seen:${userId}` : "ptijs-notifications-last-seen";
  } catch {
    return "ptijs-notifications-last-seen";
  }
};

export const getNotificationsLastSeenAt = (): string | null => {
  try {
    return localStorage.getItem(getStorageKey());
  } catch {
    return null;
  }
};

export const markNotificationsSeen = (date = new Date()) => {
  try {
    localStorage.setItem(getStorageKey(), date.toISOString());
  } catch {
    // ignore restricted storage mode
  }
};

export const countUnreadNotifications = <T extends { created_at?: string | null }>(items: T[]) => {
  const lastSeenAt = getNotificationsLastSeenAt();
  const lastSeenTime = lastSeenAt ? new Date(lastSeenAt).getTime() : 0;

  if (!lastSeenTime) {
    return items.length;
  }

  return items.filter((item) => {
    if (!item.created_at) {
      return false;
    }
    const createdTime = new Date(item.created_at).getTime();
    return Number.isFinite(createdTime) && createdTime > lastSeenTime;
  }).length;
};
