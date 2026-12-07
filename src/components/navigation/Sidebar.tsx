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
  LogOut,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { NavigationPage, Trip } from '../../types/trip';

export interface SidebarProps {
  currentPage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  activeTrip: Trip;
  trips: Trip[];
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  userDisplayName?: string;
  userEmail?: string;
  userInitials?: string;
  onSignOut?: () => void;
  isSigningOut?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  activeTrip,
  trips,
  onSelectTrip,
  onOpenCreateTrip,
  userDisplayName = 'Alex Rivera',
  userEmail = 'alex@example.com',
  userInitials = 'AR',
  onSignOut,
  isSigningOut = false,
}) => {
  const navItems: { id: NavigationPage; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'my-trips', label: 'My Trips', icon: <Luggage className="w-4 h-4" /> },
    { id: 'trip-overview', label: 'Trip Overview', icon: <Compass className="w-4 h-4" /> },
    { id: 'route-planner', label: 'Route Planner', icon: <Map className="w-4 h-4" /> },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="w-4 h-4" /> },
    { id: 'live-balances', label: 'Live Balances', icon: <Scale className="w-4 h-4" /> },
    { id: 'analytics-settlement', label: 'Analytics & Settlement', icon: <PieChart className="w-4 h-4" /> },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-72 bg-white border-r border-[#BCDDFC]/70 h-screen sticky top-0 shrink-0 select-none z-30">
      {/* Brand Header */}
      <div className="p-6 border-b border-[#E8F5FF] flex items-center justify-between">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => onNavigate('dashboard')}>
          <div className="w-10 h-10 rounded-xl bg-[#11145A] text-white flex items-center justify-center shadow-md">
            <Plane className="w-5 h-5 text-[#F28C28] -rotate-45" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#11145A] leading-none">
              Trip<span className="text-[#F28C28]">Split</span>
            </h1>
            <p className="text-[11px] text-[#172B4D]/60 mt-1 font-medium">
              Travel & Split Smart
            </p>
          </div>
        </div>
      </div>

      {/* Active Trip Selector Box */}
      <div className="p-4 mx-4 my-3 bg-[#E8F5FF]/80 rounded-2xl border border-[#BCDDFC]/70">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#11145A]/70">
            Current Trip
          </span>
          <button
            onClick={onOpenCreateTrip}
            className="text-[11px] font-semibold text-[#11145A] hover:text-[#F28C28] flex items-center gap-0.5"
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
          className="w-full bg-white text-xs font-semibold text-[#11145A] rounded-xl py-2 px-2.5 border border-[#BCDDFC] shadow-xs focus:outline-none focus:ring-1 focus:ring-[#11145A]"
        >
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.emoji} {t.title}
            </option>
          ))}
        </select>
        <div className="mt-2 flex items-center justify-between text-[11px] text-[#172B4D]/70">
          <span>{activeTrip.stops.length} Stops</span>
          <span className="text-[#172B4D]/40">·</span>
          <span>{activeTrip.members.length} Travelers</span>
          <span className="text-[#172B4D]/40">·</span>
          <span className="font-mono text-[#11145A] font-medium">${activeTrip.totalSpent}</span>
        </div>
      </div>

      {/* Main Navigation Links */}
      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#172B4D]/50">
          Trip Workspace
        </div>
        {navItems.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left ${
                isActive
                  ? 'bg-[#11145A] text-white shadow-sm'
                  : 'text-[#172B4D]/80 hover:bg-[#D9EEFF]/60 hover:text-[#11145A]'
              }`}
            >
              <span className={`shrink-0 ${isActive ? 'text-[#F28C28]' : 'text-[#11145A]/70'}`}>
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom User Profile & Sign Out Section */}
      <div className="p-4 border-t border-[#E8F5FF] bg-[#F7FBFF]/80 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#11145A] text-white flex items-center justify-center font-bold text-xs ring-2 ring-[#BCDDFC] shrink-0">
            {userInitials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-[#11145A] truncate">{userDisplayName}</p>
            <p className="text-[11px] text-[#172B4D]/60 truncate">{userEmail}</p>
          </div>
        </div>

        {onSignOut && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSignOut}
            isLoading={isSigningOut}
            leftIcon={<LogOut className="w-3.5 h-3.5" />}
            className="w-full"
          >
            Sign Out
          </Button>
        )}
      </div>
    </aside>
  );
};
