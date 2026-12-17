import { useId, useState, type KeyboardEvent } from 'react';
import { Icon } from './Icon';

/**
 * Course codes, entered one at a time. Enter or comma commits; Backspace on an empty field
 * takes the last one back, which is what anyone who has used this pattern expects.
 *
 * The list is a real `<ul>` with a remove button per item, so it is reachable by keyboard
 * and readable by a screen reader — not a row of divs you can only delete with a mouse.
 */
export function TagInput({ label, hint, values, placeholder, transform, onChange }: {
  label: string;
  hint?: string;
  values: string[];
  placeholder?: string;
  /** Normalise on commit, e.g. upper-casing a course code. */
  transform?: (raw: string) => string;
  onChange: (next: string[]) => void;
}) {
  const id = useId().replace(/:/g, '');
  const [draft, setDraft] = useState('');

  function commit(raw: string) {
    const value = (transform ? transform(raw) : raw).trim();
    if (!value) return;
    if (!values.includes(value)) onChange([...values, value]);
    setDraft('');
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit(draft);
    } else if (e.key === 'Backspace' && draft === '' && values.length) {
      e.preventDefault();
      onChange(values.slice(0, -1));
    }
  }

  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="cluster">
        <input
          id={id} className="input tag-field" value={draft} placeholder={placeholder}
          aria-describedby={`${id}-hint`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => commit(draft)}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => commit(draft)} disabled={!draft.trim()}>
          <Icon name="plus" size={18} />Add
        </button>
      </div>
      <span className="hint" id={`${id}-hint`}>{hint ?? 'Press Enter after each one.'}</span>
      {values.length > 0 && (
        <ul className="tag-list">
          {values.map((v) => (
            <li key={v} className="tag">
              {v}
              <button type="button" className="tag-remove" onClick={() => onChange(values.filter((x) => x !== v))}>
                <Icon name="close" size={13} />
                <span className="sr-only">Remove {v}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
