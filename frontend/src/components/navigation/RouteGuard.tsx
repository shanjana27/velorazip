import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { LoadingSkeleton } from "@/components/ui/States";

export function RequireRole({ role }: { role: "customer" | "admin" }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <main className="route-loading"><LoadingSkeleton lines={4} /></main>;
  }
  if (status !== "authenticated" || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (user.role !== role) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/dashboard"} replace />;
  }
  return <Outlet />;
}
