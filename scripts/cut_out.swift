// Finds whoever or whatever stands out in a picture, with what every Mac has inside since macOS 14: the same that Photos uses to lift somebody
// out of a picture. Nothing is fetched for it, and the picture doesn't leave the Mac. The app builds this small program once, see src/cut-out.js.
//
//   cut-out <picture> <mask.pgm>     writes a grey picture of the same size: white is what stands out
//   It ends with 3 when nothing stands out, and with 4 on a system that is too old for it.
import CoreVideo
import Foundation
import Vision

func stop(_ words: String, _ code: Int32) -> Never {
  FileHandle.standardError.write(Data((words + "\n").utf8))
  exit(code)
}

guard CommandLine.arguments.count == 3 else { stop("cut-out <picture> <mask.pgm>", 2) }
guard #available(macOS 14.0, *) else { stop("This needs macOS 14 or newer.", 4) }

let picture = URL(fileURLWithPath: CommandLine.arguments[1])
let target = URL(fileURLWithPath: CommandLine.arguments[2])
do {
  let handler = VNImageRequestHandler(url: picture, options: [:])
  let request = VNGenerateForegroundInstanceMaskRequest()
  try handler.perform([request])
  guard let found = request.results?.first, !found.allInstances.isEmpty else { stop("Nothing stands out in this picture.", 3) }
  let mask = try found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler)

  CVPixelBufferLockBaseAddress(mask, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
  guard let start = CVPixelBufferGetBaseAddress(mask) else { stop("The mask could not be read.", 1) }
  let (wide, high, step) = (CVPixelBufferGetWidth(mask), CVPixelBufferGetHeight(mask), CVPixelBufferGetBytesPerRow(mask))
  let fine = CVPixelBufferGetPixelFormatType(mask) == kCVPixelFormatType_OneComponent32Float
  var all = Data("P5\n\(wide) \(high)\n255\n".utf8)
  var line = [UInt8](repeating: 0, count: wide)
  for y in 0..<high {
    let row = start + y * step
    if fine {
      let values = row.assumingMemoryBound(to: Float32.self)
      for x in 0..<wide { let v = values[x]; line[x] = v > 0 ? UInt8(min(v, 1) * 255) : 0 }
    } else {
      let values = row.assumingMemoryBound(to: UInt8.self)
      for x in 0..<wide { line[x] = values[x] }
    }
    all.append(contentsOf: line)
  }
  try all.write(to: target)
} catch {
  stop("\(error)", 1)
}
