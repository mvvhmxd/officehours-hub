/**
 * DEV-ONLY in-browser stand-in for the API, so the design can be walked through with
 * no server running at all. Patches `window.fetch` for /api/* only, and only when
 * ?preview= is in the URL and this is a dev build. Scaffolding, not product.
 */
const now = Date.now();
const H = 3600e3;
const iso = (ms: number) => new Date(ms).toISOString();

const COURSES = [
  { id: 'c1', code: 'CSE362c', name: 'Web Design Concepts', groups: [{ id: 'g1', name: 'CSE362c-A' }, { id: 'g2', name: 'CSE362c-B' }] },
  { id: 'c2', code: 'CSE341', name: 'Databases', groups: [{ id: 'g3', name: 'CSE341-A' }] },
];

const slot = (i: number, over: Record<string, unknown> = {}) => ({
  id: `s${i}`,
  owner: { id: 'u_hana', name: 'Hana Shawky', role: 'ta' },
  course: { id: 'c1', code: 'CSE362c', name: 'Web Design Concepts' },
  group: { id: 'g1', name: 'CSE362c-A' },
  startsAt: iso(now + i * 24 * H + 10 * H),
  endsAt: iso(now + i * 24 * H + 11 * H),
  mode: i % 2 ? 'online' : 'in_person',
  room: i % 2 ? null : `C${300 + i}`,
  whatToBring: i % 2 ? null : 'Your wireframes, printed.',
  capacity: 4,
  remaining: i % 3,
  requestDeadline: iso(now + i * 24 * H + 4 * H),
  allocated: false,
  meetingLink: i % 2 ? 'https://meet.example.test/abc-defg-hij' : null,
  appointmentMinutes: 15,
  ...over,
});

const SLOTS = [
  slot(1), slot(2), slot(3),
  slot(4, { owner: { id: 'u_nadia', name: 'Prof. Nadia Said', role: 'professor' }, remaining: 0 }),
  slot(5, { course: { id: 'c2', code: 'CSE341', name: 'Databases' }, group: { id: 'g3', name: 'CSE341-A' } }),
];

const BREAKDOWN = [
  { rule: 'Red priority', points: 50 },
  { rule: 'Unserved last round', points: 30 },
  { rule: 'Group representative', points: 10 },
];

const REQUESTS = [
  { id: 'r1', slot: SLOTS[0], priority: 'red', reason: 'My group cannot submit the prototype without a review of the routing plan.', isGroup: true, status: 'allocated', score: 90, scoreBreakdown: BREAKDOWN, waitlistPosition: null, booking: { startsAt: SLOTS[0].startsAt, endsAt: iso(new Date(SLOTS[0].startsAt).getTime() + 15 * 60e3), status: 'booked', meetingLink: null }, createdAt: iso(now - 2 * 24 * H) },
  { id: 'r2', slot: SLOTS[1], priority: 'green', reason: 'I would like feedback on my colour choices before the hand-in.', isGroup: false, status: 'waitlisted', score: 20, scoreBreakdown: [{ rule: 'Green priority', points: 20 }], waitlistPosition: 2, booking: null, createdAt: iso(now - 26 * H) },
  { id: 'r3', slot: SLOTS[2], priority: 'green', reason: 'Checking my database schema before I build on it.', isGroup: false, status: 'pending', score: 20, scoreBreakdown: [{ rule: 'Green priority', points: 20 }], waitlistPosition: null, booking: null, createdAt: iso(now - 3 * H) },
];

const POINTS = {
  balance: 12,
  suspendedUntil: null,
  history: [
    { id: 'p1', createdAt: iso(now - 20 * 24 * H), reason: 'semester_start', requestedDelta: 10, appliedDelta: 10, balanceAfter: 10 },
    { id: 'p2', createdAt: iso(now - 9 * 24 * H), reason: 'attended', requestedDelta: 1, appliedDelta: 1, balanceAfter: 11 },
    { id: 'p3', createdAt: iso(now - 4 * 24 * H), reason: 'attended', requestedDelta: 1, appliedDelta: 1, balanceAfter: 12 },
  ],
};

