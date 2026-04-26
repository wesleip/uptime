import { Navigate, Routes, Route } from "react-router-dom";
import Login from "../pages/Home/Login";
import Setup from "../pages/Home/Setup";
import ChangePassword from "../pages/Home/ChangePassword";
import Dashboard from "../pages/Dashboard/Dashboard";
import ListUsers from "../pages/Users/ListUsers";
import ServiceDetails from "../pages/Services/ServiceDetails";
import ListService from "../pages/Services/ListServices";
import ListData from "../pages/Data/Analytics";
import Settings from "../pages/Settings/Settings";
import StatusPages from "../pages/StatusPages/StatusPages";
import StatusPage from "../pages/Public/StatusPage";
import Layout from "../components/layout/Layout";
import PrivateRoute from "./PrivateRoute";
import AdminRoute from "./AdminRoute";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/setup" element={<Setup />} />
      <Route path="/change-password" element={<ChangePassword />} />
      <Route path="/status/:slug" element={<StatusPage />} />

      <Route element={<PrivateRoute />}>
        <Route element={<Layout />}>
          {/* All authenticated users */}
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/list-services" element={<ListService />} />
          <Route path="/service-details/:id" element={<ServiceDetails />} />
          <Route path="/settings" element={<Settings />} />

          {/* Admin only */}
          <Route element={<AdminRoute />}>
            <Route path="/list-users" element={<ListUsers />} />
            <Route path="/analytics" element={<ListData />} />
            <Route path="/status-pages" element={<StatusPages />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
