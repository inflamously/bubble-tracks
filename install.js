// Connect the separately compiled installer and track store for `node install.js ...`.
import { install } from './skill-install/main.js';
import { migrateProjectTracks } from './skills/bubble/scripts/lib/tracks/migrate.js';

try {
  await install(migrateProjectTracks);
} catch (err) {
  console.error(`install: ${err.message}`);
  process.exitCode = 1;
}