const BOOKINGS = {
  bookings: [
    { id: 'b1', startsAt: iso(now - 26 * H), endsAt: iso(now - 26 * H + 15 * 60e3), status: 'booked', note: null, markedAt: null, studentName: 'Mona Fathy', priority: 'red', reason: 'Cannot finish the ER diagram without a review.', isGroup: false, score: 50 },
    { id: 'b2', startsAt: iso(now - 26 * H + 15 * 60e3), endsAt: iso(now - 26 * H + 30 * 60e3), status: 'attended', note: null, markedAt: iso(now - 25 * H), studentName: 'Omar Zaki', priority: 'green', reason: 'Wanted a second opinion on my layout.', isGroup: false, score: 20 },
    { id: 'b3', startsAt: iso(now - 26 * H + 30 * 60e3), endsAt: iso(now - 26 * H + 45 * 60e3), status: 'no_show', note: 'Did not arrive.', markedAt: iso(now - 25 * H), studentName: 'Youssef Adel', priority: 'green', reason: 'General questions about the brief.', isGroup: false, score: 20 },
  ],
  waitlist: [
    { id: 'w1', studentName: 'Sara Nabil', priority: 'green', reason: 'Would like to go over my submission.', isGroup: false, score: 20, position: 1 },
  ],
};

const MM_PROFILE = { skills: ['React', 'Figma'], note: 'Happy to take the front end.', lookingForTeam: true };
const MM_SUGGESTIONS = {
  items: [
    { student: { id: 'u_mona', name: 'Mona Fathy' }, skills: ['Postgres', 'Node'], note: 'I like the data side.', score: 2, breakdown: [{ rule: 'complements', points: 2, skills: ['Postgres'] }] },
    { student: { id: 'u_sara', name: 'Sara Nabil' }, skills: ['Figma', 'Writing'], note: 'Can run the report.', score: 1, breakdown: [{ rule: 'shared', points: 1, skills: ['Figma'] }] },
  ],
};

function reply(path: string, method: string, search: URLSearchParams): [number, unknown] {
  if (path === '/api/courses') return [200, COURSES];
  if (path === '/api/slots') {
    let items = SLOTS;
    const course = search.get('course');
    const mode = search.get('mode');
    if (course) items = items.filter((s) => s.course.code === course);
    if (mode) items = items.filter((s) => s.mode === mode);
    if (search.get('available') === 'true') items = items.filter((s) => s.remaining > 0);
    return [200, { items }];
  }
  if (/^\/api\/slots\/[^/]+\/bookings$/.test(path)) return [200, BOOKINGS];
  if (/^\/api\/slots\/[^/]+\/allocate$/.test(path)) return [200, { allocated: 2, waitlisted: 1 }];
  const one = /^\/api\/slots\/([^/]+)$/.exec(path);
  if (one) {
    const found = SLOTS.find((s) => s.id === one[1]);
    return found ? [200, found] : [404, { error: { code: 'NOT_FOUND', message: 'That slot is not available.' } }];
  }
  if (path === '/api/requests/mine') return [200, { items: REQUESTS }];
  if (path === '/api/requests' && method === 'POST') return [201, { ...REQUESTS[2], id: `r_${Date.now()}`, status: 'pending' }];
  if (/^\/api\/requests\/[^/]+$/.test(path) && method === 'DELETE') return [204, undefined];
  if (path === '/api/me/points') return [200, POINTS];
  if (/^\/api\/bookings\/[^/]+\/status$/.test(path)) return [200, { ...BOOKINGS.bookings[0], markedAt: iso(Date.now()) }];
  if (/^\/api\/matchmaker\/[^/]+\/profile$/.test(path)) return [200, MM_PROFILE];
  if (/^\/api\/matchmaker\/[^/]+\/suggestions$/.test(path)) return [200, MM_SUGGESTIONS];
  return [404, { error: { code: 'NOT_FOUND', message: 'Not in the preview fixture.' } }];
}

/** Patch fetch for /api/* only. Everything else goes to the network untouched. */
export function installPreviewApi() {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.origin);
    if (!url.pathname.startsWith('/api/')) return real(input as RequestInfo, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const [status, data] = reply(url.pathname, method, url.searchParams);
    await new Promise((r) => setTimeout(r, 60)); // so loading states are visible
    if (status === 204) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  };
  // eslint-disable-next-line no-console
  console.info('[preview] /api is served from an in-browser fixture. No server is running.');
}
