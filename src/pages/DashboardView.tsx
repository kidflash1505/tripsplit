import React from 'react';
import {
  Compass,
  Plus,
  ArrowRight,
  TrendingUp,
  Receipt,
  MapPin,
  Calendar,
  Wallet,
  Sparkles,
  Plane,
  Scale,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Trip, NavigationPage } from '../types/trip';

export interface DashboardViewProps {
  trips: Trip[];
  activeTrip: Trip;
  onNavigate: (page: NavigationPage) => void;
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  onOpenAddExpense: () => void;
  onOpenDesignSpecs?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  trips,
  activeTrip,
  onNavigate,
  onSelectTrip,
  onOpenCreateTrip,
  onOpenAddExpense,
  onOpenDesignSpecs,
}) => {
  const totalTrackedExpenses = trips.reduce((sum, t) => sum + t.totalSpent, 0);
  const activeMembersCount = activeTrip.members.length;
  const budgetPercent = Math.min(100, Math.round((activeTrip.totalSpent / activeTrip.totalBudget) * 100));

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Executive Hero Banner Card: Deep Navy with Azure & Orange Micro-Accents */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1238] via-[#11145A] to-[#19216C] text-white p-6 sm:p-8 shadow-[0_8px_30px_rgba(11,18,56,0.18)] border border-[#1D2871]">
        <div className="relative z-10 max-w-3xl">
          {/* Top Micro-Badge row */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold backdrop-blur-md border border-white/15">
              <span className="w-2 h-2 rounded-full bg-[#F28C28]" />
              <span>Active Expedition · 14-Day European Circuit</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#BAE6FD] bg-[#0284C7]/20 px-2.5 py-0.5 rounded-full border border-[#0284C7]/40 font-mono">
              PAR · ZRH · MXP · FLR · ROM
            </span>
          </div>

          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
            Euro Rail Grand Tour 2026
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#D4E7FA] leading-relaxed max-w-2xl font-normal">
            Coordinating multi-stop transit routes, mid-trip joiners, and group expense allocations with real-time settlement.
          </p>

          {/* Quick CTA Actions: Sky Blue Azure + Secondary Outline */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              variant="azure"
              size="md"
              onClick={onOpenAddExpense}
              leftIcon={<Receipt className="w-4 h-4 text-white" />}
            >
              Add Expense
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => onNavigate('route-planner')}
              leftIcon={<MapPin className="w-4 h-4 text-[#0284C7]" />}
            >
              View Route Timeline
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => onNavigate('live-balances')}
              leftIcon={<Scale className="w-4 h-4 text-[#0B1238]" />}
              className="bg-white/10 border-white/20 text-white hover:bg-white/20 hover:border-white/40"
            >
              Check Balances
            </Button>
          </div>
        </div>

        {/* Ambient Travel Watermark Icon */}
        <div className="absolute right-0 bottom-0 translate-x-10 translate-y-10 opacity-10 pointer-events-none select-none">
          <Plane className="w-72 h-72 text-white stroke-[1] -rotate-45" />
        </div>
      </div>

      {/* 4 Financial & Travel KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Net Balance */}
        <Card padding="md" className="border border-[#D4E7FA] relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Your Net Balance
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#EDFAF6] text-[#0D9488] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0D9488] mt-2 font-mono tabular-nums">
            +${activeTrip.members[0]?.netBalance.toFixed(2) || '0.00'}
          </p>
          <div className="flex items-center gap-1.5 mt-1.5 text-xs text-[#0D9488] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>You are owed across trip</span>
          </div>
        </Card>

        {/* KPI 2: Total Spent */}
        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Trip Spend
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#F0F8FF] text-[#0284C7] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-2 font-mono tabular-nums">
            ${activeTrip.totalSpent.toLocaleString()}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            Budget: <span className="font-semibold text-[#0B1238]">${activeTrip.totalBudget.toLocaleString()}</span>
          </p>
        </Card>

        {/* KPI 3: Route Progress */}
        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Multi-Stop Route
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#FFF4EB] text-[#F28C28] flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-2 font-mono tabular-nums">
            {activeTrip.stops.length} Stops
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            Next: <span className="font-semibold text-[#0B1238]">Zurich (Stop 2)</span>
          </p>
        </Card>

        {/* KPI 4: Travel Circle */}
        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Travel Circle
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#F0F8FF] text-[#0284C7] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-2 font-mono tabular-nums">
            {activeMembersCount} Members
          </p>
          <p className="text-xs text-[#F28C28] font-semibold mt-1.5 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F28C28]" />
            <span>1 mid-join, 1 early-departure</span>
          </p>
        </Card>
      </div>

      {/* Main 2-Column Split: Active Itinerary Highlight & Financial Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Active Itinerary Waypoints & Recent Trips */}
        <div className="lg:col-span-2 space-y-6">
          {/* Active Expedition Waypoint Strip Card */}
          <Card className="border border-[#D4E7FA]">
            <CardHeader className="flex-row items-center justify-between bg-white">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7]">
                  Transit Waypoints
                </span>
                <CardTitle className="text-base sm:text-lg flex items-center gap-2 mt-0.5">
                  <span>Itinerary Chain ({activeTrip.stops.length} Destinations)</span>
                </CardTitle>
              </div>
              <button
                onClick={() => onNavigate('route-planner')}
                className="text-xs font-bold text-[#0284C7] hover:text-[#0369A1] flex items-center gap-1"
              >
                <span>Full Timeline</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Waypoint nodes chain */}
              <div className="p-4 bg-[#F0F8FF] rounded-2xl border border-[#D4E7FA]">
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                  {activeTrip.stops.map((stop, idx) => (
                    <div
                      key={stop.id}
                      className="bg-white p-3 rounded-xl border border-[#D4E7FA] shadow-2xs flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="w-5 h-5 rounded-md bg-[#0B1238] text-white text-[10px] font-bold flex items-center justify-center font-mono">
                          {stop.order}
                        </span>
                        {stop.order === 2 && (
                          <span className="text-[9px] bg-[#FFF4EB] text-[#F28C28] font-bold px-1 rounded border border-[#FED7AA]">
                            Join
                          </span>
                        )}
                        {stop.order === 3 && (
                          <span className="text-[9px] bg-[#FFF1F3] text-[#E11D48] font-bold px-1 rounded border border-[#FECDD3]">
                            Leave
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-[#0B1238] truncate">{stop.name}</p>
                      <p className="text-[10px] text-[#64748B] mt-0.5">{stop.arrivalDate.slice(5)}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Budget Bar & Travelers summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-4 bg-white rounded-xl border border-[#D4E7FA]">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#64748B] font-medium">Budget Utilized</span>
                    <span className="font-mono font-bold text-[#0B1238] tabular-nums">
                      {budgetPercent}% (${activeTrip.totalSpent} / ${activeTrip.totalBudget})
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#E0F2FE] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] rounded-full"
                      style={{ width: `${budgetPercent}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#0D9488] font-semibold mt-1.5">
                    ${activeTrip.totalBudget - activeTrip.totalSpent} buffer safely within limits
                  </p>
                </div>

                <div className="p-4 bg-white rounded-xl border border-[#D4E7FA]">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#64748B] font-medium">Travel Companions</span>
                    <button
                      onClick={() => onNavigate('trip-overview')}
                      className="text-[#0284C7] hover:text-[#0369A1] font-bold text-xs"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeTrip.members.map((m) => (
                      <div
                        key={m.id}
                        title={`${m.name} (${m.role})`}
                        className="w-8 h-8 rounded-full border-2 border-white bg-[#0B1238] text-white flex items-center justify-center text-xs font-bold shadow-2xs"
                      >
                        {m.name.charAt(0)}
                      </div>
                    ))}
                    <span className="text-xs text-[#64748B] ml-2 font-medium">
                      5 travelers
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-1.5">
                    David (Zurich arrival), Sophia (Milan departure)
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Recent Trips Portfolio */}
          <Card className="border border-[#D4E7FA]">
            <CardHeader className="flex-row items-center justify-between bg-white">
              <CardTitle className="text-base sm:text-lg">Recent Expeditions</CardTitle>
              <button
                onClick={() => onNavigate('my-trips')}
                className="text-xs font-bold text-[#0284C7] hover:text-[#0369A1] flex items-center gap-1"
              >
                <span>View All ({trips.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardHeader>
            <CardContent className="divide-y divide-[#F0F7FF] p-0">
              {trips.map((trip) => (
                <div
                  key={trip.id}
                  onClick={() => {
                    onSelectTrip(trip.id);
                    onNavigate('trip-overview');
                  }}
                  className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-[#F0F8FF] cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="text-2xl shrink-0 p-2.5 bg-[#F0F8FF] rounded-2xl border border-[#D4E7FA]">
                      {trip.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-[#0B1238] truncate">
                          {trip.title}
                        </h4>
                        <Badge
                          variant={
                            trip.status === 'ongoing'
                              ? 'green'
                              : trip.status === 'planning'
                              ? 'orange'
                              : 'neutral'
                          }
                          size="xs"
                        >
                          {trip.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-2">
                        <span>{trip.destination}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{trip.startDate}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono text-[#0B1238] tabular-nums">
                      ${trip.totalSpent}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {trip.members.length} travelers
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Col: Spending Overview & Settle Up Status */}
        <div className="space-y-6">
          {/* Sample Spending Breakdown Card */}
          <Card className="border border-[#D4E7FA]">
            <CardHeader className="bg-white">
              <CardTitle className="text-base">Expenditure Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-[#0B1238]">🏨 Lodging & Villas</span>
                    <span className="font-mono font-semibold text-[#0B1238] tabular-nums">$1,820 (53%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#F0F8FF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#0B1238] rounded-full" style={{ width: '53%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-[#0B1238]">🚆 High-Speed Rail</span>
                    <span className="font-mono font-semibold text-[#0B1238] tabular-nums">$820 (24%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#F0F8FF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#0284C7] rounded-full" style={{ width: '24%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-[#0B1238]">🍽️ Group Dining</span>
                    <span className="font-mono font-semibold text-[#0B1238] tabular-nums">$420 (12%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#F0F8FF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#F28C28] rounded-full" style={{ width: '12%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-[#0B1238]">🎟️ Tours & Passes</span>
                    <span className="font-mono font-semibold text-[#0B1238] tabular-nums">$360 (11%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#F0F8FF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#0D9488] rounded-full" style={{ width: '11%' }} />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA] text-xs text-[#1E293B] leading-relaxed">
                <span className="font-bold text-[#0B1238]">Auto-Settlement Ready:</span>{' '}
                TripSplit collapsed 12 standard peer debts into 4 optimized transactions.
              </div>

              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => onNavigate('live-balances')}
              >
                Inspect Settlement Flow
              </Button>
            </CardContent>
          </Card>

          {/* Quick Actions Card */}
          <Card className="border border-[#D4E7FA] bg-gradient-to-br from-white to-[#FAFDFE]">
            <CardHeader className="bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7]">
                Quick Navigator
              </span>
              <CardTitle className="text-base">Travel & Ledger Shortcuts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Button
                variant="azure"
                size="sm"
                className="w-full"
                onClick={onOpenCreateTrip}
                leftIcon={<Plus className="w-4 h-4 text-white" />}
              >
                Create New Expedition
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => onNavigate('expenses')}
                leftIcon={<Receipt className="w-4 h-4 text-[#0284C7]" />}
              >
                View All Expenses ({activeTrip.expenses.length})
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => onNavigate('analytics-settlement')}
                leftIcon={<Sparkles className="w-4 h-4 text-[#F28C28]" />}
              >
                End-of-Trip Settlement
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
