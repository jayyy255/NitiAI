// Reads the text of a .docx file (a zip holding word/document.xml) without extra packages.
const zlib = require("zlib");

const MAX_XML = 20 * 1024 * 1024;

/** The content of one file inside a zip, or null. */
function readZipEntry(buf, name) {
    let end = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) return null;
    let at = buf.readUInt32LE(end + 16);
    for (let n = buf.readUInt16LE(end + 10); n > 0 && buf.readUInt32LE(at) === 0x02014b50; n--) {
        const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), nameLength = buf.readUInt16LE(at + 28);
        const header = buf.readUInt32LE(at + 42);
        if (buf.toString("utf8", at + 46, at + 46 + nameLength) === name) {
            const start = header + 30 + buf.readUInt16LE(header + 26) + buf.readUInt16LE(header + 28);
            const data = buf.subarray(start, start + size);
            return method === 0 ? data : zlib.inflateRawSync(data, { maxOutputLength: MAX_XML });
        }
        at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    }
    return null;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function docxText(buffer) {
    let xml;
    try { xml = readZipEntry(buffer, "word/document.xml"); } catch { xml = null; }
    if (!xml) throw Object.assign(new Error("This Word file could not be read. Save it as PDF and try again."), { status: 400 });
    return xml.toString("utf8")
        .replace(/<w:(instrText|delText)\b[^>]*>[\s\S]*?<\/w:\1>/g, "")
        .replace(/<w:tab\/>/g, "\t").replace(/<w:(br|cr)\b[^>]*\/>/g, "\n").replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) => {
            if (e[0] !== "#") return ENTITIES[e] ?? all;
            const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
            return code <= 0x10ffff ? String.fromCodePoint(code) : "";
        })
        .replace(/\n{3,}/g, "\n\n").trim();
}

module.exports = { docxText, readZipEntry };
