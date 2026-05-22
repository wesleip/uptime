import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import LogoDark from "../../assets/logo_dark-mode.png";
import LogoLight from "../../assets/logo_light-mode.png";
import LogoIconImg from "../../assets/icon.png";
import { ExitIcon } from "../icons/HeaderIcons";
import {
  DashboardIcon,
  AnalyticsIcon,
  UsersIcon,
  SettingsIcon,
  ActivityIcon,
  StatusPageIcon,
  AlertsIcon,
  AuditIcon,
  DocsIcon,
  EscalationIcon,
  LocationsIcon,
} from "../icons/SidebarIcons";
import { useTheme } from "../../contexts/ThemeContext";
import api from "../../services/api";

interface SidebarProps {
  collapsed?: boolean;
  setMobileOpen?: (open: boolean) => void;
}

interface CurrentUser {
  id: number;
  username: string;
  email: string;
  area: string;
  role: "admin" | "user";
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

const DOCS_URL = (import.meta as any).env?.VITE_DOCS_URL ?? "http://localhost:8001";

const ALL_MENU_ITEMS: Array<{
  id: string;
  label: string;
  icon: React.ReactNode;
  adminOnly: boolean;
  path?: string;
  prefix?: string;
  href?: string;
}> = [
  { id: "dashboard",     label: "Dashboard",     icon: <DashboardIcon />,   path: "/dashboard",     prefix: "/dashboard",     adminOnly: false },
  { id: "services",      label: "Services",      icon: <ActivityIcon />,    path: "/list-services", prefix: "/list-services", adminOnly: false },
  { id: "alerts",        label: "Alerts",        icon: <AlertsIcon />,      path: "/alerts",        prefix: "/alerts",        adminOnly: false },
  { id: "users",         label: "Users",         icon: <UsersIcon />,       path: "/list-users",    prefix: "/list-users",    adminOnly: true },
  { id: "analytics",     label: "Analytics",     icon: <AnalyticsIcon />,   path: "/analytics",     prefix: "/analytics",     adminOnly: true },
  { id: "audit-log",     label: "Audit Log",     icon: <AuditIcon />,       path: "/audit-log",     prefix: "/audit-log",     adminOnly: true },
  { id: "status-pages",  label: "Status Pages",  icon: <StatusPageIcon />,  path: "/status-pages",  prefix: "/status-pages",  adminOnly: true },
  { id: "escalation",    label: "Escalation",    icon: <EscalationIcon />,  path: "/escalation",    prefix: "/escalation",    adminOnly: true },
  { id: "locations",     label: "Locations",     icon: <LocationsIcon />,   path: "/locations",     prefix: "/locations",     adminOnly: true },
  { id: "settings",      label: "Settings",      icon: <SettingsIcon />,    path: "/settings",      prefix: "/settings",      adminOnly: false },
  { id: "docs",          label: "Docs",          icon: <DocsIcon />,        href: DOCS_URL,                                   adminOnly: false },
];

export default function Sidebar({ collapsed = false, setMobileOpen }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { dark, reloadTheme } = useTheme();
  const [downCount, setDownCount] = useState(0);
  const [activeAlertCount, setActiveAlertCount] = useState(0);

  const currentUser: CurrentUser | null = (() => {
    try {
      return JSON.parse(localStorage.getItem("currentUser") || "null");
    } catch {
      return null;
    }
  })();

  const isAdmin = currentUser?.role === "admin";
  const menuItems = ALL_MENU_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  useEffect(() => {
    function fetchDown() {
      api.get("/api/v1/services/").then((res) => {
        const count = (res.data.services as any[]).filter((s) => s.status === "DOWN").length;
        setDownCount(count);
      }).catch(() => {});
    }
    function fetchAlerts() {
      api.get("/api/v1/alerts/?status=ACTIVE&limit=1&offset=0").then((res) => {
        setActiveAlertCount(res.data.total ?? 0);
      }).catch(() => {});
    }
    fetchDown();
    fetchAlerts();
    const id1 = setInterval(fetchDown, 15000);
    const id2 = setInterval(fetchAlerts, 15000);
    return () => { clearInterval(id1); clearInterval(id2); };
  }, []);

  function isActive(prefix: string) {
    if (prefix === "/list-services") {
      return location.pathname.startsWith("/list-services") || location.pathname.startsWith("/service-details");
    }
    return location.pathname === prefix;
  }

  async function handleLogout() {
    localStorage.setItem("theme", dark ? "dark" : "light");
    try { await api.post("/api/v1/auth/logout"); } catch { /* ignore */ }
    localStorage.removeItem("currentUser");
    reloadTheme();
    navigate("/");
  }

  return (
    <aside
      className={`h-full flex flex-col bg-surface/80 backdrop-blur-md border-r border-neutral-medium transition-all duration-300
        ${collapsed ? "w-20" : "w-64"}
        lg:static fixed left-0 top-0 z-50`}
    >
      {/* LOGO */}
      <div className="h-16 flex items-center justify-center border-b border-neutral-medium px-4 text-secondary">
        {collapsed
          ? <img src={LogoIconImg} alt="Logo" className="h-8 w-auto" />
          : <img src={dark ? LogoDark : LogoLight} alt="Logo" className="h-8 w-auto" />
        }
      </div>

      {/* NAV */}
      <nav className="flex-1 p-3 space-y-0.5">
        {menuItems.map((item) => {
          const active = item.prefix ? isActive(item.prefix) : false;
          const sharedClass = `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150
            ${collapsed ? "justify-center" : ""}
            ${active
              ? "bg-primary/10 text-primary font-medium"
              : "text-secondary-light hover:bg-surface-hover hover:text-secondary"
            }`;
          const sharedContent = (
            <>
              <span className="w-5 h-5 flex-shrink-0 relative">
                {item.icon}
                {item.id === "services" && downCount > 0 && collapsed && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-error text-white text-[8px] font-bold flex items-center justify-center">
                    {downCount > 9 ? "9+" : downCount}
                  </span>
                )}
                {item.id === "alerts" && activeAlertCount > 0 && collapsed && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-warning text-white text-[8px] font-bold flex items-center justify-center">
                    {activeAlertCount > 9 ? "9+" : activeAlertCount}
                  </span>
                )}
              </span>
              {!collapsed && (
                <span className="text-sm flex-1">{item.label}</span>
              )}
              {!collapsed && item.id === "services" && downCount > 0 && (
                <span className="ml-auto px-1.5 py-0.5 rounded-full bg-error text-white text-[10px] font-bold leading-none">
                  {downCount > 99 ? "99+" : downCount}
                </span>
              )}
              {!collapsed && item.id === "alerts" && activeAlertCount > 0 && (
                <span className="ml-auto px-1.5 py-0.5 rounded-full bg-warning text-white text-[10px] font-bold leading-none">
                  {activeAlertCount > 99 ? "99+" : activeAlertCount}
                </span>
              )}
            </>
          );

          if (item.href) {
            return (
              <a
                key={item.id}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                title={collapsed ? item.label : undefined}
                className={sharedClass}
              >
                {sharedContent}
              </a>
            );
          }

          return (
            <Link
              key={item.id}
              to={item.path!}
              title={collapsed ? item.label : undefined}
              onClick={() => setMobileOpen?.(false)}
              className={sharedClass}
            >
              {sharedContent}
            </Link>
          );
        })}
      </nav>

      {/* FOOTER */}
      <div className="p-3 border-t border-neutral-medium space-y-2">
        {/* USER INFO */}
        {currentUser && (
          <div className={`flex items-center gap-2.5 px-1 py-1.5 ${collapsed ? "justify-center" : ""}`}>
            <div
              className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0 ring-1 ring-primary/20"
              title={collapsed ? currentUser.username : undefined}
            >
              <span className="text-xs font-semibold text-primary">
                {getInitials(currentUser.username)}
              </span>
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-secondary truncate leading-tight">
                  {currentUser.username}
                </p>
                <p className="text-xs text-secondary-light truncate leading-tight">
                  {currentUser.area}
                </p>
              </div>
            )}
          </div>
        )}

        {/* LOGOUT */}
        <button
          onClick={handleLogout}
          title={collapsed ? "Logout" : undefined}
          className={`flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm text-secondary-light
            hover:text-error hover:bg-error/8 transition-colors duration-150
            ${collapsed ? "justify-center" : ""}`}
        >
          <ExitIcon className="w-4 h-4 flex-shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
