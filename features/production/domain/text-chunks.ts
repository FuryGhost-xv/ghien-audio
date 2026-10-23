export function normalizeProductionText(text: string) {
  return text.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\t ]+/g, ' ').trim();
}

function splitLongUnit(unit: string, maxLength: number) {
  const result: string[] = [];
  let current = '';
  for (let word of unit.split(/\s+/u)) {
    while (word.length > maxLength) {
      if (current) result.push(current);
      result.push(word.slice(0, maxLength));
      current = '';
      word = word.slice(maxLength);
    }
    if (!word) continue;
    const next = current ? current + ' ' + word : word;
    if (current && next.length > maxLength) {
      result.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) result.push(current);
  return result;
}

function splitParagraph(paragraph: string, maxLength: number) {
  if (paragraph.length <= maxLength) return [paragraph];
  const sentences = paragraph.split(/(?<=[.!?。！？…])\s+/u).filter(Boolean);
  const units = sentences.flatMap(sentence => splitLongUnit(sentence, maxLength));
  const result: string[] = [];
  let current = '';
  for (const unit of units) {
    const next = current ? current + ' ' + unit : unit;
    if (current && next.length > maxLength) {
      result.push(current);
      current = unit;
    } else {
      current = next;
    }
  }
  if (current) result.push(current);
  return result;
}

export function splitProductionText(text: string, maxLength: number) {
  if (maxLength < 500) throw new Error('Kích thước đoạn phải từ 500 ký tự.');
  const normalized = normalizeProductionText(text);
  if (!normalized) return [];
  const paragraphs = normalized.split(/\n+/u).map(value => value.trim()).filter(Boolean);
  const units = paragraphs.flatMap(paragraph => splitParagraph(paragraph, maxLength));
  const result: string[] = [];
  let current = '';
  for (const unit of units) {
    const next = current ? current + '\n\n' + unit : unit;
    if (current && next.length > maxLength) {
      result.push(current);
      current = unit;
    } else {
      current = next;
    }
  }
  if (current) result.push(current);
  return result;
}

export function createWaveHeader(dataLength: number, sampleRate = 24_000) {
  const output = new Uint8Array(44);
  const view = new DataView(output.buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++) output[offset + index] = value.charCodeAt(index);
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataLength, true);
  return output;
}

export function createWaveFile(parts: Uint8Array[], sampleRate = 24_000) {
  const dataLength = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const output = new Uint8Array(44 + dataLength);
  output.set(createWaveHeader(dataLength, sampleRate));
  let offset = 44;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}
