Pod::Spec.new do |s|
  s.name = 'KlockSleep'
  s.version = '1.0.0'
  s.summary = 'On-device sleep records and microphone levels for Klock.'
  s.author = ''
  s.homepage = 'https://example.invalid'
  s.platforms = { :ios => '26.0' }
  s.swift_version = '5.9'
  s.source = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'HealthKit', 'Accelerate'
  s.source_files = '**/*.swift'
end
