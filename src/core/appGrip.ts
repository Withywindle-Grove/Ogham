// The Thrown grip the app adds to a weapon both melee and missile (#1174, Francis 2026-12-11: "Melee, app adds a
// Thrown grip"). In core so the log can name it (core never imports a module); the weapon modes reader adds it.

/** Its id, stored on the line as any grip's (`mode_id`); a pack never writes it. */
export const APP_THROWN_ID = 'app-thrown';
/** Its name, on the grip sheet, the weapon's line and the log. */
export const APP_THROWN_NAME = 'Thrown';
