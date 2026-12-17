import { useId, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/Icon';
import { readSquareImage } from '../../lib/imageFile';
import { wordCount } from '../../lib/format';
import type { BackgroundId, Identity } from '../local/types';

/** "Name, profile picture, Age / faculty, Department / motivation sentence (max 15 word)". */

const MOTIVATION_MAX_WORDS = 15;

const BACKGROUNDS: { id: BackgroundId; label: string }[] = [
  { id: 'ruled', label: 'Ruled' },
  { id: 'graph', label: 'Graph' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'margin', label: 'Margin' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'plain', label: 'Plain' },
];

export function IdentityForm({ value, name, staff, onChange }: {
  value: Identity;
  name: string;
  staff: boolean;
  onChange: (next: Identity) => void;
}) {
  const id = useId().replace(/:/g, '');
  const fileRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof Identity>(key: K, v: Identity[K]) => onChange({ ...value, [key]: v });

  const words = wordCount(value.motivation);
  const overMotivation = words > MOTIVATION_MAX_WORDS;
  const ageInvalid = value.age !== null && (value.age < 15 || value.age > 99);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setImageError(null);
    const result = await readSquareImage(file);
    setBusy(false);
    if (result.ok) set('avatarDataUrl', result.dataUrl);
    else setImageError(result.error);
  }

  return (
    <div className="stack stack-lg">
      <fieldset className="fieldset stack">
        <legend className="legend">Profile picture</legend>
        <div className="avatar-picker">
          <Avatar name={value.displayName || name} src={value.avatarDataUrl} size={88} staff={staff} />
          <div className="stack stack-sm">
            <div className="cluster">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()} aria-describedby={`${id}-pic-hint`}>
                <Icon name="camera" size={18} />
                {value.avatarDataUrl ? 'Change picture' : 'Upload a picture'}
              </button>
              {value.avatarDataUrl && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { set('avatarDataUrl', null); setImageError(null); }}>
                  <Icon name="trash" size={18} />Remove
                </button>
              )}
            </div>
            <p className="hint" id={`${id}-pic-hint`}>
              Square-cropped from the middle and stored on this device only, until the server has somewhere to put it.
              Without one you get your initials in ink.
            </p>
            {busy && <p className="hint" role="status">Reading the image…</p>}
            {imageError && <span className="error" role="alert">{imageError}</span>}
          </div>
          <input
            ref={fileRef} type="file" accept="image/*" className="sr-only"
            aria-label="Choose a profile picture" tabIndex={-1}
            onChange={(e) => { void onPick(e.target.files?.[0]); e.target.value = ''; }}
          />
        </div>
      </fieldset>

      <div className="form-grid">
        <div className="field">
          <label className="label" htmlFor={`${id}-display`}>Display name</label>
          <input
            id={`${id}-display`} className="input" value={value.displayName}
            placeholder={name} maxLength={60}
            onChange={(e) => set('displayName', e.target.value)}
          />
          <span className="hint">Leave this empty to keep your registered name, {name}.</span>
        </div>

        <div className={`field${ageInvalid ? ' is-invalid' : ''}`}>
          <label className="label" htmlFor={`${id}-age`}>Age</label>
          <input
            id={`${id}-age`} className="input num" type="number" inputMode="numeric" min={15} max={99}
            value={value.age ?? ''}
            aria-invalid={ageInvalid || undefined}
            aria-describedby={ageInvalid ? `${id}-age-err` : undefined}
            onChange={(e) => set('age', e.target.value === '' ? null : Number(e.target.value))}
          />
          {ageInvalid && <span className="error" id={`${id}-age-err`}>Enter an age between 15 and 99, or leave it empty.</span>}
        </div>

        <div className="field">
          <label className="label" htmlFor={`${id}-faculty`}>Faculty</label>
          <input
            id={`${id}-faculty`} className="input" value={value.faculty} maxLength={80}
            placeholder="Engineering" onChange={(e) => set('faculty', e.target.value)}
          />
        </div>

        <div className="field">
          <label className="label" htmlFor={`${id}-dept`}>Department</label>
          <input
            id={`${id}-dept`} className="input" value={value.department} maxLength={80}
            placeholder="Computer Science" onChange={(e) => set('department', e.target.value)}
          />
        </div>
      </div>

      <div className={`field${overMotivation ? ' is-invalid' : ''}`}>
        <div className="cluster">
          <label className="label" htmlFor={`${id}-motivation`}>Motivation sentence</label>
          <span className={`counter${overMotivation ? ' is-over' : ''}`} aria-hidden="true">{words}/{MOTIVATION_MAX_WORDS} words</span>
        </div>
        <textarea
          id={`${id}-motivation`} className="textarea" rows={2} value={value.motivation}
          style={{ minHeight: '4.5rem' }}
          aria-invalid={overMotivation || undefined}
          aria-describedby={`${id}-motivation-hint${overMotivation ? ` ${id}-motivation-err` : ''}`}
          onChange={(e) => set('motivation', e.target.value)}
        />
        <span className="hint" id={`${id}-motivation-hint`}>
          One line, {MOTIVATION_MAX_WORDS} words at most. It sits under your name on your profile.
        </span>
        {overMotivation && (
          <span className="error" id={`${id}-motivation-err`}>
            That is {words} words. Cut {words - MOTIVATION_MAX_WORDS} to get to {MOTIVATION_MAX_WORDS}.
          </span>
        )}
      </div>

      <fieldset className="fieldset">
        <legend className="legend">Profile background</legend>
        <div className="bg-choices" role="radiogroup" aria-label="Profile background">
          {BACKGROUNDS.map((b) => (
            <label key={b.id} className={`bg-choice bg-${b.id}${value.background === b.id ? ' is-chosen' : ''}`}>
              <input
                type="radio" name={`${id}-bg`} value={b.id} className="sr-only"
                checked={value.background === b.id}
                onChange={() => set('background', b.id)}
              />
              <span className="bg-choice-label">
                {value.background === b.id && <Icon name="check" size={14} />}
                {b.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export const identityIsValid = (i: Identity) =>
  wordCount(i.motivation) <= MOTIVATION_MAX_WORDS && (i.age === null || (i.age >= 15 && i.age <= 99));
