import React from 'react';
import { LogOut, Plus, UserCog } from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import type { NavigationPage, Trip } from '../../types/trip';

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
    <header className="hidden lg:flex items-center justify-between gap-4 px-6 py-3.5 bg-white/90 backdrop-blur-md border-b border-[#D4E7FA] sticky top-0 z-20">
      {/* Breadcrumb zone */}
      <div className="flex items-center gap-2 text-xs text-[#475569] min-w-0">
        <span className="font-bold text-[#0B1238]">TripSplit</span>
        <span className="text-[#94A3B8]">/</span>
        <span className="font-semibold text-[#0B1238] truncate">
          {activeTrip ? activeTrip.title : 'Workspace'}
        </span>
        {activeTrip && (
          <Badge variant="azure" size="sm">
            {activeTrip.currency}
          </Badge>
        )}
        <span className="text-[#94A3B8]">/</span>
        <span className="text-[#0284C7] font-semibold truncate">{pageTitles[currentPage]}</span>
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
