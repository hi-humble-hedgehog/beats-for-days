"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import {
  activatePlaybackAudioSession,
  registerMediaSessionHandlers,
  resolveMediaPlaybackState,
  syncMediaSessionMetadata,
  syncMediaSessionPlaybackState,
  type AudioSessionNavigatorLike,
  type MediaMetadataFactory,
  type MediaSessionActions,
  type MediaSessionBeatRef,
  type MediaSessionLike,
} from "@/lib/player/media-session";

export interface MediaSessionHookOptions extends MediaSessionActions {
  beat: MediaSessionBeatRef | null;
  isPlaying: boolean;
  hasPausedBeat: boolean;
}

function getBrowserMediaSession(): MediaSessionLike | null {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return null;
  }
  return (navigator.mediaSession as MediaSessionLike | undefined) ?? null;
}

function getMetadataFactory(): MediaMetadataFactory | null {
  if (typeof MediaMetadata === "undefined") return null;
  return (init) => new MediaMetadata(init);
}

/**
 * Connects the public poster player to `navigator.mediaSession` and Safari `navigator.audioSession`.
 * Registers OS media key handlers once on mount and clears all session state on unmount.
 */
export function useMediaSession(opts: MediaSessionHookOptions): void {
  const {
    beat,
    isPlaying,
    hasPausedBeat,
    onPlay,
    onPause,
    onNext,
    onPrevious,
  } = opts;
  const actionsRef = useRef<MediaSessionActions>({
    onPlay,
    onPause,
    onNext,
    onPrevious,
  });

  useLayoutEffect(() => {
    actionsRef.current = { onPlay, onPause, onNext, onPrevious };
  });

  useEffect(() => {
    const session = getBrowserMediaSession();
    const cleanup = registerMediaSessionHandlers(session, {
      onPlay: () => actionsRef.current.onPlay(),
      onPause: () => actionsRef.current.onPause(),
      onNext: () => actionsRef.current.onNext(),
      onPrevious: () => actionsRef.current.onPrevious(),
    });

    return () => {
      cleanup();
      syncMediaSessionMetadata(session, null, null);
      syncMediaSessionPlaybackState(session, "none");
    };
  }, []);

  const beatId = beat?.id ?? null;

  useEffect(() => {
    const session = getBrowserMediaSession();
    syncMediaSessionMetadata(
      session,
      beatId ? { id: beatId } : null,
      getMetadataFactory(),
    );
  }, [beatId]);

  useEffect(() => {
    if (isPlaying && typeof navigator !== "undefined") {
      activatePlaybackAudioSession(
        navigator as unknown as AudioSessionNavigatorLike,
      );
    }
    const session = getBrowserMediaSession();
    syncMediaSessionPlaybackState(
      session,
      resolveMediaPlaybackState({ isPlaying, hasPausedBeat }),
    );
  }, [isPlaying, hasPausedBeat]);
}
