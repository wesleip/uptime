import { Navigate, Outlet } from "react-router-dom";

export default function AdminRoute() {
  try {
    const user = JSON.parse(localStorage.getItem("currentUser") || "null");
    if (user?.role === "admin") return <Outlet />;
  } catch {
    // ignore parse errors
  }
  return <Navigate to="/dashboard" replace />;
}
