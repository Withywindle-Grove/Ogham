// The app never becomes a blank page (#2696; page 143, frame 143-3, approved 2027-01-02). A fault outside a campaign (Your
// campaigns, the Rules library, signing in) shows "The app couldn’t open." with Reload, under the app's name; a fault in the
// shell itself shows the band alone (cco-3, cco-6). The broken screen has gone by the time Reload is tapped, and the place
// it noted with it, so Reload lands on Your campaigns and not in, say, a broken library again. Nothing kept on the device
// is cleared (cco-4). A fault in one campaign stays in CampaignGuard.tsx, one in a tab in TabGuard.tsx.
import type { ReactNode } from 'react';
import { FaultLine, QuietGuard, reloadInPlace } from './TabGuard.tsx';
import './App.css';

export const APP_FAULT = 'The app couldn’t open.';

/** `alone`: round the shell, whose margins the band then needs for itself. */
export function AppGuard({ alone = false, reload, children }: { alone?: boolean; reload?: () => void; children: ReactNode }) {
  const band = (
    <div className="app-fault">
      <FaultLine button="Reload" onTap={() => reloadInPlace(reload)}>
        {APP_FAULT}
      </FaultLine>
    </div>
  );
  return (
    <QuietGuard
      instead={
        alone ? (
          <div className="shell">
            <main className="shell__main">{band}</main>
          </div>
        ) : (
          band
        )
      }
    >
      {children}
    </QuietGuard>
  );
}
