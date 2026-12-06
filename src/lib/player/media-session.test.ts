import { describe, expect, it, vi } from "vitest";
import {
  activatePlaybackAudioSession,
  buildMediaMetadataInit,
  registerMediaSessionHandlers,
  resolveMediaPlaybackState,
  syncMediaSessionMetadata,
  syncMediaSessionPlaybackState,
  type AudioSessionNavigatorLike,
  type MediaSessionActions,
  type MediaSessionLike,
} from "./media-session";

function createMockSession(): MediaSessionLike & {
  handlers: Map<MediaSessionAction, MediaSessionActionHandler | null>;
} {
  const handlers = new Map<
    MediaSessionAction,
    MediaSessionActionHandler | null
  >();
  return {
    metadata: null,
    playbackState: "none",
    handlers,
    setActionHandler: vi.fn((action, handler) => {
      handlers.set(action, handler);
    }),
  };
}

describe("buildMediaMetadataInit", () => {
  it("formats numbered title with artist and album constants", () => {
    expect(buildMediaMetadataInit({ id: "track-01" })).toEqual({
      title: "Beat #01",
      artist: "Rick van Mook",
      album: "Beats for Days",
    });
    expect(buildMediaMetadataInit({ id: "07" })).toEqual({
      title: "Beat #07",
      artist: "Rick van Mook",
      album: "Beats for Days",
    });
  });

  it("formats zero-padded numbers for multi-digit and slug ids", () => {
    expect(buildMediaMetadataInit({ id: "track-42" }).title).toBe("Beat #42");
    expect(buildMediaMetadataInit({ id: "0003" }).title).toBe("Beat #03");
  });
});

describe("resolveMediaPlaybackState", () => {
  it("maps playing, paused, and initial states accurately", () => {
    expect(
      resolveMediaPlaybackState({ isPlaying: true, hasPausedBeat: false }),
    ).toBe("playing");
    expect(
      resolveMediaPlaybackState({ isPlaying: true, hasPausedBeat: true }),
    ).toBe("playing");
    expect(
      resolveMediaPlaybackState({ isPlaying: false, hasPausedBeat: true }),
    ).toBe("paused");
    expect(
      resolveMediaPlaybackState({ isPlaying: false, hasPausedBeat: false }),
    ).toBe("none");
  });
});

describe("activatePlaybackAudioSession", () => {
  it("sets audioSession.type to playback when supported", () => {
    const nav: AudioSessionNavigatorLike = {
      audioSession: { type: "auto" },
    };
    activatePlaybackAudioSession(nav);
    expect(nav.audioSession?.type).toBe("playback");
  });

  it("ignores missing or throwing audioSession safely", () => {
    expect(() => activatePlaybackAudioSession(null)).not.toThrow();
    expect(() => activatePlaybackAudioSession(undefined)).not.toThrow();
    expect(() => activatePlaybackAudioSession({})).not.toThrow();

    const throwingNav: AudioSessionNavigatorLike = {
      audioSession: {
        get type() {
          return "auto";
        },
        set type(_value: string) {
          throw new Error("read-only");
        },
      },
    };
    expect(() => activatePlaybackAudioSession(throwingNav)).not.toThrow();
  });
});

describe("syncMediaSessionMetadata", () => {
  it("creates and assigns MediaMetadata when a beat is active", () => {
    const session = createMockSession();
    const createMetadata = vi.fn(
      (init: MediaMetadataInit) => ({ ...init }) as unknown as MediaMetadata,
    );

    syncMediaSessionMetadata(session, { id: "track-09" }, createMetadata);

    expect(createMetadata).toHaveBeenCalledWith({
      title: "Beat #09",
      artist: "Rick van Mook",
      album: "Beats for Days",
    });
    expect(session.metadata).toEqual({
      title: "Beat #09",
      artist: "Rick van Mook",
      album: "Beats for Days",
    });
  });

  it("clears metadata when beat is null", () => {
    const session = createMockSession();
    session.metadata = { title: "Beat #01" } as unknown as MediaMetadata;

    syncMediaSessionMetadata(session, null, (init) => init as MediaMetadata);

    expect(session.metadata).toBeNull();
  });

  it("no-ops when session or metadata factory is unavailable", () => {
    const session = createMockSession();
    expect(() =>
      syncMediaSessionMetadata(null, { id: "01" }, () => ({}) as MediaMetadata),
    ).not.toThrow();
    syncMediaSessionMetadata(session, { id: "01" }, null);
    expect(session.metadata).toBeNull();
  });
});

describe("syncMediaSessionPlaybackState", () => {
  it("assigns playbackState when session is available", () => {
    const session = createMockSession();
    syncMediaSessionPlaybackState(session, "playing");
    expect(session.playbackState).toBe("playing");
    syncMediaSessionPlaybackState(session, "paused");
    expect(session.playbackState).toBe("paused");
    syncMediaSessionPlaybackState(session, "none");
    expect(session.playbackState).toBe("none");
  });

  it("no-ops safely when session is missing", () => {
    expect(() => syncMediaSessionPlaybackState(null, "playing")).not.toThrow();
    expect(() =>
      syncMediaSessionPlaybackState(undefined, "paused"),
    ).not.toThrow();
  });
});

describe("registerMediaSessionHandlers", () => {
  function createActions(): MediaSessionActions {
    return {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onNext: vi.fn(),
      onPrevious: vi.fn(),
    };
  }

  it("registers play, pause, stop, nexttrack, and previoustrack and cleans up", () => {
    const session = createMockSession();
    const actions = createActions();

    const cleanup = registerMediaSessionHandlers(session, actions);

    expect(session.setActionHandler).toHaveBeenCalledTimes(5);
    session.handlers.get("play")?.({ action: "play" });
    session.handlers.get("pause")?.({ action: "pause" });
    session.handlers.get("stop")?.({ action: "stop" });
    session.handlers.get("nexttrack")?.({ action: "nexttrack" });
    session.handlers.get("previoustrack")?.({ action: "previoustrack" });

    expect(actions.onPlay).toHaveBeenCalledTimes(1);
    expect(actions.onPause).toHaveBeenCalledTimes(2);
    expect(actions.onNext).toHaveBeenCalledTimes(1);
    expect(actions.onPrevious).toHaveBeenCalledTimes(1);

    cleanup();

    for (const action of [
      "play",
      "pause",
      "stop",
      "nexttrack",
      "previoustrack",
    ] as const) {
      expect(session.handlers.get(action)).toBeNull();
    }
  });

  it("continues registering remaining handlers when an action throws TypeError", () => {
    const session = createMockSession();
    session.setActionHandler = vi.fn((action, handler) => {
      if (action === "stop") {
        throw new TypeError("Unsupported action: stop");
      }
      session.handlers.set(action, handler);
    });
    const actions = createActions();

    const cleanup = registerMediaSessionHandlers(session, actions);

    expect(session.handlers.get("play")).toBeTypeOf("function");
    expect(session.handlers.get("pause")).toBeTypeOf("function");
    expect(session.handlers.get("nexttrack")).toBeTypeOf("function");
    expect(session.handlers.get("previoustrack")).toBeTypeOf("function");
    expect(() => cleanup()).not.toThrow();
    expect(session.handlers.get("nexttrack")).toBeNull();
  });

  it("returns a safe no-op cleanup when session is unavailable", () => {
    const cleanup = registerMediaSessionHandlers(null, createActions());
    expect(() => cleanup()).not.toThrow();
  });
});
