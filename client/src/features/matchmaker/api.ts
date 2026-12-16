import { api, get } from '../../api/client';
import type { CourseOption } from '../../api/types';

export interface Profile { id: string; courseCode: string; skills: string[]; note: string | null; lookingForTeam: boolean; updatedAt: string }
export interface BreakdownLine { rule: 'complements' | 'shared'; skills: string[]; points: number }
export interface Suggestion { student: { id: string; name: string }; skills: string[]; note: string | null; score: number; breakdown: BreakdownLine[] }
export interface ProfileInput { skills: string[]; note?: string; lookingForTeam: boolean }

export const fetchCourses = () => get<CourseOption[]>('/courses');
export const fetchProfile = (code: string) => get<Profile | null>(`/matchmaker/${encodeURIComponent(code)}/profile`);
export const saveProfile = (code: string, body: ProfileInput) => api<Profile>('PUT', `/matchmaker/${encodeURIComponent(code)}/profile`, body);
export const fetchSuggestions = (code: string) => get<{ items: Suggestion[] }>(`/matchmaker/${encodeURIComponent(code)}/suggestions`).then((r) => r.items);
