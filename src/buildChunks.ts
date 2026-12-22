/**
 * The libraries' own files in the build (vite.config.ts; #1603). Their names stay through an ordinary release of ours, so
 * a device keeps them. They change with a library, and, rarely, when our code starts to use a new part of one or the
 * build's small loader file changes. Dexie has a file of its own, because only the signed-in screens use it: in `vendor`
 * it would load with the sign-in page.
 */
export const LIBRARY_CHUNKS = [
  { name: 'vendor', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|@supabase)[\\/]/ },
  { name: 'dexie', test: /[\\/]node_modules[\\/]dexie[\\/]/ },
];
