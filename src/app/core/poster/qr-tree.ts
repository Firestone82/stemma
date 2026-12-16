import { Family, PrintSettings, TreeDocument } from '../model/types';

/** The address parameter that carries a print's tree, packed (see packTree), in the link of its QR code. */
export const TREE_PARAM = 'qr';

/**
 * The tree a print's QR code carries: only the people on the page (`shown`), the families between them, and the
 * print's settings, with what the page does not show left out (notes, photos, what other programs keep), so it is
 * as short as it can be. Saved prints of other couples stay behind too.
 */
export function printTree(doc: TreeDocument, shown: readonly string[], print: PrintSettings): TreeDocument {
  const on = new Set(shown);
  const people = doc.people
    .filter((p) => on.has(p.id))
    .map((p) => {
      const person = { ...p };
      delete person.notes;
      delete person.photo;
      delete person.ext;
      delete person.occupation;
      delete person.hiddenFromPrint;
      return person;
    });
  const families: Family[] = [];
  for (const f of doc.families) {
    const partners = f.partners.filter((id) => on.has(id));
    const children = f.children.filter((c) => on.has(c.personId)).map((c) => ({ ...c, ext: undefined }));
    if (!partners.length && !children.length) continue;
    // A family with one parent on the page and the other not: the other stays as an unknown parent ('?').
    if (partners.length + children.length < 2 && !children.length) continue;
    const family: Family = { ...f, partners, children };
    delete family.notes;
    delete family.checked;
    delete family.ext;
    families.push(family);
  }
  const meta = { title: doc.meta.title, homePersonId: on.has(doc.meta.homePersonId ?? '') ? doc.meta.homePersonId : undefined };
  return { meta, view: doc.view, people, families, print: { ...print, ext: undefined } };
}

/** Text squeezed (raw deflate) and written in URL-safe base64, to go into an address. */
export async function packTree(text: string): Promise<string> {
  const stream = new Response(text).body!.pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The text packTree packed. Throws on anything else. */
export async function unpackTree(packed: string): Promise<string> {
  const base64 = packed.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}
