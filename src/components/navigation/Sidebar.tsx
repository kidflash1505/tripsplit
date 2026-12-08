import React from 'react';
import {
  LayoutDashboard,
  Luggage,
  Map,
  Compass,
  Receipt,
  Scale,
  PieChart,
  Plus,
  Plane,
  Sparkles,
} from 'lucide-react';
import { NavigationPage, Trip } from '../../types/trip';

export interface SidebarProps {
  currentPage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  activeTrip: Trip;
  trips: Trip[];
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  onOpenDesignSpecs?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  activeTrip,
  trips,
  onSelectTrip,
  onOpenCreateTrip,
  onOpenDesignSpecs,
}) => {
  const navItems: { id: NavigationPage; label: string; icon: React.ReactNode; badge?: string }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'my-trips', label: 'My Trips', icon: <Luggage className="w-4 h-4" />, badge: `${trips.length}` },
    { id: 'trip-overview', label: 'Trip Overview', icon: <Compass className="w-4 h-4" /> },
    { id: 'route-planner', label: 'Route Planner', icon: <Map className="w-4 h-4" />, badge: `${activeTrip.stops.length}` },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="w-4 h-4" /> },
    { id: 'live-balances', label: 'Live Balances', icon: <Scale className="w-4 h-4" /> },
    { id: 'analytics-settlement', label: 'Settlement & Analytics', icon: <PieChart className="w-4 h-4" /> },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-72 bg-white border-r border-[#D4E7FA] h-screen sticky top-0 shrink-0 select-none z-30 shadow-[1px_0_12px_rgba(11,18,56,0.02)]">
      {/* Brand Header */}
      <div className="p-5 px-6 border-b border-[#F0F7FF] flex items-center justify-between">
        <div
          className="flex items-center gap-3 cursor-pointer group"
          onClick={() => onNavigate('dashboard')}
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0B1238] to-[#11145A] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(11,18,56,0.15)] group-hover:scale-105 transition-transform">
            <Plane className="w-5 h-5 text-[#F28C28] -rotate-45" />
          </div>
          <div>
            <div className="flex items-center gap-1">
              <span className="text-xl font-extrabold tracking-tight text-[#0B1238]">Trip</span>
              <span className="text-xl font-extrabold tracking-tight text-[#F28C28]">Split</span>
            </div>
            <p className="text-[10px] uppercase font-bold tracking-wider text-[#0284C7] mt-0.5">
              Travel & Fintech
            </p>
          </div>
        </div>
      </div>

      {/* Active Trip Selector Box */}
      <div className="p-3.5 mx-4 my-3 bg-[#F0F8FF] rounded-2xl border border-[#D4E7FA]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#0B1238]/70 flex items-center gap-1">
            <span>Expedition</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" />
          </span>
          <button
            onClick={onOpenCreateTrip}
            className="text-[11px] font-bold text-[#0284C7] hover:text-[#0369A1] flex items-center gap-0.5"
            title="Create new trip"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <select
          value={activeTrip.id}
          onChange={(e) => onSelectTrip(e.target.value)}
          aria-label="Current trip selector"
          className="w-full bg-white text-xs font-bold text-[#0B1238] rounded-xl py-2 px-3 border border-[#D4E7FA] shadow-xs focus:outline-none focus:ring-2 focus:ring-[#0284C7] cursor-pointer"
        >
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.emoji} {t.title}
            </option>
          ))}
        </select>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#64748B] font-medium pt-1 border-t border-[#D4E7FA]/60">
          <span>{activeTrip.stops.length} Stops</span>
          <span>·</span>
          <span>{activeTrip.members.length} Travelers</span>
          <span>·</span>
          <span className="font-mono font-bold text-[#0B1238] tabular-nums">${activeTrip.totalSpent}</span>
        </div>
      </div>

      {/* Main Navigation Links */}
      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]/70">
          Trip Workspace
        </div>
        {navItems.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                isActive
                  ? 'bg-[#0B1238] text-white shadow-sm'
                  : 'text-[#1E293B] hover:bg-[#F0F8FF] hover:text-[#0284C7]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={`shrink-0 ${isActive ? 'text-[#0284C7]' : 'text-[#64748B]'}`}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#E0F2FE] text-[#0284C7]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Design System & Token Inspector Action */}
      {onOpenDesignSpecs && (
        <div className="px-4 py-2">
          <button
            onClick={onOpenDesignSpecs}
            className="w-full flex items-center justify-center gap-2 p-2 rounded-xl bg-gradient-to-r from-[#E0F2FE] to-[#F0F8FF] border border-[#BAE6FD] text-xs font-bold text-[#0284C7] hover:bg-[#BAE6FD]/40 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>Design System Specs</span>
          </button>
        </div>
      )}

      {/* Bottom User Profile Section */}
      <div className="p-4 border-t border-[#F0F7FF] bg-[#FAFDFE]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0B1238] text-white flex items-center justify-center font-bold text-xs shadow-2xs ring-2 ring-[#D4E7FA]">
            AR
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-[#0B1238] truncate">Alex Rivera</p>
            <p className="text-[11px] text-[#64748B] truncate">Trip Organizer</p>
          </div>
        </div>
      </div>
    </aside>
  );
};
