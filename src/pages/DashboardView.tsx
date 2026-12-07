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
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  trips,
  activeTrip,
  onNavigate,
  onSelectTrip,
  onOpenCreateTrip,
  onOpenAddExpense,
}) => {
  // Aggregate stats across all trips
  const totalTrackedExpenses = trips.reduce((sum, t) => sum + t.totalSpent, 0);
  const activeMembersCount = activeTrip.members.length;

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Welcome Banner Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#11145A] via-[#161B6D] to-[#1D237A] text-white p-6 sm:p-8 shadow-md">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold backdrop-blur-xs mb-3 border border-white/15">
            <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>Illustrative Sample Data · Task 1 Initial Foundation</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Welcome back, Alex!
          </h2>
          <p className="mt-2 text-sm text-[#D9EEFF]/80 leading-relaxed max-w-xl">
            Coordinate multi-stop itineraries, mid-trip joiners, and shared travel expenses with automatic minimum-transaction settlement.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              variant="accent"
              size="md"
              onClick={onOpenCreateTrip}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Create Trip
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => onNavigate('trip-overview')}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Open Active Itinerary
            </Button>
          </div>
        </div>

        {/* Decorative background watermark graphic */}
        <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 opacity-10 pointer-events-none select-none">
          <Compass className="w-80 h-80 text-white stroke-[1]" />
        </div>
      </div>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="md" className="border border-[#BCDDFC]/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
              Active Trips
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#D9EEFF] text-[#11145A] flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#11145A] mt-2 tabular-nums">
            {trips.length}
          </p>
          <p className="text-xs text-[#172B4D]/60 mt-1">1 ongoing, 1 planning, 1 archived</p>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
              Your Net Balance
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#16A36A]/15 text-[#16A36A] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#16A36A] mt-2 font-mono tabular-nums">
            +${activeTrip.members[0]?.netBalance.toFixed(2) || '0.00'}
          </p>
          <p className="text-xs text-[#16A36A] font-semibold mt-1">
            You are owed across current trip
          </p>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
              Total Tracked
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#D9EEFF] text-[#11145A] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#11145A] mt-2 font-mono tabular-nums">
            ${totalTrackedExpenses.toLocaleString()}
          </p>
          <p className="text-xs text-[#172B4D]/60 mt-1">Across all group voyages</p>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
              Current Group
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F28C28]/15 text-[#F28C28] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#11145A] mt-2 tabular-nums">
            {activeMembersCount} travelers
          </p>
          <p className="text-xs text-[#172B4D]/60 mt-1">Includes 1 mid-join, 1 early-leave</p>
        </Card>
      </div>

      {/* 2-Column Split: Active Trip Spotlight & Sample Spending Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Trip Spotlight (2 cols on desktop) */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#F28C28]">
                  Currently Active Expedition
                </span>
                <CardTitle className="text-xl flex items-center gap-2 mt-0.5">
                  <span>{activeTrip.emoji}</span>
                  <span>{activeTrip.title}</span>
                </CardTitle>
              </div>
              <Badge variant="green" size="md">
                Ongoing Trip
              </Badge>
            </CardHeader>

            <CardContent className="space-y-5">
              <p className="text-sm text-[#172B4D]/80 leading-relaxed">
                {activeTrip.description}
              </p>

              {/* Itinerary route strip */}
              <div className="p-4 bg-[#E8F5FF]/70 rounded-2xl border border-[#BCDDFC]/70">
                <div className="flex items-center justify-between mb-3 text-xs font-bold text-[#11145A]">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#F28C28]" />
                    <span>Multi-Stop Route ({activeTrip.stops.length} Waypoints)</span>
                  </span>
                  <button
                    onClick={() => onNavigate('route-planner')}
                    className="text-xs text-[#11145A] font-semibold hover:text-[#F28C28] flex items-center gap-1"
                  >
                    <span>View Map & Transits</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {activeTrip.stops.map((stop, idx) => (
                    <React.Fragment key={stop.id}>
                      <span className="inline-flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-[#BCDDFC] font-semibold text-[#11145A] shadow-2xs">
                        <span className="w-4 h-4 rounded-full bg-[#11145A] text-white text-[10px] flex items-center justify-center font-mono">
                          {stop.order}
                        </span>
                        <span>{stop.name}</span>
                      </span>
                      {idx < activeTrip.stops.length - 1 && (
                        <span className="text-[#172B4D]/40 font-bold">→</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* Budget Progress & Member Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 bg-white rounded-xl border border-[#BCDDFC]/60">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#172B4D]/70 font-medium">Trip Budget Used</span>
                    <span className="font-mono font-bold text-[#11145A] tabular-nums">
                      ${activeTrip.totalSpent} / ${activeTrip.totalBudget}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#D9EEFF] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#11145A] rounded-full"
                      style={{
                        width: `${Math.min(100, (activeTrip.totalSpent / activeTrip.totalBudget) * 100)}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[#172B4D]/60 mt-1.5">
                    ${activeTrip.totalBudget - activeTrip.totalSpent} budget buffer remaining
                  </p>
                </div>

                <div className="p-4 bg-white rounded-xl border border-[#BCDDFC]/60">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#172B4D]/70 font-medium">Travel Companions</span>
                    <button
                      onClick={() => onNavigate('trip-overview')}
                      className="text-[#11145A] hover:text-[#F28C28] font-semibold text-xs"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeTrip.members.map((m) => (
                      <div
                        key={m.id}
                        title={`${m.name} (${m.role})`}
                        className="w-8 h-8 rounded-full border-2 border-white bg-[#11145A] text-white flex items-center justify-center text-xs font-bold shadow-2xs"
                      >
                        {m.name.charAt(0)}
                      </div>
                    ))}
                    <span className="text-xs text-[#172B4D]/70 ml-2 font-medium">
                      5 travelers
                    </span>
                  </div>
                  <p className="text-[11px] text-[#172B4D]/60 mt-1.5">
                    David (Zurich join), Sophia (Milan leave)
                  </p>
                </div>
              </div>

              {/* Action row */}
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onNavigate('expenses')}
                  leftIcon={<Receipt className="w-4 h-4" />}
                >
                  View All Expenses ({activeTrip.expenses.length})
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('live-balances')}
                  leftIcon={<TrendingUp className="w-4 h-4" />}
                >
                  Check Balances
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onOpenAddExpense}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  + Quick Expense
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Recent Trips List Section */}
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">Recent Trips</CardTitle>
              <button
                onClick={() => onNavigate('my-trips')}
                className="text-xs font-semibold text-[#11145A] hover:text-[#F28C28] flex items-center gap-1"
              >
                <span>View All ({trips.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardHeader>
            <CardContent className="divide-y divide-[#E8F5FF] p-0">
              {trips.map((trip) => (
                <div
                  key={trip.id}
                  onClick={() => {
                    onSelectTrip(trip.id);
                    onNavigate('trip-overview');
                  }}
                  className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-[#F7FBFF] cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="text-2xl shrink-0 p-2 bg-[#D9EEFF]/60 rounded-xl">
                      {trip.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-[#11145A] truncate">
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
                          size="sm"
                        >
                          {trip.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#172B4D]/60 mt-0.5 flex items-center gap-2">
                        <span>{trip.destination}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{trip.startDate}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono text-[#11145A] tabular-nums">
                      ${trip.totalSpent}
                    </p>
                    <p className="text-[11px] text-[#172B4D]/60">
                      {trip.members.length} members
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Column: Sample Spending Overview & Quick Insights */}
        <div className="space-y-6">
          {/* Spending breakdown card */}
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader>
              <CardTitle className="text-base">Sample Spending Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#11145A]">🏨 Lodging & Stay</span>
                    <span className="font-mono text-[#172B4D] tabular-nums">$1,820 (53%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#D9EEFF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#11145A] rounded-full" style={{ width: '53%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#11145A]">🚆 Transport & Rail</span>
                    <span className="font-mono text-[#172B4D] tabular-nums">$820 (24%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#D9EEFF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#F28C28] rounded-full" style={{ width: '24%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#11145A]">🍽️ Dining & Food</span>
                    <span className="font-mono text-[#172B4D] tabular-nums">$420 (12%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#D9EEFF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#16A36A] rounded-full" style={{ width: '12%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#11145A]">🎟️ Tours & Activities</span>
                    <span className="font-mono text-[#172B4D] tabular-nums">$360 (11%)</span>
                  </div>
                  <div className="w-full h-2 bg-[#D9EEFF] rounded-full overflow-hidden">
                    <div className="h-full bg-[#6366F1] rounded-full" style={{ width: '11%' }} />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-[#D9EEFF]/50 rounded-xl border border-[#BCDDFC]/70 mt-4 text-xs text-[#172B4D]/80 leading-relaxed">
                <span className="font-bold text-[#11145A]">Auto-Settlement Ready:</span>{' '}
                TripSplit has clustered 12 peer debts into just 4 optimized transactions.
              </div>

              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => onNavigate('analytics-settlement')}
              >
                Inspect Settlement Graph
              </Button>
            </CardContent>
          </Card>

          {/* Next upcoming stop countdown */}
          <Card className="border border-[#BCDDFC]/80 bg-gradient-to-br from-white to-[#F0F7FF]">
            <CardHeader>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#11145A]/70">
                Next Leg on Route
              </span>
              <CardTitle className="text-base">Stop 2: Zurich & Interlaken</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[#172B4D]/80">
                <Calendar className="w-4 h-4 text-[#F28C28]" />
                <span>June 15 – June 19, 2026 (4 days)</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#172B4D]/80">
                <MapPin className="w-4 h-4 text-[#11145A]" />
                <span>TGV Lyria High-Speed from Paris (4h 05m)</span>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 mt-2">
                <span className="font-bold">Group Change:</span> David Kim joins the expedition here.
                Subsequent stays split 5-ways.
              </div>

              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => onNavigate('route-planner')}
              >
                Manage Route Segments
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
