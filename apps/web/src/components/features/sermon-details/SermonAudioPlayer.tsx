"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@idcr/ui";
import {
  MotionScope,
  m,
  AnimatePresence,
  useReducedMotion,
} from "@src/components/ui/motion";
import { Pause, Play } from "lucide-react";
import { trackEvent } from "@src/lib/analytics";

const SPEED_STEPS = [1, 1.25, 1.5, 2] as const;
type SpeedStep = (typeof SPEED_STEPS)[number];

/** Formats seconds to "m:ss" (e.g. 65 → "1:05", 3600 → "60:00"). */
export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

interface SermonAudioPlayerProps {
  src: string;
  title: string;
  durationSeconds?: number;
}

interface PlayerState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isBuffering: boolean;
  speed: SpeedStep;
  hasStartedPlaying: boolean;
}

export function SermonAudioPlayer({
  src,
  title,
  durationSeconds,
}: Readonly<SermonAudioPlayerProps>) {
  const t = useTranslations("Sermons");
  const audioRef = useRef<HTMLAudioElement>(null);

  // framer-motion's hook reads the OS preference and re-renders when it changes.
  // Returns null on the server, false when not set, true when reduced motion is on.
  const shouldReduceMotion = useReducedMotion();

  const [state, setState] = useState<PlayerState>({
    isPlaying: false,
    currentTime: 0,
    duration: durationSeconds ?? 0,
    isBuffering: false,
    speed: 1,
    hasStartedPlaying: false,
  });

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      setState((prev) => ({ ...prev, duration: audio.duration }));
    };
    const handleTimeUpdate = () => {
      setState((prev) => ({ ...prev, currentTime: audio.currentTime }));
    };
    const handlePlay = () => {
      setState((prev) => ({ ...prev, isPlaying: true, isBuffering: false }));
    };
    const handlePause = () => {
      setState((prev) => ({ ...prev, isPlaying: false }));
    };
    const handleEnded = () => {
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        currentTime: 0,
        hasStartedPlaying: false,
      }));
      audio.currentTime = 0;
    };
    const handleWaiting = () => {
      setState((prev) => ({ ...prev, isBuffering: true }));
    };
    const handlePlaying = () => {
      setState((prev) => ({ ...prev, isBuffering: false }));
    };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("waiting", handleWaiting);
    audio.addEventListener("playing", handlePlaying);

    return () => {
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("waiting", handleWaiting);
      audio.removeEventListener("playing", handlePlaying);
    };
  }, []);

  const handlePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      audio.play();
      if (!state.hasStartedPlaying) {
        setState((prev) => ({ ...prev, hasStartedPlaying: true }));
        trackEvent("sermon_play", { slug: title });
      }
    } else {
      audio.pause();
    }
  }, [state.hasStartedPlaying, title]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const newTime = Number(e.target.value);
    audio.currentTime = newTime;
    setState((prev) => ({ ...prev, currentTime: newTime }));
  }, []);

  const handleSpeedCycle = useCallback(() => {
    const audio = audioRef.current;
    const currentIndex = SPEED_STEPS.indexOf(state.speed);
    const nextSpeed = SPEED_STEPS[(currentIndex + 1) % SPEED_STEPS.length];
    if (audio) audio.playbackRate = nextSpeed;
    setState((prev) => ({ ...prev, speed: nextSpeed }));
  }, [state.speed]);

  const { isPlaying, currentTime, duration, isBuffering, speed } = state;
  const safeDuration =
    Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPercent =
    safeDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100))
      : 0;

  // Animation variants: disabled when OS requests reduced motion
  const iconTransition = shouldReduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 700, damping: 20 };
  const iconInitial = shouldReduceMotion ? false : { scale: 0 };
  const iconExit = shouldReduceMotion ? undefined : { scale: 0 };

  return (
    <MotionScope>
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4">
        {/* Hidden native audio element — custom controls handle everything */}
        <audio ref={audioRef} src={src} preload="metadata" className="hidden" />

        {/* Buffering status (screen-reader live region) */}
        {isBuffering && (
          <span aria-live="polite" className="sr-only">
            {t("status.sr-loading" as Parameters<typeof t>[0])}
          </span>
        )}

        {/* Controls row */}
        <div className="flex items-center gap-3">
          {/* Play / Pause */}
          <m.button
            type="button"
            onClick={handlePlayPause}
            aria-label={t(isPlaying ? "pause" : "play")}
            className="flex h-9 w-9 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
          >
            <AnimatePresence mode="wait" initial={false}>
              {isPlaying ? (
                <m.span
                  key="pause"
                  initial={iconInitial}
                  animate={{ scale: 1 }}
                  exit={iconExit}
                  transition={iconTransition}
                  className="inline-flex"
                >
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                </m.span>
              ) : (
                <m.span
                  key="play"
                  initial={iconInitial}
                  animate={{ scale: 1 }}
                  exit={iconExit}
                  transition={iconTransition}
                  className="inline-flex"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                </m.span>
              )}
            </AnimatePresence>
          </m.button>

          {/* Scrubber */}
          <div className="relative flex min-w-0 flex-1 items-center">
            <div
              aria-hidden="true"
              data-slot="seek-track"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-muted-foreground dark:bg-muted-foreground/70"
            >
              <div
                data-slot="seek-fill"
                className="h-full bg-primary"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={safeDuration}
              value={currentTime}
              step={1}
              aria-label={t("seek")}
              aria-valuetext={`${formatTime(currentTime)} / ${formatTime(safeDuration)}`}
              onChange={handleSeek}
              className={cn(
                "relative h-9 max-md:min-h-11 pointer-coarse:min-h-11 w-full cursor-pointer touch-pan-y appearance-none rounded-md bg-transparent",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                "[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-transparent",
                "[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:border-0 [&::-moz-range-track]:bg-transparent",
                "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-4.5 [&::-webkit-slider-thumb]:w-4.5 [&::-webkit-slider-thumb]:box-border [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-background [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:transition-transform motion-reduce:[&::-webkit-slider-thumb]:transition-none active:[&::-webkit-slider-thumb]:scale-110",
                "[&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:h-4.5 [&::-moz-range-thumb]:w-4.5 [&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-background [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:transition-transform motion-reduce:[&::-moz-range-thumb]:transition-none active:[&::-moz-range-thumb]:scale-110",
              )}
            />
          </div>

          {/* Time readout */}
          <span className="shrink-0 tabular-nums text-xs text-foreground/80 dark:text-muted-foreground">
            {formatTime(currentTime)} / {formatTime(safeDuration)}
          </span>

          {/* Speed cycle */}
          <button
            type="button"
            onClick={handleSpeedCycle}
            aria-label={t("speed")}
            className="shrink-0 rounded-md border border-border px-2 py-1 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 text-xs font-medium text-foreground/80 dark:text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground cursor-pointer"
          >
            {speed}x
          </button>
        </div>
      </div>
    </MotionScope>
  );
}
