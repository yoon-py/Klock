Pod::Spec.new do |s|
  s.name = 'KlockAppBlock'
  s.version = '1.0.0'
  s.summary = 'Klock Screen Time integration'
  s.description = 'Presents the system activity picker and schedules application shields.'
  s.author = ''
  s.homepage = 'https://github.com/yoon-py/Klock'
  s.platform = :ios, '26.0'
  s.swift_version = '5.9'
  s.source = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
