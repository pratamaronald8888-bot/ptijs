import { useEffect, useMemo, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { Loader2 } from "lucide-react";
import { AUTH_STORAGE_EVENT, authAPI, userAPI } from "../../../services/api";

type AuthStatus = "checking" | "authorized" | "unauthorized" | "forbidden";

interface ProtectedRouteProps {
  allowedRoles?: string[];
}

const getSafeHomeRoute = (role?: string | null) => authAPI.getHomeRoute(role ?? undefined);

export default function ProtectedRoute({ allowedRoles = [] }: ProtectedRouteProps) {
  const location = useLocation();
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [resolvedRole, setResolvedRole] = useState<string | null>(authAPI.getStoredUser()?.role ?? null);
  const roleKey = useMemo(() => allowedRoles.join("|"), [allowedRoles]);

  useEffect(() => {
    let isCancelled = false;

    const validateAccess = async () => {
      if (!authAPI.hasUsableSession()) {
        authAPI.logout();
        if (!isCancelled) {
          setResolvedRole(null);
          setStatus("unauthorized");
        }
        return;
      }

      const storedUser = authAPI.getStoredUser();
      if (!storedUser) {
        authAPI.logout();
        if (!isCancelled) {
          setResolvedRole(null);
          setStatus("unauthorized");
        }
        return;
      }

      try {
        const profile = await userAPI.getMyProfile();
        const role = profile?.role ?? storedUser.role ?? null;

        if (isCancelled) {
          return;
        }

        setResolvedRole(role);

        if (!role) {
          authAPI.logout();
          setResolvedRole(null);
          setStatus("unauthorized");
          return;
        }

        if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
          setStatus("forbidden");
          return;
        }

        setStatus("authorized");
      } catch (error) {
        if (isCancelled) {
          return;
        }

        const message = error instanceof Error ? error.message.toLowerCase() : "";
        const isAuthError =
          message.includes("token") ||
          message.includes("log in") ||
          message.includes("forbidden") ||
          message.includes("not authenticated") ||
          message.includes("unauthorized");

        if (isAuthError) {
          authAPI.logout();
        }

        setResolvedRole(null);
        setStatus("unauthorized");
      }
    };

    void validateAccess();

    const handleAuthStorage = () => {
      if (!isCancelled && !authAPI.hasUsableSession()) {
        setResolvedRole(null);
        setStatus("unauthorized");
      }
    };

    window.addEventListener(AUTH_STORAGE_EVENT, handleAuthStorage);

    return () => {
      isCancelled = true;
      window.removeEventListener(AUTH_STORAGE_EVENT, handleAuthStorage);
    };
  }, [location.key, roleKey]);

  if (status === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F4EC] px-4">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 text-sm text-[#8B2500] shadow-md">
          <Loader2 className="h-4 w-4 animate-spin text-[#F4A024]" />
          <span>Memverifikasi sesi login...</span>
        </div>
      </div>
    );
  }

  if (status === "unauthorized") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (status === "forbidden") {
    return <Navigate to={getSafeHomeRoute(resolvedRole)} replace />;
  }

  return <Outlet />;
}
