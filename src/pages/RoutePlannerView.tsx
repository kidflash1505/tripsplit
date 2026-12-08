import React, { useState } from 'react';
import {
  MapPin,
  Train,
  Plane,
  Car,
  Bus,
  Ship,
  Footprints,
  Plus,
  Clock,
  DollarSign,
  ArrowDown,
  Calendar,
  Ticket,
  Luggage,
  Sparkles,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip, RouteStop, TransportMode } from '../types/trip';

export interface RoutePlannerViewProps {
  trip: Trip;
  onOpenAddStop: () => void;
  onUpdateStopTransport: (stopId: string, transport: RouteStop['transportToNext']) => void;
}

export const RoutePlannerView: React.FC<RoutePlannerViewProps> = ({
  trip,
  onOpenAddStop,
}) => {
  const [simulateLoading, setSimulateLoading] = useState(false);

  const getTransportIcon = (mode: TransportMode) => {
    switch (mode) {
      case 'train':
        return <Train className="w-4 h-4 text-[#0284C7]" />;
      case 'flight':
        return <Plane className="w-4 h-4 text-[#0284C7]" />;
      case 'car':
        return <Car className="w-4 h-4 text-[#0284C7]" />;
      case 'bus':
        return <Bus className="w-4 h-4 text-[#0284C7]" />;
      case 'ferry':
        return <Ship className="w-4 h-4 text-[#0284C7]" />;
      case 'walking':
        return <Footprints className="w-4 h-4 text-[#0284C7]" />;
    }
  };

  const totalTransitCost = trip.stops.reduce((sum, s) => sum + (s.transportToNext?.estCost || 0), 0);

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Route Planner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1238]">
            Multi-Stop Route Planner
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Polished travel timeline linking destinations, transport legs, booking codes, and arrival schedules.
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
            onClick={onOpenAddStop}
            leftIcon={<Plus className="w-4 h-4 text-white" />}
          >
            Add Next Stop
          </Button>
        </div>
      </div>

      {/* Route Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Total Segments</span>
          <p className="text-xl font-extrabold text-[#0B1238] mt-1 font-mono tabular-nums">
            {trip.stops.length} Waypoints
          </p>
          <span className="text-xs text-[#64748B]">France, Swiss & Italy</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Est. Transit Cost</span>
          <p className="text-xl font-extrabold text-[#0284C7] mt-1 font-mono tabular-nums">
            ${totalTransitCost} / traveler
          </p>
          <span className="text-xs text-[#64748B]">Across 4 rail connections</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Primary Transport</span>
          <p className="text-xl font-extrabold text-[#0B1238] mt-1">
            High-Speed Rail
          </p>
          <span className="text-xs text-[#64748B]">Scenic Alpine + Frecciarossa</span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-[#D4E7FA] shadow-travel-card">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Attendance Shifting</span>
          <p className="text-xl font-extrabold text-[#F28C28] mt-1">
            2 Stop Changes
          </p>
          <span className="text-xs text-[#64748B]">Zurich (join) · Milan (leave)</span>
        </div>
      </div>

      {simulateLoading ? (
        <LoadingState count={4} type="route" />
      ) : trip.stops.length === 0 ? (
        <EmptyState
          title="No route destinations mapped"
          description="Your expedition does not have any destinations mapped out yet."
          actionLabel="Add Starting Destination"
          onAction={onOpenAddStop}
        />
      ) : (
        <div className="max-w-4xl space-y-4">
          {trip.stops.map((stop, index) => {
            const hasNext = Boolean(stop.transportToNext);
            return (
              <div key={stop.id} className="relative">
                {/* Destination Node Card */}
                <Card className="border border-[#D4E7FA] shadow-travel-card hover:border-[#0284C7]/50 transition-colors">
                  <CardContent className="p-5 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0B1238] to-[#11145A] text-white flex items-center justify-center font-bold text-lg font-mono shrink-0 shadow-sm">
                          {stop.order}
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-[#0B1238]">
                              {stop.name}
                            </h3>
                            <span className="text-xs bg-[#E0F2FE] text-[#0284C7] font-bold px-2 py-0.5 rounded-md">
                              Stop {stop.order} of {trip.stops.length}
                            </span>
                            {stop.order === 2 && (
                              <Badge variant="orange" size="xs">
                                David Joins
                              </Badge>
                            )}
                            {stop.order === 3 && (
                              <Badge variant="red" size="xs">
                                Sophia Departs
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-[#64748B] flex items-center gap-1 mt-1 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-[#F28C28]" />
                            <span>{stop.location}</span>
                          </p>

                          <div className="flex items-center gap-3 text-xs text-[#64748B] mt-2">
                            <span className="flex items-center gap-1 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
                              <span>{stop.arrivalDate}</span>
                              {stop.departureDate && stop.departureDate !== stop.arrivalDate && (
                                <span> — {stop.departureDate}</span>
                              )}
                            </span>
                          </div>

                          {stop.notes && (
                            <p className="text-xs text-[#1E293B] bg-[#F0F8FF] p-2.5 rounded-xl border border-[#D4E7FA] mt-3 leading-relaxed">
                              <span className="font-bold text-[#0B1238]">Itinerary Highlights: </span>
                              {stop.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <span className="text-[11px] text-[#64748B] uppercase tracking-wider font-bold">
                          Stop Status
                        </span>
                        <p className="text-xs font-bold text-[#0D9488] mt-0.5">
                          {index === 0 ? 'Origin City' : index === trip.stops.length - 1 ? 'Final Destination' : 'En Route Waypoint'}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Transport Leg Between Stops */}
                {hasNext && stop.transportToNext && (
                  <div className="my-2 ml-6 pl-6 sm:ml-8 sm:pl-8 border-l-2 border-dashed border-[#BAE6FD] py-2">
                    <div className="inline-flex flex-wrap items-center gap-3 p-3.5 bg-white rounded-2xl border border-[#D4E7FA] shadow-xs text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-[#0284C7] bg-[#E0F2FE] px-2.5 py-1 rounded-xl">
                        {getTransportIcon(stop.transportToNext.mode)}
                        <span className="capitalize">{stop.transportToNext.mode} Leg</span>
                      </div>

                      <div className="flex items-center gap-1 text-[#64748B]">
                        <Clock className="w-3.5 h-3.5 text-[#0284C7]" />
                        <span className="font-semibold text-[#0B1238]">{stop.transportToNext.duration}</span>
                        <span>·</span>
                        <span>{stop.transportToNext.distance}</span>
                      </div>

                      <div className="flex items-center gap-1 text-[#0D9488] font-mono font-bold tabular-nums">
                        <DollarSign className="w-3.5 h-3.5 -mr-1" />
                        <span>~${stop.transportToNext.estCost} / person</span>
                      </div>

                      {stop.transportToNext.carrier && (
                        <span className="text-[#64748B] bg-[#F1F5F9] px-2 py-0.5 rounded-md font-mono text-[11px]">
                          {stop.transportToNext.carrier}
                        </span>
                      )}

                      {stop.transportToNext.bookingRef && (
                        <span className="flex items-center gap-1 text-[#0B1238] font-bold">
                          <Ticket className="w-3.5 h-3.5 text-[#F28C28]" />
                          <span>Ref: {stop.transportToNext.bookingRef}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-[#64748B] mt-1 pl-1 font-medium">
                      <ArrowDown className="w-3 h-3 text-[#0284C7]" />
                      <span>Transit leg to Stop {stop.order + 1}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
