
# ONE TAKE — Track & Take Manager

## 1. Purpose

The Track & Take Manager organises recordings before they are
combined into a final music video.

A Track represents one performance layer, such as piano,
guitar, vocals or harmony.

A Take represents one recording attempt belonging to a track.

One track can contain multiple takes, but only one take is
active for the final composition at a time.

## 2. Data model

### Track

- id: identifies the track.
- name: user-defined track name.
- instrument: instrument category.
- takes: array of recordings belonging to this track.
- activeTakeId: ID of the take selected for composition.
- includeAudio: whether the active take contributes audio.
- includeVideo: whether the active take contributes video.

### Take

- id: uniquely identifies a recording.
- url: temporary browser URL for the recording.
- createdAt: time at which the take was created.

## 3. Important operations

### Add a take

When recording stops:

1. Recorded chunks are combined into a Blob.
2. A temporary object URL is created.
3. A new Take object is created.
4. The take is appended to its Track.
5. The new take becomes active by default.

Existing takes are never replaced.

### Select an active take

The activeTakeId field stores the selected take's ID.

Changing this field does not delete or modify any recordings.

### Delete a take

Deletion requires explicit confirmation.

The take is removed from its track, its object URL is released,
and its ID is removed from the backing-track selection.

If the deleted take was active, the most recently remaining
take becomes active. If no takes remain, activeTakeId becomes null.

### Audio and video inclusion

includeAudio and includeVideo are independent settings.

Examples:

- Audio ON, Video ON: normal performance.
- Audio ON, Video OFF: audible harmony without a visible performer.
- Audio OFF, Video ON: silent visual performance.
- Audio OFF, Video OFF: excluded from the final composition.

These settings currently describe composition choices.
The export engine must apply them later.

## 4. Recording versus composition

Recording creates and preserves takes.

Composition decides which takes contribute to the final output.

These are separate responsibilities. Changing composition
settings must never alter the original recordings.

## 5. Current storage limitation

Recordings currently use browser Blob objects and temporary
object URLs.

The URLs are valid only during the current browser session.
Refreshing or closing the page loses access to these recordings.

The next storage milestone is IndexedDB.

IndexedDB will store the actual recording Blobs, while project
metadata will store tracks, take IDs, active selections and
composition settings.

## 6. Next architectural milestone

The Composition and Export system will:

1. Find each track's active take.
2. Read its audio and video inclusion settings.
3. Prepare the selected media for rendering.
4. Combine audio streams.
5. Arrange visible video streams in the chosen layout.
6. Export one final video using FFmpeg.
