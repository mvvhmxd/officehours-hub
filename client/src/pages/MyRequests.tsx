import { useEffect, useReducer } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageTitle } from '../components/PageTitle';
import { useAuth } from '../features/auth/AuthProvider';
import { fetchMyRequests, fetchPoints, withdrawRequest } from '../features/myRequests/api';
import { PointsPanel } from '../features/myRequests/PointsPanel';
import { RequestCard } from '../features/myRequests/RequestCard';
import { confirmingRequest, sortedRequests, summaryText } from '../features/myRequests/selectors';
import { initialMyRequestsState, myRequestsReducer } from '../features/myRequests/state';
import { dateTimeOf } from '../lib/format';
import { useNow } from '../lib/hooks';

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.');

export default function MyRequests() {
  const clock = useNow(60_000);
  const [state, dispatch] = useReducer(myRequestsReducer, clock, initialMyRequestsState);
  const { dispatch: authDispatch } = useAuth();

  useEffect(() => { dispatch({ type: 'clock/ticked', now: clock }); }, [clock]);

  useEffect(() => {
    let live = true;
    dispatch({ type: 'list/requested' });
    fetchMyRequests().then((items) => live && dispatch({ type: 'list/loaded', items })).catch((e) => live && dispatch({ type: 'list/failed', message: msg(e) }));
    fetchPoints()
      .then((data) => { if (!live) return; dispatch({ type: 'points/loaded', data }); authDispatch({ type: 'points/synced', balance: data.balance, suspendedUntil: data.suspendedUntil }); })
      .catch((e) => live && dispatch({ type: 'points/failed', message: msg(e) }));
    return () => { live = false; };
  }, [authDispatch]);

  async function confirmWithdraw() {
    const id = state.confirmingId;
    if (!id) return;
    dispatch({ type: 'withdraw/started', id });
    try { await withdrawRequest(id); dispatch({ type: 'withdraw/succeeded', id }); }
    catch (e) { dispatch({ type: 'withdraw/failed', message: msg(e) }); }
  }

  const items = sortedRequests(state.list.items);
  const target = confirmingRequest(state);
  return (
    <>
      <PageTitle title="My requests">{state.list.status === 'ready' ? summaryText(state.list.items) : 'Your requests, scores and appointments.'}</PageTitle>
      <div className="stack stack-lg">
        <PointsPanel points={state.points} now={state.now} />

        <section className="stack" aria-labelledby="rq-h">
          <h2 id="rq-h">Requests</h2>
          <div aria-live="polite">{state.notice && <p className={state.notice.kind === 'ok' ? 'alert alert-info' : 'alert'} role={state.notice.kind === 'ok' ? 'status' : 'alert'}>{state.notice.text}</p>}</div>
          {state.list.status === 'loading' && <p role="status" className="text-muted">Loading your requests…</p>}
          {state.list.status === 'error' && <div className="alert" role="alert"><strong>Could not load your requests.</strong> {state.list.error}</div>}
          {state.list.status === 'ready' && items.length === 0 && (
            <div className="empty-state"><h3>You have not requested a time yet</h3><p className="text-muted">Find an office hour and send a request. It shows up here with its score.</p><Link className="btn btn-primary" to="/find">Find office hours</Link></div>
          )}
          {items.map((r) => <RequestCard key={r.id} r={r} busy={state.withdrawingId === r.id} onWithdraw={(id) => dispatch({ type: 'withdraw/asked', id })} />)}
        </section>
      </div>
      <ConfirmDialog open={!!target} title="Withdraw this request?" confirmLabel="Withdraw request" cancelLabel="Keep request" danger busy={state.withdrawingId !== null}
        onConfirm={confirmWithdraw} onCancel={() => dispatch({ type: 'withdraw/dismissed' })}>
        {target && <p style={{ margin: 0 }}>{target.slot.course.code}, {dateTimeOf(target.slot.startsAt)}. You can send a new request later if the deadline has not passed.</p>}
      </ConfirmDialog>
    </>
  );
}
