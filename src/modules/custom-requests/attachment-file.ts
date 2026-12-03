import { env } from '../../config/env.ts'
import { ValidationError } from '../../shared/errors/app-error.ts'

const ALLOWED_IMAGES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const

export interface PreparedImageUpload {
  data: Buffer
  mimeType: keyof typeof ALLOWED_IMAGES
  extension: string
  originalName: string
  sizeBytes: number
}

function detectImageMime(data: Buffer): keyof typeof ALLOWED_IMAGES | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg'
  }

  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return 'image/png'
  }

  if (
    data.length >= 12 &&
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp'
  }

  return null
}

function sanitizeOriginalName(name: string, extension: string): string {
  const basename = name.split(/[\\/]/).pop() ?? ''
  const cleaned = basename.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255)

  return cleaned || `attachment.${extension}`
}

export async function prepareImageUpload(file: File): Promise<PreparedImageUpload> {
  if (file.size <= 0) {
    throw new ValidationError('Uploaded file is empty')
  }

  if (file.size > env.STORAGE_MAX_FILE_BYTES) {
    throw new ValidationError('Uploaded file exceeds the maximum allowed size')
  }

  const data = Buffer.from(await file.arrayBuffer())

  if (data.length > env.STORAGE_MAX_FILE_BYTES) {
    throw new ValidationError('Uploaded file exceeds the maximum allowed size')
  }

  const detected = detectImageMime(data)

  if (!detected) {
    throw new ValidationError('Only JPEG, PNG and WebP images are allowed')
  }

  if (file.type && file.type !== detected) {
    throw new ValidationError('File content does not match its declared type')
  }

  return {
    data,
    mimeType: detected,
    extension: ALLOWED_IMAGES[detected],
    originalName: sanitizeOriginalName(file.name, ALLOWED_IMAGES[detected]),
    sizeBytes: data.length,
  }
}
