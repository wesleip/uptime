import { Navigate, Outlet } from "react-router-dom";

export default function PrivateRoute() {
  const isAuthenticated = !!localStorage.getItem("currentUser");
  return isAuthenticated ? <Outlet /> : <Navigate to="/" replace />;
}
