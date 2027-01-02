// Dijalankan electron-builder setelah aplikasi dirakit: menyalin server Next (standalone) apa adanya
// ke dalam Resources, lalu memberi tanda tangan ad-hoc di macOS supaya bisa dibuka di Apple Silicon.
const { cpSync, rmSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

exports.default = async function afterPack(context) {
  const isMac = context.electronPlatformName === 'darwin';
  const appName = context.packager.appInfo.productFilename;
  const resources = isMac
    ? path.join(context.appOutDir, `${appName}.app`, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources');
  const target = path.join(resources, 'standalone');
  rmSync(target, { recursive: true, force: true });
  cpSync(path.join(context.packager.projectDir, '.next', 'standalone'), target, { recursive: true, dereference: true });
  if (!isMac) return;
  const bundle = path.join(context.appOutDir, `${appName}.app`);
  execFileSync('xattr', ['-cr', bundle]);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'inherit' });
};
