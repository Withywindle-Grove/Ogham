export const SUPABASE: string;
export interface PackagedApp {
  url: string;
  close(): Promise<void>;
}
export function startPackagedApp(): Promise<PackagedApp>;
