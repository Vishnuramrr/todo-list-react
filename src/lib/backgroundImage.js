export async function readBackgroundImage(file) {
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.')
  if (file.size > 2 * 1024 * 1024) throw new Error('Choose an image smaller than 2 MB.')
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This image could not be read. Try another file.') })
  try {
    if (bitmap.width * bitmap.height > 16000000 || bitmap.width > 6000 || bitmap.height > 6000) throw new Error('Choose an image up to 6000 pixels per side and 16 megapixels.')
    const scale = Math.min(1, 1920 / bitmap.width, 1200 / bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is unavailable in this browser.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return { id: crypto.randomUUID(), name: file.name.slice(0, 120), dataUrl: canvas.toDataURL('image/webp', .82) }
  } finally { bitmap.close() }
}
