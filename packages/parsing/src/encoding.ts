import chardet from "chardet";
import iconv from "iconv-lite";

export interface DecodeResult {
  text: string;
  encoding: string;
  hadBom: boolean;
}

const UTF8_BOM = [0xef, 0xbb, 0xbf];

function stripBom(buf: Buffer): { buf: Buffer; hadBom: boolean } {
  if (buf.length >= 3 && buf[0] === UTF8_BOM[0] && buf[1] === UTF8_BOM[1] && buf[2] === UTF8_BOM[2]) {
    return { buf: buf.subarray(3), hadBom: true };
  }
  return { buf, hadBom: false };
}

/**
 * Detects the byte encoding (chardet) and decodes to a JS string via iconv-lite.
 * Handles the common Russian-Excel/1C cases: UTF-8 (+BOM) and windows-1251.
 */
export function decodeBuffer(input: Buffer): DecodeResult {
  const { buf, hadBom } = stripBom(input);

  // BOM is a definitive UTF-8 signal; otherwise ask chardet.
  let encoding = hadBom ? "UTF-8" : (chardet.detect(buf) ?? "UTF-8");

  // Normalise a few aliases iconv understands, and be forgiving about ASCII.
  if (/^ascii$/i.test(encoding)) encoding = "UTF-8";

  if (!iconv.encodingExists(encoding)) {
    encoding = "UTF-8";
  }

  return { text: iconv.decode(buf, encoding), encoding, hadBom };
}
