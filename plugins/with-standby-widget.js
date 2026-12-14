const fs = require('node:fs');
const path = require('node:path');
const { withXcodeProject } = require('expo/config-plugins');

const targetName = 'KlockStandBy';
const sourceFile = `${targetName}.swift`;
const assetCatalog = 'StandByAssets.xcassets';

module.exports = (config) => withXcodeProject(config, (mod) => {
  const { projectRoot, platformProjectRoot } = mod.modRequest;
  fs.cpSync(path.join(projectRoot, 'native/standby-widget'), path.join(platformProjectRoot, targetName), {
    recursive: true,
  });

  const project = mod.modResults;
  if (project.pbxTargetByName(targetName)) return mod;

  const host = project.getFirstTarget().firstTarget;
  const widget = project.addTarget(targetName, 'app_extension', targetName, `${mod.ios.bundleIdentifier}.standby`);
  project.addBuildPhase([`${targetName}/${sourceFile}`], 'PBXSourcesBuildPhase', 'Sources', widget.uuid);
  project.addBuildPhase([`${targetName}/${assetCatalog}`], 'PBXResourcesBuildPhase', 'Resources', widget.uuid);

  const mainGroup = project.getPBXGroupByKey(project.getFirstProject().firstProject.mainGroup);
  const sourcePaths = [`${targetName}/${sourceFile}`, `${targetName}/${assetCatalog}`];
  const fileRefs = project.pbxFileReferenceSection();
  for (const [id, ref] of Object.entries(fileRefs)) {
    if (ref.isa === 'PBXFileReference' && sourcePaths.includes(ref.path.replaceAll('"', ''))) {
      mainGroup.children.push({ value: id, comment: path.basename(ref.path.replaceAll('"', '')) });
    }
  }

  const configs = project.pbxXCBuildConfigurationSection();
  const configLists = project.pbxXCConfigurationList();
  const hostConfigs = configLists[host.buildConfigurationList].buildConfigurations;
  for (const { value } of configLists[widget.pbxNativeTarget.buildConfigurationList].buildConfigurations) {
    const { name, buildSettings } = configs[value];
    const hostConfig = hostConfigs.find((entry) => configs[entry.value].name === name);
    const hostSettings = configs[hostConfig.value].buildSettings;
    Object.assign(buildSettings, {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CODE_SIGN_STYLE: 'Automatic',
      GENERATE_INFOPLIST_FILE: 'YES',
      INFOPLIST_FILE: `${targetName}/Info.plist`,
      INFOPLIST_KEY_CFBundleDisplayName: '"Klock 고양이"',
      IPHONEOS_DEPLOYMENT_TARGET: hostSettings.IPHONEOS_DEPLOYMENT_TARGET ?? mod.ios.deploymentTarget,
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: hostSettings.TARGETED_DEVICE_FAMILY ?? '"1"',
      CURRENT_PROJECT_VERSION: hostSettings.CURRENT_PROJECT_VERSION ?? '1',
      MARKETING_VERSION: hostSettings.MARKETING_VERSION ?? mod.version ?? '1.0.0',
    });
    if (hostSettings.DEVELOPMENT_TEAM) buildSettings.DEVELOPMENT_TEAM = hostSettings.DEVELOPMENT_TEAM;
  }

  return mod;
});
