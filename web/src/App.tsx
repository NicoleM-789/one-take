
import { useState } from 'react'
import './app.css'

type Track = {
  id: number
  name: string
  instrument: string
}

function App() {
  const [projectName, setProjectName] = useState('Untitled Session')
  const [tracks, setTracks] = useState<Track[]>([])

  function addTrack() {
    const newTrack: Track = {
      id: Date.now(),
      name: `Track ${tracks.length + 1}`,
      instrument: 'Piano',
    }

    setTracks([...tracks, newTrack])
  }

  return (
    <main className="studio">
      <header className="topbar">
        <h1>ONE TAKE<span>.</span></h1>
        <p>YOUR PERSONAL ONE-PERSON BAND STUDIO</p>
      </header>

      <section className="project-section">
        <p className="eyebrow">YOUR PROJECT</p>

        <input
          className="project-name"
          value={projectName}
          onChange={(event) => setProjectName(event.target.value)}
        />

        <p className="subtitle">Let's make something.</p>
      </section>

      <section className="tracks-section">
        <div className="section-heading">
          <h2>Tracks</h2>
          <span>{tracks.length} tracks</span>
        </div>

        {tracks.length === 0 ? (
          <div className="empty-state">
            <h3>Your studio is waiting.</h3>
            <p>Add your first instrument to get started.</p>
          </div>
        ) : (
          <div className="track-list">
            {tracks.map((track) => (
              <div className="track-card" key={track.id}>
                <div>
                  <h3>{track.name}</h3>
                  <p>{track.instrument}</p>
                </div>
                <span className="track-status">Not recorded</span>
              </div>
            ))}
          </div>
        )}

        <button className="add-track-button" onClick={addTrack}>
          + Add Track
        </button>
      </section>

      <section className="recording-section">
        <h2>Recording workspace</h2>
        <div className="recording-placeholder">
          <p>Your recording preview will appear here.</p>
          <span>Recording engine coming next</span>
        </div>
      </section>
    </main>
  )
}

export default App
