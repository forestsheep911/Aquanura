/**
 * Capture the identity during entry evaluation. The page can replace
 * kintone.$PLUGIN_ID before an event or a DOM-ready callback runs.
 */
export function capturePluginId(value) {
  return typeof value === 'string' && value.trim() ? value : undefined;
}
