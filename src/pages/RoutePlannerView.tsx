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
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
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
        return <Train className="w-4 h-4 text-[#11145A]" />;
      case 'flight':
        return <Plane className="w-4 h-4 text-[#11145A]" />;
      case 'car':
        return <Car className="w-4 h-4 text-[#11145A]" />;
      case 'bus':
        return <Bus className="w-4 h-4 text-[#11145A]" />;
      case 'ferry':
        return <Ship className="w-4 h-4 text-[#11145A]" />;
      case 'walking':
        return <Footprints className="w-4 h-4 text-[#11145A]" />;
    }
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Route Planner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#11145A]">
            Multi-Stop Route Planner
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Design multi-leg routes and define transport modes between destinations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSimulateLoading(!simulateLoading)}
            className="text-[11px] font-medium text-[#11145A] bg-[#D9EEFF] hover:bg-[#BCDDFC] px-2.5 py-1.5 rounded-lg border border-[#BCDDFC]"
          >
            {simulateLoading ? 'Show Content' : 'Simulate Loading'}
          </button>
          <Button
            variant="accent"
            size="sm"
            onClick={onOpenAddStop}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Add Next Stop
          </Button>
        </div>
      </div>

      {simulateLoading ? (
        <LoadingState count={4} type="route" />
      ) : trip.stops.length === 0 ? (
        <EmptyState
          title="No route stops created"
          description="Your itinerary does not have any destinations mapped out yet."
          actionLabel="Add Starting Destination"
          onAction={onOpenAddStop}
        />
      ) : (
        <div className="max-w-4xl space-y-4">
          {trip.stops.map((stop, index) => {
            const hasNext = Boolean(stop.transportToNext);
            return (
              <div key={stop.id} className="relative">
                {/* Stop Destination Card */}
                <Card className="border border-[#BCDDFC]/80 hover:shadow-md transition-shadow">
                  <CardContent className="p-5 sm:p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-[#11145A] text-white flex items-center justify-center font-bold text-lg font-mono shrink-0 shadow-sm">
                          {stop.order}
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-[#11145A]">
                              {stop.name}
                            </h3>
                            <span className="text-xs bg-[#D9EEFF] text-[#11145A] font-semibold px-2 py-0.5 rounded-md">
                              Stop {stop.order} of {trip.stops.length}
                            </span>
                          </div>
                          <p className="text-xs text-[#172B4D]/70 flex items-center gap-1 mt-1">
                            <MapPin className="w-3.5 h-3.5 text-[#F28C28]" />
                            <span>{stop.location}</span>
                          </p>

                          <div className="flex items-center gap-3 text-xs text-[#172B4D]/70 mt-2">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-[#11145A]" />
                              <span>{stop.arrivalDate}</span>
                              {stop.departureDate && stop.departureDate !== stop.arrivalDate && (
                                <span> to {stop.departureDate}</span>
                              )}
                            </span>
                          </div>

                          {stop.notes && (
                            <p className="text-xs text-[#172B4D]/80 bg-[#F7FBFF] p-2.5 rounded-xl border border-[#BCDDFC]/50 mt-3">
                              <span className="font-semibold text-[#11145A]">Notes: </span>
                              {stop.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <span className="text-[11px] text-[#172B4D]/60 uppercase tracking-wider font-semibold">
                          Stop Status
                        </span>
                        <p className="text-xs font-bold text-[#16A36A] mt-0.5">
                          {index === 0 ? 'Origin / Departs' : index === trip.stops.length - 1 ? 'Final Destination' : 'En Route Waypoint'}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Transit Segment Between Stops */}
                {hasNext && stop.transportToNext && (
                  <div className="my-2 ml-6 pl-6 sm:ml-8 sm:pl-8 border-l-2 border-dashed border-[#BCDDFC] py-2">
                    <div className="inline-flex flex-wrap items-center gap-3 p-3 bg-white rounded-xl border border-[#BCDDFC] shadow-xs text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-[#11145A] bg-[#D9EEFF] px-2.5 py-1 rounded-lg">
                        {getTransportIcon(stop.transportToNext.mode)}
                        <span className="capitalize">{stop.transportToNext.mode}</span>
                      </div>

                      <div className="flex items-center gap-1 text-[#172B4D]/80">
                        <Clock className="w-3.5 h-3.5 text-[#11145A]" />
                        <span>{stop.transportToNext.duration}</span>
                        <span className="text-[#172B4D]/40">·</span>
                        <span>{stop.transportToNext.distance}</span>
                      </div>

                      <div className="flex items-center gap-1 text-[#16A36A] font-mono font-bold tabular-nums">
                        <DollarSign className="w-3.5 h-3.5 -mr-1" />
                        <span>~${stop.transportToNext.estCost} / person</span>
                      </div>

                      {stop.transportToNext.carrier && (
                        <span className="text-[#172B4D]/70 bg-slate-100 px-2 py-0.5 rounded-md font-mono text-[11px]">
                          {stop.transportToNext.carrier}
                        </span>
                      )}

                      {stop.transportToNext.bookingRef && (
                        <span className="flex items-center gap-1 text-[#11145A] font-semibold">
                          <Ticket className="w-3 h-3 text-[#F28C28]" />
                          <span>Ref: {stop.transportToNext.bookingRef}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-[#172B4D]/50 mt-1 pl-1">
                      <ArrowDown className="w-3 h-3" />
                      <span>Proceeds to Stop {stop.order + 1}</span>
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
