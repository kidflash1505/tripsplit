import React from 'react';
import { LogOut, Plus, Receipt, Sparkles } from 'lucide-react';
import { Button } from '../ui/Button';
import { NavigationPage, Trip } from '../../types/trip';

export interface HeaderProps {
  currentPage: NavigationPage;
  activeTrip: Trip;
  onOpenCreateTrip: () => void;
  onOpenAddExpense: () => void;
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
  onOpenAddExpense,
  onSignOut,
  isSigningOut = false,
}) => {
  return (
    <header className="hidden md:flex items-center justify-between gap-4 px-6 py-4 bg-white/80 backdrop-blur-md border-b border-[#BCDDFC]/60 sticky top-0 z-20">
      {/* Breadcrumb zone */}
      <div className="flex items-center gap-2 text-xs text-[#172B4D]/70 min-w-0">
        <span className="font-semibold text-[#11145A]">TripSplit</span>
        <span>/</span>
        <span className="font-semibold text-[#11145A] truncate">{activeTrip.title}</span>
        <span>/</span>
        <span className="text-[#172B4D] font-medium">{pageTitles[currentPage]}</span>
      </div>

      {/* Illustrative data badge & Action CTAs */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 bg-[#D9EEFF]/60 rounded-lg text-[11px] text-[#11145A] font-medium border border-[#BCDDFC]/50">
          <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
          <span>Demo Foundation Mode</span>
        </div>

        <a
          href="/tripsplit-foundation.zip"
          download="tripsplit-foundation.zip"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#11145A] bg-[#D9EEFF] hover:bg-[#BCDDFC] rounded-xl border border-[#BCDDFC] transition-colors"
          title="Download full project code as ZIP"
        >
          <span>📦 Download Code (.zip)</span>
        </a>

        <Button
          variant="outline"
          size="sm"
          onClick={onOpenCreateTrip}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          New Trip
        </Button>

        <Button
          variant="accent"
          size="sm"
          onClick={onOpenAddExpense}
          leftIcon={<Receipt className="w-3.5 h-3.5" />}
        >
          Add Expense
        </Button>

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
