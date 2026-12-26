import { defineConfig } from 'vite';
import { cpSync, globSync } from 'node:fs';
import { join, dirname } from 'node:path';

const flights = globSync('mission/*/*/mission.json').map(file => dirname(file));

export default defineConfig({
  base: './',
  appType: 'mpa',
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      input: ['index.html', 'solar-system/index.html', ...flights.flatMap(dir => [join(dir, 'index.html'),join(dir,'simulator/index.html'),join(dir,'story/index.html')])],
    },
  },
  plugins: [{
    name: 'mission-assets',
    writeBundle({dir}) {
      for (const flight of flights) {
        const assets = join(flight, 'public');
        cpSync(assets, join(dir!, assets), {recursive: true});
      }
    },
  }],
});
