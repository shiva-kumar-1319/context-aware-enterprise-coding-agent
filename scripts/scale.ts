import { writeFile } from 'node:fs/promises';
import { embedTexts } from '../lib/rag/embedder';
import { extractPages } from '../lib/rag/pdf';
import { chunkPages } from '../lib/rag/ingest';
import { makePdf } from './pdf-writer';
import { cosineDistance } from './eval-store';

const systems = 'Orion Vega Atlas Phoenix Nova Cedar Quartz River Falcon Indigo'.split(' ');
const roles = 'billing search notifications checkout inventory analytics shipping identity payroll reporting'.split(' ');

async function main() {
  const start = performance.now();
  const pages: string[] = [];
  const questions: string[] = [];
  for (const system of systems) for (const role of roles) {
    const name = system + ' ' + role;
    const pdf = makePdf([
      name + ' release policy. Production deployments require ' + (2 + pages.length % 3) + ' independent approvals.',
      name + ' incident response. The on-call engineer must acknowledge a critical alert within ' + (5 + pages.length % 13) + ' minutes.',
    ]);
    const chunks = chunkPages(await extractPages(Buffer.from(pdf)));
    if (chunks.length !== 2) throw new Error('Expected two single-chunk pages');
    pages.push(...chunks.map(c => c.content));
    questions.push('How many reviewers must approve a production release for ' + name + '?',
      'How quickly should a critical incident be acknowledged for ' + name + '?');
  }
  const extracted = performance.now();
  const docs: number[][] = [];
  const queries: number[][] = [];
  for (const texts of [pages, questions]) {
    const target = texts === pages ? docs : queries;
    for (let offset = 0; offset < texts.length; offset += 50) {
      if (docs.length) await new Promise(resolve => setTimeout(resolve, 32000));
      for (let attempt = 0; ; attempt++) {
        try {
          target.push(...await embedTexts(texts.slice(offset, offset + 50),
            texts === pages ? 'RETRIEVAL_DOCUMENT' : 'RETRIEVAL_QUERY'));
          break;
        } catch (error) {
          if (attempt || !String(error).includes('429')) throw error;
          await new Promise(resolve => setTimeout(resolve, 61000));
        }
      }
      console.log('Embedded', docs.length + queries.length);
    }
  }
  const embedded = performance.now();
  const ranks = queries.map((q, expected) => {
    const ranked = docs.map((d, i) => ({i, distance: cosineDistance(q, d)}))
      .filter(r => r.distance < 0.35).sort((a,b) => a.distance - b.distance).slice(0,5);
    return ranked.findIndex(r => r.i === expected) + 1;
  });
  const summary = {
    date: new Date().toISOString(), model: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-2',
    dimensions: docs[0].length, syntheticPdfs: pages.length / 2, pages: pages.length, queries: queries.length,
    top1: ranks.filter(r => r === 1).length, top5: ranks.filter(Boolean).length,
    extractMs: Math.round(extracted-start), embedMs: Math.round(embedded-extracted),
    localRankMs: Math.round(performance.now()-embedded),
  };
  console.log(summary);
  await writeFile('eval/scale.json', JSON.stringify({...summary, ranksZeroMeansMiss: ranks}, null, 2) + '\n');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
