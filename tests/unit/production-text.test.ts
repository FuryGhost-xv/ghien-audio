import {describe,expect,it} from 'vitest';
import {createWaveFile,splitProductionText} from '../../features/production/domain/text-chunks';

describe('U-PRODUCTION: chia văn bản và ghép WAV',()=>{
 it('chia theo giới hạn mà không làm mất từ hoặc nội dung',()=>{const source=('Đây là một câu tiếng Việt đủ dài. ').repeat(80),parts=splitProductionText(source,500);expect(parts.length).toBeGreaterThan(1);expect(parts.every(part=>part.length<=500)).toBe(true);expect(parts.join(' ').replaceAll('  ',' ')).toBe(source.trim());});
 it('tạo header WAV PCM 24 kHz và nối đúng dữ liệu',()=>{const wav=createWaveFile([new Uint8Array([1,2]),new Uint8Array([3,4])]);expect(new TextDecoder().decode(wav.slice(0,4))).toBe('RIFF');expect(new DataView(wav.buffer).getUint32(24,true)).toBe(24000);expect(new DataView(wav.buffer).getUint32(40,true)).toBe(4);expect([...wav.slice(44)]).toEqual([1,2,3,4]);});
});
