import { useEffect, useState } from "react";
import { AUTH_STORAGE_EVENT, authAPI, getAssetUrl, userAPI } from "../../services/api";

type StoredUser = {
  id?: number;
  full_name?: string;
  role?: string;
  profile_picture?: string | null;
};

export type CurrentUserProfile = {
  id: number | null;
  fullName: string;
  role: string;
  profilePictureUrl: string;
  initials: string;
};

const getInitials = (name?: string | null) =>
  String(name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";

const mapStoredUser = (storedUser?: StoredUser | null): CurrentUserProfile => ({
  id: typeof storedUser?.id === "number" ? storedUser.id : null,
  fullName: String(storedUser?.full_name || "").trim() || "Pengguna",
  role: String(storedUser?.role || "").trim() || "member",
  profilePictureUrl: getAssetUrl(storedUser?.profile_picture || ""),
  initials: getInitials(storedUser?.full_name),
});

export const useCurrentUserProfile = () => {
  const [user, setUser] = useState<CurrentUserProfile>(() => mapStoredUser(authAPI.getStoredUser()));

  useEffect(() => {
    let isCancelled = false;

    const syncFromStorage = () => {
      if (!isCancelled) {
        setUser(mapStoredUser(authAPI.getStoredUser()));
      }
    };

    const refreshFromApi = async () => {
      if (!authAPI.hasUsableSession()) {
        syncFromStorage();
        return;
      }

      try {
        await userAPI.getMyProfile();
      } catch {
        // Keep the stored identity as the UI fallback.
      }

      syncFromStorage();
    };

    syncFromStorage();
    void refreshFromApi();
    window.addEventListener(AUTH_STORAGE_EVENT, syncFromStorage);

    return () => {
      isCancelled = true;
      window.removeEventListener(AUTH_STORAGE_EVENT, syncFromStorage);
    };
  }, []);

  return user;
};
