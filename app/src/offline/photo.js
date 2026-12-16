// Shrinks a phone photo (often 5 MB or more) before it is saved and queued.
// Returns it as JPEG text, which fits in the queue and shows in an <img>.
import { photoOk } from './ticketRules.js'

const LONGEST_SIDE = 1280 // still sharp enough to read an error message

export async function shrinkPhoto(file) {
  const image = await createImageBitmap(file) // throws if it is not a picture
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const draw = canvas.getContext('2d')
  draw.fillStyle = '#fff' // see-through pictures would turn black
  draw.fillRect(0, 0, canvas.width, canvas.height)
  draw.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const photo = canvas.toDataURL('image/jpeg', 0.7)
  if (!photoOk(photo)) throw new Error('This photo is too large.')
  return photo
}
