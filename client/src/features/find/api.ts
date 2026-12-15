import { get } from '../../api/client';
import type { CourseOption, SlotSummary } from '../../api/types';

export const fetchCourses = () => get<CourseOption[]>('/courses');
export const fetchSlots = (query: string) => get<{ items: SlotSummary[] }>(`/slots${query}`).then((r) => r.items);
