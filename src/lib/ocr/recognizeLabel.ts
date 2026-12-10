import englishData from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import workerPath from 'tesseract.js/dist/worker.min.js?url'

export type LabelRecognizer = (image: File, onProgress: (percent: number) => void) => Promise<string>

async function preparePhoto(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('The photo is empty.')
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Photo preprocessing is unavailable.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
      const gray = 0.299 * pixels.data[offset] + 0.587 * pixels.data[offset + 1] + 0.114 * pixels.data[offset + 2]
      pixels.data[offset] = pixels.data[offset + 1] = pixels.data[offset + 2] = (gray - 128) * 1.15 + 128
    }
    context.putImageData(pixels, 0, 0)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const recognizeLabel: LabelRecognizer = async (file, onProgress) => {
  onProgress(0)
  const canvas = await preparePhoto(file)
  try {
    onProgress(10)
    const { createWorker, OEM, PSM } = await import('tesseract.js')
    const worker = await new Promise<Awaited<ReturnType<typeof createWorker>>>((resolve, reject) => {
      void createWorker('eng', OEM.LSTM_ONLY, {
        workerPath, corePath, langPath: englishData.slice(0, englishData.lastIndexOf('/')), workerBlobURL: false,
        logger: ({ status, progress }) => {
          if (status === 'recognizing text') onProgress(Math.round(30 + progress * 69))
        },
        errorHandler: reject,
      }).then(resolve, reject)
    })
    try {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO })
      onProgress(30)
      const { data: page } = await worker.recognize(canvas)
      onProgress(100)
      return page.text
    } finally {
      await worker.terminate()
    }
  } finally {
    canvas.width = canvas.height = 0
  }
}
