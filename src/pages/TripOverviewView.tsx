import React, { useState } from 'react';
import {
  Users,
  MapPin,
  Calendar,
  Wallet,
  Receipt,
  UserPlus,
  ArrowRight,
  ShieldCheck,
  Plane,
  AlertCircle,
  Clock,
  CheckCircle2,
  Mail,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Trip, NavigationPage } from '../types/trip';

export interface TripOverviewViewProps {
  trip: Trip;
  onNavigate: (page: NavigationPage) => void;
  onOpenInvite: () => void;
  onOpenAddStop: () => void;
  onOpenAddExpense: () => void;
}

export const TripOverviewView: React.FC<TripOverviewViewProps> = ({
  trip,
  onNavigate,
  onOpenInvite,
  onOpenAddExpense,
}) => {
  const [selectedMemberTab, setSelectedMemberTab] = useState<'all' | 'full' | 'partial'>('all');

  const filteredMembers = trip.members.filter((m) => {
    if (selectedMemberTab === 'full') return !m.isMidTripJoiner && !m.isEarlyLeaver;
    if (selectedMemberTab === 'partial') return m.isMidTripJoiner || m.isEarlyLeaver;
    return true;
  });

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Trip Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#D4E7FA] shadow-travel-card flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#F0F8FF] text-3xl flex items-center justify-center shrink-0 border border-[#D4E7FA] shadow-xs">
            {trip.emoji}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <Badge variant="navy" size="xs">
                {trip.currency} Itinerary
              </Badge>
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
              <span className="text-xs text-[#64748B] flex items-center gap-1 font-medium">
                <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>{trip.startDate} — {trip.endDate}</span>
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] tracking-tight">
              {trip.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1 flex items-center gap-1.5 font-medium">
              <MapPin className="w-4 h-4 text-[#F28C28] shrink-0" />
              <span>{trip.destination}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenInvite}
            leftIcon={<UserPlus className="w-4 h-4 text-[#0284C7]" />}
          >
            Invite Member
          </Button>
          <Button
            variant="azure"
            size="sm"
            onClick={onOpenAddExpense}
            leftIcon={<Receipt className="w-4 h-4 text-white" />}
          >
            Add Expense
          </Button>
        </div>
      </div>

      {/* 4 Financial & Route Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card padding="md" className="border border-[#D4E7FA]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Total Budget
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1 font-mono tabular-nums">
            ${trip.totalBudget.toLocaleString()}
          </p>
          <span className="text-xs text-[#64748B]">Allocated pool</span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Actual Spend
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1 font-mono tabular-nums">
            ${trip.totalSpent.toLocaleString()}
          </p>
          <span className="text-xs text-[#0D9488] font-bold">
            ${trip.totalBudget - trip.totalSpent} remaining
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Route Stops
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1 tabular-nums">
            {trip.stops.length} Cities
          </p>
          <span className="text-xs text-[#64748B]">4 transit legs</span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Group Size
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1 tabular-nums">
            {trip.members.length} Travelers
          </p>
          <span className="text-xs text-[#F28C28] font-semibold">Flexible attendance</span>
        </Card>
      </div>

      {/* Main Grid: Group Members & Route Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Members Management Card (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border border-[#D4E7FA]">
            <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
              <div>
                <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#0B1238]" />
                  <span>Travel Circle & Attendance Schedule</span>
                </CardTitle>
                <p className="text-xs text-[#64748B] mt-0.5">
                  TripSplit tracks exact arrival and departure points so expense shares are fair and pro-rated.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA]">
                {(['all', 'full', 'partial'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setSelectedMemberTab(tab)}
                    className={`py-1 px-3 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
                      selectedMemberTab === tab
                        ? 'bg-white text-[#0B1238] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0B1238]'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab === 'full' ? 'Full Trip' : 'Mid / Early'}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="divide-y divide-[#F0F7FF] p-0">
              {filteredMembers.map((member) => (
                <div
                  key={member.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F0F8FF] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-[#0B1238] text-white flex items-center justify-center font-bold text-sm ring-2 ring-[#D4E7FA] shrink-0">
                      {member.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#0B1238]">
                          {member.name}
                        </span>
                        {member.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B1238] bg-[#F0F8FF] px-1.5 py-0.5 rounded border border-[#D4E7FA]">
                            <ShieldCheck className="w-3 h-3 text-[#0284C7]" />
                            Organizer
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0D9488] bg-[#EDFAF6] px-1.5 py-0.5 rounded border border-[#99F6E4]">
                            <CheckCircle2 className="w-3 h-3 text-[#0D9488]" />
                            Confirmed
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-1.5">
                        <Mail className="w-3 h-3" />
                        <span>{member.email}</span>
                      </p>

                      {/* Attendance Flags */}
                      {member.isMidTripJoiner && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#D96B07] bg-[#FFF4EB] px-2 py-0.5 rounded-md border border-[#FED7AA]">
                          <Plane className="w-3 h-3 text-[#F28C28]" />
                          <span>Mid-Trip: Joined Stop 2 (Zurich · Day 4)</span>
                        </div>
                      )}
                      {member.isEarlyLeaver && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#E11D48] bg-[#FFF1F3] px-2 py-0.5 rounded-md border border-[#FECDD3]">
                          <AlertCircle className="w-3 h-3 text-[#E11D48]" />
                          <span>Early Departure: Left Stop 3 (Milan · Day 7)</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-[#F0F7FF]">
                    <div className="text-xs text-[#64748B] sm:text-right">
                      <span>Total Paid: </span>
                      <span className="font-mono font-bold text-[#0B1238] tabular-nums">
                        ${member.paidTotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-xs font-mono font-bold mt-1 tabular-nums">
                      {member.netBalance > 0 ? (
                        <span className="text-[#0D9488] bg-[#EDFAF6] px-2 py-0.5 rounded border border-[#99F6E4]">
                          +${member.netBalance.toFixed(2)} (Receives)
                        </span>
                      ) : member.netBalance < 0 ? (
                        <span className="text-[#E11D48] bg-[#FFF1F3] px-2 py-0.5 rounded border border-[#FECDD3]">
                          -${Math.abs(member.netBalance).toFixed(2)} (Owes)
                        </span>
                      ) : (
                        <span className="text-[#64748B] bg-slate-100 px-2 py-0.5 rounded">$0.00 (Settled)</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Col: Route Waypoints Quick Strip & Actions */}
        <div className="space-y-6">
          <Card className="border border-[#D4E7FA]">
            <CardHeader className="flex-row items-center justify-between bg-white">
              <CardTitle className="text-base">Route Waypoints</CardTitle>
              <button
                onClick={() => onNavigate('route-planner')}
                className="text-xs font-bold text-[#0284C7] hover:text-[#0369A1] flex items-center gap-1"
              >
                <span>Edit Route</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardHeader>
            <CardContent className="space-y-3">
              {trip.stops.map((stop) => (
                <div
                  key={stop.id}
                  className="p-3 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA] flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#0B1238] text-white text-xs font-bold flex items-center justify-center font-mono">
                      {stop.order}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#0B1238]">{stop.name}</p>
                      <p className="text-[10px] text-[#64748B]">{stop.arrivalDate}</p>
                    </div>
                  </div>
                  {stop.transportToNext && (
                    <span className="text-[11px] font-mono font-semibold text-[#0284C7] bg-[#E0F2FE] px-2 py-0.5 rounded-md">
                      {stop.transportToNext.mode} · {stop.transportToNext.duration}
                    </span>
                  )}
                </div>
              ))}

              <Button
                variant="secondary"
                size="sm"
                className="w-full mt-2"
                onClick={() => onNavigate('route-planner')}
              >
                Open Multi-Stop Route Planner
              </Button>
            </CardContent>
          </Card>

          {/* Quick Ledger Action */}
          <Card className="border border-[#D4E7FA] bg-white">
            <CardHeader className="bg-white">
              <CardTitle className="text-base">Financial Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <button
                onClick={() => onNavigate('expenses')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F8FF] hover:bg-[#E0F2FE] text-xs font-bold text-[#0B1238] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#0284C7]" />
                  <span>Expenses Ledger ({trip.expenses.length} receipts)</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => onNavigate('live-balances')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F8FF] hover:bg-[#E0F2FE] text-xs font-bold text-[#0B1238] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#0D9488]" />
                  <span>Live Balances & Debt Matrix</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => onNavigate('analytics-settlement')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F8FF] hover:bg-[#E0F2FE] text-xs font-bold text-[#0B1238] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Plane className="w-4 h-4 text-[#F28C28]" />
                  <span>Settlement Algorithm Resolution</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
