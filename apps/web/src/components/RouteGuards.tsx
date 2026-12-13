import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

interface GuardProps {
  children: ReactNode;
  allowAdmin?: boolean;
}

export function ProtectedRoute({ children, allowAdmin = true }: GuardProps) {
  const location = useLocation();
  const token = useAuthStore((state) => state.token) || localStorage.getItem("token");
  const user = useAuthStore((state) => state.user);

  if (!token) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!allowAdmin && user?.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  return <>{children}</>;
}

export function AdminRoute({ children }: { children: ReactNode }) {
  const location = useLocation();
  const token = useAuthStore((state) => state.token) || localStorage.getItem("token");
  const user = useAuthStore((state) => state.user);

  if (!token) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user?.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
