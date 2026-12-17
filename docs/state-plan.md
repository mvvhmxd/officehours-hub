# State plan (client)

Course pipeline: **event -> action -> state -> derived data -> rendered interface**.
Each feature in `client/src/features/<name>/` has `state.ts` (types, initial state, reducer with named actions), `selectors.ts` (pure derived values), `api.ts` (calls through `api/client.ts`, which adds the CSRF header and maps the error shape) and components. Pages in `client/src/pages/` own the `useReducer`, run effects (fetching), and pass `state` + `dispatch` down. Components never compute derived values inline; they call selectors.

## Module diagram

```mermaid
flowchart LR
  subgraph api["api/"]
    client["client.ts (fetch, CSRF, ApiError)"]
    types["types.ts (wire types)"]
  end
  subgraph features["features/"]
    auth["auth: state, selectors, api, loginState"]
    find["find: state, selectors, api, FilterPanel"]
    slots["slots: selectors (shared), SlotCard"]
    request["request: state, selectors, api, RequestForm"]
    myreq["myRequests: state, selectors, api, RequestCard, PointsPanel"]
    staff["staffSlots: state, selectors, api, SlotForm, SlotsTable"]
    book["bookings: state, selectors, api"]
  end
  subgraph pages["pages/ (useReducer + effects)"]
    Login; FindSlots; SlotDetail; MyRequests; StaffSlots; SlotBookings
  end
  shell["components/AppShell (topbar, tab bar, focus on route change)"]
  guard["auth/RequireAuth (role guards)"]
  pages --> features --> client
  features --> types
  find --> slots
  request --> slots
  myreq --> slots
  staff --> slots
  guard --> shell --> pages
  auth --> guard
```

Data flow inside one page:

```mermaid
flowchart LR
  E["DOM event / effect result"] --> D["dispatch(action)"] --> R["reducer(state, action)"] --> S["state"] --> Q["selectors(state)"] --> U["JSX"]
  U -->|"user input"| E
  S -->|"effect watches state (query, reloadKey)"| F["api call"] --> E
```

## Auth (`features/auth`, `pages/Login.tsx`)

| Event | Action dispatched | State change | Derived values | What renders |
|---|---|---|---|---|
| App loads | `session/restored` or `session/ended` (after GET /auth/me) | `unknown` -> `authenticated{user}` or `anonymous` | `homePath(user)`, `navLinks(user)`, `isStaff` | Guard shows "Loading", redirects to `/login`, or renders the shell |
| Type in login field | `emailChanged` / `passwordChanged` (login form reducer) | field value; that field's error cleared | none | Input value |
| Submit login, a field empty | `blockedByClientChecks` | `fieldErrors` | `loginClientErrors` | Inline error under the field, focus on it |
| Submit login | `submitted`, then `succeeded` or `failed` | `busy`, `error`, `fieldErrors`, password cleared on failure | none | Button "Signing in...", `aria-live` alert, focus on the field to fix |
| Login ok | `login/succeeded` (auth reducer) | `authenticated{user}` | `homePath` | Redirect: students `/find`, staff `/staff/slots` |
| Log out | `session/ended` | `anonymous`, CSRF token cleared | none | Redirect to `/login` |
| Points loaded on My requests | `points/synced` | `user.points`, `user.suspendedUntil` | none | Points pill in the top bar |

## Find (`features/find`, `pages/FindSlots.tsx`)

| Event | Action | State change | Derived values | What renders |
|---|---|---|---|---|
| Type in search | `filters/queryChanged` | `filters.q` | debounced q (300 ms) -> `apiQuery`; `activeFilterCount` | Input; after the pause a new fetch; URL `?q=` updated at once |
| Choose course | `filters/courseChanged` | `filters.course` | `apiQuery` | Select; fetch; URL `?course=` |
| Pick day | `filters/dayChanged` | `filters.day` | `apiQuery` | Date input; fetch; URL `?day=` |
| Press a mode chip | `filters/modeToggled` | `filters.mode` toggles between that mode and `''` | `apiQuery` | `aria-pressed` on chips; fetch |
| Press "Has free spots" | `filters/availableToggled` | `filters.available` | `visibleItems` (re-checks `remaining > 0`) | Chip pressed; list |
| Query changes (effect) | `results/requested` then `results/loaded` / `results/failed` | `results.status`, `items`, `error` | `visibleItems`, `resultCountText`, `isEmpty` | "Loading", cards, "N slots found" (`role=status`), error alert, empty state |
| "Try again" | `results/retried` | `reloadKey + 1` | none | Effect re-runs for the same query |
| "Reset filters" | `filters/reset` | `filters = emptyFilters` | `hasActiveFilters` | Empty filters, full list, URL cleaned |
| Page opens with `?q=...` | initial state from `filtersFromParams(URL)` | `filters` | same as above | Filters restored from the link |
| Courses load | `courses/loaded` | `courses.items` | none | Course select options |

Slot card derived values (`features/slots/selectors.ts`): `remainingText`, `takenSpots` (dots), `deadlineText`, `placeText`, `staffLine`.

## Slot detail and request (`features/request`, `pages/SlotDetail.tsx`)

