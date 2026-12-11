// The only module allowed to import `framer-motion` (enforced by ESLint).
// See docs/architecture/bundle-size.md
export { MotionScope } from "./MotionScope";
export { m, AnimatePresence, useReducedMotion } from "framer-motion";
export {
  ENTRANCE_HIDDEN,
  ENTRANCE_SHOWN,
  INSTANT,
  entranceProps,
  entranceVariants,
} from "./entrance";
export type { EntranceOptions, EntranceProps } from "./entrance";
