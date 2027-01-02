Pod::Spec.new do |s|
  s.name = 'GraneaFaceLandmarks'
  s.version = '0.1.0'
  s.summary = 'On-device face landmarks for Granea'
  s.description = s.summary
  s.homepage = 'https://github.com/nexckycort/granea'
  s.license = { :type => 'MIT' }
  s.author = 'Granea contributors'
  s.source = { :git => 'https://github.com/nexckycort/granea.git' }
  s.platform = :ios, '16.0'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'ImageIO', 'CoreVideo', 'AVFoundation', 'CoreML'
  s.resource_bundles = { 'GraneaSegmentation' => ['GraneaSubject.mlmodel', 'SubjectLicense.txt'] }
  s.source_files = '**/*.swift'
  s.swift_version = '5.9'
end
