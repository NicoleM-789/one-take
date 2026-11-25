import { useEffect, useRef, useState, type FormEvent } from "react";
import "./app.css";

import {
  saveProjectSnapshot,
  loadProjectSnapshot,
  saveTakeBlob,
  loadTakeBlob,
  deleteTakeBlob,
} from "./storage/projectStorage";

import type { ProjectSnapshot, StoredTakeInfo } from "./storage/projectStorage";
type Instrument = "Piano" | "Guitar" | "Vocals" | "Other";

type Take = {
  id: number;
  url: string;
  createdAt: string;
};

type Track = {
  id: number;
  name: string;
  instrument: Instrument;
  takes: Take[];
  activeTakeId: number | null;
  includeAudio: boolean;
  includeVideo: boolean;
};

type SavedTrack = ProjectSnapshot["tracks"][number];

function App() {
  const [projectName, setProjectName] = useState("Untitled Session");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [trackName, setTrackName] = useState("");
  const [instrument, setInstrument] = useState<Instrument>("Piano");
  const [selectedTrackId, setSelectedTrackId] = useState<number | null>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    "Enable your camera and microphone to begin.",
  );

  const [backingTakeIds, setBackingTakeIds] = useState<number[]>([]);

  const [backingVolumes, setBackingVolumes] = useState<Record<number, number>>({})
  const [mutedBackingTakeIds, setMutedBackingTakeIds] = useState<number[]>([])

  const audioContextRef = useRef<AudioContext | null>(null)

  const backingAudioNodesRef = useRef<
    Map<
      number,
      {
        element: HTMLAudioElement
        source: MediaElementAudioSourceNode
        gain: GainNode
      }
    >
  >(new Map())
  const cameraRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingTrackIdRef = useRef<number | null>(null);
  const takeUrlsRef = useRef<string[]>([]);
  const backingAudioRefs = useRef<Map<number, HTMLAudioElement>>(new Map());

  const selectedTrack = tracks.find((track) => track.id === selectedTrackId);
  const [editingTrackId, setEditingTrackId] = useState<number | null>(null);
  const [editingTrackName, setEditingTrackName] = useState("");
  const [isProjectLoaded, setIsProjectLoaded] = useState(false);

  // Connect the live camera stream to the video preview.
  useEffect(() => {
    if (cameraRef.current) {
      cameraRef.current.srcObject = stream;
    }
  }, [stream]);

  // Stop camera and microphone when the studio is closed.
  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stream]);

  // Release temporary recording URLs and audio resources when leaving the studio.
  useEffect(() => {
    return () => {
      // Release temporary URLs for recordings.
      takeUrlsRef.current.forEach(url => URL.revokeObjectURL(url));

      // Disconnect all audio nodes.
      backingAudioNodesRef.current.forEach(({ source, gain }) => {
        source.disconnect();
        gain.disconnect();
      });

      // Close the audio engine.
      void audioContextRef.current?.close();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function restoreProject() {
      try {
        const savedProject = await loadProjectSnapshot();

        if (!savedProject) return;

        const restoredTracks = await Promise.all(
          savedProject.tracks.map(async (track: SavedTrack) => {
            const restoredTakes = await Promise.all(
              track.takes.map(async (take: StoredTakeInfo) => {
                const blob = await loadTakeBlob(take.id);

                if (!blob) return null;

                const url = URL.createObjectURL(blob);
                takeUrlsRef.current.push(url);

                return {
                  ...take,
                  url,
                };
              }),
            );

            return {
              ...track,
              takes: restoredTakes.filter(
                (take): take is Take => take !== null,
              ),
            };
          }),
        );

        if (cancelled) return;

        setProjectName(savedProject.projectName);
        setTracks(restoredTracks);
        setSelectedTrackId(savedProject.selectedTrackId);

        const availableTakeIds = restoredTracks.flatMap((track) =>
          track.takes.map((take) => take.id),
        );

        setBackingTakeIds(
          savedProject.backingTakeIds.filter((id) =>
            availableTakeIds.includes(id),
          ),
        );
      } catch (error) {
        console.error("Could not restore project:", error);
        setStatusMessage("Could not load your saved project.");
      } finally {
        if (!cancelled) {
          setIsProjectLoaded(true);
        }
      }
    }

    void restoreProject();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isProjectLoaded) return;

    const snapshot: ProjectSnapshot = {
      id: "current",
      projectName,
      selectedTrackId,
      backingTakeIds,

      tracks: tracks.map((track) => ({
        ...track,
        takes: track.takes.map((take) => ({
          id: take.id,
          createdAt: take.createdAt,
        })),
      })),
    };

    saveProjectSnapshot(snapshot).catch((error: unknown) => {
      console.error("Could not save project:", error);
      setStatusMessage("Could not save project information.");
    });
  }, [projectName, tracks, selectedTrackId, backingTakeIds, isProjectLoaded]);

  function addTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const id = Date.now();

    const newTrack: Track = {
      id,
      name: trackName.trim() || `${instrument} ${tracks.length + 1}`,
      instrument,
      takes: [],
      activeTakeId: null,
      includeAudio: true,
      includeVideo: true,
    };

    setTracks((current) => [...current, newTrack]);
    setSelectedTrackId(id);
    setTrackName("");
  }

  function removeTrack(id: number) {
    if (isRecording) return;

    const trackToRemove = tracks.find((track) => track.id === id);

    if (trackToRemove) {
      trackToRemove.takes.forEach((take) => {
        // Remove this take from the audio engine.
        const audioNodes = backingAudioNodesRef.current.get(take.id);
        
        if (audioNodes) {
          audioNodes.source.disconnect();
          audioNodes.gain.disconnect();
          backingAudioNodesRef.current.delete(take.id);
        }

        // Delete the actual recording from IndexedDB.
        void deleteTakeBlob(take.id).catch((error: unknown) => {
          console.error("Could not delete stored recording:", error);
        });
      });
      trackToRemove.takes.forEach((take) => {
        URL.revokeObjectURL(take.url);
        takeUrlsRef.current = takeUrlsRef.current.filter(
          (url) => url !== take.url,
        );
      });

      const removedTakeIds = trackToRemove.takes.map((take) => take.id);

      setBackingTakeIds((current) =>
        current.filter((takeId) => !removedTakeIds.includes(takeId)),
      );
    }

    setTracks((current) => current.filter((track) => track.id !== id));
    setSelectedTrackId((current) => (current === id ? null : current));
  }

  async function enableCamera() {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      setStream(mediaStream);
      setStatusMessage("Camera and microphone are ready.");
    } catch (error) {
      console.error(error);
      setStatusMessage(
        "Could not access your camera or microphone. Check browser permissions.",
      );
    }
  }
  function disableCamera() {
    if (isRecording) return;

    stream?.getTracks().forEach((track) => track.stop());

    if (cameraRef.current) {
      cameraRef.current.srcObject = null;
    }

    setStream(null);
    setStatusMessage("Camera and microphone disabled.");
  }

  function startRecording() {
    if (!stream || selectedTrackId === null || isRecording) return;

    try {
      chunksRef.current = [];
      recordingTrackIdRef.current = selectedTrackId;

      const supportedTypes = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
      ];

      const mimeType = supportedTypes.find((type) =>
        MediaRecorder.isTypeSupported(type),
      );

      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "video/webm",
        });

        chunksRef.current = [];

        if (blob.size === 0) {
          setStatusMessage("No recording data was captured. Please try again.");
          setIsRecording(false);
          setIsPaused(false);
          return;
        }

        const url = URL.createObjectURL(blob);
        takeUrlsRef.current.push(url);

        const newTakeId = Date.now();

        try {
          await saveTakeBlob(newTakeId, blob);
        } catch (error) {
          console.error("Could not save recording:", error);
          setStatusMessage("Could not save this recording. Please try again.");
          setIsRecording(false);
          setIsPaused(false);
          recorderRef.current = null;
          return;
        }

        const newTake: Take = {
          id: newTakeId,
          url,
          createdAt: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };

        const targetTrackId = recordingTrackIdRef.current;

        setTracks((current) =>
          current.map((track) =>
            track.id === targetTrackId
              ? {
                  ...track,
                  takes: [...track.takes, newTake],
                  // The newest take becomes the active take by default.
                  activeTakeId: newTake.id,
                }
              : track,
          ),
        );

        setIsRecording(false);
        setIsPaused(false);
        setStatusMessage("Take saved! Your previous takes are preserved.");
        recorderRef.current = null;
      };

      playBackingTracks(true);
      recorder.start();

      setIsRecording(true);
      setIsPaused(false);
      setStatusMessage(`Recording ${selectedTrack?.name}...`);
    } catch (error) {
      console.error(error);
      setStatusMessage("Could not start recording. Please try again.");
    }
  }

  function pauseOrResume() {
    const recorder = recorderRef.current;
    if (!recorder) return;

    if (recorder.state === "recording") {
      recorder.pause();
      pauseBackingTracks();
      setIsPaused(true);
      setStatusMessage("Recording paused.");
    } else if (recorder.state === "paused") {
      recorder.resume();
      playBackingTracks(false);
      setIsPaused(false);
      setStatusMessage("Recording resumed.");
    }
  }

  function stopRecording() {
    stopBackingTracks();

    if (recorderRef.current?.state !== "inactive") {
      recorderRef.current?.stop();
    }
  }

  function connectBackingAudio(takeId: number, element: HTMLAudioElement) {
  const existing = backingAudioNodesRef.current.get(takeId)

  // Don't connect the same audio element twice.
  if (existing?.element === element) return
  // If this take has a new audio element, disconnect its old nodes.
  if (existing) {
    existing.source.disconnect()
    existing.gain.disconnect()
  }

  const context = audioContextRef.current ?? new AudioContext()
  audioContextRef.current = context

  const source = context.createMediaElementSource(element)
  const gain = context.createGain()

  const volume = (backingVolumes[takeId] ?? 100) / 100
  const isMuted = mutedBackingTakeIds.includes(takeId)

  gain.gain.value = isMuted ? 0 : volume

  source.connect(gain)
  gain.connect(context.destination)

  backingAudioNodesRef.current.set(takeId, {
    element,
    source,
    gain,
  })
}

