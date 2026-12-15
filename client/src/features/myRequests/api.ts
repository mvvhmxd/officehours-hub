import { del, get } from '../../api/client';
import type { PointsView, RequestView } from '../../api/types';

export const fetchMyRequests = () => get<{ items: RequestView[] }>('/requests/mine').then((r) => r.items);
export const fetchPoints = () => get<PointsView>('/me/points');
export const withdrawRequest = (id: string) => del(`/requests/${encodeURIComponent(id)}`);
