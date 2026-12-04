// Règles des pièces jointes (doivent rester synchronisées avec le bucket chat-files)
export const MAX_FILE_SIZE = 25 * 1024 * 1024
export const MAX_FILES = 10
const MAX_IMAGE_DIM = 1920

const DOCS = ['application/pdf', 'application/zip', 'application/x-zip-compressed', 'text/plain', 'text/csv', 'application/json',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']
const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const AUDIO = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/aac', 'audio/x-m4a']
export const ALLOWED_TYPES = [...IMAGES, ...AUDIO, ...DOCS]
export const FILE_ACCEPT = ALLOWED_TYPES.join(',') + ',.docx,.xlsx,.pptx,.csv,.txt,.pdf,.zip'

const EXT = { pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain', csv: 'text/csv', json: 'application/json',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/x-m4a', ogg: 'audio/ogg', aac: 'audio/aac' }

export function mimeOf(file, name = file.name ?? '') {
  const declared = (file.type || '').split(';')[0].trim().toLowerCase()
  return declared || EXT[name.split('.').pop()?.toLowerCase()] || ''
}
export const kindOf = (mime) => (mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : 'file')

export function validateFile(file, name = file.name) {
  const mime = mimeOf(file, name)
  if (!ALLOWED_TYPES.includes(mime)) return `« ${name} » : type de fichier non pris en charge.`
  if (file.size > MAX_FILE_SIZE) return `« ${name} » dépasse la limite de 25 Mo.`
  if (file.size === 0) return `« ${name} » est vide.`
  return null
}

export function formatSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
}

export function safeName(name) {
  const clean = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/_+/g, '_')
  return clean.slice(-80) || 'fichier'
}

async function imageSize(blob) {
  const url = URL.createObjectURL(blob)
  try {
    return await new Promise((res, rej) => {
      const img = new Image()
      img.onload = () => res({ width: img.naturalWidth, height: img.naturalHeight })
      img.onerror = rej
      img.src = url
    })
  } finally { URL.revokeObjectURL(url) }
}

// Redimensionne / compresse les images (max 1920 px, qualité 85 %), retire les métadonnées EXIF
async function prepareImage(file, type) {
  if (type === 'image/gif') return { blob: file, type, ...(await imageSize(file)) }
  let bmp
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { bmp = await createImageBitmap(file) }
  const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(bmp.width, bmp.height))
  const width = Math.round(bmp.width * scale), height = Math.round(bmp.height * scale)
  if (scale === 1 && file.size < 400 * 1024) { bmp.close?.(); return { blob: file, type, width, height } }
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  canvas.getContext('2d').drawImage(bmp, 0, 0, width, height)
  bmp.close?.()
  const outType = type === 'image/png' || type === 'image/webp' ? type : 'image/jpeg'
  const blob = await new Promise((r) => canvas.toBlob(r, outType, 0.85))
  return blob && blob.size < file.size ? { blob, type: outType, width, height } : { blob: file, type, width, height }
}

// item = { file: File|Blob, name, duration_ms?, waveform? }
export async function prepareFile(item) {
  const type = mimeOf(item.file, item.name)
  if (type.startsWith('image/')) return { ...(await prepareImage(item.file, type)), name: item.name }
  return { blob: item.file, type, name: item.name, width: null, height: null }
}
