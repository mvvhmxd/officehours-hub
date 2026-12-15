import { del, get, patch, post } from '../../api/client';
import type { SlotDetail, SlotSummary } from '../../api/types';
import type { toPayload } from './selectors';

export type SlotPayload = ReturnType<typeof toPayload>;
export const fetchOwnSlots = () => get<{ items: SlotSummary[] }>('/slots').then((r) => r.items);
export const fetchSlotDetail = (id: string) => get<SlotDetail>(`/slots/${encodeURIComponent(id)}`);
export const createSlot = (body: SlotPayload) => post<SlotDetail>('/slots', body);
export const updateSlot = (id: string, body: SlotPayload) => patch<SlotDetail>(`/slots/${encodeURIComponent(id)}`, body);
export const cancelSlot = (id: string) => post(`/slots/${encodeURIComponent(id)}/cancel`);
export const deleteSlot = (id: string) => del(`/slots/${encodeURIComponent(id)}`);
export const allocateSlot = (id: string) => post<{ allocated: number; waitlisted: number }>(`/slots/${encodeURIComponent(id)}/allocate`);
export { fetchCourses } from '../find/api';
