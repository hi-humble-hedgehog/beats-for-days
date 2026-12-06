"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { GridOverlay } from "@/components/grid/GridOverlay";
import { SpectrumBars } from "@/components/grid/SpectrumBars";
import { VinylVisualizer } from "@/components/grid/VinylVisualizer";
import { usePosterGeometry } from "@/components/grid/usePosterGeometry";
import { ROUTES, STARTER_BEAT_ID } from "@/lib/constants";
import { formatBeatNumber, seedFromBeatId } from "@/lib/grid/format";
import type { Geometry } from "@/lib/grid/poster-geometry";
import { resolvePosterShortcut } from "@/lib/player/shortcuts";
import { extractBeatIdFromPathname, formatBeatUrl } from "@/lib/player/url";
import type { AudioPlayerState } from "@/lib/types/audio";
import { useAudioPlayer } from "./AudioPlayerContext";
import { PosterContext } from "./PosterContext";
import type { PosterInfoSection } from "./PosterInfoSlot";
import { BeatNumber } from "./BeatNumber";
import { TransportControls } from "./TransportControls";
import { useMediaSession } from "./useMediaSession";
import { useStartPlayback } from "./useStartPlayback";
import styles from "./PosterPlayer.module.css";

function usePosterShortcuts(opts: {
  onToggle: () => void;
  onNext: () => void;
  onPrevious: () => void;
}) {
  const { onToggle, onNext, onPrevious } = opts;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = resolvePosterShortcut({
        key: event.key,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        target: event.target,
      });
      if (!action) return;
      if (action === "toggle") event.preventDefault();
      const run = {
        toggle: onToggle,
        previous: onPrevious,
        next: onNext,
      };
      run[action]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNext, onPrevious, onToggle]);
}

function PosterHeader({ geometry }: { geometry: Geometry }) {
  return (
    <header
      className={styles.header}
      style={{ left: geometry.margin, top: geometry.margin }}
    >
      <h1 className={styles.title}>
        Beats
        <br />
        for Days
      </h1>
      <p className={styles.subtitle}>
        Infinite instrumental series
        <br />
        <span className={styles.subtitleMuted}>
          Unreleased. Unnamed. Unending.
        </span>
      </p>
    </header>
  );
}

function PosterTransport(opts: {
  geometry: Geometry;
  player: AudioPlayerState;
  showGrid: boolean;
  activeSection?: PosterInfoSection;
  returnHref: string;
  fallbackBeatId?: string;
  children?: ReactNode;
  onToggle: () => void;
  onToggleGrid: () => void;
}) {
  const {
    geometry,
    player,
    showGrid,
    activeSection,
    returnHref,
    fallbackBeatId,
    children,
    onToggle,
    onToggleGrid,
  } = opts;
  return (
    <section
      className={styles.transport}
      style={{
        left: geometry.px + geometry.gap / 2,
        right: geometry.margin,
        bottom: geometry.margin,
      }}
      aria-label="Player"
    >
      <div className={`${styles.slot} ${geometry.mobile ? "" : styles.narrow}`}>
        {children ? children : <BeatNumber fallbackBeatId={fallbackBeatId} />}
        <p className="sr-only" aria-live="polite">
          {player.isPlaying ? "On air" : "Paused"}
        </p>
      </div>
      <div
        className={
          geometry.mobile
            ? styles.controls
            : `${styles.controls} ${styles.narrow}`
        }
      >
        <TransportControls
          isPlaying={player.isPlaying}
          muted={player.muted ?? false}
          showGrid={showGrid}
          activeSection={activeSection}
          returnHref={returnHref}
          onToggle={onToggle}
          onNext={() =>
            player.skip ? player.skip() : player.advanceTrack("skip")
          }
          onPrevious={() => player.previous?.()}
          onToggleMute={() => player.toggleMute?.()}
          onToggleGrid={onToggleGrid}
        />
      </div>
    </section>
  );
}

function resolveActiveSection(
  infoSection: PosterInfoSection | undefined,
  pathname: string,
): PosterInfoSection | undefined {
  if (infoSection) return infoSection;
  if (pathname === ROUTES.ABOUT) return "about";
  if (pathname === ROUTES.PRIVACY) return "privacy";
  return undefined;
}

