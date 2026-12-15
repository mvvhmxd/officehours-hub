import type { ScoreLine } from '../api/types';

export function ScoreBreakdown({ lines, score }: { lines: ScoreLine[]; score: number }) {
  return (
    <dl className="score">
      {lines.map((l, i) => (<div key={i} style={{ display: 'contents' }}><dt>{l.rule}</dt><dd>{l.points > 0 ? `+${l.points}` : l.points}</dd></div>))}
      <dt className="total">Total</dt><dd className="total">{score}</dd>
    </dl>
  );
}
