import { useEffect, type ReactNode } from 'react';

/** The one h1 per screen. Focus is moved here by AppShell on route change; document.title follows. */
export function PageTitle({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  useEffect(() => { document.title = `${title} · OfficeHours Hub`; }, [title]);
  return (
    <div className="page-title">
      <div className="cluster cluster-between" style={{ alignItems: 'flex-start' }}>
        <h1 tabIndex={-1}>{title}</h1>
        {aside}
      </div>
      {children && <div className="text-muted">{children}</div>}
    </div>
  );
}