function resolvePosterReturnHref(
  currentId?: string,
  effectiveBeatId?: string,
): string {
  const target = currentId ?? effectiveBeatId;
  return target ? formatBeatUrl(target) : ROUTES.HOME;
}

function resolvePosterBeatId(
  player: AudioPlayerState,
  fallbackBeatId?: string,
): string {
  return (
    player.current?.id ??
    player.notFoundBeatId ??
    fallbackBeatId ??
    STARTER_BEAT_ID
  );
}

function usePosterControls(opts: {
  player: AudioPlayerState;
  startOnPlay: boolean;
  startPlayback: () => void;
}) {
  const { player, startOnPlay, startPlayback } = opts;
  const togglePlayback = () => {
    if (startOnPlay && !player.isPlaying) {
      startPlayback();
      return;
    }
    player.togglePlay();
  };
  const handleNext = () =>
    player.skip ? player.skip() : player.advanceTrack("skip");
  const handlePrevious = () => player.previous?.();

  usePosterShortcuts({
    onToggle: togglePlayback,
    onNext: handleNext,
    onPrevious: handlePrevious,
  });

  useMediaSession({
    beat: player.current,
    isPlaying: player.isPlaying,
    hasPausedBeat: Boolean(player.hasPausedBeat),
    onPlay: () => {
      if (startOnPlay) {
        startPlayback();
        return;
      }
      if (player.play) player.play();
      else if (!player.isPlaying) player.togglePlay();
    },
    onPause: () => {
      if (player.pause) player.pause();
      else if (player.isPlaying) player.togglePlay();
    },
    onNext: handleNext,
    onPrevious: handlePrevious,
  });

  return togglePlayback;
}

/**
 * Full-screen Tonhalle poster player shell shared by `/`, `/beat/[slug]`, `/about`, and `/privacy`.
 */
export function PosterPlayer({
  startOnPlay = false,
  fallbackBeatId,
  infoSection,
  children,
}: {
  startOnPlay?: boolean;
  fallbackBeatId?: string;
  infoSection?: PosterInfoSection;
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const activeSection = resolveActiveSection(infoSection, pathname);
  const player = useAudioPlayer();
  const startPlayback = useStartPlayback();
  const routeBeatId = extractBeatIdFromPathname(pathname) ?? undefined;
  const effectiveBeatId = fallbackBeatId ?? routeBeatId;
  const beatId = resolvePosterBeatId(player, effectiveBeatId);
  const returnHref = resolvePosterReturnHref(
    player.current?.id,
    effectiveBeatId,
  );
  const [mainRef, geometry] = usePosterGeometry<HTMLDivElement>(
    seedFromBeatId(beatId),
  );
  const [showGrid, setShowGrid] = useState(false);
  const number = formatBeatNumber(beatId);
  const togglePlayback = usePosterControls({
    player,
    startOnPlay,
    startPlayback,
  });

  return (
    /* A11Y-PLAN
      1. Landmarks: measuring wrapper; <header> banner (sibling of main so it
         maps to banner); <main> poster stage; <section aria-label="Player">;
         <nav aria-label="Information"> inside transport
      2. Headings: single <h1> "Beats for Days"
      3. Controls: Previous/Play/Pause/Next/Mute/Grid buttons; info links
      4. Contrast: --foreground/--primary/--muted-foreground on --sleeve (verified tokens)
    */
    <PosterContext.Provider value={{ geometry, number, returnHref }}>
      <div ref={mainRef} className={styles.stage}>
        <PosterHeader geometry={geometry} />
        <main className={styles.main}>
          <div className={styles.canvasLayer}>
            <SpectrumBars geometry={geometry} />
            <VinylVisualizer geometry={geometry} />
          </div>
          <PosterTransport
            geometry={geometry}
            player={player}
            showGrid={showGrid}
            activeSection={activeSection}
            returnHref={returnHref}
            fallbackBeatId={effectiveBeatId}
            onToggle={togglePlayback}
            onToggleGrid={() => setShowGrid((value) => !value)}
          >
            {children}
          </PosterTransport>
          {showGrid ? <GridOverlay geometry={geometry} /> : null}
        </main>
      </div>
    </PosterContext.Provider>
  );
}
