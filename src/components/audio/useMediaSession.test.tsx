import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  useMediaSession,
  type MediaSessionHookOptions,
} from "./useMediaSession";

class FakeMediaMetadata {
  title: string;
  artist: string;
  album: string;
  artwork: MediaImage[];

  constructor(init: MediaMetadataInit = {}) {
    this.title = init.title ?? "";
    this.artist = init.artist ?? "";
    this.album = init.album ?? "";
    this.artwork = init.artwork ?? [];
  }
}

function Harness(props: MediaSessionHookOptions) {
  useMediaSession(props);
  return null;
}

describe("useMediaSession", () => {
  let handlers: Map<MediaSessionAction, MediaSessionActionHandler | null>;
  let setActionHandler: ReturnType<typeof vi.fn>;
  let mockMediaSession: {
    metadata: MediaMetadata | null;
    playbackState: MediaSessionPlaybackState;
    setActionHandler: ReturnType<typeof vi.fn>;
  };
  let mockAudioSession: { type: string };

  beforeEach(() => {
    handlers = new Map();
    setActionHandler = vi.fn(
      (
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null,
      ) => {
        handlers.set(action, handler);
      },
    );
    mockMediaSession = {
      metadata: null,
      playbackState: "none",
      setActionHandler,
    };
    mockAudioSession = { type: "auto" };

    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: mockMediaSession,
    });
    Object.defineProperty(navigator, "audioSession", {
      configurable: true,
      value: mockAudioSession,
    });
    vi.stubGlobal("MediaMetadata", FakeMediaMetadata);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("syncs metadata, playbackState, and Safari audioSession across state changes", () => {
    const callbacks = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onNext: vi.fn(),
      onPrevious: vi.fn(),
    };

    const { rerender } = render(
      <Harness
        beat={{ id: "track-01" }}
        isPlaying={false}
        hasPausedBeat={false}
        {...callbacks}
      />,
    );

    expect(mockMediaSession.metadata).toMatchObject({
      title: "Beat #01",
      artist: "Rick van Mook",
      album: "Beats for Days",
    });
    expect(mockMediaSession.playbackState).toBe("none");
    expect(mockAudioSession.type).toBe("auto");

    rerender(
      <Harness
        beat={{ id: "track-01" }}
        isPlaying={true}
        hasPausedBeat={true}
        {...callbacks}
      />,
    );

    expect(mockMediaSession.playbackState).toBe("playing");
    expect(mockAudioSession.type).toBe("playback");

    rerender(
      <Harness
        beat={{ id: "track-02" }}
        isPlaying={false}
        hasPausedBeat={true}
        {...callbacks}
      />,
    );

    expect(mockMediaSession.metadata).toMatchObject({
      title: "Beat #02",
      artist: "Rick van Mook",
      album: "Beats for Days",
    });
    expect(mockMediaSession.playbackState).toBe("paused");
  });

  it("registers handlers once and invokes latest callbacks without re-binding", () => {
    const firstPlay = vi.fn();
    const secondPlay = vi.fn();
    const onPause = vi.fn();
    const onNext = vi.fn();
    const onPrevious = vi.fn();

    const { rerender } = render(
      <Harness
        beat={{ id: "track-01" }}
        isPlaying={false}
        hasPausedBeat={false}
        onPlay={firstPlay}
        onPause={onPause}
        onNext={onNext}
        onPrevious={onPrevious}
      />,
    );

    expect(setActionHandler).toHaveBeenCalledTimes(5);

    rerender(
      <Harness
        beat={{ id: "track-02" }}
        isPlaying={true}
        hasPausedBeat={true}
        onPlay={secondPlay}
        onPause={onPause}
        onNext={onNext}
        onPrevious={onPrevious}
      />,
    );

    expect(setActionHandler).toHaveBeenCalledTimes(5);

    handlers.get("play")?.({ action: "play" });
    handlers.get("pause")?.({ action: "pause" });
    handlers.get("stop")?.({ action: "stop" });
    handlers.get("nexttrack")?.({ action: "nexttrack" });
    handlers.get("previoustrack")?.({ action: "previoustrack" });

    expect(firstPlay).not.toHaveBeenCalled();
    expect(secondPlay).toHaveBeenCalledTimes(1);
    expect(onPause).toHaveBeenCalledTimes(2);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it("clears handlers, metadata, and playbackState on unmount", () => {
    const { unmount } = render(
      <Harness
        beat={{ id: "track-01" }}
        isPlaying={true}
        hasPausedBeat={true}
        onPlay={vi.fn()}
        onPause={vi.fn()}
        onNext={vi.fn()}
        onPrevious={vi.fn()}
      />,
    );

    unmount();

    expect(mockMediaSession.metadata).toBeNull();
    expect(mockMediaSession.playbackState).toBe("none");
    for (const action of [
      "play",
      "pause",
      "stop",
      "nexttrack",
      "previoustrack",
    ] as const) {
      expect(handlers.get(action)).toBeNull();
    }
  });
});
