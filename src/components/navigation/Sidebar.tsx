import React from 'react';
import {
  Compass,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Luggage,
  Map as MapIcon,
  Palette,
  PieChart,
  Plane,
  Plus,
  Receipt,
  Scale,
  Sparkles,
  UserCog,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import { formatMinorUnits } from '../../lib/currency';
import { summarizeTripMembers } from '../../lib/memberRules';
import type { NavigationPage, Trip } from '../../types/trip';

export interface SidebarProps {
  currentPage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  activeTrip: Trip | null;
  trips: Trip[];
  isTripsLoading?: boolean;
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  onOpenJoinTrip?: () => void;
  onOpenDemo?: () => void;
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
  onOpenJoinTrip,
  onOpenDemo,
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
    { id: 'route-planner', label: 'Route Planner', icon: <MapIcon className="w-4 h-4" /> },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="w-4 h-4" /> },
    { id: 'live-balances', label: 'Live Balances', icon: <Scale className="w-4 h-4" /> },
    { id: 'analytics-settlement', label: 'Analytics & Settlement', icon: <PieChart className="w-4 h-4" /> },
    { id: 'settings', label: 'Appearance & Theme', icon: <Palette className="w-4 h-4" /> },
  ];

  const activeTravelerSummary = activeTrip ? summarizeTripMembers(activeTrip.members) : null;

  return (
    <aside className="hidden lg:flex flex-col w-72 bg-surface border-r border-border-main h-screen sticky top-0 shrink-0 select-none z-30">
      {/* Brand Header */}
      <div className="p-6 border-b border-border-soft flex items-center justify-between">
        <button
          type="button"
          className="flex items-center gap-3 text-left group"
          onClick={() => onNavigate('dashboard')}
        >
          <div className="w-10 h-10 rounded-xl bg-brand text-brand-fg flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
            <Plane className="w-5 h-5 -rotate-45" />
          </div>
          <div>
            <span className="font-display text-2xl text-ink leading-none block">
              Trip<span className="text-accent">Split</span>
            </span>
            <p className="text-[11px] text-ink-muted mt-1 font-medium">
              Travel &amp; Split Together
            </p>
          </div>
        </button>
      </div>

      {/* Active Trip Selector Box */}
      <div className="p-4 mx-4 my-3.5 bg-subtle/75 rounded-2xl border border-border-main space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            Current Trip
          </span>
          <div className="flex items-center gap-2.5">
            {onOpenJoinTrip && (
              <button
                type="button"
                onClick={onOpenJoinTrip}
                className="text-[11px] font-semibold text-ink-secondary hover:text-brand flex items-center gap-0.5 transition-colors"
                title="Join trip by invite code"
              >
                <KeyRound className="w-3 h-3" />
                <span>Join</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCreateTrip}
              className="text-[11px] font-semibold text-accent hover:opacity-80 flex items-center gap-0.5 transition-colors"
              title="Create new trip"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>
        </div>

        {isTripsLoading && trips.length === 0 ? (
          <div className="space-y-2 animate-pulse">
            <div className="h-9 bg-surface rounded-xl border border-border-main" />
            <div className="h-3 bg-hover-tint rounded w-3/4" />
          </div>
        ) : activeTrip && activeTravelerSummary ? (
          <>
            <select
              value={activeTrip.id}
              onChange={(e) => onSelectTrip(e.target.value)}
              aria-label="Current trip selector"
              className="w-full bg-surface text-xs font-semibold text-ink rounded-xl py-2 px-2.5 border border-border-main shadow-2xs focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.emoji} {t.title}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between text-[11px] text-ink-secondary gap-1">
              <span className="font-medium">
                {activeTravelerSummary.activeCount} active
                {activeTravelerSummary.invitedCount > 0
                  ? ` · ${activeTravelerSummary.invitedCount} pending`
                  : ''}
              </span>
              <span className="text-ink-muted">·</span>
              <span className="font-mono text-ink font-semibold tabular-nums truncate">
                {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
              </span>
            </div>
          </>
        ) : (
          <div className="text-xs text-ink-secondary space-y-2">
            <p className="font-medium">No trips created yet.</p>
            <button
              type="button"
              onClick={onOpenCreateTrip}
              className="w-full py-2 px-3 rounded-xl bg-surface border border-border-main text-ink font-semibold hover:bg-hover-tint/50 transition-colors text-center"
            >
              + Create First Trip
            </button>
          </div>
        )}
      </div>

      {/* Main Navigation Links */}
      <nav className="flex-1 px-3 py-1 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
          Workspace
        </div>
        {navItems.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left ${
                isActive
                  ? 'bg-brand text-brand-fg shadow-xs'
                  : 'text-ink-secondary hover:bg-subtle hover:text-ink'
              }`}
            >
              <span className={`shrink-0 ${isActive ? 'text-brand-fg' : 'text-brand'}`}>
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom User Profile & Sign Out Section */}
      <div className="p-4 border-t border-border-soft bg-subtle/45 space-y-3">
        <div className="flex items-center gap-3">
          <Avatar
            name={userDisplayName}
            avatarUrl={userAvatarUrl}
            size="md"
            className="ring-2 ring-border-main"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-ink truncate">{userDisplayName}</p>
            <p className="text-[11px] text-ink-muted truncate">{userEmail || 'Verified account'}</p>
          </div>
        </div>

        {onOpenDemo && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onOpenDemo}
            leftIcon={<Sparkles className="w-3.5 h-3.5 text-accent" />}
            className="w-full justify-start bg-surface border border-border-main"
          >
            Interactive Rajasthan Demo
          </Button>
        )}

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
