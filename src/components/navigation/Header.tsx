import React from 'react';
import { KeyRound, LogOut, Palette, Plus, Sparkles, UserCog } from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import type { NavigationPage, Trip } from '../../types/trip';

export interface HeaderProps {
  currentPage: NavigationPage;
  activeTrip: Trip | null;
  onNavigate?: (page: NavigationPage) => void;
  onOpenDemo?: () => void;
  onOpenJoinTrip?: () => void;
  onOpenCreateTrip: () => void;
  onOpenEditProfile?: () => void;
  onSignOut?: () => void;
  isSigningOut?: boolean;
}

const pageTitles: Record<NavigationPage, string> = {
  dashboard: 'Trip Discovery & Overview',
  'my-trips': 'My Trips Collection',
  'trip-overview': 'Trip Details & Companions',
  'route-planner': 'Multi-Stop Route Planner',
  expenses: 'Shared Trip Expenses',
  'live-balances': 'Live Balances & Debt Matrix',
  'analytics-settlement': 'Analytics & Settlement Resolution',
  settings: 'Appearance & Colour Themes',
};

export const Header: React.FC<HeaderProps> = ({
  currentPage,
  activeTrip,
  onNavigate,
  onOpenDemo,
  onOpenJoinTrip,
  onOpenCreateTrip,
  onOpenEditProfile,
  onSignOut,
  isSigningOut = false,
}) => {
  return (
    <header className="hidden lg:flex items-center justify-between gap-4 px-6 py-3.5 bg-surface/90 backdrop-blur-md border-b border-border-main sticky top-0 z-20">
      {/* Breadcrumb zone */}
      <div className="flex items-center gap-2 text-xs text-ink-muted min-w-0">
        <span className="font-bold text-ink">TripSplit</span>
        <span>/</span>
        <span className="font-semibold text-ink-secondary truncate">
          {activeTrip ? activeTrip.title : 'Workspace'}
        </span>
        {activeTrip && (
          <Badge variant="sky" size="sm">
            {activeTrip.currency}
          </Badge>
        )}
        <span>/</span>
        <span className="text-brand font-semibold truncate">{pageTitles[currentPage]}</span>
      </div>

      {/* Action CTAs */}
      <div className="flex items-center gap-2 shrink-0">
        {onOpenDemo && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenDemo}
            leftIcon={<Sparkles className="w-3.5 h-3.5 text-accent" />}
            title="Open isolated interactive Rajasthan competition demo"
          >
            Demo
          </Button>
        )}
        {onOpenJoinTrip && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenJoinTrip}
            leftIcon={<KeyRound className="w-3.5 h-3.5" />}
          >
            Join Trip
          </Button>
        )}

        <Button
          type="button"
          variant="accent"
          size="sm"
          onClick={onOpenCreateTrip}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          New Trip
        </Button>

        {onNavigate && (
          <Button
            type="button"
            variant={currentPage === 'settings' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => onNavigate('settings')}
            leftIcon={<Palette className="w-3.5 h-3.5" />}
            title="Customize color theme and dark mode"
          >
            Theme
          </Button>
        )}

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
