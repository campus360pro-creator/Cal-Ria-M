/**
 * The sample workspaces and the screens that have no API yet. On while developing and in the browser tests; a
 * production build turns them off with NEXT_PUBLIC_DEMO=off (Dockerfile), so customers only ever see what really works.
 */
export const DEMO=process.env.NEXT_PUBLIC_DEMO!=='off'
