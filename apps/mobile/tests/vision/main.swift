import Foundation

// Run the production detector on the same two samples used for Android release checks.
let results = try CommandLine.arguments.dropFirst().map { path in
  try detectGraneaFaces(URL(fileURLWithPath: path).absoluteString)
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: results))
