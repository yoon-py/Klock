const fs = require('node:fs');
const path = require('node:path');
const { withEntitlementsPlist, withXcodeProject } = require('expo/config-plugins');

const targetName = 'KlockAppBlockMonitor';
const group = 'group.com.slipper.app.appblock';
const entitlements = {
  'com.apple.developer.family-controls': true,
  'com.apple.security.application-groups': [group],
};

module.exports = (config) => withXcodeProject(
  withEntitlementsPlist(config, (mod) => {
    const existingGroups = mod.modResults['com.apple.security.application-groups'] ?? [];
    Object.assign(mod.modResults, entitlements, {
      'com.apple.security.application-groups': [...new Set([...existingGroups, group])],
    });
    return mod;
  }),
  (mod) => {
    const { projectRoot, platformProjectRoot } = mod.modRequest;
    const project = mod.modResults;
    const targetDir = path.join(platformProjectRoot, targetName);
    fs.mkdirSync(targetDir, { recursive: true });
    for (const name of ['Info.plist', 'AppBlockMonitor.swift']) {
      fs.copyFileSync(path.join(projectRoot, 'native/app-block', name), path.join(targetDir, name));
    }
    fs.copyFileSync(
      path.join(projectRoot, 'modules/klock-app-block/ios/AppBlockRules.swift'),
      path.join(targetDir, 'AppBlockRules.swift'),
    );
    fs.writeFileSync(path.join(targetDir, targetName + '.entitlements'), require('@expo/plist').default.build(entitlements));

    const host = project.getFirstTarget();
    const attributes = project.getFirstProject().firstProject.attributes;
    attributes.TargetAttributes ??= {};
    function enableCapabilities(id) {
      const entry = attributes.TargetAttributes[id] ??= {};
      Object.assign(entry.SystemCapabilities ??= {}, {
        'com.apple.FamilyControls': { enabled: 1 },
        'com.apple.ApplicationGroups.iOS': { enabled: 1 },
      });
    }
    enableCapabilities(host.uuid);
    if (project.pbxTargetByName(targetName)) return mod;

    const extension = project.addTarget(targetName, 'app_extension', targetName, mod.ios.bundleIdentifier + '.appblock-monitor');
    const sources = project.addBuildPhase([], 'PBXSourcesBuildPhase', 'Sources', extension.uuid);
    project.addPbxGroup(
      ['AppBlockMonitor.swift', 'AppBlockRules.swift', 'Info.plist', targetName + '.entitlements'],
      targetName, targetName,
    );
    const groupUUID = project.findPBXGroupKey({ name: targetName });
    project.getPBXGroupByKey(project.getFirstProject().firstProject.mainGroup).children.push({ value: groupUUID, comment: targetName });
    for (const ref of project.getPBXGroupByKey(groupUUID).children.filter(({ comment }) => comment.endsWith('.swift'))) {
      const uuid = project.generateUuid();
      Object.assign(project.pbxBuildFileSection(), {
        [uuid]: { isa: 'PBXBuildFile', fileRef: ref.value, fileRef_comment: ref.comment },
        [uuid + '_comment']: ref.comment + ' in Sources',
      });
      sources.buildPhase.files.push({ value: uuid, comment: ref.comment + ' in Sources' });
    }

    const configs = project.pbxXCBuildConfigurationSection();
    const lists = project.pbxXCConfigurationList();
    const hostList = lists[host.firstTarget.buildConfigurationList];
    for (const { value } of lists[extension.pbxNativeTarget.buildConfigurationList].buildConfigurations) {
      const hostConfig = hostList.buildConfigurations.find((item) => configs[item.value].name === configs[value].name);
      const hostSettings = configs[hostConfig.value].buildSettings;
      Object.assign(configs[value].buildSettings, {
        APPLICATION_EXTENSION_API_ONLY: 'YES',
        CODE_SIGN_ENTITLEMENTS: targetName + '/' + targetName + '.entitlements',
        CODE_SIGN_STYLE: 'Automatic',
        GENERATE_INFOPLIST_FILE: 'YES',
        INFOPLIST_FILE: targetName + '/Info.plist',
        IPHONEOS_DEPLOYMENT_TARGET: '26.0',
        SWIFT_VERSION: '5.0',
        TARGETED_DEVICE_FAMILY: hostSettings.TARGETED_DEVICE_FAMILY ?? '"1"',
        CURRENT_PROJECT_VERSION: hostSettings.CURRENT_PROJECT_VERSION ?? '1',
        MARKETING_VERSION: hostSettings.MARKETING_VERSION ?? '1.0',
      });
      if (hostSettings.DEVELOPMENT_TEAM) configs[value].buildSettings.DEVELOPMENT_TEAM = hostSettings.DEVELOPMENT_TEAM;
    }
    enableCapabilities(extension.uuid);
    return mod;
  },
);
