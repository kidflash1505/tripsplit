import React, { useState } from 'react';
import {
  Plus,
  Receipt,
  Search,
  Users,
  Calendar,
  Wallet,
  ArrowUpRight,
  Sparkles,
  DollarSign,
  TrendingUp,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip, ExpenseCategory } from '../types/trip';

export interface ExpensesViewProps {
  trip: Trip;
  onOpenAddExpense: () => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  trip,
  onOpenAddExpense,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [simulateLoading, setSimulateLoading] = useState(false);

  const getMemberName = (id: string) => {
    return trip.members.find((m) => m.id === id)?.name || id;
  };

  const filteredExpenses = trip.expenses.filter((exp) => {
    const matchesCategory = selectedCategory === 'all' || exp.category === selectedCategory;
    const matchesSearch =
      exp.title.toLowerCase().includes(search.toLowerCase()) ||
      getMemberName(exp.paidByMemberId).toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const totalExpenseSum = trip.expenses.reduce((sum, e) => sum + e.amount, 0);
  const avgPerPerson = (totalExpenseSum / (trip.members.length || 1)).toFixed(2);
  const userPaid = trip.members[0]?.paidTotal || 0;

  const categoryLabels: Record<ExpenseCategory, string> = {
    lodging: '🏨 Lodging',
    transport: '🚆 Transport',
    food: '🍽️ Dining',
    activities: '🎟️ Tours',
    shopping: '🛍️ Shopping',
    other: '✨ Other',
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1238]">
            Shared Expenses Ledger
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Detailed itemized breakdown with equal and exact splits across participating travelers.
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
            onClick={onOpenAddExpense}
            leftIcon={<Plus className="w-4 h-4 text-white" />}
          >
            Add Expense
          </Button>
        </div>
      </div>

      {/* 3 Metric Cards for Travel-Fintech Polish */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="md" className="border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Total Pool Spend
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-1 font-mono tabular-nums">
            ${totalExpenseSum.toFixed(2)}
          </p>
          <span className="text-xs text-[#64748B] mt-1 block">
            Across {trip.expenses.length} verified expense items
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Your Total Outlay
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0284C7] mt-1 font-mono tabular-nums">
            ${userPaid.toFixed(2)}
          </p>
          <span className="text-xs text-[#0D9488] font-bold mt-1 block flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>You covered {trip.expenses.filter((e) => e.paidByMemberId === 'mem-1').length} bookings</span>
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Average Traveler Share
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-1 font-mono tabular-nums">
            ${avgPerPerson}
          </p>
          <span className="text-xs text-[#64748B] mt-1 block">
            Baseline for {trip.members.length} participants
          </span>
        </Card>
      </div>

      {/* Filter Tabs and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F0F8FF] rounded-xl overflow-x-auto border border-[#D4E7FA]">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`py-1.5 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-white text-[#0B1238] shadow-xs'
                : 'text-[#64748B] hover:text-[#0B1238]'
            }`}
          >
            All Categories ({trip.expenses.length})
          </button>
          {(['lodging', 'transport', 'food', 'activities'] as ExpenseCategory[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-white text-[#0B1238] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1238]'
              }`}
            >
              {categoryLabels[cat]}
            </button>
          ))}
        </div>

        <div className="w-full md:w-72">
          <Input
            placeholder="Search expense or payer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4 text-[#64748B]" />}
          />
        </div>
      </div>

      {/* Expenses Ledger */}
      {simulateLoading ? (
        <LoadingState count={4} type="table" />
      ) : filteredExpenses.length === 0 ? (
        <EmptyState
          title="No expenses logged"
          description={
            search
              ? `No expenses match "${search}". Try another keyword.`
              : `No receipts logged in the "${selectedCategory}" category.`
          }
          actionLabel="Add Expense"
          onAction={onOpenAddExpense}
        />
      ) : (
        <Card className="border border-[#D4E7FA] shadow-travel-card overflow-hidden">
          <CardHeader className="bg-white">
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#0284C7]" />
              <span>Verified Ledger Entries ({filteredExpenses.length})</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="p-0 divide-y divide-[#F0F7FF]">
            {filteredExpenses.map((exp) => {
              const payer = trip.members.find((m) => m.id === exp.paidByMemberId);
              return (
                <div
                  key={exp.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F0F8FF] transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#F0F8FF] border border-[#D4E7FA] text-[#0B1238] flex items-center justify-center font-bold text-sm shrink-0">
                      {exp.category === 'lodging'
                        ? '🏨'
                        : exp.category === 'transport'
                        ? '🚆'
                        : exp.category === 'food'
                        ? '🍽️'
                        : '🎟️'}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-[#0B1238] truncate">
                          {exp.title}
                        </h4>
                        <Badge
                          variant={exp.splitType === 'equal' ? 'azure' : 'orange'}
                          size="xs"
                        >
                          {exp.splitType === 'equal' ? 'Equal Split' : 'Exact Allocation'}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mt-1">
                        <span className="font-bold text-[#0B1238]">
                          Paid by {payer?.name || 'Traveler'}
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3 h-3 text-[#0284C7]" />
                          <span>{exp.date}</span>
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>{exp.splits.length} participants</span>
                        </span>
                      </div>

                      {exp.notes && (
                        <p className="text-xs text-[#1E293B] mt-1.5 italic bg-[#FAFDFE] px-2.5 py-1 rounded-md border border-[#D4E7FA] inline-block">
                          "{exp.notes}"
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Financial Amount & Individual Allocation in Tabular Numeral */}
                  <div className="flex md:flex-col items-center md:items-end justify-between shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-[#F0F7FF]">
                    <span className="text-lg font-bold font-mono text-[#0B1238] tabular-nums">
                      ${exp.amount.toFixed(2)}
                    </span>
                    <span className="text-xs font-mono text-[#64748B] tabular-nums font-medium">
                      ${(exp.amount / exp.splits.length).toFixed(2)} / participant
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
