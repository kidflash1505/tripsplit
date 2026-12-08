import React, { useState } from 'react';
import {
  Scale,
  ArrowRight,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Sparkles,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip } from '../types/trip';

export interface LiveBalancesViewProps {
  trip: Trip;
  onOpenSettle: () => void;
}

export const LiveBalancesView: React.FC<LiveBalancesViewProps> = ({
  trip,
  onOpenSettle,
}) => {
  const [simulateLoading, setSimulateLoading] = useState(false);

  const getMemberName = (id: string) => {
    return trip.members.find((m) => m.id === id)?.name || id;
  };

  const totalOwed = trip.members
    .filter((m) => m.netBalance > 0)
    .reduce((sum, m) => sum + m.netBalance, 0);

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1238]">
            Live Balances & Debt Matrix
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Real-time balance sheet with pro-rated attendance shares and optimized peer settlements.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setSimulateLoading(!simulateLoading)}
            className="text-[11px] font-semibold text-[#0B1238] bg-white hover:bg-[#F0F8FF] px-3 py-1.5 rounded-xl border border-[#D4E7FA] cursor-pointer"
          >
            {simulateLoading ? 'Show Content' : 'Simulate Loading'}
          </button>
          <Button
            variant="azure"
            size="sm"
            onClick={onOpenSettle}
            leftIcon={<CreditCard className="w-4 h-4 text-white" />}
          >
            Record Settlement
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="md" className="border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Net Group Float
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-1 font-mono tabular-nums">
            ${totalOwed.toFixed(2)}
          </p>
          <span className="text-xs text-[#0D9488] font-bold mt-1 block">
            Perfect mathematical zero-sum equilibrium
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Creditors (Receives)
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0D9488] mt-1 font-mono tabular-nums">
            2 Members
          </p>
          <span className="text-xs text-[#64748B] mt-1 block">
            Alex Rivera (+$142.50) · Elena Rossi (+$85.00)
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Debtors (Owes)
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#E11D48] mt-1 font-mono tabular-nums">
            3 Members
          </p>
          <span className="text-xs text-[#64748B] mt-1 block">
            Marco (-$110.00) · David (-$75.50) · Sophia (-$42.00)
          </span>
        </Card>
      </div>

      {simulateLoading ? (
        <LoadingState count={3} type="metric" />
      ) : (
        <>
          {/* Member Balance Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trip.members.map((member) => {
              const isPositive = member.netBalance > 0;
              const isNegative = member.netBalance < 0;

              return (
                <Card
                  key={member.id}
                  className={`border transition-all shadow-travel-card ${
                    isPositive
                      ? 'border-[#99F6E4] bg-gradient-to-br from-white to-[#EDFAF6]/60'
                      : isNegative
                      ? 'border-[#FECDD3] bg-gradient-to-br from-white to-[#FFF1F3]/60'
                      : 'border-[#D4E7FA] bg-white'
                  }`}
                >
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm text-white ${
                            isPositive
                              ? 'bg-[#0D9488]'
                              : isNegative
                              ? 'bg-[#0B1238]'
                              : 'bg-slate-400'
                          }`}
                        >
                          {member.name.charAt(0)}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#0B1238]">
                            {member.name}
                          </h4>
                          <span className="text-xs text-[#64748B] font-medium">{member.role}</span>
                        </div>
                      </div>

                      {isPositive ? (
                        <div className="flex items-center gap-1 text-[#0D9488] bg-[#EDFAF6] px-2 py-0.5 rounded-md text-xs font-bold border border-[#99F6E4]">
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>Receives</span>
                        </div>
                      ) : isNegative ? (
                        <div className="flex items-center gap-1 text-[#E11D48] bg-[#FFF1F3] px-2 py-0.5 rounded-md text-xs font-bold border border-[#FECDD3]">
                          <TrendingDown className="w-3.5 h-3.5" />
                          <span>Owes</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md text-xs font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Settled</span>
                        </div>
                      )}
                    </div>

                    {/* Net Balance Amount */}
                    <div className="py-2.5 border-y border-[#F0F7FF] flex items-center justify-between">
                      <span className="text-xs font-bold text-[#64748B] uppercase tracking-wider">
                        Net Balance
                      </span>
                      <span
                        className={`text-2xl font-bold font-mono tabular-nums ${
                          isPositive
                            ? 'text-[#0D9488]'
                            : isNegative
                            ? 'text-[#E11D48]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {isPositive
                          ? `+$${member.netBalance.toFixed(2)}`
                          : isNegative
                          ? `-$${Math.abs(member.netBalance).toFixed(2)}`
                          : '$0.00'}
                      </span>
                    </div>

                    {/* Breakdown */}
                    <div className="grid grid-cols-2 gap-2 text-xs text-[#64748B]">
                      <div>
                        <span className="text-[10px] text-[#64748B]/70 uppercase tracking-wider block font-bold">
                          Total Paid
                        </span>
                        <span className="font-mono font-bold text-[#0B1238] tabular-nums">
                          ${member.paidTotal.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#64748B]/70 uppercase tracking-wider block font-bold">
                          Calculated Share
                        </span>
                        <span className="font-mono font-bold text-[#0B1238] tabular-nums">
                          ${member.shareTotal.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Attendance flags */}
                    {member.isMidTripJoiner && (
                      <div className="text-[11px] font-semibold text-[#D96B07] bg-[#FFF4EB] p-2 rounded-lg border border-[#FED7AA]">
                        Joined Day 4 in Zurich (pro-rated share)
                      </div>
                    )}
                    {member.isEarlyLeaver && (
                      <div className="text-[11px] font-semibold text-[#E11D48] bg-[#FFF1F3] p-2 rounded-lg border border-[#FECDD3]">
                        Left Day 7 in Milan (pro-rated share)
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Optimized Minimum-Transaction Settlement Flow */}
          <Card className="border border-[#D4E7FA] shadow-travel-card">
            <CardHeader className="flex-row items-center justify-between bg-white">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Scale className="w-5 h-5 text-[#0284C7]" />
                  <span>Optimized Direct Settlements (Minimum Payments)</span>
                </CardTitle>
                <p className="text-xs text-[#64748B] mt-0.5">
                  TripSplit collapses circular peer obligations into 4 direct transactions.
                </p>
              </div>

              <Button variant="azure" size="sm" onClick={onOpenSettle}>
                Record Payment
              </Button>
            </CardHeader>

            <CardContent className="divide-y divide-[#F0F7FF] p-0">
              {trip.settlementPlan.map((plan) => (
                <div
                  key={plan.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F0F8FF] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-[#0B1238] bg-[#F0F8FF] px-3 py-1 rounded-xl border border-[#D4E7FA]">
                      {getMemberName(plan.fromMemberId)}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#F28C28] shrink-0" />
                    <span className="text-xs font-bold text-[#0B1238] bg-[#F0F8FF] px-3 py-1 rounded-xl border border-[#D4E7FA]">
                      {getMemberName(plan.toMemberId)}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-base font-bold font-mono text-[#0D9488] tabular-nums">
                      ${plan.amount.toFixed(2)}
                    </span>
                    <Badge variant={plan.status === 'settled' ? 'green' : 'orange'} size="xs">
                      {plan.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
