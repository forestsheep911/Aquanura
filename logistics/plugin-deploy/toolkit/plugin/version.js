const { readFileSync } = require('node:fs');
const path = require('node:path');
const { findRepoRoot, resolvePluginRoot, resolvePluginManifestPath } = require('../runtime/paths');

function checkPluginVersion(manifestPath, manifestVersion, pluginRoot) {
  const packagePath = path.join(pluginRoot, 'package.json');
  const { version } = JSON.parse(readFileSync(packagePath, 'utf8'));
  if (typeof manifestVersion !== 'string' || !manifestVersion || version !== manifestVersion) {
    throw new Error(
      `${packagePath} version (${version}) must match ${manifestPath} (${manifestVersion}).`,
    );
  }
}

if (require.main === module) {
  const repoRoot = findRepoRoot();
  const pluginRoot = resolvePluginRoot({ repoRoot });
  const manifestPath = resolvePluginManifestPath({ repoRoot, pluginRoot });
  const { version } = JSON.parse(readFileSync(manifestPath, 'utf8'));
  checkPluginVersion(manifestPath, version, pluginRoot);
  console.log(`Plugin package and manifest versions match (${version}).`);
}

module.exports = { checkPluginVersion };
