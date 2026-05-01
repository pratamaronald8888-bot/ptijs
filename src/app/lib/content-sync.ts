const buildKey = (type: "gallery" | "events" | "announcements" | "donations") => `ptijs-${type}-updated-at`;
const buildEventName = (type: "gallery" | "events" | "announcements" | "donations") => `ptijs:${type}-updated`;

const broadcastContentUpdated = (type: "gallery" | "events" | "announcements" | "donations") => {
  const timestamp = String(Date.now());

  try {
    localStorage.setItem(buildKey(type), timestamp);
  } catch {
    // Ignore storage errors in restricted browser modes.
  }

  window.dispatchEvent(new CustomEvent(buildEventName(type), { detail: { timestamp } }));
};

const subscribeContentUpdates = (
  type: "gallery" | "events" | "announcements" | "donations",
  callback: () => void
) => {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === buildKey(type)) {
      callback();
    }
  };

  const handleCustomEvent = () => callback();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(buildEventName(type), handleCustomEvent);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(buildEventName(type), handleCustomEvent);
  };
};

export const broadcastGalleryUpdated = () => broadcastContentUpdated("gallery");
export const subscribeGalleryUpdates = (callback: () => void) => subscribeContentUpdates("gallery", callback);

export const broadcastEventsUpdated = () => broadcastContentUpdated("events");
export const subscribeEventsUpdates = (callback: () => void) => subscribeContentUpdates("events", callback);

export const broadcastAnnouncementsUpdated = () => broadcastContentUpdated("announcements");
export const subscribeAnnouncementsUpdates = (callback: () => void) =>
  subscribeContentUpdates("announcements", callback);

export const broadcastDonationsUpdated = () => broadcastContentUpdated("donations");
export const subscribeDonationsUpdates = (callback: () => void) =>
  subscribeContentUpdates("donations", callback);
