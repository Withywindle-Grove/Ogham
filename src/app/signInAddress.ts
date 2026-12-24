// The sign-in code an emailed link leaves in the page's address (`?code=…&email=…`, read by codeFromAddress).
import { codeFromAddress } from '../core/auth.ts';

/** Takes a link's code and email out of the address, and leaves the rest of it as it was. */
export function dropCodeFromAddress(): void {
  if (!codeFromAddress(window.location.search)) return;
  const params = new URLSearchParams(window.location.search);
  params.delete('code');
  params.delete('email');
  const rest = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
}
