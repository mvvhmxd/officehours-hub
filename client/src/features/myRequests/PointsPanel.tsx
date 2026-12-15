import type { MyRequestsState } from './state';
import { dateOf } from '../../lib/format';
import { deltaText, isSuspended, reasonLabel, suspensionText } from './selectors';

export function PointsPanel({ points, now }: { points: MyRequestsState['points']; now: number }) {
  return (
    <section className="card card-inset stack" aria-labelledby="pts-h">
      <h2 id="pts-h" className="card-title">My reliability points</h2>
      {points.status === 'loading' && <p role="status" className="text-muted" style={{ margin: 0 }}>Loading points…</p>}
      {points.status === 'error' && <p className="alert" role="alert" style={{ margin: 0 }}>Could not load your points. {points.error}</p>}
      {points.data && (
        <>
          <p style={{ margin: 0 }}><span className="points-big num">{points.data.balance}</span> <span className="text-muted">points. Attending earns +1 (max 10), a no-show costs 3. At 3 or fewer points you are suspended for a week.</span></p>
          {isSuspended(points.data, now) && <p className="alert" role="alert" style={{ margin: 0 }}><strong>Suspended.</strong> {suspensionText(points.data, now)}</p>}
          {points.data.history.length > 0 ? (
            <div className="table-wrap">
              <table className="table is-stacked">
                <caption>Points history</caption>
                <thead><tr><th scope="col">Date</th><th scope="col">Reason</th><th scope="col">Change</th><th scope="col">Balance</th></tr></thead>
                <tbody>
                  {points.data.history.map((e, i) => (
                    <tr key={e.id ?? i}>
                      <td data-label="Date" className="num">{dateOf(e.createdAt)}</td>
                      <td data-label="Reason">{reasonLabel(e.reason)}</td>
                      <td data-label="Change" className="num">{deltaText(e)}</td>
                      <td data-label="Balance" className="num">{e.balanceAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-muted" style={{ margin: 0 }}>No points history yet.</p>}
        </>
      )}
    </section>
  );
}
