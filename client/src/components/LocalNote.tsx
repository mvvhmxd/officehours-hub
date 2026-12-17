import type { ReactNode } from 'react';
import { Icon } from './Icon';

/**
 * Says, plainly and once per screen, that what is above it lives in this browser rather
 * than on the server. Every surface the frozen contract does not cover carries one.
 *
 * Drawn as a torn margin note rather than an alert: it is a fact about where data sits,
 * not a problem the person has to solve.
 */
export function LocalNote({ children }: { children: ReactNode }) {
  return (
    <aside className="local-note">
      <Icon name="info" size={18} />
      <p>{children}</p>
    </aside>
  );
}
