import crypto from "crypto";

/**
 * AES-256-GCM Encryption & Decryption for ScrimSync Room ID & Password Vault.
 * Plaintext credentials are never stored at rest.
 */

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96-bit recommended IV for GCM

function getVaultKey(): Buffer {
  const secret = process.env.SCRIMSYNC_VAULT_SECRET || "scrimsync-dev-only-32-byte-secret-key!";
  return crypto.createHash("sha256").update(secret).digest();
}

export interface EncryptedPayload {
  ciphertext: string; // hex
  iv: string; // hex
  authTag: string; // hex
}

export function encryptRoomCredentials(roomId: string, password: string): EncryptedPayload {
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getVaultKey();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const payload = JSON.stringify({ roomId: roomId.trim(), password: password.trim() });
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString("hex"),
    iv: iv.toString("hex"),
    authTag: authTag.toString("hex"),
  };
}

export function decryptRoomCredentials(encrypted: EncryptedPayload): {
  roomId: string;
  password: string;
} {
  const key = getVaultKey();
  const iv = Buffer.from(encrypted.iv, "hex");
  const authTag = Buffer.from(encrypted.authTag, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "hex")),
    decipher.final(),
  ]);

  return JSON.parse(decrypted.toString("utf8")) as { roomId: string; password: string };
}
