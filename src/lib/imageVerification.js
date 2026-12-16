const ACCEPTED_PROOF_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]

const MAX_PROOF_BYTES = 10 * 1024 * 1024
const MIN_PROOF_BYTES = 1024
const MIN_IMAGE_LONG_SIDE = 500
const MIN_IMAGE_SHORT_SIDE = 300
const ANALYSIS_MAX_DIM = 480
const MIN_MEAN_BRIGHTNESS = 22
const MAX_MEAN_BRIGHTNESS = 245
const MIN_CONTRAST_STDDEV = 12
const MIN_GLOBAL_SHARPNESS = 35
const MIN_TILE_SHARPNESS = 75

function loadImageDimensionsAndPixels(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      try {
        const width = image.naturalWidth
        const height = image.naturalHeight
        const scale = Math.min(1, ANALYSIS_MAX_DIM / Math.max(width, height))
        const sampleWidth = Math.max(16, Math.round(width * scale))
        const sampleHeight = Math.max(16, Math.round(height * scale))

        const canvas = document.createElement('canvas')
        canvas.width = sampleWidth
        canvas.height = sampleHeight

        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) {
          reject(new Error('Could not inspect the selected image in this browser.'))
          return
        }

        ctx.drawImage(image, 0, 0, sampleWidth, sampleHeight)
        const { data } = ctx.getImageData(0, 0, sampleWidth, sampleHeight)
        resolve({ width, height, sampleWidth, sampleHeight, data })
      } catch (err) {
        reject(err)
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('This file could not be read as a valid image. Please upload a clean photo.'))
    }

    image.src = objectUrl
  })
}

function computeBrightnessAndContrast(rgba, pixelCount) {
  const gray = new Float32Array(pixelCount)
  let sum = 0

  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4
    const luminance = 0.299 * rgba[offset] + 0.587 * rgba[offset + 1] + 0.114 * rgba[offset + 2]
    gray[i] = luminance
    sum += luminance
  }

  const mean = sum / pixelCount
  let varianceSum = 0
  for (let i = 0; i < pixelCount; i += 1) {
    const diff = gray[i] - mean
    varianceSum += diff * diff
  }

  return {
    gray,
    mean,
    stdDev: Math.sqrt(varianceSum / pixelCount),
  }
}

/**
 * Measures sharpness using discrete Laplacian variance across a 4x4 grid.
 * Evaluating upper-quartile tiles prevents plain table/wall backgrounds around
 * a crisp document from causing false blur rejections.
 */
function computeSharpnessMetrics(gray, width, height) {
  const gridSize = 4
  const tileWidth = Math.floor(width / gridSize)
  const tileHeight = Math.floor(height / gridSize)
  const tileVariances = []

  let globalSum = 0
  let globalSqSum = 0
  let globalCount = 0

  for (let ty = 0; ty < gridSize; ty += 1) {
    for (let tx = 0; tx < gridSize; tx += 1) {
      const startX = Math.max(1, tx * tileWidth)
      const endX = Math.min(width - 1, tx === gridSize - 1 ? width - 1 : (tx + 1) * tileWidth)
      const startY = Math.max(1, ty * tileHeight)
      const endY = Math.min(height - 1, ty === gridSize - 1 ? height - 1 : (ty + 1) * tileHeight)

      let sum = 0
      let sqSum = 0
      let count = 0

      for (let y = startY; y < endY; y += 1) {
        const row = y * width
        for (let x = startX; x < endX; x += 1) {
          const idx = row + x
          const laplacian =
            gray[idx - width] +
            gray[idx + width] +
            gray[idx - 1] +
            gray[idx + 1] -
            4 * gray[idx]

          sum += laplacian
          sqSum += laplacian * laplacian
          count += 1
        }
      }

      if (count > 0) {
        const mean = sum / count
        tileVariances.push(sqSum / count - mean * mean)
        globalSum += sum
        globalSqSum += sqSum
        globalCount += count
      }
    }
  }

  if (globalCount === 0 || tileVariances.length === 0) {
    return { globalVariance: 0, upperQuartileVariance: 0 }
  }

  const globalMean = globalSum / globalCount
  const globalVariance = globalSqSum / globalCount - globalMean * globalMean
  tileVariances.sort((a, b) => a - b)
  const quartileIndex = Math.floor(tileVariances.length * 0.75)

  return {
    globalVariance,
    upperQuartileVariance: tileVariances[quartileIndex],
  }
}

/**
 * Validates that a proof file meets format, size, resolution, lighting, and sharpness
 * requirements before allowing upload.
 */
export async function verifyProofFile(file) {
  if (!file) {
    return { valid: false, reason: 'Please select a proof document.' }
  }

  if (!ACCEPTED_PROOF_TYPES.includes(file.type)) {
    return {
      valid: false,
      reason: 'Upload revoked: only clear JPG, PNG, WebP images or PDF documents are accepted.',
    }
  }

  if (file.size > MAX_PROOF_BYTES) {
    return {
      valid: false,
      reason: 'Upload revoked: file must be smaller than 10 MB.',
    }
  }

  if (file.size < MIN_PROOF_BYTES) {
    return {
      valid: false,
      reason: 'Upload revoked: file appears empty or corrupted.',
    }
  }

  if (file.type === 'application/pdf') {
    return { valid: true }
  }

  const { width, height, sampleWidth, sampleHeight, data } = await loadImageDimensionsAndPixels(file)
  const longSide = Math.max(width, height)
  const shortSide = Math.min(width, height)

  if (longSide < MIN_IMAGE_LONG_SIDE || shortSide < MIN_IMAGE_SHORT_SIDE) {
    return {
      valid: false,
      reason: `Photo revoked: resolution (${width}×${height}) is too low. Upload a clear photo at least ${MIN_IMAGE_LONG_SIDE}×${MIN_IMAGE_SHORT_SIDE}px.`,
    }
  }

  const { gray, mean, stdDev } = computeBrightnessAndContrast(data, sampleWidth * sampleHeight)

  if (mean < MIN_MEAN_BRIGHTNESS) {
    return {
      valid: false,
      reason: 'Photo revoked: image is too dark to read. Take a well-lit photo of your document.',
    }
  }

  if (mean > MAX_MEAN_BRIGHTNESS) {
    return {
      valid: false,
      reason: 'Photo revoked: image is overexposed or blank white. Take a clear photo without glare.',
    }
  }

  if (stdDev < MIN_CONTRAST_STDDEV) {
    return {
      valid: false,
      reason: 'Photo revoked: image looks blank or uniform. Upload a clear photo of an accepted document.',
    }
  }

  const { globalVariance, upperQuartileVariance } = computeSharpnessMetrics(
    gray,
    sampleWidth,
    sampleHeight,
  )

  if (globalVariance < MIN_GLOBAL_SHARPNESS || upperQuartileVariance < MIN_TILE_SHARPNESS) {
    return {
      valid: false,
      reason: 'Photo revoked: image appears blurry or out of focus. Hold the camera steady and upload a sharp, readable document photo.',
    }
  }

  return { valid: true }
}
