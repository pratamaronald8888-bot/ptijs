import { Navigate, Outlet } from "react-router";
import { authAPI } from "../../../services/api";

export default function PublicOnlyRoute() {
  const storedUser = authAPI.getStoredUser();
  const hasUsableSession = authAPI.hasUsableSession();

  if (hasUsableSession && storedUser) {
    return <Navigate to={authAPI.getHomeRoute(storedUser.role)} replace />;
  }

  if (!hasUsableSession && storedUser) {
    authAPI.logout();
  }

  return <Outlet />;
}
