import React from 'react';
import { LogOut, Plus, UserCog } from 'lucide-react';
import { Button } from '../ui/Button';
import { NavigationPage, Trip } from '../../types/trip';

export interface HeaderProps {
  currentPage: NavigationPage;
  activeTrip: Trip | null;
  onOpenCreateTrip: () => void;
  onOpenEditProfile?: () => void;
  onSignOut?: () => void;
  isSigningOut?: boolean;
}

const pageTitles: Record<NavigationPage, string> = {
  'dashboard': 'Trip Overview Dashboard',
  'my-trips': 'My Trips Collection',
  'trip-overview': 'Trip Details & Travelers',
  'route-planner': 'Multi-Stop Route Planner',
  'expenses': 'Shared Trip Expenses',
  'live-balances': 'Live Balances & Debt Matrix',
  'analytics-settlement': 'Analytics & Settlement Resolution',
};

export const Header: React.FC<HeaderProps> = ({
  currentPage,
  activeTrip,
  onOpenCreateTrip,
  onOpenEditProfile,
  onSignOut,
  isSigningOut = false,
}) => {
  return (
    <header className="hidden md:flex items-center justify-between gap-4 px-6 py-4 bg-white/80 backdrop-blur-md border-b border-[#BCDDFC]/60 sticky top-0 z-20">
      {/* Breadcrumb zone */}
      <div className="flex items-center gap-2 text-xs text-[#172B4D]/70 min-w-0">
        <span className="font-semibold text-[#11145A]">TripSplit</span>
        <span>/</span>
        <span className="font-semibold text-[#11145A] truncate">
          {activeTrip ? activeTrip.title : 'Workspace'}
        </span>
        <span>/</span>
        <span className="text-[#172B4D] font-medium truncate">{pageTitles[currentPage]}</span>
      </div>

      {/* Action CTAs */}
      <div className="flex items-center gap-2.5 shrink-0">
        <Button
          type="button"
          variant="accent"
          size="sm"
          onClick={onOpenCreateTrip}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          New Trip
        </Button>

        {onOpenEditProfile && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenEditProfile}
            leftIcon={<UserCog className="w-3.5 h-3.5" />}
          >
            Profile
          </Button>
        )}

        {onSignOut && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onSignOut}
            isLoading={isSigningOut}
            leftIcon={<LogOut className="w-3.5 h-3.5" />}
            title="Sign out of TripSplit"
          >
            Sign Out
          </Button>
        )}
      </div>
    </header>
  );
};
