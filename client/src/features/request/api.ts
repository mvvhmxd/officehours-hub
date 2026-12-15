import { get, post } from '../../api/client';
import type { Priority, RequestView, SlotDetail } from '../../api/types';

export const fetchSlot = (id: string) => get<SlotDetail>(`/slots/${encodeURIComponent(id)}`);

export interface NewRequest { slotId: string; priority: Priority; reason: string; onBehalfOfGroup?: boolean; groupQuestions?: string }
export const createRequest = (body: NewRequest) => post<RequestView>('/requests', body);
