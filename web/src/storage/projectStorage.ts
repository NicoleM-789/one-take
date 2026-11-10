
export type StoredTakeInfo = {
  id: number
  createdAt: string
}

export type ProjectSnapshot = {
  id: 'current'
  projectName: string
  tracks: {
    id: number
    name: string
    instrument: 'Piano' | 'Guitar' | 'Vocals' | 'Other'
    takes: StoredTakeInfo[]
    activeTakeId: number | null
    includeAudio: boolean
    includeVideo: boolean
  }[]
  selectedTrackId: number | null
  backingTakeIds: number[]
}

const DB_NAME = 'one-take-database'
const DB_VERSION = 1

let databasePromise: Promise<IDBDatabase> | null = null

function getDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result

      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' })
      }

      if (!db.objectStoreNames.contains('takes')) {
        db.createObjectStore('takes', { keyPath: 'id' })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

  return databasePromise
}

function transactionComplete(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveProjectSnapshot(
  project: ProjectSnapshot
): Promise<void> {
  const db = await getDatabase()
  const transaction = db.transaction('projects', 'readwrite')

  transaction.objectStore('projects').put(project)

  await transactionComplete(transaction)
}

export async function loadProjectSnapshot():
  Promise<ProjectSnapshot | undefined> {
  const db = await getDatabase()
  const transaction = db.transaction('projects', 'readonly')

  const result = await requestResult(
    transaction.objectStore('projects').get('current')
  )

  await transactionComplete(transaction)
  return result
}

export async function saveTakeBlob(
  id: number,
  blob: Blob
): Promise<void> {
  const db = await getDatabase()
  const transaction = db.transaction('takes', 'readwrite')

  transaction.objectStore('takes').put({ id, blob })

  await transactionComplete(transaction)
}

export async function loadTakeBlob(
  id: number
): Promise<Blob | undefined> {
  const db = await getDatabase()
  const transaction = db.transaction('takes', 'readonly')

  const result = await requestResult<{ id: number; blob: Blob } | undefined>(
    transaction.objectStore('takes').get(id)
  )

  await transactionComplete(transaction)
  return result?.blob
}

export async function deleteTakeBlob(id: number): Promise<void> {
  const db = await getDatabase()
  const transaction = db.transaction('takes', 'readwrite')

  transaction.objectStore('takes').delete(id)

  await transactionComplete(transaction)
}
