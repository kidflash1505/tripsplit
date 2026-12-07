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
  LogOut,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { NavigationPage, Trip } from '../../types/trip';

export interface MobileNavProps {
  currentPage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  activeTrip: Trip;
  trips: Trip[];
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  onOpenAddExpense: () => void;
  userDisplayName?: string;
  userEmail?: string;
  userInitials?: string;
  onSignOut?: () => void;
  isSigningOut?: boolean;
}

export const MobileNav: React.FC<MobileNavProps> = ({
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
  const [drawerOpen, setDrawerOpen] = useState(false);

  const bottomShortcuts: { id: NavigationPage; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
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
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="w-4 h-4" /> },
    { id: 'live-balances', label: 'Live Balances', icon: <Scale className="w-4 h-4" /> },
    { id: 'analytics-settlement', label: 'Analytics & Settlement', icon: <PieChart className="w-4 h-4" /> },
  ];

  const handleNavClick = (page: NavigationPage) => {
    onNavigate(page);
    setDrawerOpen(false);
  };

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-[#BCDDFC]/70 sticky top-0 z-30 shadow-xs">
        <div className="flex items-center gap-2" onClick={() => onNavigate('dashboard')}>
          <div className="w-8 h-8 rounded-lg bg-[#11145A] text-white flex items-center justify-center">
            <Plane className="w-4 h-4 text-[#F28C28] -rotate-45" />
          </div>
          <span className="font-extrabold text-base text-[#11145A]">
            Trip<span className="text-[#F28C28]">Split</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeTrip.id}
            onChange={(e) => onSelectTrip(e.target.value)}
            aria-label="Active trip"
            className="text-xs bg-[#E8F5FF] text-[#11145A] font-medium rounded-lg py-1 px-2 border border-[#BCDDFC] max-w-[130px] truncate"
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
            className="p-1.5 rounded-lg text-[#11145A] hover:bg-[#D9EEFF]"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Slide-out Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#11145A]/40 backdrop-blur-xs transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85%] bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-[#E8F5FF] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#11145A] text-white flex items-center justify-center">
                  <Plane className="w-4 h-4 text-[#F28C28] -rotate-45" />
                </div>
                <span className="font-extrabold text-base text-[#11145A]">
                  Trip<span className="text-[#F28C28]">Split</span>
                </span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#172B4D]/60 hover:text-[#11145A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Trip Action */}
            <div className="p-4 bg-[#E8F5FF]/70 border-b border-[#BCDDFC]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#11145A]/70">
                  Current Trip
                </span>
                <button
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenCreateTrip();
                  }}
                  className="text-xs font-semibold text-[#11145A] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
              <p className="text-xs font-bold text-[#11145A] truncate">
                {activeTrip.emoji} {activeTrip.title}
              </p>
              <p className="text-[11px] text-[#172B4D]/60 mt-0.5">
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
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                      isActive
                        ? 'bg-[#11145A] text-white shadow-xs'
                        : 'text-[#172B4D] hover:bg-[#D9EEFF]/60'
                    }`}
                  >
                    <span className={isActive ? 'text-[#F28C28]' : 'text-[#11145A]/70'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* User footer & Sign Out */}
            <div className="p-4 border-t border-[#E8F5FF] bg-[#F7FBFF] space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[#11145A] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {userInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#11145A] truncate">{userDisplayName}</p>
                  <p className="text-[10px] text-[#172B4D]/60 truncate">{userEmail}</p>
                </div>
              </div>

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
                  className="w-full"
                >
                  Sign Out
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Mobile Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#BCDDFC]/70 px-2 py-1.5 flex items-center justify-around shadow-lg">
        {bottomShortcuts.map((item) => {
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all ${
                isActive ? 'text-[#11145A] font-bold' : 'text-[#172B4D]/60 hover:text-[#11145A]'
              }`}
            >
              <div
                className={`p-1 rounded-lg transition-colors ${
                  isActive ? 'bg-[#D9EEFF] text-[#11145A]' : ''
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
