/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
declare const __APP_VERSION__: string;
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_KEY: string;
  readonly VITE_BUCKET_FOTOS: string;
  readonly VITE_APPS_SCRIPT_URL: string;
  readonly VITE_APPS_SCRIPT_SECRET: string;
  readonly VITE_MOCK?: string;
}
