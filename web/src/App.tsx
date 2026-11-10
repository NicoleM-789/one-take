
import { useEffect, useRef, useState, type FormEvent } from 'react'
import './app.css'

type Instrument = 'Piano' | 'Guitar' | 'Vocals' | 'Other'

type Take = {
  id: number
  url: string
  createdAt: string
}

type Track = {
  id: number
  name: string
  instrument: Instrument
  takes: Take[]
}

function App() {
  const [projectName, setProjectName] = useState('Untitled Session')
  const [tracks, setTracks] = useState<Track[]>([])
  const [trackName, setTrackName] = useState('')
  const [instrument, setInstrument] = useState<Instrument>('Piano')
  const [selectedTrackId, setSelectedTrackId] = useState<number | null>(null)

  const [stream, setStream] = useState<MediaStream | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [statusMessage, setStatusMessage] = useState('Enable your camera and microphone to begin.')

  const cameraRef = useRef<HTMLVideoElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const recordingTrackIdRef = useRef<number | null>(null)
  const takeUrlsRef = useRef<string[]>([])

  const selectedTrack = tracks.find(track => track.id === selectedTrackId)

  // Show the live camera stream in the preview.
  useEffect(() => {
    if (cameraRef.current) {
      cameraRef.current.srcObject = stream
    }
  }, [stream])

  // Stop the camera and microphone when the component is removed.
  useEffect(() => {
    return () => {
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [stream])

  // Release temporary video URLs when leaving the studio.
  useEffect(() => {
    return () => {
      takeUrlsRef.current.forEach(url => URL.revokeObjectURL(url))
    }
  }, [])

  function addTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const id = Date.now()

    const newTrack: Track = {
      id,
      name: trackName.trim() || `${instrument} ${tracks.length + 1}`,
      instrument,
      takes: [],
    }

    setTracks(current => [...current, newTrack])
    setSelectedTrackId(id)
    setTrackName('')
  }

  function removeTrack(id: number) {
    setTracks(current => current.filter(track => track.id !== id))
    setSelectedTrackId(current => current === id ? null : current)
  }

  async function enableCamera() {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      })

      setStream(mediaStream)
      setStatusMessage('Camera and microphone are ready. Select a track to record.')
    } catch (error) {
      console.error(error)
      setStatusMessage('Could not access your camera or microphone. Check browser permissions.')
    }
  }

  function startRecording() {
    if (!stream || selectedTrackId === null) return

    try {
      chunksRef.current = []
      recordingTrackIdRef.current = selectedTrackId

      const supportedTypes = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]

      const mimeType = supportedTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
      )

      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined
      )

      recorderRef.current = recorder

      // The browser gives us recorded data in chunks.
      recorder.ondataavailable = event => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      // When recording stops, combine the chunks into one video.
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'video/webm',
        })

        chunksRef.current = []

        if (blob.size === 0) {
          setStatusMessage('No recording data was captured. Please try again.')
          setIsRecording(false)
          setIsPaused(false)
          return
        }

        const url = URL.createObjectURL(blob)
        takeUrlsRef.current.push(url)

        const newTake: Take = {
          id: Date.now(),
          url,
          createdAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }

        const targetTrackId = recordingTrackIdRef.current

        // Add a new take. Never replace an existing one.
        setTracks(current =>
          current.map(track =>
            track.id === targetTrackId
              ? { ...track, takes: [...track.takes, newTake] }
              : track
          )
        )

        setIsRecording(false)
        setIsPaused(false)
        setStatusMessage('Take saved! You can play it back below.')
        recorderRef.current = null
      }

      recorder.start()
      setIsRecording(true)
      setIsPaused(false)
      setStatusMessage(`Recording ${selectedTrack?.name}...`)
    } catch (error) {
      console.error(error)
      setStatusMessage('Could not start recording. Try another browser or camera.')
    }
  }

  function pauseOrResume() {
    const recorder = recorderRef.current
    if (!recorder) return

    if (recorder.state === 'recording') {
      recorder.pause()
      setIsPaused(true)
      setStatusMessage('Recording paused.')
    } else if (recorder.state === 'paused') {
      recorder.resume()
      setIsPaused(false)
      setStatusMessage('Recording resumed.')
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state !== 'inactive') {
      recorderRef.current?.stop()
    }
  }

  return (
    <main className="studio">
      <header className="studio-header">
        <div>
          <p className="eyebrow">YOUR PERSONAL MUSIC STUDIO</p>
          <h1>ONE TAKE<span>.</span></h1>
        </div>

        <input
          className="project-name"
          value={projectName}
          onChange={event => setProjectName(event.target.value)}
          aria-label="Project name"
        />
      </header>

      <section className="tracks-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR SESSION</p>
            <h2>Tracks</h2>
          </div>
          <span className="track-count">{tracks.length} tracks</span>
        </div>

        <form className="add-track-panel" onSubmit={addTrack}>
          <input
            value={trackName}
            onChange={event => setTrackName(event.target.value)}
            placeholder="Give your track a name..."
            aria-label="Track name"
          />

          <select
            value={instrument}
            onChange={event => setInstrument(event.target.value as Instrument)}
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
            {tracks.map((track, index) => (
              <article
                className={`track-card ${selectedTrackId === track.id ? 'selected-track' : ''}`}
                key={track.id}
              >
                <div className="track-number">
                  {String(index + 1).padStart(2, '0')}
                </div>

                <div className="track-info">
                  <h3>{track.name}</h3>
                  <p>{track.instrument} · {track.takes.length} takes</p>
                </div>

                <button
                  className="select-track-button"
                  onClick={() => setSelectedTrackId(track.id)}
                  type="button"
                  disabled={isRecording}
                >
                  {selectedTrackId === track.id ? 'Selected' : 'Select'}
                </button>

                <button
                  className="remove-button"
                  onClick={() => removeTrack(track.id)}
                  aria-label={`Remove ${track.name}`}
                  type="button"
                  disabled={isRecording}
                >
                  ×
                </button>
              </article>
            ))}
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
          <button
            className="secondary-button"
            onClick={enableCamera}
            disabled={!!stream}
            type="button"
          >
            {stream ? 'Camera enabled' : 'Enable camera + mic'}
          </button>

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
            {isPaused ? 'Resume' : 'Pause'}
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

        {!selectedTrack && tracks.length > 0 && (
          <p className="helper-message">Select a track above before recording.</p>
        )}

        {selectedTrack && selectedTrack.takes.length > 0 && (
          <div className="takes-section">
            <h3>Saved takes · {selectedTrack.name}</h3>

            {selectedTrack.takes.map((take, index) => (
              <div className="take-item" key={take.id}>
                <div>
                  <strong>Take {index + 1}</strong>
                  <p>{take.createdAt}</p>
                </div>
                <video
                  className="take-preview"
                  src={take.url}
                  controls
                  playsInline
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export default App
