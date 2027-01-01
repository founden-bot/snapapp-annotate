/**
 * Zero-dependency, leak-proof PDF 1.4 writer.
 *
 * Emits a clean image-only PDF from flattened canvases:
 * - Preserves each original page's exact MediaBox dimensions in PDF points.
 * - Strips all JPEG APP1/APP2/APP13/COM metadata segments (EXIF, XMP, ICC, comments) before embedding.
 * - Emits ZERO /Info dictionary, ZERO /Font, ZERO BT/ET text streams, ZERO /Annots, ZERO XMP, ZERO JavaScript,
 *   and ZERO incremental updates.
 */

export interface CleanPdfPageInput {
  /** Page width in PDF points (1 pt = 1/72 in). */
  widthPt: number;
  /** Page height in PDF points (1 pt = 1/72 in). */
  heightPt: number;
  /** Rendered image width in pixels. */
  pixelWidth: number;
  /** Rendered image height in pixels. */
  pixelHeight: number;
  /** JPEG bytes representing the flattened page pixels. */
  jpegBytes: Uint8Array;
}

/**
 * Removes JPEG metadata segments (APP1 EXIF/XMP, APP2 ICC, APP13 Photoshop/IPTC, COM comments)
 * while keeping SOF/DQT/DHT/DRI/SOS image scan data intact.
 */
export function stripJpegMetadata(jpeg: Uint8Array): Uint8Array {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg;
  const chunks: Uint8Array[] = [jpeg.subarray(0, 2)];
  let pos = 2;

  while (pos + 2 <= jpeg.length) {
    if (jpeg[pos] !== 0xff) break;
    // Skip fill bytes
    while (pos < jpeg.length && jpeg[pos] === 0xff) pos += 1;
    if (pos >= jpeg.length) break;
    const marker = jpeg[pos];
    pos += 1;

    // Start of Scan (0xDA): remainder up to EOI is entropy-coded scan data
    if (marker === 0xda) {
      chunks.push(new Uint8Array([0xff, marker]));
      chunks.push(jpeg.subarray(pos));
      return concatUint8Arrays(chunks);
    }

    // Standalone markers without length (RST0..RST7, SOI, EOI, TEM)
    if (marker === 0xd9 || marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(new Uint8Array([0xff, marker]));
      if (marker === 0xd9) return concatUint8Arrays(chunks);
      continue;
    }

    if (pos + 2 > jpeg.length) break;
    const segLen = (jpeg[pos] << 8) | jpeg[pos + 1];
    if (segLen < 2 || pos + segLen > jpeg.length) break;

    // Drop APP1..APP15 (0xE1..0xEF) and COM (0xFE); keep APP0 (JFIF) and all decoding tables
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) {
      chunks.push(new Uint8Array([0xff, marker]));
      chunks.push(jpeg.subarray(pos, pos + segLen));
    }
    pos += segLen;
  }

  return concatUint8Arrays(chunks);
}

function concatUint8Arrays(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

function fmtNum(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/**
 * Builds a clean, standards-compliant PDF 1.4 byte array containing ONLY flattened JPEG page XObjects.
 */
export function buildCleanPdfBytes(pages: CleanPdfPageInput[]): Uint8Array<ArrayBuffer> {
  if (pages.length === 0) {
    throw new Error("Cannot build a PDF with zero pages.");
  }

  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;

  const write = (piece: string | Uint8Array) => {
    const data = typeof piece === "string" ? asciiBytes(piece) : piece;
    parts.push(data);
    size += data.length;
  };

  const writeObj = (id: number, ...body: (string | Uint8Array)[]) => {
    offsets[id] = size;
    write(`${id} 0 obj\n`);
    for (const chunk of body) write(chunk);
    write("\nendobj\n");
  };

  // Object numbering: 1 = Catalog, 2 = Pages, then 3 objects per page (Page, Content, Image XObject).
  // Deliberately omits /Info dictionary so no Author, Creator, Producer, Title, or timestamp metadata exists.
  const pageObjId = (idx: number, offset: number) => 3 + idx * 3 + offset;

  write("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  writeObj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const kids = pages.map((_, i) => `${pageObjId(i, 0)} 0 R`).join(" ");
  writeObj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`);

  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    const cleanJpeg = stripJpegMetadata(page.jpegBytes);
    const wPt = fmtNum(Math.max(1, page.widthPt));
    const hPt = fmtNum(Math.max(1, page.heightPt));
    const content = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q\n`;

    const pId = pageObjId(i, 0);
    const cId = pageObjId(i, 1);
    const imId = pageObjId(i, 2);

    writeObj(
      pId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Contents ${cId} 0 R /Resources << /XObject << /Im0 ${imId} 0 R >> >> >>`,
    );
    writeObj(cId, `<< /Length ${content.length} >>\nstream\n${content}endstream`);
    writeObj(
      imId,
      `<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} /Height ${page.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${cleanJpeg.length} >>\nstream\n`,
      cleanJpeg,
      "\nendstream",
    );
  }

  const xrefOffset = size;
  const totalObjs = offsets.length;
  let xref = `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
  for (let id = 1; id < totalObjs; id += 1) {
    xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  write(xref);
  write(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return concatUint8Arrays(parts);
}

/**
 * Helper to encode an HTMLCanvasElement as a JPEG Uint8Array.
 */
export async function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.9): Promise<Uint8Array> {
  const clampedQuality = Math.min(1, Math.max(0.5, quality));
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas JPEG encoding failed."))),
      "image/jpeg",
      clampedQuality,
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}
