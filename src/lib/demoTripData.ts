import { evaluateTripMembersExpenseEligibility } from './expenseAttendance.ts';
import { calculateEqualSplit } from './expenseSplitting.ts';
import { computeAffectedLegsOnInsert, sortTripStops } from './routeFormatting.ts';
import type {
  ExpenseWithParticipants,
  SettlementRecord,
  Trip,
  TripLeg,
  TripMember,
  TripStop,
} from '../types/trip.ts';

export interface RajasthanDemoState {
  currentUserId: string;
  trip: Trip;
  stops: TripStop[];
  legs: TripLeg[];
  expenses: ExpenseWithParticipants[];
  settlements: SettlementRecord[];
  ajmerInserted: boolean;
}

export const DEMO_TRIP_ID = 'demo-rajasthan-2026';
export const DEMO_OWNER_USER_ID = 'demo-user-aarav';

export function createRajasthanDemoState(): RajasthanDemoState {
  const members: TripMember[] = [
    {
      id: 'demo-mem-aarav',
      tripId: DEMO_TRIP_ID,
      userId: DEMO_OWNER_USER_ID,
      invitedEmail: 'aarav@tripsplit.demo',
      displayName: 'Aarav Sharma',
      avatarUrl: null,
      role: 'owner',
      membershipStatus: 'active',
      joinDate: '2026-12-10',
      leaveDate: '2026-12-16',
      joinStopId: null,
      leaveStopId: null,
      joinedAt: '2026-12-01T10:00:00Z',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      isMidTripJoiner: false,
      isEarlyLeaver: false,
    },
    {
      id: 'demo-mem-meera',
      tripId: DEMO_TRIP_ID,
      userId: 'demo-user-meera',
      invitedEmail: 'meera@tripsplit.demo',
      displayName: 'Meera Nair',
      avatarUrl: null,
      role: 'admin',
      membershipStatus: 'active',
      joinDate: '2026-12-10',
      leaveDate: '2026-12-16',
      joinStopId: null,
      leaveStopId: null,
      joinedAt: '2026-12-01T10:05:00Z',
      createdAt: '2026-12-01T10:05:00Z',
      updatedAt: '2026-12-01T10:05:00Z',
      isMidTripJoiner: false,
      isEarlyLeaver: false,
    },
    {
      id: 'demo-mem-kabir',
      tripId: DEMO_TRIP_ID,
      userId: 'demo-user-kabir',
      invitedEmail: 'kabir@tripsplit.demo',
      displayName: 'Kabir Verma',
      avatarUrl: null,
      role: 'member',
      membershipStatus: 'active',
      joinDate: '2026-12-10',
      leaveDate: '2026-12-14',
      joinStopId: 'demo-stop-jaipur',
      leaveStopId: 'demo-stop-pushkar',
      joinedAt: '2026-12-01T10:10:00Z',
      createdAt: '2026-12-01T10:10:00Z',
      updatedAt: '2026-12-01T10:10:00Z',
      isMidTripJoiner: false,
      isEarlyLeaver: true,
    },
    {
      id: 'demo-mem-diya',
      tripId: DEMO_TRIP_ID,
      userId: 'demo-user-diya',
      invitedEmail: 'diya@tripsplit.demo',
      displayName: 'Diya Patel',
      avatarUrl: null,
      role: 'member',
      membershipStatus: 'active',
      joinDate: '2026-12-12',
      leaveDate: '2026-12-16',
      joinStopId: 'demo-stop-pushkar',
      leaveStopId: 'demo-stop-udaipur',
      joinedAt: '2026-12-01T10:15:00Z',
      createdAt: '2026-12-01T10:15:00Z',
      updatedAt: '2026-12-01T10:15:00Z',
      isMidTripJoiner: true,
      isEarlyLeaver: false,
    },
  ];

  const stops: TripStop[] = [
    {
      id: 'demo-stop-jaipur',
      tripId: DEMO_TRIP_ID,
      stopOrder: 1,
      name: 'Jaipur',
      location: 'Rajasthan, India',
      arrivalDate: '2026-12-10',
      departureDate: '2026-12-12',
      notes: 'Amber Fort sunrise tour, Hawa Mahal walk, and heritage courtyard stay.',
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-01T10:20:00Z',
      updatedAt: '2026-12-01T10:20:00Z',
    },
    {
      id: 'demo-stop-pushkar',
      tripId: DEMO_TRIP_ID,
      stopOrder: 2,
      name: 'Pushkar',
      location: 'Rajasthan, India',
      arrivalDate: '2026-12-12',
      departureDate: '2026-12-14',
      notes: 'Diya joins the circle at Pushkar. Kabir departs after desert camp checkout.',
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-01T10:22:00Z',
      updatedAt: '2026-12-01T10:22:00Z',
    },
    {
      id: 'demo-stop-udaipur',
      tripId: DEMO_TRIP_ID,
      stopOrder: 3,
      name: 'Udaipur',
      location: 'Rajasthan, India',
      arrivalDate: '2026-12-14',
      departureDate: '2026-12-16',
      notes: 'Lake Pichola sunset ferry and Aravalli scooter ride.',
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-01T10:24:00Z',
      updatedAt: '2026-12-01T10:24:00Z',
    },
  ];

  const legs: TripLeg[] = [
    {
      id: 'demo-leg-jaipur-pushkar',
      tripId: DEMO_TRIP_ID,
      fromStopId: 'demo-stop-jaipur',
      toStopId: 'demo-stop-pushkar',
      transportMode: 'car',
      durationMinutes: 170,
      distanceKm: 145,
      estimatedCostMinor: 380000,
      carrier: 'NH-48 Highway SUV',
      bookingRef: 'RJ14-CAB-09',
      notes: 'Morning departure after Jaipur hotel breakfast.',
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-01T10:30:00Z',
      updatedAt: '2026-12-01T10:30:00Z',
    },
    {
      id: 'demo-leg-pushkar-udaipur',
      tripId: DEMO_TRIP_ID,
      fromStopId: 'demo-stop-pushkar',
      toStopId: 'demo-stop-udaipur',
      transportMode: 'train',
      durationMinutes: 300,
      distanceKm: 280,
      estimatedCostMinor: 240000,
      carrier: 'Chetak Express 3AC',
      bookingRef: 'PNR-4821904',
      notes: 'Evening overnight chair-car connection to Udaipur City.',
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-01T10:32:00Z',
      updatedAt: '2026-12-01T10:32:00Z',
    },
  ];

  const trip: Trip = {
    id: DEMO_TRIP_ID,
    ownerId: DEMO_OWNER_USER_ID,
    title: 'Rajasthan Royal Heritage Loop',
    origin: 'Delhi',
    destination: 'Jaipur, Pushkar & Udaipur, Rajasthan',
    emoji: '🏰',
    startDate: '2026-12-10',
    endDate: '2026-12-16',
    currency: 'INR',
    totalBudgetMinor: 4500000,
    status: 'ongoing',
    description:
      '7-day collaborative desert & lakes circuit with mid-trip joiner Diya (Pushkar) and early leaver Kabir.',
    coverImageUrl: '/images/destinations/jaipur.jpg',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:32:00Z',
    currentUserRole: 'owner',
    currentUserMembershipStatus: 'active',
    members,
  };

  const jaipurEligibility = evaluateTripMembersExpenseEligibility(
    members,
    '2026-12-10',
    'demo-stop-jaipur',
    stops,
  ).eligibleMembers.map((m) => m.id);
  const jaipurSplit = calculateEqualSplit(1200000, jaipurEligibility).splits;

  const pushkarEligibility = evaluateTripMembersExpenseEligibility(
    members,
    '2026-12-13',
    'demo-stop-pushkar',
    stops,
  ).eligibleMembers.map((m) => m.id);
  const pushkarSplit = calculateEqualSplit(800000, pushkarEligibility).splits;

  const udaipurEligibility = evaluateTripMembersExpenseEligibility(
    members,
    '2026-12-15',
    'demo-stop-udaipur',
    stops,
  ).eligibleMembers.map((m) => m.id);
  const udaipurSplit = calculateEqualSplit(450000, udaipurEligibility).splits;

  const expenses: ExpenseWithParticipants[] = [
    {
      id: 'demo-exp-jaipur-hotel',
      tripId: DEMO_TRIP_ID,
      stopId: 'demo-stop-jaipur',
      paidByMemberId: 'demo-mem-aarav',
      title: 'Jaipur Heritage Haveli Stay (2 Nights)',
      amountMinor: 1200000,
      currency: 'INR',
      category: 'lodging',
      expenseDate: '2026-12-10',
      splitType: 'equal',
      notes: 'Pre-booked advance haveli reservation. Diya excluded before Dec 12 arrival.',
      receiptUrl: null,
      isAdvance: true,
      adminAttendanceOverride: false,
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-10T14:00:00Z',
      updatedAt: '2026-12-10T14:00:00Z',
      participants: jaipurSplit.map((s) => ({
        id: `demo-ep-1-${s.memberId}`,
        expenseId: 'demo-exp-jaipur-hotel',
        tripId: DEMO_TRIP_ID,
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        createdAt: '2026-12-10T14:00:00Z',
        updatedAt: '2026-12-10T14:00:00Z',
      })),
    },
    {
      id: 'demo-exp-chokhi-dhani',
      tripId: DEMO_TRIP_ID,
      stopId: 'demo-stop-jaipur',
      paidByMemberId: 'demo-mem-meera',
      title: 'Chokhi Dhani Royal Thali Dinner',
      amountMinor: 360000,
      currency: 'INR',
      category: 'food',
      expenseDate: '2026-12-11',
      splitType: 'exact',
      notes: 'Exact plate & cultural add-on shares allocated per diner.',
      receiptUrl: null,
      isAdvance: false,
      adminAttendanceOverride: false,
      createdBy: 'demo-user-meera',
      createdAt: '2026-12-11T21:15:00Z',
      updatedAt: '2026-12-11T21:15:00Z',
      participants: [
        {
          id: 'demo-ep-2-aarav',
          expenseId: 'demo-exp-chokhi-dhani',
          tripId: DEMO_TRIP_ID,
          memberId: 'demo-mem-aarav',
          shareMinor: 140000,
          createdAt: '2026-12-11T21:15:00Z',
          updatedAt: '2026-12-11T21:15:00Z',
        },
        {
          id: 'demo-ep-2-meera',
          expenseId: 'demo-exp-chokhi-dhani',
          tripId: DEMO_TRIP_ID,
          memberId: 'demo-mem-meera',
          shareMinor: 120000,
          createdAt: '2026-12-11T21:15:00Z',
          updatedAt: '2026-12-11T21:15:00Z',
        },
        {
          id: 'demo-ep-2-kabir',
          expenseId: 'demo-exp-chokhi-dhani',
          tripId: DEMO_TRIP_ID,
          memberId: 'demo-mem-kabir',
          shareMinor: 100000,
          createdAt: '2026-12-11T21:15:00Z',
          updatedAt: '2026-12-11T21:15:00Z',
        },
      ],
    },
    {
      id: 'demo-exp-pushkar-camp',
      tripId: DEMO_TRIP_ID,
      stopId: 'demo-stop-pushkar',
      paidByMemberId: 'demo-mem-aarav',
      title: 'Pushkar Oasis Desert Camp & Folk Night',
      amountMinor: 800000,
      currency: 'INR',
      category: 'activities',
      expenseDate: '2026-12-13',
      splitType: 'equal',
      notes: 'Full group of 4 travelers together in Pushkar.',
      receiptUrl: null,
      isAdvance: false,
      adminAttendanceOverride: false,
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-13T18:30:00Z',
      updatedAt: '2026-12-13T18:30:00Z',
      participants: pushkarSplit.map((s) => ({
        id: `demo-ep-3-${s.memberId}`,
        expenseId: 'demo-exp-pushkar-camp',
        tripId: DEMO_TRIP_ID,
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        createdAt: '2026-12-13T18:30:00Z',
        updatedAt: '2026-12-13T18:30:00Z',
      })),
    },
    {
      id: 'demo-exp-udaipur-bikes',
      tripId: DEMO_TRIP_ID,
      stopId: 'demo-stop-udaipur',
      paidByMemberId: 'demo-mem-diya',
      title: 'Udaipur Lake Pichola Ferry & Royal Enfield Bike Rental',
      amountMinor: 450000,
      currency: 'INR',
      category: 'transport',
      expenseDate: '2026-12-15',
      splitType: 'equal',
      notes: 'Kabir already departed Dec 14 at Pushkar and is automatically excluded.',
      receiptUrl: null,
      isAdvance: false,
      adminAttendanceOverride: false,
      createdBy: 'demo-user-diya',
      createdAt: '2026-12-15T16:00:00Z',
      updatedAt: '2026-12-15T16:00:00Z',
      participants: udaipurSplit.map((s) => ({
        id: `demo-ep-4-${s.memberId}`,
        expenseId: 'demo-exp-udaipur-bikes',
        tripId: DEMO_TRIP_ID,
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        createdAt: '2026-12-15T16:00:00Z',
        updatedAt: '2026-12-15T16:00:00Z',
      })),
    },
  ];

  return {
    currentUserId: DEMO_OWNER_USER_ID,
    trip,
    stops,
    legs,
    expenses,
    settlements: [],
    ajmerInserted: false,
  };
}

