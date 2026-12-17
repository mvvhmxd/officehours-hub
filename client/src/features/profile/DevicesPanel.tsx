import { Icon } from '../../components/Icon';
import { MAX_TRUSTED_DEVICES, TRUST_DAYS, revokeDevice, trustThisDevice, useDevices } from '../local/store';
import { dateOf } from '../../lib/format';

/**
 * "after verifing authority asm this Device to be Logged in 3months" and "each account can
 * have 2 Devices Logged".
 *
 * Trust is the server's to grant — this panel shows what is trusted and lets a device be
 * dropped, which is the part a person needs when they lose a phone. Expired trust is
 * filtered out rather than shown as live.
 */
export function DevicesPanel({ userId }: { userId: string }) {
  const all = useDevices(userId);
  const now = Date.now();
  const live = all.filter((d) => new Date(d.expiresAt).getTime() > now);
  const atLimit = live.length >= MAX_TRUSTED_DEVICES;
  const thisOneTrusted = live.some((d) => d.isCurrent);

  return (
    <section className="stack" aria-labelledby="devices-h">
      <div>
        <h2 id="devices-h"><Icon name="shield" size={20} />Trusted devices</h2>
        <p className="text-muted text-sm">
          A trusted device stays signed in for {TRUST_DAYS} days. An account can trust {MAX_TRUSTED_DEVICES} at a time.
        </p>
      </div>

      {live.length === 0 ? (
        <div className="empty-state">
          <h3>No trusted devices</h3>
          <p className="text-muted">Trust this one to stay signed in on it for the next {TRUST_DAYS} days.</p>
        </div>
      ) : (
        <ul className="device-list">
          {live.map((d) => (
            <li key={d.id} className="device-row">
              <span className="device-mark" aria-hidden="true">
                <Icon name={/iOS|Android/.test(d.label) ? 'phone' : 'device'} size={22} />
              </span>
              <div>
                <p className="device-name">
                  {d.label}
                  {d.isCurrent && <span className="badge badge-allocated"><Icon name="check" size={13} />This device</span>}
                </p>
                <p className="text-sm text-muted">
                  Trusted {dateOf(d.trustedAt)} · expires {dateOf(d.expiresAt)}
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => revokeDevice(userId, d.id)}>
                <Icon name="close" size={16} />Remove<span className="sr-only"> {d.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!thisOneTrusted && (
        <div className="cluster">
          <button type="button" className="btn btn-secondary btn-sm" disabled={atLimit} onClick={() => trustThisDevice(userId)}>
            <Icon name="shield" size={18} />Trust this device
          </button>
          {atLimit && (
            <span className="hint">
              You already trust {MAX_TRUSTED_DEVICES}. Remove one above to trust this one.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
