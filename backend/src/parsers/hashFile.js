import { createHash } from 'node:crypto';
export function hashFile(buffer){if(!Buffer.isBuffer(buffer))throw new TypeError('hashFile expects a Buffer');return createHash('sha256').update(buffer).digest('hex')}
