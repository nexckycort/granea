Pod::Spec.new do |s|
  s.name = 'GraneaBackup'
  s.version = '0.1.0'
  s.summary = 'Local library backup archives for Granea'
  s.description = s.summary
  s.homepage = 'https://github.com/nexckycort/granea'
  s.license = { :type => 'MIT' }
  s.author = 'Granea contributors'
  s.source = { :git => 'https://github.com/nexckycort/granea.git' }
  s.platform = :ios, '16.0'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'UIKit', 'UniformTypeIdentifiers'
  s.source_files = '**/*.swift'
  s.swift_version = '5.9'
end
