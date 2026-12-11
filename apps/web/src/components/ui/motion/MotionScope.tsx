"use client";

import { domAnimation, LazyMotion, MotionConfig } from "framer-motion";

interface MotionScopeProps {
  children: React.ReactNode;
}

// Provides the `domAnimation` feature set to every `m.*` component below it. `strict` makes a stray
// full `motion.*` component throw instead of silently shipping the larger bundle.
// `reducedMotion="user"` turns transform animations off for visitors who ask their device to reduce
// motion; entrances also skip their opacity fade through `entranceProps` (./entrance).
// See docs/architecture/bundle-size.md
export function MotionScope({ children }: MotionScopeProps) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}
