import React from 'react';
import { Plus, Receipt, Sparkles, Monitor, Smartphone, Download } from 'lucide-react';
import { Button } from '../ui/Button';
import { NavigationPage, Trip } from '../../types/trip';

export interface HeaderProps {
  currentPage: NavigationPage;
  activeTrip: Trip;
  previewDevice: 'desktop' | 'mobile';
  onToggleDevice: (device: 'desktop' | 'mobile') => void;
  onOpenCreateTrip: () => void;
  onOpenAddExpense: () => void;
  onOpenDesignSpecs: () => void;
}

const pageTitles: Record<NavigationPage, string> = {
  'dashboard': 'Executive Dashboard',
  'my-trips': 'My Trips Portfolio',
  'trip-overview': 'Itinerary & Attendance',
  'route-planner': 'Multi-Stop Route Planner',
  'expenses': 'Shared Expenses Ledger',
  'live-balances': 'Live Balances & Debt Matrix',
  'analytics-settlement': 'Algorithmic Settlement',
};

export const Header: React.FC<HeaderProps> = ({
  currentPage,
  activeTrip,
  previewDevice,
  onToggleDevice,
  onOpenCreateTrip,
  onOpenAddExpense,
  onOpenDesignSpecs,
}) => {
  return (
    <header className="hidden md:flex items-center justify-between gap-4 px-6 py-3.5 bg-white/90 backdrop-blur-md border-b border-[#D4E7FA] sticky top-0 z-20 shadow-xs">
      {/* Breadcrumb zone with deep navy & azure */}
      <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0">
        <span className="font-extrabold text-[#0B1238]">TripSplit</span>
        <span className="text-[#CBD5E1]">/</span>
        <span className="font-bold text-[#0B1238] truncate">{activeTrip.title}</span>
        <span className="text-[#CBD5E1]">/</span>
        <span className="text-[#0284C7] font-semibold">{pageTitles[currentPage]}</span>
      </div>

      {/* Center/Right Control Bar */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Desktop / Mobile Device Viewport Switcher */}
        <div className="flex items-center p-1 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA]">
          <button
            onClick={() => onToggleDevice('desktop')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              previewDevice === 'desktop'
                ? 'bg-white text-[#0B1238] shadow-xs'
                : 'text-[#64748B] hover:text-[#0B1238]'
            }`}
            title="Desktop 1440px viewport"
          >
            <Monitor className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>Desktop</span>
          </button>
          <button
            onClick={() => onToggleDevice('mobile')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              previewDevice === 'mobile'
                ? 'bg-white text-[#0B1238] shadow-xs'
                : 'text-[#64748B] hover:text-[#0B1238]'
            }`}
            title="Mobile device mockup preview"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>Mobile Preview</span>
          </button>
        </div>

        {/* Design System Specs Button */}
        <button
          onClick={onOpenDesignSpecs}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0284C7] bg-[#E0F2FE] hover:bg-[#BAE6FD] rounded-xl border border-[#BAE6FD] transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
          <span>Design Tokens</span>
        </button>

        {/* Download Code Zip */}
        <a
          href="/tripsplit-foundation.zip"
          download="tripsplit-foundation.zip"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1238] bg-white hover:bg-[#F0F8FF] rounded-xl border border-[#D4E7FA] transition-colors cursor-pointer"
          title="Download complete project ZIP"
        >
          <Download className="w-3.5 h-3.5 text-[#64748B]" />
          <span>.zip</span>
        </a>

        {/* Actions */}
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenCreateTrip}
          leftIcon={<Plus className="w-3.5 h-3.5 text-[#0284C7]" />}
        >
          New Trip
        </Button>

        <Button
          variant="azure"
          size="sm"
          onClick={onOpenAddExpense}
          leftIcon={<Receipt className="w-3.5 h-3.5 text-white" />}
        >
          Add Expense
        </Button>
      </div>
    </header>
  );
};
