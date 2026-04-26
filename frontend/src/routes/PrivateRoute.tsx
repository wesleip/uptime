import { Navigate, Outlet } from "react-router-dom";

export default function PrivateRoute() {
  const raw = localStorage.getItem("currentUser");
  if (!raw) return <Navigate to="/" replace />;

  try {
    const user = JSON.parse(raw);
    if (user?.must_change_password) return <Navigate to="/change-password" replace />;
  } catch {}

  return <Outlet />;
}