export function insertAjmerDemoStop(state: RajasthanDemoState): RajasthanDemoState {
  if (state.ajmerInserted || state.stops.some((s) => s.id === 'demo-stop-ajmer')) {
    return state;
  }

  const ordered = sortTripStops(state.stops);
  const targetPosition = 2; // Between Jaipur (#1) and Pushkar (#2)
  const { removedLegs } = computeAffectedLegsOnInsert(ordered, state.legs, targetPosition);
  const removedLegIds = new Set(removedLegs.map((l) => l.id));

  const ajmerStop: TripStop = {
    id: 'demo-stop-ajmer',
    tripId: DEMO_TRIP_ID,
    stopOrder: 2,
    name: 'Ajmer',
    location: 'Rajasthan, India',
    arrivalDate: '2026-12-12',
    departureDate: '2026-12-12',
    notes: 'Added mid-route stop before Pushkar — bike ride across Ana Sagar & Nag Pahar pass.',
    createdBy: DEMO_OWNER_USER_ID,
    createdAt: '2026-12-08T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
  };

  const nextStops: TripStop[] = [
    ...ordered.slice(0, 1),
    ajmerStop,
    ...ordered.slice(1).map((stop, idx) => ({
      ...stop,
      stopOrder: idx + 3,
    })),
  ];

  const retainedLegs = state.legs.filter((l) => !removedLegIds.has(l.id));
  const jaipurStop = nextStops[0];
  const pushkarStop = nextStops.find((s) => s.id === 'demo-stop-pushkar') ?? nextStops[2];

  const newLegs: TripLeg[] = [];
  if (jaipurStop) {
    newLegs.push({
      id: 'demo-leg-jaipur-ajmer',
      tripId: DEMO_TRIP_ID,
      fromStopId: jaipurStop.id,
      toStopId: ajmerStop.id,
      transportMode: 'car',
      durationMinutes: 140,
      distanceKm: 131,
      estimatedCostMinor: 310000,
      carrier: 'NH-48 Express Cab',
      bookingRef: 'RJ14-AJM-01',
      notes: 'Highway hop from Jaipur to Ajmer.',
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-08T00:00:00Z',
      updatedAt: '2026-12-08T00:00:00Z',
    });
  }
  if (pushkarStop) {
    newLegs.push({
      id: 'demo-leg-ajmer-pushkar-bike',
      tripId: DEMO_TRIP_ID,
      fromStopId: ajmerStop.id,
      toStopId: pushkarStop.id,
      transportMode: 'bike',
      durationMinutes: 35,
      distanceKm: 15,
      estimatedCostMinor: 60000,
      carrier: 'Royal Enfield Himalayan Fleet',
      bookingRef: 'BIKE-PSH-15',
      notes: 'Scenic Nag Pahar ghat bike ride into Pushkar.',
      createdBy: DEMO_OWNER_USER_ID,
      createdAt: '2026-12-08T00:00:00Z',
      updatedAt: '2026-12-08T00:00:00Z',
    });
  }

  return {
    ...state,
    stops: nextStops,
    legs: [...retainedLegs, ...newLegs],
    ajmerInserted: true,
  };
}
