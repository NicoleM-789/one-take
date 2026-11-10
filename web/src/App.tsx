
import { useState, type FormEvent } from 'react'
import './app.css'

type Instrument = 'Piano' | 'Guitar' | 'Vocals' | 'Other'

type Track = {
  id: number
  name: string
  instrument: Instrument
}

function App() {
  const [projectName, setProjectName] = useState('Untitled Session')
  const [tracks, setTracks] = useState<Track[]>([])

  const [trackName, setTrackName] = useState('')
  const [instrument, setInstrument] = useState<Instrument>('Piano')

  function addTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const newTrack: Track = {
      id: Date.now(),
      name: trackName.trim() || `${instrument} ${tracks.length + 1}`,
      instrument,
    }

    setTracks(currentTracks => [...currentTracks, newTrack])
    setTrackName('')
  }

  function removeTrack(id: number) {
    setTracks(currentTracks =>
      currentTracks.filter(track => track.id !== id)
    )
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
            onChange={event =>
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
            <p>Add your first track.</p>
          </div>
        ) : (
          <div className="track-list">
            {tracks.map((track, index) => (
              <article className="track-card" key={track.id}>
                <div className="track-number">
                  {String(index + 1).padStart(2, '0')}
                </div>

                <div className="track-info">
                  <h3>{track.name}</h3>
                  <p>{track.instrument}</p>
                </div>

                <span className="track-status">No recordings yet</span>

                <button
                  className="remove-button"
                  onClick={() => removeTrack(track.id)}
                  aria-label={`Remove ${track.name}`}
                  type="button"
                >
                  ×
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="recording-placeholder">
        <p className="eyebrow">RECORDING DECK</p>
        <h2>Ready when you are.</h2>
        <p>Recording controls will live here.</p>
      </section>
    </main>
  )
}

export default App
