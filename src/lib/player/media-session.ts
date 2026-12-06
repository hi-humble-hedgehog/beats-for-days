import { formatBeatNumber } from "@/lib/grid/format";

export const MEDIA_SESSION_ARTIST = "Rick van Mook";
export const MEDIA_SESSION_ALBUM = "Beats for Days";

export interface MediaSessionBeatRef {
  id: string;
}

export interface MediaSessionLike {
  metadata: MediaMetadata | null;
  playbackState: MediaSessionPlaybackState;
  setActionHandler: (
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null,
  ) => void;
}

export interface AudioSessionNavigatorLike {
  audioSession?: {
    type: string;
  };
}

export interface MediaSessionActions {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

export type MediaMetadataFactory = (init: MediaMetadataInit) => MediaMetadata;

const REGISTERED_ACTIONS: readonly MediaSessionAction[] = [
  "play",
  "pause",
  "stop",
  "nexttrack",
  "previoustrack",
];

function setActionHandlerSafely(
  session: MediaSessionLike,
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null,
): void {
  try {
    session.setActionHandler(action, handler);
  } catch {
    // Ignore actions not supported by the current browser engine
  }
}

/**
 * Builds OS media widget metadata for a numbered beat.
 * Keeps titles numbered so internal catalog labels never leak to the lock screen.
 */
export function buildMediaMetadataInit(
  beat: MediaSessionBeatRef,
): MediaMetadataInit {
  return {
    title: `Beat #${formatBeatNumber(beat.id)}`,
    artist: MEDIA_SESSION_ARTIST,
    album: MEDIA_SESSION_ALBUM,
  };
}

/**
 * Maps player playback flags to the Media Session playback state.
 * Stays `"none"` before the first play so landing on the site does not hijack media keys.
 */
export function resolveMediaPlaybackState(opts: {
  isPlaying: boolean;
  hasPausedBeat: boolean;
}): MediaSessionPlaybackState {
  if (opts.isPlaying) return "playing";
  if (opts.hasPausedBeat) return "paused";
  return "none";
}

/**
 * Requests the Safari playback audio session when supported.
 * Helps Web Audio output surface lock-screen controls on iOS Safari 17+.
 */
export function activatePlaybackAudioSession(
  nav: AudioSessionNavigatorLike | null | undefined,
): void {
  if (!nav?.audioSession) return;
  try {
    nav.audioSession.type = "playback";
  } catch {
    // Ignore read-only or unsupported audioSession implementations
  }
}

/**
 * Updates `navigator.mediaSession.metadata` for the active beat or clears it when none is loaded.
 */
export function syncMediaSessionMetadata(
  session: MediaSessionLike | null | undefined,
  beat: MediaSessionBeatRef | null,
  createMetadata: MediaMetadataFactory | null | undefined,
): void {
  if (!session) return;
  if (!beat) {
    session.metadata = null;
    return;
  }
  if (!createMetadata) return;
  session.metadata = createMetadata(buildMediaMetadataInit(beat));
}

/**
 * Updates `navigator.mediaSession.playbackState` when the API is available.
 */
export function syncMediaSessionPlaybackState(
  session: MediaSessionLike | null | undefined,
  state: MediaSessionPlaybackState,
): void {
  if (!session) return;
  session.playbackState = state;
}

/**
 * Binds play, pause, stop, next, and previous handlers to the OS media session.
 * Returns a cleanup callback that clears every handler back to `null`.
 */
export function registerMediaSessionHandlers(
  session: MediaSessionLike | null | undefined,
  actions: MediaSessionActions,
): () => void {
  if (!session) return () => {};

  const bindings: Record<
    "play" | "pause" | "stop" | "nexttrack" | "previoustrack",
    MediaSessionActionHandler
  > = {
    play: () => actions.onPlay(),
    pause: () => actions.onPause(),
    stop: () => actions.onPause(),
    nexttrack: () => actions.onNext(),
    previoustrack: () => actions.onPrevious(),
  };

  for (const action of REGISTERED_ACTIONS) {
    const handler = bindings[action as keyof typeof bindings];
    setActionHandlerSafely(session, action, handler);
  }

  return () => {
    for (const action of REGISTERED_ACTIONS) {
      setActionHandlerSafely(session, action, null);
    }
  };
}
