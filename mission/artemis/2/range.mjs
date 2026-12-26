import { readFileSync, writeFileSync } from 'node:fs';

// Extract the distance from Earth's centre at roughly 30-minute intervals.
const path = new URL('./public/data/artemis-ii.json', import.meta.url);
const { orion } = JSON.parse(readFileSync(path, 'utf8'));
const samples = [];
for (let i=0; i<orion.length; i+=7) {
  const t=orion[i];
  if (samples.length && t-samples.at(-1)[0]<1800 && i+7<orion.length) continue;
  samples.push([t, Math.round(Math.hypot(orion[i+1],orion[i+2],orion[i+3]))]);
}
writeFileSync(new URL('./public/story/range.json',import.meta.url), JSON.stringify(samples));
