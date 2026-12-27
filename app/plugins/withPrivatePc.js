const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

const securityConfig = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="@raw/meeting_notes_pc" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

function withCertificate(config, certificate) {
  return withDangerousMod(config, ["android", (mod) => {
    const source = path.resolve(mod.modRequest.projectRoot, certificate);
    if (!fs.existsSync(source)) {
      throw new Error(`Missing ${certificate}. Run pc/setup.ps1, it copies the certificate of your PC there.`);
    }
    if (fs.readFileSync(source, "utf8").includes("PRIVATE KEY")) throw new Error(`${certificate} must not contain a private key.`);
    const resources = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res");
    fs.mkdirSync(path.join(resources, "raw"), { recursive: true });
    fs.mkdirSync(path.join(resources, "xml"), { recursive: true });
    fs.copyFileSync(source, path.join(resources, "raw/meeting_notes_pc.pem"));
    fs.writeFileSync(path.join(resources, "xml/network_security_config.xml"), securityConfig);
    return mod;
  }]);
}

module.exports = function withPrivatePc(config, { certificate }) {
  return withAndroidManifest(withCertificate(config, certificate), (mod) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults).$["android:networkSecurityConfig"] = "@xml/network_security_config";
    return mod;
  });
};
