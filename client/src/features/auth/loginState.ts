export type LoginField = 'email' | 'password';
export interface LoginState { email: string; password: string; busy: boolean; error: string; fieldErrors: Partial<Record<LoginField, string>> }
export const initialLoginState: LoginState = { email: '', password: '', busy: false, error: '', fieldErrors: {} };

export type LoginAction =
  | { type: 'emailChanged'; value: string }
  | { type: 'passwordChanged'; value: string }
  | { type: 'blockedByClientChecks'; fieldErrors: LoginState['fieldErrors'] }
  | { type: 'submitted' }
  | { type: 'succeeded' }
  | { type: 'failed'; message: string; fieldErrors: LoginState['fieldErrors'] };

/** Same checks the server makes before it even looks at the credentials. */
export const loginClientErrors = (s: Pick<LoginState, 'email' | 'password'>): LoginState['fieldErrors'] => ({
  ...(s.email.trim() ? {} : { email: 'Enter your university email.' }),
  ...(s.password ? {} : { password: 'Enter your password.' }),
});

export function loginReducer(s: LoginState, a: LoginAction): LoginState {
  switch (a.type) {
    case 'emailChanged': return { ...s, email: a.value, fieldErrors: { ...s.fieldErrors, email: undefined } };
    case 'passwordChanged': return { ...s, password: a.value, fieldErrors: { ...s.fieldErrors, password: undefined } };
    case 'blockedByClientChecks': return { ...s, fieldErrors: a.fieldErrors, error: '' };
    case 'submitted': return { ...s, busy: true, error: '', fieldErrors: {} };
    case 'succeeded': return { ...s, busy: false, password: '' };
    case 'failed': return { ...s, busy: false, error: a.message, fieldErrors: a.fieldErrors, password: '' };
  }
}
