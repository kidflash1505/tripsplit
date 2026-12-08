export interface ScopedTripSlice<T> {
  tripId: string | null;
  items: T[];
  isLoading: boolean;
  error: string | null;
  mutatingTripId: string | null;
}

export interface VisibleTripSlice<T> {
  items: T[];
  isLoading: boolean;
  error: string | null;
  isMutating: boolean;
}

export function resolveVisibleTripSlice<T>(
  state: ScopedTripSlice<T>,
  activeTripId: string | null,
  canRead: boolean,
): VisibleTripSlice<T> {
  if (!activeTripId || !canRead) {
    return {
      items: [],
      isLoading: false,
      error: null,
      isMutating: false,
    };
  }

  if (state.tripId !== activeTripId) {
    return {
      items: [],
      isLoading: true,
      error: null,
      isMutating: false,
    };
  }

  return {
    items: state.items,
    isLoading: state.isLoading,
    error: state.error,
    isMutating: state.mutatingTripId === activeTripId,
  };
}

export class TripScopedSyncController {
  private currentTripId: string | null = null;
  private currentCanRead = false;
  private mounted = true;
  private reqSeq = 0;
  private nextMutationToken = 0;
  private activeMutationToken: number | null = null;
  private nextSubscriptionNonce = 0;
  private activeSubscriptionNonce: number | null = null;
  private activeSubscriptionTripId: string | null = null;
  private readonly topicPrefix: string;
  private readonly concurrentMutationMessage: string;

  constructor(topicPrefix: string, concurrentMutationMessage: string) {
    this.topicPrefix = topicPrefix;
    this.concurrentMutationMessage = concurrentMutationMessage;
  }

  get activeTripId(): string | null {
    return this.currentTripId;
  }

  get canRead(): boolean {
    return this.currentCanRead;
  }

  syncContext(tripId: string | null, canRead: boolean): { changed: boolean } {
    if (this.currentTripId === tripId && this.currentCanRead === canRead) {
      return { changed: false };
    }
    this.currentTripId = tripId;
    this.currentCanRead = canRead;
    this.reqSeq += 1;
    this.activeMutationToken = null;
    this.activeSubscriptionNonce = null;
    this.activeSubscriptionTripId = null;
    return { changed: true };
  }

  setMounted(mounted: boolean): void {
    this.mounted = mounted;
    if (!mounted) {
      this.reqSeq += 1;
      this.activeMutationToken = null;
      this.activeSubscriptionNonce = null;
      this.activeSubscriptionTripId = null;
    }
  }

  invalidateFetches(): void {
    this.reqSeq += 1;
  }

  beginFetch(requestedTripId: string | null, requestedCanRead: boolean): number | null {
    if (
      !this.mounted ||
      !requestedTripId ||
      !requestedCanRead ||
      requestedTripId !== this.currentTripId ||
      !this.currentCanRead
    ) {
      return null;
    }
    this.reqSeq += 1;
    return this.reqSeq;
  }

  canApplyFetchResult(seq: number, requestedTripId: string): boolean {
    return (
      this.mounted &&
      seq === this.reqSeq &&
      requestedTripId === this.currentTripId &&
      this.currentCanRead
    );
  }

  beginSubscription(tripId: string): { nonce: number; topic: string } {
    this.nextSubscriptionNonce += 1;
    const nonce = this.nextSubscriptionNonce;
    this.activeSubscriptionNonce = nonce;
    this.activeSubscriptionTripId = tripId;
    return {
      nonce,
      topic: `${this.topicPrefix}-${tripId}-${nonce}`,
    };
  }

  isSubscriptionCurrent(nonce: number, tripId: string): boolean {
    return (
      this.mounted &&
      this.activeSubscriptionNonce === nonce &&
      this.activeSubscriptionTripId === tripId &&
      this.currentTripId === tripId &&
      this.currentCanRead
    );
  }

  endSubscription(nonce: number): void {
    if (this.activeSubscriptionNonce === nonce) {
      this.activeSubscriptionNonce = null;
      this.activeSubscriptionTripId = null;
    }
  }

  beginMutation(requestedTripId: string | null, requestedCanRead: boolean): number {
    if (
      !requestedTripId ||
      !requestedCanRead ||
      requestedTripId !== this.currentTripId ||
      !this.currentCanRead
    ) {
      throw new Error('Select an active trip first.');
    }
    if (this.activeMutationToken !== null) {
      throw new Error(this.concurrentMutationMessage);
    }
    this.nextMutationToken += 1;
    this.activeMutationToken = this.nextMutationToken;
    return this.activeMutationToken;
  }

  shouldRefreshAfterMutation(requestedTripId: string): boolean {
    return (
      this.mounted &&
      requestedTripId === this.currentTripId &&
      this.currentCanRead
    );
  }

  finishMutation(token: number): boolean {
    if (this.activeMutationToken !== token) {
      return false;
    }
    this.activeMutationToken = null;
    return true;
  }
}
