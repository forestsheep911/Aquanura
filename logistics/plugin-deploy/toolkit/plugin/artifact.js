const assert = require('node:assert/strict');
const { createPublicKey, verify } = require('node:crypto');
const path = require('node:path');
const { unzipSync } = require('fflate');
const { sourceList } = require('./zip');

const sections = ['desktop', 'mobile', 'config'];
const devScripts = new Set(['dev/live-reload.js', 'log/live-reload.js', 'log/logger.js']);

function isDevScript(file) {
  return devScripts.has(file);
}

function verifyPluginArtifact(zip, source, { dev, devBaseUrl } = {}) {
  const outer = unzipSync(zip);
  for (const file of ['contents.zip', 'PUBKEY', 'SIGNATURE']) {
    assert(outer[file]?.length, `Plugin ZIP is missing ${file}`);
  }
  const key = createPublicKey({ key: Buffer.from(outer.PUBKEY), format: 'der', type: 'spki' });
  assert(
    verify('RSA-SHA1', outer['contents.zip'], key, outer.SIGNATURE),
    'Invalid plugin signature',
  );

  const files = unzipSync(outer['contents.zip']);
  assert(files['manifest.json']?.length, 'Plugin contents are missing manifest.json');
  const manifest = JSON.parse(Buffer.from(files['manifest.json']).toString('utf8'));
  assert.equal(manifest.version, source.version, 'Packaged manifest has the wrong version');
  assert.equal(manifest.icon, source.icon, 'Packaged manifest has the wrong icon path');
  assert.equal(manifest.config?.html, source.config?.html, 'Packaged settings HTML path changed');
  assert.deepEqual(
    Object.keys(files).sort(),
    [...sourceList(manifest), 'manifest.json'].sort(),
    'Plugin ZIP does not match the packaged manifest',
  );
  for (const file of sourceList(manifest)) {
    assert(files[file]?.length, `Plugin ZIP contains an empty asset: ${file}`);
  }
  for (const section of sections) {
    assert.deepEqual(manifest[section]?.css, source[section]?.css, `Unexpected ${section} CSS`);
    const declared = source[section]?.js ?? [];
    const expected = dev ? declared : declared.filter((file) => !isDevScript(file));
    const actual = manifest[section]?.js ?? [];
    const expectedEntries = devBaseUrl
      ? expected.map((file) =>
          /^https?:\/\//.test(file)
            ? file
            : `${devBaseUrl}/${path.basename(file, path.extname(file))}.js`,
        )
      : expected;
    assert.deepEqual(actual, expectedEntries, `Unexpected ${section} scripts in plugin ZIP`);
  }
  if (!dev) {
    assert(!Object.keys(files).some(isDevScript), 'Production ZIP contains a development script');
  }
}

module.exports = { isDevScript, verifyPluginArtifact };
