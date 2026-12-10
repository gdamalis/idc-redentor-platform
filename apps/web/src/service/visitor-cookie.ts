// Shared by the likes route (which mints the cookie) and the likes retention job (which derives
// its window from the cookie's lifetime). Kept out of the route file: a Next route file may only
// export handlers. See docs/architecture/data-retention.md.
export const VISITOR_COOKIE = "_visitor_id";
export const VISITOR_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year