function updateBackingVolume(takeId: number, volume: number) {
  setBackingVolumes(current => ({
    ...current,
    [takeId]: volume,
  }))

  const gain = backingAudioNodesRef.current.get(takeId)?.gain
  const isMuted = mutedBackingTakeIds.includes(takeId)

  if (gain && !isMuted) {
    const context = audioContextRef.current!

    gain.gain.setTargetAtTime(
      volume / 100,
      context.currentTime,
      0.02
    )
  }
}
  function playBackingTracks(reset: boolean) {
    void audioContextRef.current?.resume()
    backingTakeIds.forEach((id) => {
      const audio = backingAudioRefs.current.get(id);

      if (audio) {
        if (reset) audio.currentTime = 0;

        audio.play().catch((error) => {
          console.error("Backing playback failed:", error);
          setStatusMessage("Could not play a backing track.");
        });
      }
    });
  }

  function pauseBackingTracks() {
    backingTakeIds.forEach((id) => {
      backingAudioRefs.current.get(id)?.pause();
    });
  }

  function stopBackingTracks() {
    backingAudioRefs.current.forEach((audio) => {
      audio.pause();
      audio.currentTime = 0;
    });
  }

  function selectActiveTake(trackId: number, takeId: number) {
    setTracks((current) =>
      current.map((track) =>
        track.id === trackId ? { ...track, activeTakeId: takeId } : track,
      ),
    );
  }

  function deleteTake(trackId: number, takeId: number) {
    if (isRecording) return;

    const track = tracks.find((item) => item.id === trackId);
    const take = track?.takes.find((item) => item.id === takeId);

    if (!take) return;

    const confirmed = window.confirm(
      "Delete this take permanently from this session?",
    );

    if (!confirmed) return;
    const audioNodes = backingAudioNodesRef.current.get(takeId)

    if (audioNodes) {
      audioNodes.source.disconnect()
      audioNodes.gain.disconnect()
      backingAudioNodesRef.current.delete(takeId)
    }

    void deleteTakeBlob(takeId).catch((error: unknown) => {
      console.error("Could not delete stored recording:", error);
    });
    URL.revokeObjectURL(take.url);
    takeUrlsRef.current = takeUrlsRef.current.filter((url) => url !== take.url);

    setBackingTakeIds((current) => current.filter((id) => id !== takeId));

    setTracks((current) =>
      current.map((item) => {
        if (item.id !== trackId) return item;

        const remainingTakes = item.takes.filter(
          (itemTake) => itemTake.id !== takeId,
        );

        return {
          ...item,
          takes: remainingTakes,
          activeTakeId:
            item.activeTakeId === takeId
              ? (remainingTakes.at(-1)?.id ?? null)
              : item.activeTakeId,
        };
      }),
    );
  }

  function toggleCompositionSetting(
    trackId: number,
    setting: "includeAudio" | "includeVideo",
  ) {
    setTracks((current) =>
      current.map((track) =>
        track.id === trackId ? { ...track, [setting]: !track[setting] } : track,
      ),
    );
  }

  return (
    <main className="studio">
      <header className="studio-header">
        <div>
          <p className="eyebrow">YOUR PERSONAL MUSIC STUDIO</p>
          <h1>
            ONE TAKE<span>.</span>
          </h1>
        </div>

        <input
          className="project-name"
          value={projectName}
          onChange={(event) => setProjectName(event.target.value)}
          aria-label="Project name"
        />
      </header>

      <section className="tracks-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR SESSION</p>
            <h2>Tracks & Takes</h2>
          </div>
          <span className="track-count">{tracks.length} tracks</span>
        </div>

        <form className="add-track-panel" onSubmit={addTrack}>
          <input
            value={trackName}
            onChange={(event) => setTrackName(event.target.value)}
            placeholder="Give your track a name..."
            aria-label="Track name"
          />

          <select
            value={instrument}
            onChange={(event) =>
              setInstrument(event.target.value as Instrument)
            }
            aria-label="Choose instrument"
          >
            <option value="Piano">Piano</option>
            <option value="Guitar">Guitar</option>
            <option value="Vocals">Vocals</option>
            <option value="Other">Other</option>
          </select>

          <button type="submit" className="add-button">
            + Add track
          </button>
        </form>

        {tracks.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">♫</div>
            <h3>Your session starts here.</h3>
            <p>Add your first track. Maybe a piano?</p>
          </div>
        ) : (
          <div className="track-list">
            {tracks.map((track, index) => {
              const activeTake = track.takes.find(
                (take) => take.id === track.activeTakeId,
              );

              return (
                <article className="manager-track" key={track.id}>
                  <div className="manager-track-header">
                    <div className="track-number">
                      {String(index + 1).padStart(2, "0")}
                    </div>

                    <div className="track-info">
                      {editingTrackId === track.id ? (
                        <div>
                          <input
                            value={editingTrackName}
                            onChange={(event) =>
                              setEditingTrackName(event.target.value)
                            }
                            autoFocus
                          />

                          <button
                            type="button"
                            onClick={() => {
                              const newName = editingTrackName.trim();
                              if (!newName) return;

                              setTracks((current) =>
                                current.map((item) =>
                                  item.id === track.id
                                    ? { ...item, name: newName }
                                    : item,
                                ),
                              );

                              setEditingTrackId(null);
                            }}
                          >
                            Save
                          </button>

                          <button
                            type="button"
                            onClick={() => setEditingTrackId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div>
                          <h3>{track.name}</h3>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingTrackId(track.id);
                              setEditingTrackName(track.name);
                            }}
                          >
                            Edit
                          </button>
                        </div>
                      )}

                      <p>
                        {track.instrument} · {track.takes.length} takes
                      </p>
                    </div>

                    <button
                      className="select-track-button"
                      onClick={() => setSelectedTrackId(track.id)}
                      disabled={isRecording}
                      type="button"
                    >
                      {selectedTrackId === track.id
                        ? "Recording track"
                        : "Record here"}
                    </button>

                    <button
                      className="remove-button"
                      onClick={() => removeTrack(track.id)}
                      disabled={isRecording}
                      aria-label={`Remove ${track.name}`}
                      type="button"
                    >
                      ×
                    </button>
                  </div>

                  <div className="composition-settings">
                    <span className="settings-label">FINAL COMPOSITION</span>

                    <label className="toggle-label">
                      <input
                        type="checkbox"
                        checked={track.includeAudio}
                        onChange={() =>
                          toggleCompositionSetting(track.id, "includeAudio")
                        }
                        disabled={!activeTake || isRecording}
                      />
                      Audio
                    </label>

                    <label className="toggle-label">
                      <input
                        type="checkbox"
                        checked={track.includeVideo}
                        onChange={() =>
                          toggleCompositionSetting(track.id, "includeVideo")
                        }
                        disabled={!activeTake || isRecording}
                      />
                      Video
                    </label>

                    <span className="active-take-label">
                      {activeTake
                        ? `Using Take ${track.takes.findIndex((t) => t.id === activeTake.id) + 1}`
                        : "No active take"}
                    </span>
                  </div>

                  <div className="takes-list">
                    {track.takes.length === 0 ? (
                      <p className="no-takes">
                        No recordings yet. Select this track and record a
                        performance.
                      </p>
                    ) : (
                      track.takes.map((take, takeIndex) => {
                        const isActive = take.id === track.activeTakeId;

                        return (
                          <div className="take-card" key={take.id}>
                            <div className="take-card-heading">
                              <div>
                                <strong>Take {takeIndex + 1}</strong>
                                <p>{take.createdAt}</p>
                              </div>

                              {isActive && (
                                <span className="active-badge">
                                  Active take
                                </span>
                              )}
                            </div>

                            <video
                              className="take-preview"
                              src={take.url}
                              controls
                              playsInline
                            />

                            <div className="take-actions">
                              <button
                                className={
                                  isActive
                                    ? "active-take-button"
                                    : "select-take-button"
                                }
                                onClick={() =>
                                  selectActiveTake(track.id, take.id)
                                }
                                disabled={isActive || isRecording}
                                type="button"
                              >
                                {isActive
                                  ? "Selected for composition"
                                  : "Use this take"}
                              </button>

                              <button
                                className="delete-take-button"
                                onClick={() => deleteTake(track.id, take.id)}
                                disabled={isRecording}
                                type="button"
                              >
                                Delete take
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="recording-deck">
        <p className="eyebrow">RECORDING DECK</p>
        <h2>Capture a performance.</h2>

        <div className="camera-container">
          <video
            ref={cameraRef}
            className="camera-preview"
            autoPlay
            muted
            playsInline
          />

          {!stream && (
            <div className="camera-overlay">
              <span>♫</span>
              <p>Your camera preview will appear here.</p>
            </div>
          )}
        </div>

        <div className="recording-controls">
          {!stream ? (
            <button
              className="secondary-button"
              onClick={enableCamera}
              type="button"
            >
              Enable camera + mic
            </button>
          ) : (
            <button
              className="secondary-button"
              onClick={disableCamera}
              disabled={isRecording}
              type="button"
            >
              Disable camera + mic
            </button>
          )}

          <button
            className="record-button"
            onClick={startRecording}
            disabled={!stream || selectedTrackId === null || isRecording}
            type="button"
          >
            ● Record
          </button>

          <button
            className="secondary-button"
            onClick={pauseOrResume}
            disabled={!isRecording}
            type="button"
          >
            {isPaused ? "Resume" : "Pause"}
          </button>

          <button
            className="secondary-button"
            onClick={stopRecording}
            disabled={!isRecording}
            type="button"
          >
            Stop
          </button>
        </div>

        <p className="status-message">{statusMessage}</p>

        {selectedTrack && (
          <p className="helper-message">Recording into: {selectedTrack.name}</p>
        )}

        <div className="backing-section">
          <h3>♫ Backing tracks</h3>
          <p>
            Choose which previous performances you want to hear while recording.
          </p>

          {tracks
            .filter((track) => track.id !== selectedTrackId)
            .flatMap((track) =>
              track.takes.map((take, index) => (
                <div className="backing-item" key={take.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={backingTakeIds.includes(take.id)}
                      onChange={(event) => {
                        setBackingTakeIds((current) =>
                          event.target.checked
                            ? [...current, take.id]
                            : current.filter((id) => id !== take.id),
                        );
                      }}
                      disabled={isRecording}
                    />
                    {track.name} — Take {index + 1}
                  </label>

                  <div className="backing-audio-controls">
                    <label>
                      Volume
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={backingVolumes[take.id] ?? 100}
                        onChange={event =>
                          updateBackingVolume(take.id, Number(event.target.value))
                        }
                        disabled={isRecording}
                      />
                      {backingVolumes[take.id] ?? 100}%
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        const currentlyMuted = mutedBackingTakeIds.includes(take.id)

                        setMutedBackingTakeIds(current =>
                          currentlyMuted
                            ? current.filter(id => id !== take.id)
                            : [...current, take.id]
                        )

                        const gain = backingAudioNodesRef.current.get(take.id)?.gain
                        const context = audioContextRef.current

                        if (gain && context) {
                          const volume = (backingVolumes[take.id] ?? 100) / 100

                          gain.gain.setTargetAtTime(
                            currentlyMuted ? volume : 0,
                            context.currentTime,
                            0.02
                          )
                        }
                      }}
                      disabled={isRecording}
                    >
                      {mutedBackingTakeIds.includes(take.id) ? 'Unmute' : 'Mute'}
                    </button>
                  </div>

                  <audio
                    ref={(element) => {
                      if (element) {
                        backingAudioRefs.current.set(take.id, element);
                        connectBackingAudio(take.id, element)
                      } else {
                        backingAudioRefs.current.delete(take.id);
                      }
                    }}
                    src={take.url}
                    preload="auto"
                    style={{ display: "none" }}
                  />
                </div>
              )),
            )}

          {!tracks.some(
            (track) => track.id !== selectedTrackId && track.takes.length > 0,
          ) && (
            <p className="helper-message">
              Record a performance on another track first.
            </p>
          )}
        </div>
      </section>

      <section className="composition-summary">
        <p className="eyebrow">COMPOSITION CHECK</p>
        <h2>What goes into your final video?</h2>

        {tracks.filter((track) => track.activeTakeId !== null).length === 0 ? (
          <p className="no-takes">Choose an active take to start composing.</p>
        ) : (
          tracks
            .filter((track) => track.activeTakeId !== null)
            .map((track) => (
              <div className="composition-row" key={track.id}>
                <strong>{track.name}</strong>
                <span>
                  {track.includeAudio ? "♫ Audio" : "Audio off"}
                  {" · "}
                  {track.includeVideo ? "▣ Video" : "Video hidden"}
                </span>
              </div>
            ))
        )}
      </section>
    </main>
  );
}

export default App;
