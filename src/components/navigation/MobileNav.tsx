import React, { useState } from 'react';
import {
  LayoutDashboard,
  Luggage,
  Map,
  Receipt,
  Scale,
  Menu,
  X,
  Plus,
  Plane,
  Compass,
  PieChart,
  Sparkles,
} from 'lucide-react';
import { NavigationPage, Trip } from '../../types/trip';

export interface MobileNavProps {
  currentPage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  activeTrip: Trip;
  trips: Trip[];
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  onOpenAddExpense: () => void;
  onOpenDesignSpecs?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentPage,
  onNavigate,
  activeTrip,
  trips,
  onSelectTrip,
  onOpenCreateTrip,
  onOpenDesignSpecs,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const bottomShortcuts: { id: NavigationPage; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'my-trips', label: 'Trips', icon: <Luggage className="w-5 h-5" /> },
    { id: 'route-planner', label: 'Route', icon: <Map className="w-5 h-5" /> },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="w-5 h-5" /> },
    { id: 'live-balances', label: 'Balances', icon: <Scale className="w-5 h-5" /> },
  ];

  const allNavItems: { id: NavigationPage; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'my-trips', label: 'My Trips', icon: <Luggage className="w-4 h-4" /> },
    { id: 'trip-overview', label: 'Trip Overview', icon: <Compass className="w-4 h-4" /> },
    { id: 'route-planner', label: 'Route Planner', icon: <Map className="w-4 h-4" /> },
    { id: 'expenses', label: 'Expenses & Splits', icon: <Receipt className="w-4 h-4" /> },
    { id: 'live-balances', label: 'Live Balances', icon: <Scale className="w-4 h-4" /> },
    { id: 'analytics-settlement', label: 'Settlement & Analytics', icon: <PieChart className="w-4 h-4" /> },
  ];

  const handleNavClick = (page: NavigationPage) => {
    onNavigate(page);
    setDrawerOpen(false);
  };

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-[#D4E7FA] sticky top-0 z-30 shadow-xs">
        <div className="flex items-center gap-2 cursor-pointer" onClick={() => onNavigate('dashboard')}>
          <div className="w-8 h-8 rounded-lg bg-[#0B1238] text-white flex items-center justify-center shadow-xs">
            <Plane className="w-4 h-4 text-[#F28C28] -rotate-45" />
          </div>
          <span className="font-extrabold text-base text-[#0B1238]">
            Trip<span className="text-[#F28C28]">Split</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeTrip.id}
            onChange={(e) => onSelectTrip(e.target.value)}
            aria-label="Active trip"
            className="text-xs bg-[#F0F8FF] text-[#0B1238] font-bold rounded-lg py-1.5 px-2 border border-[#D4E7FA] max-w-[130px] truncate cursor-pointer"
          >
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.emoji} {t.title}
              </option>
            ))}
          </select>

          <button
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="p-1.5 rounded-lg text-[#0B1238] hover:bg-[#F0F8FF] transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Slide-out Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0B1238]/50 backdrop-blur-xs transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85%] bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-[#F0F7FF] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#0B1238] text-white flex items-center justify-center">
                  <Plane className="w-4 h-4 text-[#F28C28] -rotate-45" />
                </div>
                <span className="font-extrabold text-base text-[#0B1238]">
                  Trip<span className="text-[#F28C28]">Split</span>
                </span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0B1238]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Trip Selector Box */}
            <div className="p-4 bg-[#F0F8FF] border-b border-[#D4E7FA]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7]">
                  Current Expedition
                </span>
                <button
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenCreateTrip();
                  }}
                  className="text-xs font-bold text-[#0284C7] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
              <p className="text-xs font-bold text-[#0B1238] truncate">
                {activeTrip.emoji} {activeTrip.title}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {activeTrip.stops.length} stops · {activeTrip.members.length} members · ${activeTrip.totalSpent}
              </p>
            </div>

            {/* Nav list */}
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {allNavItems.map((item) => {
                const isActive = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#0B1238] text-white shadow-xs'
                        : 'text-[#1E293B] hover:bg-[#F0F8FF] hover:text-[#0284C7]'
                    }`}
                  >
                    <span className={isActive ? 'text-[#0284C7]' : 'text-[#64748B]'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {onOpenDesignSpecs && (
                <button
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenDesignSpecs();
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#0284C7] bg-[#E0F2FE] hover:bg-[#BAE6FD] transition-colors mt-3"
                >
                  <Sparkles className="w-4 h-4 text-[#F28C28]" />
                  <span>Design System Specs</span>
                </button>
              )}
            </nav>

            {/* User footer */}
            <div className="p-4 border-t border-[#F0F7FF] bg-[#FAFDFE]">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#0B1238] text-white flex items-center justify-center font-bold text-xs">
                  AR
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0B1238] truncate">Alex Rivera</p>
                  <p className="text-[10px] text-[#64748B] truncate">alex@example.com</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Mobile Thumb Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#D4E7FA] px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_16px_rgba(11,18,56,0.04)]">
        {bottomShortcuts.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all cursor-pointer min-h-[44px] ${
                isActive ? 'text-[#0284C7] font-bold' : 'text-[#64748B] hover:text-[#0B1238]'
              }`}
            >
              <div
                className={`p-1 rounded-lg transition-colors ${
                  isActive ? 'bg-[#E0F2FE] text-[#0284C7]' : ''
                }`}
              >
                {item.icon}
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight font-semibold">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
