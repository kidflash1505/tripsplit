import React, { useState } from 'react';
import { Plus, Search, Calendar, MapPin, Users, ArrowRight, ShieldCheck, Wallet } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip, NavigationPage } from '../types/trip';

export interface MyTripsViewProps {
  trips: Trip[];
  onSelectTrip: (tripId: string) => void;
  onNavigate: (page: NavigationPage) => void;
  onOpenCreateTrip: () => void;
}

export const MyTripsView: React.FC<MyTripsViewProps> = ({
  trips,
  onSelectTrip,
  onNavigate,
  onOpenCreateTrip,
}) => {
  const [filter, setFilter] = useState<'all' | 'ongoing' | 'planning' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [simulateLoading, setSimulateLoading] = useState(false);

  const filteredTrips = trips.filter((t) => {
    const matchesFilter = filter === 'all' || t.status === filter;
    const matchesSearch =
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.destination.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Top Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1238]">
            My Expeditions
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Active and archived group itineraries with budget tracking and member allocations.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setSimulateLoading(!simulateLoading)}
            className="text-[11px] font-semibold text-[#0B1238] bg-white hover:bg-[#F0F8FF] px-3 py-1.5 rounded-xl border border-[#D4E7FA] transition-colors cursor-pointer"
          >
            {simulateLoading ? 'Show Content' : 'Simulate Loading'}
          </button>
          <Button
            variant="azure"
            size="sm"
            onClick={onOpenCreateTrip}
            leftIcon={<Plus className="w-4 h-4 text-white" />}
          >
            Create New Trip
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Segmented Filter Buttons */}
        <div className="flex items-center gap-1 p-1 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA]">
          {(['all', 'ongoing', 'planning', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`py-1.5 px-3.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-white text-[#0B1238] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1238]'
              }`}
            >
              {tab === 'all' ? `All (${trips.length})` : tab}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="w-full md:w-80">
          <Input
            placeholder="Search destination or trip title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4 text-[#64748B]" />}
          />
        </div>
      </div>

      {/* Content Rendering: Loading state vs Empty state vs Grid */}
      {simulateLoading ? (
        <LoadingState count={3} type="card" />
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          title="No expeditions found"
          description={
            search
              ? `No expeditions match "${search}". Try clearing your search keyword.`
              : `You don't have any trips in the "${filter}" category yet.`
          }
          actionLabel="Create a New Trip"
          onAction={onOpenCreateTrip}
          secondaryActionLabel={search ? 'Clear Search' : undefined}
          onSecondaryAction={search ? () => setSearch('') : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTrips.map((trip) => {
            const budgetPercent = Math.min(
              100,
              Math.round((trip.totalSpent / trip.totalBudget) * 100)
            );
            return (
              <Card
                key={trip.id}
                hoverEffect
                className="flex flex-col justify-between border border-[#D4E7FA] cursor-pointer group"
                onClick={() => {
                  onSelectTrip(trip.id);
                  onNavigate('trip-overview');
                }}
              >
                <div>
                  {/* Card Header Strip */}
                  <div className="p-5 pb-3 border-b border-[#F0F7FF] flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl p-2.5 bg-[#F0F8FF] rounded-2xl border border-[#D4E7FA] group-hover:scale-105 transition-transform">
                        {trip.emoji}
                      </span>
                      <div>
                        <h3 className="font-extrabold text-[#0B1238] text-base leading-snug group-hover:text-[#0284C7] transition-colors">
                          {trip.title}
                        </h3>
                        <p className="text-xs text-[#64748B] flex items-center gap-1 mt-0.5 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
                          <span className="truncate">{trip.destination}</span>
                        </p>
                      </div>
                    </div>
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

                  {/* Card Body */}
                  <CardContent className="space-y-4">
                    <p className="text-xs text-[#1E293B] line-clamp-2 leading-relaxed">
                      {trip.description}
                    </p>

                    <div className="space-y-2 text-xs text-[#64748B]">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>{trip.startDate} to {trip.endDate}</span>
                        </span>
                        <span className="font-bold text-[#0B1238]">{trip.stops.length} stops</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>{trip.members.length} members</span>
                        </span>
                        <span className="font-mono text-[#0B1238] font-bold tabular-nums">
                          ${trip.totalSpent} spent
                        </span>
                      </div>
                    </div>

                    {/* Member Avatars */}
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center -space-x-1.5">
                        {trip.members.slice(0, 4).map((m) => (
                          <div
                            key={m.id}
                            title={m.name}
                            className="w-7 h-7 rounded-full bg-[#0B1238] text-white flex items-center justify-center text-[10px] font-bold border-2 border-white ring-1 ring-[#D4E7FA]"
                          >
                            {m.name.charAt(0)}
                          </div>
                        ))}
                        {trip.members.length > 4 && (
                          <div className="w-7 h-7 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center text-[10px] font-bold border-2 border-white font-mono">
                            +{trip.members.length - 4}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B]">
                        {trip.status === 'ongoing' ? 'In progress' : trip.status === 'planning' ? 'Planning phase' : 'Completed'}
                      </span>
                    </div>

                    {/* Budget meter */}
                    <div className="pt-2">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-[#64748B] font-medium">Budget Tracking</span>
                        <span className="font-mono font-bold text-[#0B1238] tabular-nums">
                          {budgetPercent}% (${trip.totalBudget})
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#F0F8FF] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] rounded-full"
                          style={{ width: `${budgetPercent}%` }}
                        />
                      </div>
                    </div>
                  </CardContent>
                </div>

                {/* Card Action Footer */}
                <div className="p-4 px-5 bg-[#FAFDFE] border-t border-[#F0F7FF] flex items-center justify-between text-xs font-bold text-[#0B1238] group-hover:text-[#0284C7] transition-colors">
                  <span>Open Itinerary & Ledger</span>
                  <ArrowRight className="w-4 h-4 text-[#F28C28] group-hover:translate-x-1 transition-transform" />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
