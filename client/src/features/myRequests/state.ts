import type { PointsView, RequestView } from '../../api/types';

type Load = 'loading' | 'ready' | 'error';
export interface MyRequestsState {
  list: { status: Load; items: RequestView[]; error: string };
  points: { status: Load; data: PointsView | null; error: string };
  /** Request the user is being asked to confirm withdrawing. */
  confirmingId: string | null;
  /** Request ids currently being withdrawn (button disabled while saving). */
  withdrawingId: string | null;
  notice: { kind: 'ok' | 'error'; text: string } | null;
  now: number;
}
export const initialMyRequestsState = (now: number): MyRequestsState => ({
  list: { status: 'loading', items: [], error: '' },
  points: { status: 'loading', data: null, error: '' },
  confirmingId: null, withdrawingId: null, notice: null, now,
});

export type MyRequestsAction =
  | { type: 'list/requested' }
  | { type: 'list/loaded'; items: RequestView[] }
  | { type: 'list/failed'; message: string }
  | { type: 'points/loaded'; data: PointsView }
  | { type: 'points/failed'; message: string }
  | { type: 'withdraw/asked'; id: string }
  | { type: 'withdraw/dismissed' }
  | { type: 'withdraw/started'; id: string }
  | { type: 'withdraw/succeeded'; id: string }
  | { type: 'withdraw/failed'; message: string }
  | { type: 'clock/ticked'; now: number };

export function myRequestsReducer(s: MyRequestsState, a: MyRequestsAction): MyRequestsState {
  switch (a.type) {
    case 'list/requested': return { ...s, list: { ...s.list, status: 'loading', error: '' } };
    case 'list/loaded': return { ...s, list: { status: 'ready', items: a.items, error: '' } };
    case 'list/failed': return { ...s, list: { status: 'error', items: [], error: a.message } };
    case 'points/loaded': return { ...s, points: { status: 'ready', data: a.data, error: '' } };
    case 'points/failed': return { ...s, points: { status: 'error', data: null, error: a.message } };
    case 'withdraw/asked': return { ...s, confirmingId: a.id, notice: null };
    case 'withdraw/dismissed': return { ...s, confirmingId: null };
    case 'withdraw/started': return { ...s, withdrawingId: a.id };
    case 'withdraw/succeeded':
      return {
        ...s, confirmingId: null, withdrawingId: null,
        list: { ...s.list, items: s.list.items.map((r) => (r.id === a.id ? { ...r, status: 'withdrawn' as const } : r)) },
        notice: { kind: 'ok', text: 'Request withdrawn.' },
      };
    case 'withdraw/failed': return { ...s, confirmingId: null, withdrawingId: null, notice: { kind: 'error', text: a.message } };
    case 'clock/ticked': return { ...s, now: a.now };
  }
}
