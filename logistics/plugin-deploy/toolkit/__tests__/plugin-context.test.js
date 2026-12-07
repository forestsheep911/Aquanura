const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { buildSync } = require('esbuild');
const { findRepoRoot } = require('../runtime/paths');

function bundle(entry) {
  return buildSync({
    entryPoints: [path.join(findRepoRoot(), 'plugin/src/logic', entry)],
    bundle: true,
    format: 'iife',
    write: false,
  }).outputFiles[0].text;
}

test('installed entries keep their own identity after page globals change', () => {
  const configEntry = bundle('config/config.js');
  const desktopEntry = bundle('desktop/desktop.js');
  const reads = [];
  const callbacks = [];
  const desktop = [];
  const config = new Map([
    ['a', { message: 'first' }],
    ['b', { message: 'second' }],
  ]);
  const header = { appendChild() {} };
  const sandbox = vm.createContext({
    window: { pluginId: 'unrelated' },
    document: {
      readyState: 'loading',
      addEventListener: (_, callback) => callbacks.push(callback),
      querySelectorAll: () => [],
      createElement: () => ({}),
    },
    alert() {},
    kintone: {
      getLoginUser: () => ({ language: 'en' }),
      app: { getId: () => 1, getHeaderSpaceElement: () => header },
      events: { on: (_, callback) => desktop.push(callback) },
      plugin: {
        app: {
          getConfig(id) {
            reads.push(id);
            return config.get(id);
          },
        },
      },
    },
  });

  for (const id of ['a', 'b', undefined, '   ']) {
    sandbox.kintone.$PLUGIN_ID = id;
    vm.runInContext(configEntry, sandbox);
    vm.runInContext(desktopEntry, sandbox);
  }
  sandbox.kintone.$PLUGIN_ID = 'peer';
  sandbox.window.pluginId = 'another-peer';

  assert.equal(callbacks.length, 2);
  const forms = callbacks.map((init) => {
    const message = { value: '' };
    const submit = {
      addEventListener: (_, save) => {
        submit.save = save;
      },
    };
    const elements = { message, submit, cancel: { addEventListener() {} } };
    const lookup = (id) => elements[id];
    sandbox.document.getElementById = lookup;
    init();
    return { message, submit, lookup };
  });
  assert.deepEqual(
    forms.map(({ message }) => message.value),
    ['first', 'second'],
  );

  // Kintone scopes setConfig to the active settings page, so it takes no plugin ID.
  sandbox.kintone.plugin.app.setConfig = (value) => config.set('a', value);
  sandbox.document.getElementById = forms[0].lookup;
  forms[0].message.value = 'updated';
  forms[0].submit.save();
  forms[0].message.value = '';
  callbacks[0]();
  assert.equal(forms[0].message.value, 'updated');
  assert.equal(config.get('b').message, 'second');

  sandbox.kintone.app.record = { getHeaderMenuSpaceElement: () => header };
  const event = {};
  assert.equal(desktop.length, 4);
  for (const callback of desktop) assert.equal(callback(event), event);
  assert.deepEqual(reads, ['a', 'b', 'a', 'a', 'a', 'b', 'b']);
});
