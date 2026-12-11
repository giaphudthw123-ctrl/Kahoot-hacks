import { cp } from 'node:fs/promises';
import path from 'node:path';

export default async function copyExtension({ appOutDir, electronPlatformName, packager }) {
  if (electronPlatformName !== 'win32') return;
  // extraFiles excludes its source from app.asar. The app imports the same
  // adapter and readers, so copy the installable extension after packing.
  await cp(path.join(packager.projectDir, 'extension'), path.join(appOutDir, 'extension'), {
    recursive: true,
  });
}
