import React, { useState } from 'react';
import {
  Compass,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Luggage,
  Map as MapIcon,
  Menu,
  Palette,
  PieChart,
  Plane,
  Plus,
  Receipt,
  Scale,
  Sparkles,
  UserCog,
  X,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import { formatMinorUnits } from '../../lib/currency';
import { summarizeTripMembers } from '../../lib/memberRules';
import type { NavigationPage, Trip } from '../../types/trip';

export interface MobileNavProps {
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

export const MobileNav: React.FC<MobileNavProps> = ({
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
  const [drawerOpen, setDrawerOpen] = useState(false);

  const bottomShortcuts: { id: NavigationPage; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Explore', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'my-trips', label: 'Trips', icon: <Luggage className="w-5 h-5" /> },
    { id: 'route-planner', label: 'Route', icon: <MapIcon className="w-5 h-5" /> },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="w-5 h-5" /> },
    { id: 'settings', label: 'Themes', icon: <Palette className="w-5 h-5" /> },
  ];

  const allNavItems: { id: NavigationPage; label: string; icon: React.ReactNode }[] = [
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

  const handleNavClick = (page: NavigationPage) => {
    onNavigate(page);
    setDrawerOpen(false);
  };

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-surface/95 backdrop-blur-md border-b border-border-main sticky top-0 z-30 shadow-2xs">
        <button
          type="button"
          className="flex items-center gap-2 text-left"
          onClick={() => onNavigate('dashboard')}
        >
          <div className="w-8 h-8 rounded-lg bg-brand text-brand-fg flex items-center justify-center">
            <Plane className="w-4 h-4 -rotate-45" />
          </div>
          <span className="font-display text-lg text-ink">
            Trip<span className="text-accent">Split</span>
          </span>
        </button>

        <div className="flex items-center gap-2">
          {activeTrip ? (
            <select
              value={activeTrip.id}
              onChange={(e) => onSelectTrip(e.target.value)}
              aria-label="Active trip"
              className="text-xs bg-subtle text-ink font-semibold rounded-lg py-1.5 px-2 border border-border-main max-w-[140px] truncate focus:outline-none focus:ring-2 focus:ring-brand/25"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.emoji} {t.title}
                </option>
              ))}
            </select>
          ) : !isTripsLoading ? (
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={onOpenCreateTrip}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              New Trip
            </Button>
          ) : null}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="p-1.5 rounded-lg text-ink hover:bg-subtle"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Slide-out Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85%] bg-surface h-full shadow-2xl border-r border-border-main flex flex-col z-10 animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-border-soft flex items-center justify-between bg-surface">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand text-brand-fg flex items-center justify-center">
                  <Plane className="w-4 h-4 -rotate-45" />
                </div>
                <span className="font-display text-lg text-ink">
                  Trip<span className="text-accent">Split</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Trip Actions */}
            <div className="p-4 bg-subtle/75 border-b border-border-main space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Current Trip
                </span>
                <div className="flex items-center gap-2.5">
                  {onOpenJoinTrip && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onOpenJoinTrip();
                      }}
                      className="text-xs font-semibold text-ink-secondary hover:text-brand flex items-center gap-1"
                    >
                      <KeyRound className="w-3 h-3" />
                      <span>Join</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenCreateTrip();
                    }}
                    className="text-xs font-semibold text-accent flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                </div>
              </div>
              {activeTrip && activeTravelerSummary ? (
                <>
                  <p className="text-xs font-bold text-ink truncate">
                    {activeTrip.emoji} {activeTrip.title}
                  </p>
                  <p className="text-[11px] text-ink-secondary font-mono tabular-nums">
                    {activeTravelerSummary.activeCount} active
                    {activeTravelerSummary.invitedCount > 0
                      ? ` · ${activeTravelerSummary.invitedCount} pending`
                      : ''}{' '}
                    · {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
                  </p>
                </>
              ) : (
                <p className="text-xs text-ink-secondary">
                  {isTripsLoading ? 'Loading your trips...' : 'No trips yet. Create or join one to begin.'}
                </p>
              )}
            </div>

            {/* Nav list */}
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Mobile menu">
              {allNavItems.map((item) => {
                const isActive = currentPage === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                      isActive
                        ? 'bg-brand text-brand-fg shadow-xs'
                        : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <span className={isActive ? 'text-brand-fg' : 'text-brand'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* User footer & Sign Out */}
            <div className="p-4 border-t border-border-soft bg-subtle/45 space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={userDisplayName} avatarUrl={userAvatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink truncate">{userDisplayName}</p>
                  <p className="text-[10px] text-ink-muted truncate">
                    {userEmail || 'Verified account'}
                  </p>
                </div>
              </div>

              {onOpenDemo && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenDemo();
                  }}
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
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenEditProfile();
                    }}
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
                    onClick={() => {
                      setDrawerOpen(false);
                      onSignOut();
                    }}
                    isLoading={isSigningOut}
                    leftIcon={<LogOut className="w-3.5 h-3.5" />}
                    className="flex-1"
                  >
                    Sign Out
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Mobile Bar */}
      <nav
        aria-label="Bottom quick navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border-main px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_16px_-4px_rgba(0,0,0,0.08)]"
      >
        {bottomShortcuts.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all ${
                isActive ? 'text-brand font-bold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <div
                className={`p-1 rounded-lg transition-colors ${
                  isActive ? 'bg-brand-soft text-brand' : ''
                }`}
              >
                {item.icon}
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
