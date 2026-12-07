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
  UserCog,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import { formatMinorUnits } from '../../lib/currency';
import { NavigationPage, Trip } from '../../types/trip';

export interface SidebarProps {
  currentPage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  activeTrip: Trip | null;
  trips: Trip[];
  isTripsLoading?: boolean;
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  userDisplayName: string;
  userEmail: string;
  userAvatarUrl?: string | null;
  onOpenEditProfile?: () => void;
  onSignOut?: () => void;
  isSigningOut?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  activeTrip,
  trips,
  isTripsLoading = false,
  onSelectTrip,
  onOpenCreateTrip,
  userDisplayName,
  userEmail,
  userAvatarUrl,
  onOpenEditProfile,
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
            type="button"
            onClick={onOpenCreateTrip}
            className="text-[11px] font-semibold text-[#11145A] hover:text-[#F28C28] flex items-center gap-0.5"
            title="Create new trip"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        {isTripsLoading && trips.length === 0 ? (
          <div className="space-y-2 animate-pulse">
            <div className="h-9 bg-white/80 rounded-xl border border-[#BCDDFC]/60" />
            <div className="h-3 bg-[#BCDDFC]/50 rounded w-3/4" />
          </div>
        ) : activeTrip ? (
          <>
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
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#172B4D]/70 gap-1">
              <span>
                {activeTrip.members.length}{' '}
                {activeTrip.members.length === 1 ? 'Traveler' : 'Travelers'}
              </span>
              <span className="text-[#172B4D]/40">·</span>
              <span className="font-mono text-[#11145A] font-medium truncate">
                {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)} budget
              </span>
            </div>
          </>
        ) : (
          <div className="text-xs text-[#172B4D]/70 space-y-2">
            <p className="font-medium">No trips created yet.</p>
            <button
              type="button"
              onClick={onOpenCreateTrip}
              className="w-full py-2 px-3 rounded-xl bg-white border border-[#BCDDFC] text-[#11145A] font-semibold hover:bg-[#F7FBFF] transition-colors text-center"
            >
              + Create First Trip
            </button>
          </div>
        )}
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
              type="button"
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
          <Avatar
            name={userDisplayName}
            avatarUrl={userAvatarUrl}
            size="md"
            className="ring-2 ring-[#BCDDFC]"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-[#11145A] truncate">{userDisplayName}</p>
            <p className="text-[11px] text-[#172B4D]/60 truncate">{userEmail || 'Verified account'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenEditProfile && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onOpenEditProfile}
              leftIcon={<UserCog className="w-3.5 h-3.5" />}
              className="flex-1"
            >
              Profile
            </Button>
          )}
          {onSignOut && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSignOut}
              isLoading={isSigningOut}
              leftIcon={<LogOut className="w-3.5 h-3.5" />}
              className="flex-1"
            >
              Sign Out
            </Button>
          )}
        </div>
      </div>
    </aside>
  );
};
