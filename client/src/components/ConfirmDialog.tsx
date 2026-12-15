import { useEffect, useRef, type ReactNode } from 'react';

/** Native modal <dialog>: focus is trapped and restored by the browser, Esc cancels. */
export function ConfirmDialog(props: {
  open: boolean; title: string; children: ReactNode; confirmLabel: string; cancelLabel?: string;
  danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="dlg-title" onCancel={(e) => { e.preventDefault(); props.onCancel(); }}>
      <div className="stack">
        <h2 id="dlg-title" className="card-title">{props.title}</h2>
        <div>{props.children}</div>
        <div className="cluster">
          <button type="button" className={`btn ${props.danger ? 'btn-danger' : 'btn-primary'}`} onClick={props.onConfirm} disabled={props.busy}>
            {props.busy ? 'Working…' : props.confirmLabel}
          </button>
          <button type="button" className="btn btn-secondary" onClick={props.onCancel} disabled={props.busy}>{props.cancelLabel ?? 'Keep it'}</button>
        </div>
      </div>
    </dialog>
  );
}
