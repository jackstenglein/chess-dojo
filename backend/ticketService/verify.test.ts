import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyDiscordRequest } from './verify';

function keyPair() {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const rawPublic = publicKey
        .export({ format: 'der', type: 'spki' })
        .subarray(-32)
        .toString('hex');
    return { privateKey, rawPublic };
}

describe('verifyDiscordRequest', () => {
    it('accepts a signature over the raw body and timestamp', () => {
        const { privateKey, rawPublic } = keyPair();
        const body = JSON.stringify({ type: 1 });
        const timestamp = '1700000000';
        const signature = sign(null, Buffer.from(timestamp + body), privateKey).toString('hex');

        expect(verifyDiscordRequest(body, signature, timestamp, rawPublic)).toBe(true);
    });

    it('rejects a body that was modified after signing', () => {
        const { privateKey, rawPublic } = keyPair();
        const timestamp = '1700000000';
        const signature = sign(null, Buffer.from(timestamp + '{"type":1}'), privateKey).toString(
            'hex',
        );

        expect(verifyDiscordRequest('{"type":2}', signature, timestamp, rawPublic)).toBe(false);
        expect(verifyDiscordRequest('{"type":1}', undefined, timestamp, rawPublic)).toBe(false);
    });
});
