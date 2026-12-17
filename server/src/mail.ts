/**
 * The mailer seam.
 *
 * Nothing here talks to an SMTP server: none is configured, and pretending otherwise would
 * make a sign-up code look delivered when it was not. The default transport writes the
 * message to the log and keeps the last few in `outbox`, so the sign-up flow and the
 * deadline digest are exercised end to end and the one missing piece is a transport, not a
 * feature. Set `MAIL_TRANSPORT=silent` to drop them (tests do).
 */

export interface MailAttachment {
  filename: string;
  contentType: string;
  content: string;
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
  attachments?: MailAttachment[];
}

export interface SentMail extends Mail {
  sentAt: Date;
}

const OUTBOX_LIMIT = 50;

/** Dev and test only: the most recent messages, newest last. */
export const outbox: SentMail[] = [];

export async function sendMail(mail: Mail): Promise<void> {
  const transport = process.env.MAIL_TRANSPORT ?? 'console';
  const sent: SentMail = { ...mail, sentAt: new Date() };
  outbox.push(sent);
  if (outbox.length > OUTBOX_LIMIT) outbox.splice(0, outbox.length - OUTBOX_LIMIT);
  if (transport === 'silent') return;
  // eslint-disable-next-line no-console
  console.log(
    `[mail] to=${mail.to} subject=${JSON.stringify(mail.subject)}`
    + (mail.attachments?.length ? ` attachments=${mail.attachments.map((a) => a.filename).join(',')}` : '')
    + `\n${mail.text}`,
  );
}

export const clearOutbox = () => outbox.splice(0, outbox.length);
