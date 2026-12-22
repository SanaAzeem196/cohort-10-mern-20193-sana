import type { ReactElement } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface RouteGuardProps {
  guestOnly?: boolean;
}

export function RouteGuard({ guestOnly = false }: RouteGuardProps): ReactElement {
  const { state } = useAuth();
  if (state.status !== "ready") {
    throw new Error("RouteGuard requires a resolved authentication state");
  }
  if (!state.user && !guestOnly) {
    return <Navigate to="/login" replace />;
  }
  if (state.user && guestOnly) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
