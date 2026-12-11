// The grips the app adds to a weapon both melee and missile (#1174, Francis 2026-12-11: "Melee, app adds a Thrown grip";
// "Add a Grip button to them"). In core so the log can name them (core never imports a module); the weapon modes reader
// adds them.

/** The Thrown grip's id, stored on the line as any grip's (`mode_id`); a pack never writes it. */
export const APP_THROWN_ID = 'app-thrown';
/** Its name, on the grip sheet, the weapon's line and the log. */
export const APP_THROWN_NAME = 'Thrown';
/** The held grip the app gives a weapon both melee and missile whose pack writes no grip at all: its id and name. */
export const APP_HELD_ID = 'app-held';
export const APP_HELD_NAME = 'Held';