| Event | Action | State change | Derived values | What renders |
|---|---|---|---|---|
| Route opens | `slot/requested`, then `slot/loaded` / `slot/notFound` / `slot/failed` | `slot.status`, `slot.data` | `deadlinePassed(slot, now)`, `remainingText`, `deadlineText` | Details card; form, or "Requests are closed" info panel; not-found state |
| Timer (30 s) | `clock/ticked` | `now` | `deadlinePassed` | Form is replaced by the closed notice when the deadline passes |
| Choose priority | `form/priorityChosen` | `form.priority`; its error cleared | none | Selected radio card (icon + text) |
| Type reason | `form/reasonChanged` | `form.reason` | `reasonWords`, `reasonCounterText`, `reasonIsOver` | Live counter `x / 50 words`, `.is-over` and red text above 50 |
| Tick "On behalf of my group" | `form/groupToggled` | `form.onBehalfOfGroup` (group questions cleared when off) | none | Group questions textarea with its own counter |
| Submit, client checks fail | `submit/blockedByClientChecks` | `fieldErrors`, `failedSubmits + 1` | `clientErrors` (mirror of server rules), `errorCount` | Summary alert with links, field errors, focus on first invalid field |
| Submit, valid | `submit/started` | `submit = submitting`, errors cleared | `isSubmitting` | Button "Sending..." (disabled) |
| 201 | `submit/succeeded` | `submit = succeeded`, `result` | none | Confirmation panel (status badge, score table), focus moved to it |
| 4xx | `submit/rejected` | `formError{code,message}`, `fieldErrors` from `error.fields` | `friendlyMessage(code)` (RED_LIMIT, WEEKLY_COURSE_LIMIT, SUSPENDED, NOT_REPRESENTATIVE, REQUEST_WINDOW_CLOSED, ALREADY_REQUESTED, ...) | Alert with the friendly sentence, field errors next to fields, focus on first problem or the alert |

## My requests (`features/myRequests`, `pages/MyRequests.tsx`)

| Event | Action | State change | Derived values | What renders |
|---|---|---|---|---|
| Route opens | `list/requested` -> `list/loaded` / `list/failed`; `points/loaded` / `points/failed` | `list`, `points` | `sortedRequests`, `summaryText`, `waitlistText`, `suspensionText`, `deltaText` | Request cards with badges, details/score, booking time and meeting link; points panel and history table |
| Press Withdraw | `withdraw/asked` | `confirmingId` | `confirmingRequest` | Modal `<dialog>` with the request named |
| Keep request / Esc | `withdraw/dismissed` | `confirmingId = null` | none | Dialog closes, focus returns to the button |
| Confirm | `withdraw/started` | `withdrawingId` | none | Buttons disabled, "Working..." |
| DELETE 204 | `withdraw/succeeded` | request status -> `withdrawn`, `notice` | `sortedRequests` (withdrawn last), `canWithdraw` | Notice "Request withdrawn.", dimmed card, no Withdraw button |
| DELETE error | `withdraw/failed` | `notice{error}` | none | Error alert |

## Staff slots (`features/staffSlots`, `pages/StaffSlots.tsx`)

| Event | Action | State change | Derived values | What renders |
|---|---|---|---|---|
| Route opens | `list/requested` -> `list/loaded` / `list/failed`; `courses/loaded` | `list`, `courses` | `isOwner`, `slotStatusOf`, `sortedSlots`, `ownCount`, `spotsText` | Table (stacked on phones), owner column, status badge |
| New slot | `form/createOpened` | `form.mode = create`, default values | `groupOptions`, `capacityPreview` | Form card, focus on its heading |
| Edit | `form/editRequested`, `form/editLoaded` (GET /slots/:id for the meeting link) | `form.mode = edit`, values from slot | `valuesFromSlot` | Prefilled form |
| Change a field | `form/fieldChanged` | one value, that field's error cleared (course change resets group) | `capacityPreview` ("Room for N appointments") | Field, live hint |
| Save, invalid | `form/submitBlocked` | `fieldErrors`, `failedSubmits + 1` | `validateSlotForm` | Field errors, focus on the first |
| Save | `form/saveStarted` -> `form/saved` / `form/saveFailed` | `saving`, then closed + notice, or server `fields` | `toPayload` | "Saving...", notice, table reloaded |
| Cancel / Delete | `confirm/asked`, then `row/started` -> `row/succeeded` / `row/failed` | `confirm`, `busy`, `notice` | `confirmTarget`, `canCancel`, `readOnlyReason` | Modal confirm; SLOT_NOT_EMPTY shows "cancel it instead" |
| Allocate now | `row/started` -> `row/succeeded{allocated, waitlisted}` | `busy`, `notice` | `canAllocate` | Notice "Allocated 2, waitlisted 1.", reloaded table |

## Bookings (`features/bookings`, `pages/SlotBookings.tsx`)

| Event | Action | State change | Derived values | What renders |
|---|---|---|---|---|
| Route opens | `load/requested` -> `load/succeeded` / `load/failed{status}`; `slot/loaded` | `bookings`, `waitlist`, `load.status` (`forbidden` for 403, `notfound` for 404) | `progressText`, `earlyHint`, `canMark` | Slot summary, bookings table, waitlist table, or the matching error state |
| Type a note | `note/changed` | `notes[id]` | none | Note input |
| Attended / No-show | `mark/started` | `saving[id]` | `isSaving` | That row's buttons and note disabled, "Saving..." |
| 200 | `mark/succeeded` | status, note, markedAt replaced from the server response | `markedText`, `progressText` | Status badge, "Marked hh:mm: note", live-region announcement |
| 400/403/409 | `mark/failed` | `rowErrors[id]` | `friendlyBookingError` (TOO_EARLY, ALREADY_MARKED, FORBIDDEN) | Error text under the row; ALREADY_MARKED also reloads the list |

## Shell and routing

`RequireAuth` redirects anonymous users to `/login` and wrong-role users to their home (`homePath`). `AppShell` moves focus to `main h1` after each route change (not on first load, so the skip link stays the first tab stop). `PageTitle` renders the single h1 and sets `document.title`.
