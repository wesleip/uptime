import { Link, useLocation, useNavigate } from "react-router-dom";
import Logo from "../../assets/logo.png";
import Icon from "../../assets/icon.png";
import { ExitIcon } from "../icons/HeaderIcons";
import {
  DashboardIcon,
  ActivityIcon,
  UsersIcon,
  SettingsIcon,
  ArrowIcon,
} from "../icons/SidebarIcons";

interface SidebarProps {
  collapsed?: boolean;
  mobileOpen?: boolean;
  setMobileOpen?: (open: boolean) => void;
}

interface CurrentUser {
  id: number;
  username: string;
  email: string;
  area: string;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export default function Sidebar({ collapsed = false, setMobileOpen }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const currentUser: CurrentUser | null = (() => {
    try {
      return JSON.parse(localStorage.getItem("currentUser") || "null");
    } catch {
      return null;
    }
  })();

  const menuItems = [
    { id: "dashboard", label: "Dashboard", icon: <DashboardIcon />, path: "/dashboard" },
    { id: "users",     label: "Users",     icon: <UsersIcon />,     path: "/list-users" },
    { id: "services",  label: "Services",  icon: <ActivityIcon />,  path: "/list-services" },
    { id: "analytics", label: "Analytics", icon: <ArrowIcon />,     path: "/analytics" },
    { id: "settings",  label: "Settings",  icon: <SettingsIcon />,  path: "/settings" },
  ];

  function handleLogout() {
    localStorage.removeItem("currentUser");
    navigate("/");
  }

  return (
    <aside
      className={`h-full flex flex-col bg-surface/80 backdrop-blur-md border-r border-neutral-medium transition-all duration-300
        ${collapsed ? "w-20" : "w-64"}
        lg:static fixed left-0 top-0 z-50`}
    >
      {/* LOGO */}
      <div className="h-16 flex items-center justify-center border-b border-neutral-medium px-4">
        <img
          src={collapsed ? Icon : Logo}
          className={`${collapsed ? "h-8" : "h-9"}`}
          alt="Logo"
        />
      </div>

      {/* NAV */}
      <nav className="flex-1 p-3 space-y-0.5">
        {menuItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Link
              key={item.id}
              to={item.path}
              onClick={() => setMobileOpen?.(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150
                ${active
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-secondary-light hover:bg-surface-hover hover:text-secondary"
                }`}
            >
              <span className="w-5 h-5 flex-shrink-0">{item.icon}</span>
              {!collapsed && (
                <span className="text-sm">{item.label}</span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* FOOTER */}
      <div className="p-3 border-t border-neutral-medium space-y-2">
        {/* USER INFO */}
        {currentUser && (
          <div className={`flex items-center gap-2.5 px-1 py-1.5 ${collapsed ? "justify-center" : ""}`}>
            <div className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0 ring-1 ring-primary/20">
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
