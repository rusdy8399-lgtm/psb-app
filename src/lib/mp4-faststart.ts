interface Mp4Box {
  type: string;
  start: number;
  size: number;
  headerSize: number;
}

const CONTAINER_BOXES = new Set([
  "moov",
  "trak",
  "edts",
  "mdia",
  "minf",
  "dinf",
  "stbl",
  "udta",
  "meta",
]);

function readTopLevelBoxes(buf: Buffer): Mp4Box[] | null {
  const boxes: Mp4Box[] = [];
  let offset = 0;

  while (offset < buf.length) {
    if (offset + 8 > buf.length) return null;
    const rawSize = buf.readUInt32BE(offset);
    const type = buf.slice(offset + 4, offset + 8).toString("ascii");

    let size = rawSize;
    let headerSize = 8;

    if (rawSize === 1) {
      if (offset + 16 > buf.length) return null;
      const bigSize = buf.readBigUInt64BE(offset + 8);
      if (bigSize > BigInt(Number.MAX_SAFE_INTEGER)) return null;
      size = Number(bigSize);
      headerSize = 16;
    } else if (rawSize === 0) {
      size = buf.length - offset;
    }

    if (size < headerSize || offset + size > buf.length) {
      return null;
    }

    boxes.push({ type, start: offset, size, headerSize });
    offset += size;
  }

  return boxes;
}

function patchChunkOffsetsInPlace(moovBuf: Buffer, delta: number, start: number, end: number): boolean {
  let pos = start;

  while (pos + 8 <= end) {
    const rawSize = moovBuf.readUInt32BE(pos);
    const type = moovBuf.slice(pos + 4, pos + 8).toString("ascii");

    let size = rawSize;
    let headerSize = 8;

    if (rawSize === 1) {
      if (pos + 16 > end) return false;
      const bigSize = moovBuf.readBigUInt64BE(pos + 8);
      if (bigSize > BigInt(Number.MAX_SAFE_INTEGER)) return false;
      size = Number(bigSize);
      headerSize = 16;
    } else if (rawSize === 0) {
      size = end - pos;
    }

    if (size < headerSize || pos + size > end) {
      return false;
    }

    const bodyStart = pos + headerSize;
    const bodyEnd = pos + size;

    if (type === "stco") {
      // FullBox: 4 bytes version+flags, 4 bytes entryCount
      if (bodyStart + 8 > bodyEnd) return false;
      const entryCount = moovBuf.readUInt32BE(bodyStart + 4);
      if (bodyStart + 8 + entryCount * 4 > bodyEnd) return false;

      for (let i = 0; i < entryCount; i++) {
        const entryPos = bodyStart + 8 + i * 4;
        const oldOffset = moovBuf.readUInt32BE(entryPos);
        const newOffset = oldOffset + delta;
        if (newOffset < 0 || newOffset > 0xffffffff) {
          return false;
        }
        moovBuf.writeUInt32BE(newOffset >>> 0, entryPos);
      }
    } else if (type === "co64") {
      if (bodyStart + 8 > bodyEnd) return false;
      const entryCount = moovBuf.readUInt32BE(bodyStart + 4);
      if (bodyStart + 8 + entryCount * 8 > bodyEnd) return false;

      const deltaBig = BigInt(delta);
      for (let i = 0; i < entryCount; i++) {
        const entryPos = bodyStart + 8 + i * 8;
        const oldOffset = moovBuf.readBigUInt64BE(entryPos);
        const newOffset = oldOffset + deltaBig;
        if (newOffset < BigInt(0)) return false;
        moovBuf.writeBigUInt64BE(newOffset, entryPos);
      }
    } else if (CONTAINER_BOXES.has(type)) {
      // `meta` is a FullBox with 4 bytes version/flags before child boxes if version/flags look like 0
      const childStart =
        type === "meta" && bodyStart + 4 <= bodyEnd && moovBuf.readUInt32BE(bodyStart) === 0
          ? bodyStart + 4
          : bodyStart;
      if (!patchChunkOffsetsInPlace(moovBuf, delta, childStart, bodyEnd)) {
        return false;
      }
    }

    pos = bodyEnd;
  }

  return true;
}

/**
 * Ensures MP4 `moov` atom sits before `mdat` (faststart) so browsers start playing immediately
 * without downloading the entire video first. Pure TypeScript, returns original buffer on any edge case.
 */
export function ensureMp4FastStart(input: Buffer): Buffer {
  try {
    const boxes = readTopLevelBoxes(input);
    if (!boxes || boxes.length < 2) return input;

    // Fragmented MP4 (with moof) streams chunked already
    if (boxes.some((b) => b.type === "moof")) return input;

    const moovIdx = boxes.findIndex((b) => b.type === "moov");
    const mdatIdx = boxes.findIndex((b) => b.type === "mdat");

    if (moovIdx === -1 || mdatIdx === -1 || moovIdx < mdatIdx) {
      return input;
    }

    const moovBox = boxes[moovIdx];
    const patchedMoov = Buffer.from(input.subarray(moovBox.start, moovBox.start + moovBox.size));
    const delta = patchedMoov.length;

    if (!patchChunkOffsetsInPlace(patchedMoov, delta, moovBox.headerSize, patchedMoov.length)) {
      return input;
    }

    const parts: Buffer[] = [];
    for (let i = 0; i < boxes.length; i++) {
      if (i === mdatIdx) {
        parts.push(patchedMoov);
      }
      if (i !== moovIdx) {
        const box = boxes[i];
        parts.push(input.subarray(box.start, box.start + box.size));
      }
    }

    return Buffer.concat(parts);
  } catch {
    return input;
  }
}

