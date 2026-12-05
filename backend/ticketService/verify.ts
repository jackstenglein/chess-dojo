import { createPublicKey, verify } from 'node:crypto';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * Verifies a Discord interactions request signature.
 * @param body Raw request body, unchanged from the wire.
 * @param signature Hex-encoded `X-Signature-Ed25519` header.
 * @param timestamp `X-Signature-Timestamp` header.
 * @param publicKey Hex-encoded application public key.
 * @returns Whether the signature is valid.
 */
export function verifyDiscordRequest(
    body: string,
    signature: string | undefined,
    timestamp: string | undefined,
    publicKey: string | undefined,
): boolean {
    if (!signature || !timestamp || !publicKey) {
        return false;
    }
    try {
        const key = createPublicKey({
            key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKey, 'hex')]),
            format: 'der',
            type: 'spki',
        });
        return verify(null, Buffer.from(timestamp + body), key, Buffer.from(signature, 'hex'));
    } catch {
        return false;
    }
}
