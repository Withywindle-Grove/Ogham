// Whether a waiting item's card stands in Notices or the Urgent pop-up now (notices-for-the-gm; review of c6ad5cef,
// P3). The same card moves between the place page and a pop-up (`CardHost`), so its source draws it under this flag,
// set from the open pop-up's items (`useWaitingSource`); a card reads it where the pop-up draws it differently.
import { createContext, useContext } from 'react';

export const InPopUpContext = createContext(false);

/** True while this card stands in an open pop-up (Notices or Urgent); false on the place page and without a provider. */
export function useInPopUp(): boolean {
  return useContext(InPopUpContext);
}
