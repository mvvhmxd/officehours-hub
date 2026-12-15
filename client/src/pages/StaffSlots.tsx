import { useCallback, useEffect, useReducer } from 'react';
import { ApiError } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageTitle } from '../components/PageTitle';
import { useUser } from '../features/auth/AuthProvider';
import { allocateSlot, cancelSlot, deleteSlot, fetchCourses, fetchOwnSlots, fetchSlotDetail } from '../features/staffSlots/api';
import { confirmTarget, ownCount } from '../features/staffSlots/selectors';
import { SlotForm } from '../features/staffSlots/SlotForm';
import { SlotsTable } from '../features/staffSlots/SlotsTable';
import { initialStaffSlotsState, staffSlotsReducer } from '../features/staffSlots/state';
import { dateTimeOf, dayKey } from '../lib/format';

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.');
const tomorrow = () => dayKey(new Date(Date.now() + 86_400_000).toISOString());

export default function StaffSlots() {
  const user = useUser();
  const [state, dispatch] = useReducer(staffSlotsReducer, undefined, () => initialStaffSlotsState(tomorrow()));

  const reload = useCallback(() => {
    dispatch({ type: 'list/requested' });
    return fetchOwnSlots().then((items) => dispatch({ type: 'list/loaded', items })).catch((e) => dispatch({ type: 'list/failed', message: msg(e) }));
  }, []);
  useEffect(() => { void reload(); fetchCourses().then((items) => dispatch({ type: 'courses/loaded', items })).catch(() => undefined); }, [reload]);

  async function runRow(id: string, kind: 'allocate' | 'cancel' | 'delete') {
    dispatch({ type: 'row/started', id, kind });
    try {
      if (kind === 'allocate') { const r = await allocateSlot(id); dispatch({ type: 'row/succeeded', text: `Allocated ${r.allocated}, waitlisted ${r.waitlisted}.` }); }
      else if (kind === 'cancel') { await cancelSlot(id); dispatch({ type: 'row/succeeded', text: 'Slot cancelled.' }); }
      else { await deleteSlot(id); dispatch({ type: 'row/succeeded', text: 'Slot deleted.' }); }
      await reload();
    } catch (e) {
      dispatch({ type: 'row/failed', message: e instanceof ApiError && e.code === 'SLOT_NOT_EMPTY' ? 'This slot already has requests, so it cannot be deleted. Cancel it instead.' : msg(e) });
    }
  }

  async function startEdit(id: string) {
    dispatch({ type: 'form/editRequested', id });
    try { dispatch({ type: 'form/editLoaded', slot: await fetchSlotDetail(id) }); }
    catch (e) { dispatch({ type: 'form/editFailed', message: msg(e) }); }
  }

  const target = confirmTarget(state);
  const formOpen = state.form.mode !== 'closed';
  return (
    <>
      <PageTitle title="My slots" aside={!formOpen ? <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'form/createOpened', tomorrow: tomorrow() })}>New slot</button> : undefined}>
        {state.list.status === 'ready' ? `${ownCount(state.list.items, user)} of ${state.list.items.length} visible slots are yours.` : 'Slots you own and slots of your courses.'}
      </PageTitle>

      <div className="stack stack-lg">
        <div aria-live="polite">
          {state.notice && <p className={state.notice.kind === 'ok' ? 'alert alert-info' : 'alert'} role={state.notice.kind === 'ok' ? 'status' : 'alert'} style={{ margin: 0 }}>{state.notice.text}</p>}
        </div>

        {formOpen && <SlotForm state={state} dispatch={dispatch} courses={state.courses} slots={state.list.items} onSaved={() => void reload()} />}

        {state.list.status === 'loading' && <p role="status" className="text-muted">Loading slots…</p>}
        {state.list.status === 'error' && (
          <div className="alert" role="alert"><strong>Could not load slots.</strong> {state.list.error} <button type="button" className="btn btn-secondary btn-sm" onClick={() => void reload()}>Try again</button></div>
        )}
        {state.list.status === 'ready' && state.list.items.length === 0 && (
          <div className="empty-state"><h2>No slots yet</h2><p className="text-muted">Create your first office-hour slot so students can request a time.</p></div>
        )}
        {state.list.items.length > 0 && (
          <SlotsTable items={state.list.items} user={user} busy={state.busy} dispatch={dispatch} onAllocate={(id) => void runRow(id, 'allocate')} onEdit={(id) => void startEdit(id)} />
        )}
      </div>

      <ConfirmDialog open={!!state.confirm && !!target} danger busy={!!state.busy}
        title={state.confirm?.kind === 'delete' ? 'Delete this slot?' : 'Cancel this slot?'}
        confirmLabel={state.confirm?.kind === 'delete' ? 'Delete slot' : 'Cancel slot'} cancelLabel="Keep slot"
        onConfirm={() => state.confirm && void runRow(state.confirm.id, state.confirm.kind)} onCancel={() => dispatch({ type: 'confirm/dismissed' })}>
        {target && <p style={{ margin: 0 }}>{target.course.code}, {dateTimeOf(target.startsAt)}. {state.confirm?.kind === 'delete' ? 'Deleting cannot be undone, and is refused if students already requested it.' : 'Students with requests will see it as cancelled.'}</p>}
      </ConfirmDialog>
    </>
  );
}
