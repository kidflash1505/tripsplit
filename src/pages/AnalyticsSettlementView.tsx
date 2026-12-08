import React, { useState } from 'react';
import {
  PieChart,
  ArrowRight,
  Download,
  Share2,
  CheckCircle,
  Sparkles,
  Zap,
  TrendingUp,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip, SettlementTransaction } from '../types/trip';

export interface AnalyticsSettlementViewProps {
  trip: Trip;
  onOpenSettle: () => void;
  onSettleAll: () => void;
}

export const AnalyticsSettlementView: React.FC<AnalyticsSettlementViewProps> = ({
  trip,
  onOpenSettle,
  onSettleAll,
}) => {
  const [simulateLoading, setSimulateLoading] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const getMemberName = (id: string) => {
    return trip.members.find((m) => m.id === id)?.name || id;
  };

  const categories = [
    { label: 'Lodging & Stays', amount: 1820, color: 'bg-[#0B1238]', pct: 53 },
    { label: 'Transport & Rail', amount: 820, color: 'bg-[#0284C7]', pct: 24 },
    { label: 'Food & Dining', amount: 420, color: 'bg-[#F28C28]', pct: 12 },
    { label: 'Activities & Tours', amount: 360, color: 'bg-[#0D9488]', pct: 11 },
  ];

  const handleShare = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1238]">
            Analytics & Algorithmic Settlement
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            End-of-trip expenditure insights and greedy minimum-transaction debt consolidation.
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
            variant="outline"
            size="sm"
            onClick={() => setExportModalOpen(true)}
            leftIcon={<Download className="w-4 h-4 text-[#0284C7]" />}
          >
            Export Ledger
          </Button>
          <Button
            variant="azure"
            size="sm"
            onClick={onSettleAll}
            leftIcon={<Zap className="w-4 h-4 text-white" />}
          >
            Settle Entire Trip
          </Button>
        </div>
      </div>

      {simulateLoading ? (
        <LoadingState count={3} type="card" />
      ) : (
        <>
          {/* Highlight Card: Minimum Transaction Algorithm Explanation */}
          <div className="p-6 sm:p-7 rounded-3xl bg-white border border-[#D4E7FA] shadow-travel-card relative overflow-hidden">
            <div className="max-w-2xl relative z-10">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-bold mb-3 border border-[#BAE6FD]">
                <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>Greedy Minimum-Cash-Flow Resolution</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#0B1238]">
                Reduced 12 Raw Peer Debts to 4 Final Payments
              </h3>
              <p className="text-xs sm:text-sm text-[#64748B] mt-2 leading-relaxed">
                Rather than tracking dozens of micro-reimbursements between 5 people across Paris, Zurich, and Milan, TripSplit collapses the group debt tree so only 4 direct payments clear the entire $3,420 ledger.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-[#F0F8FF] rounded-2xl border border-[#D4E7FA]">
                <span className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                  Conventional Peer Debts
                </span>
                <p className="text-2xl font-bold font-mono text-[#E11D48] mt-1 tabular-nums">
                  12 transfers
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">High friction & confusion</p>
              </div>

              <div className="p-4 bg-[#EDFAF6] rounded-2xl border border-[#99F6E4]">
                <span className="text-[10px] uppercase tracking-wider text-[#0D9488] font-bold">
                  TripSplit Minimum Flow
                </span>
                <p className="text-2xl font-bold font-mono text-[#0D9488] mt-1 tabular-nums">
                  4 transfers
                </p>
                <p className="text-xs text-[#0D9488] font-semibold mt-0.5">66% transaction reduction</p>
              </div>

              <div className="p-4 bg-[#F0F8FF] rounded-2xl border border-[#D4E7FA]">
                <span className="text-[10px] uppercase tracking-wider text-[#0B1238] font-bold">
                  Settlement Pool Value
                </span>
                <p className="text-2xl font-bold font-mono text-[#0B1238] mt-1 tabular-nums">
                  $227.50
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">Clears all 5 travelers</p>
              </div>
            </div>
          </div>

          {/* 2-Column Grid: Category Spending Breakdown & Optimized Settlement Plan */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Spending Breakdown */}
            <Card className="border border-[#D4E7FA] shadow-travel-card">
              <CardHeader className="bg-white">
                <CardTitle className="text-base flex items-center gap-2">
                  <PieChart className="w-5 h-5 text-[#0284C7]" />
                  <span>Category Expenditure Breakdown</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Visual horizontal stacked bar */}
                <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100">
                  {categories.map((c) => (
                    <div
                      key={c.label}
                      className={`${c.color} h-full transition-all`}
                      style={{ width: `${c.pct}%` }}
                      title={`${c.label}: ${c.pct}%`}
                    />
                  ))}
                </div>

                {/* Legend list */}
                <div className="space-y-3 divide-y divide-[#F0F7FF]">
                  {categories.map((c) => (
                    <div key={c.label} className="pt-2 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-3 h-3 rounded-full ${c.color}`} />
                        <span className="font-bold text-[#0B1238]">{c.label}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[#64748B] font-mono">{c.pct}%</span>
                        <span className="font-bold font-mono text-[#0B1238] tabular-nums">
                          ${c.amount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA] text-xs text-[#1E293B]">
                  <span className="font-bold text-[#0B1238]">Budget Health:</span> Spent $3,420 of $4,500 allocated pool. You are 24% under budget.
                </div>
              </CardContent>
            </Card>

            {/* Minimum Transaction Route */}
            <Card className="border border-[#D4E7FA] shadow-travel-card">
              <CardHeader className="flex-row items-center justify-between bg-white">
                <CardTitle className="text-base">Optimal Transaction Steps</CardTitle>
                <Button variant="ghost" size="sm" onClick={onOpenSettle}>
                  Settle Debt
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {trip.settlementPlan.map((step, idx) => (
                  <div
                    key={step.id}
                    className="p-3.5 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#0B1238] text-white text-[11px] font-bold flex items-center justify-center font-mono">
                        {idx + 1}
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-[#0B1238]">
                          {getMemberName(step.fromMemberId)}
                        </span>
                        <span className="text-[#64748B]"> pays </span>
                        <span className="font-bold text-[#0B1238]">
                          {getMemberName(step.toMemberId)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-sm text-[#0D9488] tabular-nums">
                        ${step.amount.toFixed(2)}
                      </span>
                      <Badge variant={step.status === 'settled' ? 'green' : 'orange'} size="xs">
                        {step.status}
                      </Badge>
                    </div>
                  </div>
                ))}

                <div className="pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handleShare}
                    leftIcon={<Share2 className="w-4 h-4 text-[#0284C7]" />}
                  >
                    {copied ? 'Link Copied to Clipboard!' : 'Share Settlement Summary with Group'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Export Ledger Modal */}
      <Modal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Trip Ledger"
        description="Download complete transaction logs, splits, and member settlement invoices."
        maxWidth="md"
        footer={
          <Button variant="azure" size="sm" onClick={() => setExportModalOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="p-4 bg-[#F0F8FF] rounded-2xl border border-[#D4E7FA] space-y-2 text-xs">
            <p className="font-bold text-[#0B1238]">{trip.title} Final Ledger Summary</p>
            <p className="text-[#64748B]">Total Expenses: ${trip.totalSpent.toFixed(2)}</p>
            <p className="text-[#64748B]">Total Members: {trip.members.length} participants</p>
            <p className="text-[#64748B]">Calculated Settlements: {trip.settlementPlan.length} transactions</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                alert('Exporting CSV ledger...');
                setExportModalOpen(false);
              }}
              leftIcon={<FileSpreadsheet className="w-4 h-4 text-[#0284C7]" />}
            >
              Download CSV
            </Button>
            <Button
              variant="azure"
              size="sm"
              onClick={() => {
                alert('Generating PDF summary invoice...');
                setExportModalOpen(false);
              }}
              leftIcon={<Download className="w-4 h-4 text-white" />}
            >
              Download PDF Summary
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
