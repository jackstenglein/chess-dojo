const encoder = new TextEncoder();

/** 32-bit FNV-1a over the UTF-8 bytes, as 8 hex digits. */
export function fnv1a(text: string): string {
    let hash = 0x811c9dc5;
    for (const byte of encoder.encode(text)) {
        hash = Math.imul(hash ^ byte, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}
