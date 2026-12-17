import { useEffect, useRef, useState } from 'react';
import { useUser } from '../auth/AuthProvider';
import { isStaff } from '../auth/selectors';
import { hasSeenTour, markTourSeen } from '../local/store';
import { Icon } from '../../components/Icon';
import { PlatePoints, PlateReason, PlateScore, PlateTeam, PlateTimetable } from './plates';

/**
 * "After first sign up we must make a illustration tour in the app with the features and
 * the rules" — the notebook, verbatim.
 *
 * Shown once per account, in a native `<dialog>` so the browser owns the focus trap, the
 * backdrop and Escape. Every plate carries one feature and the one rule that goes with it,
 * because a tour that only lists features teaches nothing people get wrong later.
 */

interface Plate { title: string; body: string; rule: string; art: () => JSX.Element }

const STUDENT: Plate[] = [
  {
    title: 'Find the hour you need',
    body: 'Filter by course, day, and whether a slot is in person or online. Slots with free seats are marked; the rest you can still ask for.',
    rule: 'Each slot closes to requests at its own deadline, shown on the card.',
    art: PlateTimetable,
  },
  {
    title: 'Say why it matters',
    body: 'Mark a request red when it cannot wait, green when it can. Red asks you to write the reason in your own words.',
    rule: 'A red request will not submit without a reason, and the reason stops at 50 words.',
    art: PlateReason,
  },
  {
    title: 'The allocator shows its working',
    body: 'Seats are decided by arithmetic, not by who asked first. Every request carries the score that decided it, line by line.',
    rule: 'You see the same breakdown the staff see. Nothing is held back.',
    art: PlateScore,
  },
  {
    title: 'Points follow attendance',
    body: 'Turning up adds points. A no-show takes them away. Your balance sits in the top bar, and its full history is on your requests page.',
    rule: 'Let your balance fall far enough and requesting is suspended until the date shown.',
    art: PlatePoints,
  },
  {
    title: 'Build a team',
    body: 'Staff announce projects and hackathons with the team specification. Students can raise their own call, once a TA or professor approves it.',
    rule: 'Every call states who may join: minimum CGPA, year level, and previous project mark.',
    art: PlateTeam,
  },
];

const STAFF: Plate[] = [
  {
    title: 'Hold your office hours',
    body: 'Publish slots for the courses you are assigned to, with capacity, room or meeting link, and what students should bring.',
    rule: 'A slot you publish is visible to every student on that course and group.',
    art: PlateTimetable,
  },
  {
    title: 'Read the reasons',
    body: 'Red-priority requests arrive with the student\u2019s written reason. Green ones can be moved. Both are listed before you allocate.',
    rule: 'Reasons are the student\u2019s own words, capped at 50, and never edited.',
    art: PlateReason,
  },
  {
    title: 'Allocation is arithmetic',
    body: 'Run allocation and the system fills the seats by score. The breakdown behind every decision stays on the record.',
    rule: 'Running allocation twice on the same slot changes nothing. It is safe to repeat.',
    art: PlateScore,
  },
  {
    title: 'Mark who came',
    body: 'After a slot, mark each booking attended or no-show. That is what moves a student\u2019s reliability points.',
    rule: 'Marking opens once the slot has started, and a booking is marked once.',
    art: PlatePoints,
  },
  {
    title: 'Announce a project',
    body: 'Post a project or hackathon with its details, rubric link, and team specification, then approve the students who apply.',
    rule: 'After the deadline you can export the teams, names, IDs and titles as a spreadsheet.',
    art: PlateTeam,
  },
];

export function Tour() {
  const user = useUser();
  const plates = isStaff(user) ? STAFF : STUDENT;
  const [open, setOpen] = useState(() => !hasSeenTour(user.id));
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Each plate is a new piece of reading, so move focus to its heading rather than leaving
  // it on the Next button, where a screen reader would never hear the new title.
  useEffect(() => { if (open && step > 0) headingRef.current?.focus(); }, [step, open]);

  if (hasSeenTour(user.id) && !open) return null;

  const plate = plates[step]!;
  const last = step === plates.length - 1;

  function finish() {
    markTourSeen(user.id);
    setOpen(false);
  }

  return (
    <dialog ref={dialogRef} className="dialog tour" aria-labelledby="tour-title" onCancel={(e) => { e.preventDefault(); finish(); }}>
      <div className="tour-art">{plate.art()}</div>

      <div className="tour-body">
        <p className="tour-step num" aria-hidden="true">{step + 1} of {plates.length}</p>
        <h2 id="tour-title" ref={headingRef} tabIndex={-1}>{plate.title}</h2>
        <p>{plate.body}</p>
        <p className="tour-rule">
          <Icon name="info" size={16} />
          <span><strong>Rule.</strong> {plate.rule}</span>
        </p>
      </div>

      <div className="tour-nav">
        <ol className="tour-dots" aria-label={`Tour progress: step ${step + 1} of ${plates.length}`}>
          {plates.map((p, i) => (
            <li key={p.title} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
              <span className="sr-only">{p.title}</span>
            </li>
          ))}
        </ol>
        <div className="cluster">
          {step > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep((s) => s - 1)}>
              <Icon name="chevron-left" size={18} />Back
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={finish}>
            {last ? 'Close' : 'Skip the tour'}
          </button>
          {!last && (
            <button type="button" className="btn btn-sm" onClick={() => setStep((s) => s + 1)}>
              Next<Icon name="chevron-right" size={18} />
            </button>
          )}
          {last && (
            <button type="button" className="btn btn-sm" onClick={finish}>
              Start using the hub<Icon name="arrow-right" size={18} />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
