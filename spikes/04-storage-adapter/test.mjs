import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { LocalDiskStorage } from './storage.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tmp-store');
fs.rmSync(root, { recursive: true, force: true });
const store = new LocalDiskStorage({ root, publicBase: '/packages' });

// put/get buffer
await store.put('courses/abc/imsmanifest.xml', Buffer.from('<manifest/>'));
assert.equal((await store.get('courses/abc/imsmanifest.xml')).toString(), '<manifest/>');

// put stream (large SCORM zips stream, not buffer)
await store.put('courses/abc/big.bin', Readable.from(Buffer.alloc(1024 * 1024, 7)));
assert.equal((await store.get('courses/abc/big.bin')).length, 1024 * 1024);

// exists / list / serveUrl
assert.equal(await store.exists('courses/abc/big.bin'), true);
assert.equal(await store.exists('courses/abc/nope'), false);
assert.deepEqual(await store.list('courses/abc'),
  ['courses/abc/big.bin', 'courses/abc/imsmanifest.xml']);
assert.equal(store.serveUrl('courses/abc/imsmanifest.xml'), '/packages/courses/abc/imsmanifest.xml');

// path traversal rejected
await assert.rejects(() => store.get('../../../etc/passwd'), /escapes root/);

// deletePrefix removes a whole course
await store.deletePrefix('courses/abc');
assert.equal(await store.exists('courses/abc/imsmanifest.xml'), false);

fs.rmSync(root, { recursive: true, force: true });
console.log('storage adapter: all assertions passed');
