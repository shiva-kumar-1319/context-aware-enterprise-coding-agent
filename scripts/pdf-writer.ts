const WIDTH = 95;
const MAX_LINES = 64;

function ascii(text: string): string {
  return text.normalize('NFKD').replace(/[^\x20-\x7e]/g, ' ').replace(/\t/g, ' ');
}

function wrapPage(text: string): string[] {
  const lines: string[] = [];
  for (const paragraph of ascii(text).split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      if (line && line.length + word.length + 1 > WIDTH) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.slice(0, MAX_LINES);
}

function escapePdf(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function streamFor(page: string): string {
  const lines = wrapPage(page);
  const ops = ['BT', '/F1 9 Tf', '40 752 Td', '11 TL'];
  lines.forEach((line, index) => {
    if (index > 0) ops.push('T*');
    if (line) ops.push(`(${escapePdf(line)}) Tj`);
  });
  ops.push('ET');
  const body = ops.join('\n');
  return `<< /Length ${body.length} >>\nstream\n${body}\nendstream`;
}

export function makePdf(pages: string[]): Buffer {
  const objects: string[] = [];
  const add = (body: string): number => {
    objects.push(body);
    return objects.length;
  };
  const catalog = add('');
  const tree = add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids: string[] = [];

  for (const page of pages) {
    const content = add(streamFor(page));
    const pageId = add(
      `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`,
    );
    kids.push(`${pageId} 0 R`);
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= objects.length; id++) pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
