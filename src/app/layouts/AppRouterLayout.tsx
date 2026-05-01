import { Outlet, useLocation, useNavigate } from "react-router";
import { useEffect } from "react";
import { AUTH_STATE_EVENT, AUTH_STORAGE_EVENT, authAPI } from "../../services/api";

export default function AppRouterLayout() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    document.documentElement.scrollTo(0, 0);
    document.body.scrollTo(0, 0);
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    const handleAuthState = (event: Event) => {
      const customEvent = event as CustomEvent<{ type?: "login" | "logout" | "unauthorized" | "forbidden" }>;
      const eventType = customEvent.detail?.type;

      if (eventType === "logout" || eventType === "unauthorized") {
        navigate("/login", {
          replace: true,
          state: { from: location },
        });
        return;
      }

      if (eventType === "forbidden") {
        navigate(authAPI.getHomeRoute(authAPI.getStoredUser()?.role), { replace: true });
        return;
      }

      if (eventType === "login") {
        navigate(authAPI.getHomeRoute(authAPI.getStoredUser()?.role), { replace: true });
      }
    };

    const handleStorageChange = () => {
      if (authAPI.hasUsableSession()) {
        return;
      }

      if (location.pathname.startsWith("/member") || location.pathname.startsWith("/dashboard")) {
        navigate("/login", {
          replace: true,
          state: { from: location },
        });
      }
    };

    window.addEventListener(AUTH_STATE_EVENT, handleAuthState as EventListener);
    window.addEventListener(AUTH_STORAGE_EVENT, handleStorageChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener(AUTH_STATE_EVENT, handleAuthState as EventListener);
      window.removeEventListener(AUTH_STORAGE_EVENT, handleStorageChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [location, navigate]);

  return <Outlet />;
}
