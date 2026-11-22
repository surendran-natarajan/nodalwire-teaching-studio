import { closeSync, openSync, writeSync } from "node:fs";
import { deflateRawSync } from "node:zlib";

/**
 * Minimal, dependency-free ZIP writer for .nwlesson packages.
 *
 * Output is deterministic: entries are written in the given order with a
 * fixed timestamp and fixed attributes, so packing the same folder twice
 * gives byte-identical files (useful for reviewing and committing packages).
 * No ZIP64: package limits keep everything far below 4 GiB.
 */
export interface ZipInputEntry {
  /** Forward-slash relative path inside the archive. */
  readonly path: string;
  readonly data: Uint8Array;
  /** Already-compressed media (PNG/JPEG/MP4) is stored, not deflated. */
  readonly compress: boolean;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const DOS_TIME = 0; // 00:00:00
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01
const VERSION_NEEDED = 20;
const VERSION_MADE_BY = (3 << 8) | 20; // Unix, spec 2.0
const EXTERNAL_ATTRS = (0o100644 << 16) >>> 0; // regular file, rw-r--r--

interface CentralRecord {
  readonly name: Buffer;
  readonly crc: number;
  readonly method: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly offset: number;
}

export function writeZip(outPath: string, entries: readonly ZipInputEntry[]): number {
  const fd = openSync(outPath, "w");
  let offset = 0;
  const write = (buf: Uint8Array) => {
    writeSync(fd, buf);
    offset += buf.length;
  };
  const central: CentralRecord[] = [];

  try {
    for (const entry of entries) {
      const name = Buffer.from(entry.path, "utf8");
      const crc = crc32(entry.data);
      const method = entry.compress ? 8 : 0;
      const body = entry.compress ? deflateRawSync(entry.data, { level: 9 }) : entry.data;

      const header = Buffer.alloc(30);
      header.writeUInt32LE(0x04034b50, 0);
      header.writeUInt16LE(VERSION_NEEDED, 4);
      header.writeUInt16LE(0, 6); // flags
      header.writeUInt16LE(method, 8);
      header.writeUInt16LE(DOS_TIME, 10);
      header.writeUInt16LE(DOS_DATE, 12);
      header.writeUInt32LE(crc, 14);
      header.writeUInt32LE(body.length, 18);
      header.writeUInt32LE(entry.data.length, 22);
      header.writeUInt16LE(name.length, 26);
      header.writeUInt16LE(0, 28); // extra length

      central.push({ name, crc, method, compressedSize: body.length, size: entry.data.length, offset });
      write(header);
      write(name);
      write(body);
    }

    const centralStart = offset;
    for (const rec of central) {
      const h = Buffer.alloc(46);
      h.writeUInt32LE(0x02014b50, 0);
      h.writeUInt16LE(VERSION_MADE_BY, 4);
      h.writeUInt16LE(VERSION_NEEDED, 6);
      h.writeUInt16LE(0, 8);
      h.writeUInt16LE(rec.method, 10);
      h.writeUInt16LE(DOS_TIME, 12);
      h.writeUInt16LE(DOS_DATE, 14);
      h.writeUInt32LE(rec.crc, 16);
      h.writeUInt32LE(rec.compressedSize, 20);
      h.writeUInt32LE(rec.size, 24);
      h.writeUInt16LE(rec.name.length, 28);
      h.writeUInt16LE(0, 30); // extra
      h.writeUInt16LE(0, 32); // comment
      h.writeUInt16LE(0, 34); // disk
      h.writeUInt16LE(0, 36); // internal attrs
      h.writeUInt32LE(EXTERNAL_ATTRS, 38);
      h.writeUInt32LE(rec.offset, 42);
      write(h);
      write(rec.name);
    }
    const centralSize = offset - centralStart;

    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(0, 4);
    end.writeUInt16LE(0, 6);
    end.writeUInt16LE(central.length, 8);
    end.writeUInt16LE(central.length, 10);
    end.writeUInt32LE(centralSize, 12);
    end.writeUInt32LE(centralStart, 16);
    end.writeUInt16LE(0, 20);
    write(end);
  } finally {
    closeSync(fd);
  }
  return offset;
}
