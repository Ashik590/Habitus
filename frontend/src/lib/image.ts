const DEFAULT_MAX_AVATAR_DIMENSION = 360
const DEFAULT_WEBP_QUALITY = 0.85
const DEFAULT_JPEG_QUALITY = 0.86
const SKIP_IF_SMALLER_BYTES = 64 * 1024

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

async function decodeImageSource(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('Failed to decode image'))
      element.src = objectUrl
    })
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (error) {
    URL.revokeObjectURL(objectUrl)
    throw error
  }
}

export async function optimizeProfilePicture(file: File): Promise<File> {
  try {
    const decoded = await decodeImageSource(file)
    try {
      const { width, height, source } = decoded
      if (width <= 0 || height <= 0) return file

      const maxSide = Math.max(width, height)
      const needsResize = maxSide > DEFAULT_MAX_AVATAR_DIMENSION
      if (!needsResize && file.size <= SKIP_IF_SMALLER_BYTES) {
        return file
      }

      const scale = Math.min(1, DEFAULT_MAX_AVATAR_DIMENSION / maxSide)
      const targetWidth = Math.max(1, Math.round(width * scale))
      const targetHeight = Math.max(1, Math.round(height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetWidth
      canvas.height = targetHeight
      const context = canvas.getContext('2d')
      if (!context) return file

      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(source, 0, 0, targetWidth, targetHeight)

      let encoded = await canvasToBlob(canvas, 'image/webp', DEFAULT_WEBP_QUALITY)
      if (!encoded || encoded.type !== 'image/webp') {
        encoded = await canvasToBlob(canvas, 'image/jpeg', DEFAULT_JPEG_QUALITY)
      }
      if (!encoded) return file

      if (!needsResize && encoded.size >= file.size) {
        return file
      }

      const extension = encoded.type === 'image/webp' ? 'webp' : 'jpg'
      return new File([encoded], `avatar.${extension}`, {
        type: encoded.type,
        lastModified: Date.now(),
      })
    } finally {
      decoded.cleanup()
    }
  } catch {
    return file
  }
}
