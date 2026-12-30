import { crc32 } from 'node:zlib';
import { inflateSync } from 'fflate';

// The statistical providers each supply one CSV. Check both headers before allocating output.
export function sourceCsv(bytes: Uint8Array, filename: string, invalid: Error,
  { archiveLimit, csvLimit, descriptor }: { archiveLimit: number; csvLimit: number; descriptor: boolean }) {
  if (bytes.length < 22 || bytes.length > archiveLimit) throw invalid;
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (p: number) => zip.readUInt16LE(p);
  const u32 = (p: number) => zip.readUInt32LE(p);
  const end = zip.length - 22;
  const central = u32(end + 16);
  if (u32(end) !== 0x06054b50 || u32(end + 4) || u16(end + 8) !== 1 || u16(end + 10) !== 1 ||
      u16(end + 20) || central < 30 || central + 46 > end || central + u32(end + 12) !== end ||
      u32(central) !== 0x02014b50 || u16(central + 34) || u32(central + 42) || u32(0) !== 0x04034b50) throw invalid;

  const flags = u16(central + 8);
  const method = u16(central + 10);
  const checksum = u32(central + 16);
  const packed = u32(central + 20);
  const size = u32(central + 24);
  const name = Buffer.from(filename);
  const nameEnd = central + 46 + name.length;
  const dataStart = 30 + name.length + u16(28);
  const dataEnd = dataStart + packed;
  if (flags & ~0x80e || (method !== 0 && method !== 8) || flags !== u16(6) || method !== u16(8) ||
      size === 0 || size > csvLimit || !packed || dataEnd > central ||
      u16(26) !== name.length || !name.equals(zip.subarray(30, 30 + name.length)) ||
      u16(central + 28) !== name.length || !name.equals(zip.subarray(central + 46, nameEnd)) ||
      nameEnd + u16(central + 30) + u16(central + 32) !== end) throw invalid;

  if (!descriptor && ((flags & 8) || !zip.subarray(central + 8, central + 28).equals(zip.subarray(6, 26)))) {
    throw invalid;
  }
  if (flags & 8) {
    // BIS writes the CRC and sizes in a signed data descriptor after the member.
    if (dataEnd + 16 !== central || u32(dataEnd) !== 0x08074b50 || u32(dataEnd + 4) !== checksum ||
        u32(dataEnd + 8) !== packed || u32(dataEnd + 12) !== size || u32(14) || u32(18) || u32(22)) throw invalid;
  } else if (dataEnd !== central || u32(14) !== checksum || u32(18) !== packed || u32(22) !== size) throw invalid;

  try {
    const data = zip.subarray(dataStart, dataEnd);
    // A byte beyond the declared size distinguishes exact output from fflate truncation.
    const csv = method === 0 ? data : inflateSync(data, { out: new Uint8Array(size + 1) });
    if (csv.length !== size || crc32(csv) !== checksum) throw invalid;
    return new TextDecoder('utf-8', { fatal: true }).decode(csv);
  } catch { throw invalid; }
}
