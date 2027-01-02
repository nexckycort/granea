import CoreML
import Foundation

// Compile the shipped graph with Apple's tools and exercise the same pixels and strides as the app.
let compiled = try MLModel.compileModel(at: URL(fileURLWithPath: CommandLine.arguments[1]))
defer { try? FileManager.default.removeItem(at: compiled) }
let photo = URL(fileURLWithPath: CommandLine.arguments[2]).absoluteString
let mask = try segmentGraneaObject(photo, width: 160, height: 200, model: compiled)
precondition(mask.count == 160 * 200)
let area = mask.filter { $0 > 127 }.count
precondition((mask.count / 5 ... mask.count / 2).contains(area))
precondition(mask[120 * 160 + 104] > 127 && mask[120 * 160 + 32] < 128)
