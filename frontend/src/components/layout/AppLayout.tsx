import React, { useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BedDouble,
  Bell,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { dashboardApi } from "@/services/himsApi";
import { UserRole } from "@/types";
import { cn } from "@/utils/cn";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    to: "/dashboard",
    icon: LayoutDashboard,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"],
  },
  {
    label: "Patients",
    to: "/patients",
    icon: Users,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"],
  },
  {
    label: "Appointments",
    to: "/appointments",
    icon: CalendarClock,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "NURSE"],
  },
  {
    label: "Consultations",
    to: "/consultations",
    icon: Stethoscope,
    roles: ["ADMIN", "DOCTOR", "NURSE", "RECEPTION"],
  },
  {
    label: "IPD Admissions",
    to: "/admissions",
    icon: Activity,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING"],
  },
  {
    label: "Wards & Beds",
    to: "/beds",
    icon: BedDouble,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING"],
  },
  {
    label: "Billing & Payments",
    to: "/billing",
    icon: CreditCard,
    roles: ["ADMIN", "BILLING", "RECEPTION", "DOCTOR"],
  },
  {
    label: "Discharge",
    to: "/discharge",
    icon: ClipboardCheck,
    roles: ["ADMIN", "DOCTOR", "NURSE", "BILLING"],
  },
  {
    label: "Laboratory",
    to: "/lab",
    icon: FlaskConical,
    roles: ["ADMIN", "LAB", "DOCTOR", "NURSE"],
  },
  {
    label: "Doctors & Depts",
    to: "/doctors",
    icon: UserCog,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "NURSE"],
  },
  {
    label: "Reports",
    to: "/reports",
    icon: BarChart3,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"],
  },
  {
    label: "Admin & Audit",
    to: "/admin",
    icon: ShieldCheck,
    roles: ["ADMIN"],
  },
];

export function AppLayout() {
  const { user, logout, hasRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");

  const { data: statsData } = useQuery({
    queryKey: ["dashboard-stats-nav"],
    queryFn: () => dashboardApi.stats(),
    staleTime: 60_000,
    enabled: Boolean(user),
  });

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => hasRole(...item.roles)),
    [hasRole]
  );

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split("/").filter(Boolean);
    return parts.map((part, idx) => ({
      label: part.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      to: "/" + parts.slice(0, idx + 1).join("/"),
    }));
  }, [location.pathname]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalQuery.trim();
    if (!q) return;
    navigate(`/patients?search=${encodeURIComponent(q)}`);
    setGlobalQuery("");
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const pendingNotifs = useMemo(() => {
    const list: { title: string; subtitle: string; to: string }[] = [];
    if (statsData?.summary) {
      if (statsData.summary.todays_appointments > 0) {
        list.push({
          title: `${statsData.summary.todays_appointments} Today's Appointments`,
          subtitle: "Review OPD check-ins & doctor schedule",
          to: "/appointments",
        });
      }
      if (statsData.summary.pending_bills_count > 0) {
        list.push({
          title: `${statsData.summary.pending_bills_count} Unpaid / Partial Bills`,
          subtitle: "Pending patient dues require collection",
          to: "/billing",
        });
      }
      if (statsData.summary.pending_lab_orders > 0) {
        list.push({
          title: `${statsData.summary.pending_lab_orders} Pending Lab Orders`,
          subtitle: "Investigations awaiting processing or results",
          to: "/lab",
        });
      }
    }
    return list;
  }, [statsData]);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#172554] text-slate-100">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] font-bold text-white shadow">
            M+
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight text-white">MedCore HIMS</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-teal-300">
                Clinical Suite
              </div>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-slate-300 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-[#2563EB] text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white",
                  collapsed && "justify-center px-2"
                )
              }
              title={collapsed ? item.label : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        {!collapsed && user && (
          <div className="mb-2 rounded-lg bg-white/5 px-3 py-2">
            <div className="truncate text-xs font-semibold text-white">{user.full_name}</div>
            <div className="mt-0.5 flex items-center justify-between text-[11px] text-teal-300">
              <span>{user.role}</span>
              <span className="text-slate-400">@{user.username}</span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/20 hover:text-white",
            collapsed && "justify-center px-2"
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden shrink-0 transition-all duration-200 lg:block",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <div className={cn("fixed inset-y-0 left-0 z-30", collapsed ? "w-16" : "w-64")}>
          {SidebarContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64">{SidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:inline-flex"
              aria-label="Toggle sidebar"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>

            <nav className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex">
              <Link to="/dashboard" className="font-medium text-slate-600 hover:text-primary">
                HIMS
              </Link>
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.to}>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="font-semibold text-slate-900">{bc.label}</span>
                  ) : (
                    <Link to={bc.to} className="hover:text-primary">
                      {bc.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <form onSubmit={handleGlobalSearch} className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search patient UHID, name, phone..."
                className="h-9 w-64 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-primary focus:bg-white focus:outline-none"
              />
            </form>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {pendingNotifs.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                    {pendingNotifs.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">Hospital Alerts</span>
                    <Badge variant="secondary">{pendingNotifs.length} active</Badge>
                  </div>
                  {pendingNotifs.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">No active alerts</p>
                  ) : (
                    <div className="space-y-1.5">
                      {pendingNotifs.map((n) => (
                        <button
                          key={n.title}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(n.to);
                          }}
                          className="w-full rounded-lg p-2 text-left transition-colors hover:bg-slate-50"
                        >
                          <div className="text-xs font-medium text-slate-800">{n.title}</div>
                          <div className="text-[11px] text-slate-500">{n.subtitle}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left hover:bg-slate-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {(user?.full_name || user?.username || "U").slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden text-xs sm:block">
                  <div className="font-semibold text-slate-800">{user?.full_name}</div>
                  <div className="text-[10px] font-medium text-teal-700">{user?.role}</div>
                </div>
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  <div className="border-b border-slate-100 px-2.5 py-2">
                    <div className="text-xs font-semibold text-slate-900">{user?.full_name}</div>
                    <div className="text-[11px] text-slate-500">{user?.email || user?.username}</div>
                    <Badge variant="default" className="mt-1">
                      {user?.role}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
