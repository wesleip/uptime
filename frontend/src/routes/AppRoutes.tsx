import { Routes, Route } from "react-router-dom";
import Login from "../pages/Home/Login";
import Dashboard from "../pages/Dashboard/Dashboard";
import ListUsers from "../pages/Users/ListUsers";
import ServiceDetails from "../pages/Services/ServiceDetails";
import ListService from "../pages/Services/ListServices";
import ListData from "../pages/Data/Analytics";
import Settings from "../pages/Settings/Settings";
import Layout from "../components/layout/Layout";


export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />

      <Route element={<Layout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/list-users" element={<ListUsers />} />
        <Route path="/list-services" element={<ListService />} />
        <Route path="/service-details/:id" element={<ServiceDetails />} />
        <Route path="/analytics" element={<ListData />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}
