import { useLocation } from "react-router-dom";
import { MenuIcon, BellIcon, SunIcon, MoonIcon } from "../icons/HeaderIcons";
import { useTheme } from "../../contexts/ThemeContext";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard":     "Dashboard",
  "/list-services": "Services",
  "/alerts":        "Alert Center",
  "/list-users":    "Users",
  "/analytics":     "Analytics",
  "/audit-log":     "Audit Log",
  "/status-pages":  "Status Pages",
  "/escalation":    "Escalation",
  "/locations":     "Locations",
  "/settings":      "Settings",
};

interface Props {
  onMenuClick: () => void;
  onCollapseToggle: () => void;
  collapsed: boolean;
  unreadCount: number;
  notifOpen: boolean;
  onBellClick: () => void;
}

export default function Header({ onMenuClick, onCollapseToggle, unreadCount, notifOpen, onBellClick }: Props) {
  const { dark, toggleTheme } = useTheme();
  const location = useLocation();

  const pageTitle = Object.entries(PAGE_TITLES).find(([prefix]) =>
    location.pathname === prefix || location.pathname.startsWith(prefix + "/")
  )?.[1];

  return (
    <header className="h-16 bg-surface/80 backdrop-blur-md border-b border-neutral-medium flex items-center justify-between px-4">
      {/* LEFT */}
      <div className="flex items-center gap-2">
        <button onClick={onMenuClick} className="lg:hidden p-2 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors">
          <MenuIcon />
        </button>
        <button onClick={onCollapseToggle} className="hidden lg:block p-2 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors">
          <MenuIcon />
        </button>
        {pageTitle && (
          <span className="hidden sm:block text-sm font-semibold text-secondary ml-1">{pageTitle}</span>
        )}
      </div>

      {/* RIGHT */}
      <div className="flex items-center gap-1">
        {/* theme toggle */}
        <button
          onClick={toggleTheme}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          className="p-2 rounded-lg text-secondary-light hover:text-secondary hover:bg-neutral-light transition-colors"
        >
          {dark ? <SunIcon /> : <MoonIcon />}
        </button>

        {/* notifications */}
        <button
          onClick={onBellClick}
          aria-label="Notifications"
          className={`relative p-2 rounded-lg transition-colors ${
            notifOpen
              ? "text-secondary bg-neutral-light"
              : "text-secondary-light hover:text-secondary hover:bg-neutral-light"
          }`}
        >
          <BellIcon />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
