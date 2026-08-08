/**
 * Public browser configuration.
 * The Supabase publishable key is intentionally safe for frontend use.
 * Never place a service-role or secret key in this file.
 */
export const CONFIG = Object.freeze({
  APP_NAME: 'ITCYBER Workforce OS',
  BUILD_VERSION: '2026.08.08-FINAL',
  SUPABASE_URL: 'https://tewkazdortmrdwacwsjb.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_dsXurWFvDavh9kgKP22a8w_1AN6zkq3',
  SUPABASE_SCHEMA: 'workforce',
  DEMO_MODE: false,
  SESSION_TIMEOUT_MINUTES: 480,
  EDGE_LOGIN_FUNCTION: 'resolve-employee-login'
})
