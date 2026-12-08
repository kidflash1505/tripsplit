import { TripScopedSyncController } from './tripSyncState.ts';

export class RouteSyncController extends TripScopedSyncController {
  constructor() {
    super(
      'tripsplit-route',
      'Another route update is already in progress. Please wait a moment.',
    );
  }

  get canReadRoute(): boolean {
    return this.canRead;
  }
}
