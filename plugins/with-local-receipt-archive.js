const fs = require("node:fs/promises");
const path = require("node:path");
const { withAndroidManifest, withAppDelegate, withDangerousMod } = require("@expo/config-plugins");

const EXCLUDED_DOCUMENT_DIRECTORIES = ["daynledger-receipt-photos", "daynledger-weekly-backups"];
const IOS_MARKER = "// DaynLedger receipt archive and weekly ZIP backups are excluded from system backups.";

function withAndroidBackupExclusions(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (!application) throw new Error("Unable to configure Android local backup exclusions: application manifest is missing.");
    application.$ ??= {};
    application.$["android:fullBackupContent"] = "@xml/daynledger_backup_rules";
    application.$["android:dataExtractionRules"] = "@xml/daynledger_data_extraction_rules";
    return modConfig;
  });

  return withDangerousMod(config, ["android", async (modConfig) => {
    const xmlDirectory = path.join(modConfig.modRequest.platformProjectRoot, "app", "src", "main", "res", "xml");
    await fs.mkdir(xmlDirectory, { recursive: true });
    const excludes = EXCLUDED_DOCUMENT_DIRECTORIES.map((name) => `  <exclude domain="file" path="${name}/" />`).join("\n");
    await fs.writeFile(path.join(xmlDirectory, "daynledger_backup_rules.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<full-backup-content>\n${excludes}\n</full-backup-content>\n`);
    await fs.writeFile(path.join(xmlDirectory, "daynledger_data_extraction_rules.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n  <cloud-backup>\n${excludes}\n  </cloud-backup>\n  <device-transfer>\n${excludes}\n  </device-transfer>\n</data-extraction-rules>\n`);
    return modConfig;
  }]);
}

function withIosBackupExclusion(config) {
  return withAppDelegate(config, (modConfig) => {
    if (modConfig.modResults.language !== "swift") {
      throw new Error("Local backup exclusions currently require the Expo Swift AppDelegate.");
    }
    const contents = modConfig.modResults.contents;
    if (contents.includes(IOS_MARKER)) return modConfig;

    const launchMethod = contents.indexOf("didFinishLaunchingWithOptions");
    const methodBody = launchMethod >= 0 ? contents.indexOf("{", launchMethod) : -1;
    if (methodBody < 0) throw new Error("Unable to configure iOS local backup exclusions: didFinishLaunchingWithOptions was not found.");

    const paths = EXCLUDED_DOCUMENT_DIRECTORIES.map((name) => `"${name}"`).join(", ");
    const setup = `\n    ${IOS_MARKER}\n    if let documentsURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first {\n      for directoryName in [${paths}] {\n        let localDirectoryURL = documentsURL.appendingPathComponent(directoryName, isDirectory: true)\n        try? FileManager.default.createDirectory(at: localDirectoryURL, withIntermediateDirectories: true)\n        var localDirectoryValues = URLResourceValues()\n        localDirectoryValues.isExcludedFromBackup = true\n        try? localDirectoryURL.setResourceValues(localDirectoryValues)\n      }\n    }\n`;
    modConfig.modResults.contents = `${contents.slice(0, methodBody + 1)}${setup}${contents.slice(methodBody + 1)}`;
    return modConfig;
  });
}

module.exports = function withLocalReceiptArchive(config) {
  return withIosBackupExclusion(withAndroidBackupExclusions(config));
};
