import { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";

export default function Layout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem("sidebar") === "collapsed";
  });

  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(
      "sidebar",
      sidebarCollapsed ? "collapsed" : "open"
    );
  }, [sidebarCollapsed]);

  return (
  <div
  className={`grid h-screen bg-gradient-to-br from-background to-neutral-light overflow-hidden
  ${sidebarCollapsed ? "lg:grid-cols-[80px_1fr]" : "lg:grid-cols-[256px_1fr]"}
  grid-rows-[64px_1fr]
  `}
>
      {/* SIDEBAR DESKTOP */}
      <div className="hidden lg:block row-span-2">
        <Sidebar collapsed={sidebarCollapsed} />
      </div>

      {/* HEADER */}
      <Header
        collapsed={sidebarCollapsed}
        onMenuClick={() => setMobileOpen(true)}
        onCollapseToggle={() => setSidebarCollapsed((p) => !p)}
      />

      {/* MAIN SCROLL AREA */}
      <main className="overflow-y-auto p-4 lg:p-6 min-w-0">
        <div className="max-w-7xl mx-auto space-y-6">
          <Outlet />
        </div>
      </main>

      {/* MOBILE SIDEBAR OVERLAY */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full">
            <Sidebar collapsed={false} setMobileOpen={setMobileOpen} />
          </div>
        </div>
      )}
    </div>
  );
}