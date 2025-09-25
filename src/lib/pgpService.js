// pgpService.js - uses openpgp v5 (with better error surfacing)
import * as openpgp from 'openpgp';
import { StorageService } from './storageService.js';
import { encryptWithDerivedKey, decryptWithDerivedKey } from './authService.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

export const PGPService = {
  async initOrRestore(derivedKey) {
    const stored = await StorageService.getKeys();
    if (stored) {
      try {
        const ivb64 = stored?.encryptedPrivateKey?.iv;
        const ctb64 = stored?.encryptedPrivateKey?.ciphertext;
        if (!ivb64 || !ctb64) throw new Error('Encrypted private key not found');
        const ivBytes = Uint8Array.from(atob(ivb64), c => c.charCodeAt(0));
        if (ivBytes.length !== 12) throw new Error(`Bad IV length: ${ivBytes.length} (expected 12)`);
        const privBytes = await decryptWithDerivedKey(derivedKey, ivb64, ctb64);
        const armored = dec.decode(privBytes);
        window._privateArmored = armored;
        window._myPublicArmored = stored.publicKeyArmored;
        return { publicKeyArmored: stored.publicKeyArmored, privateKeyArmored: armored };
      } catch (e) {
        const hint = (e && e.name === 'OperationError') ? ' (probable mot de passe ou sel (salt) différent de la première initialisation)' : '';
        throw new Error('Impossible de restaurer la clé privée: ' + (e.message || e.toString()) + hint);
      }
    }

    const { privateKey, publicKey } = await openpgp.generateKey({
      type: 'rsa',
      rsaBits: 2048,
      userIDs: [{ name: 'Ora P2P User' }]
    });

    const privBytes = enc.encode(privateKey);
    const sealed = await encryptWithDerivedKey(derivedKey, privBytes);

    await StorageService.saveKeys({
      publicKeyArmored: publicKey,
      encryptedPrivateKey: sealed
    });

    window._privateArmored = privateKey;
    window._myPublicArmored = publicKey;
    return { publicKeyArmored: publicKey, privateKeyArmored: privateKey };
  },

  async encryptFor(plainText, recipientArmoredPublicKey) {
    const pub = await openpgp.readKey({ armoredKey: recipientArmoredPublicKey });
    const message = await openpgp.createMessage({ text: plainText });
    const encrypted = await openpgp.encrypt({ message, encryptionKeys: pub });
    return encrypted;
  },

  async decrypt(encryptedArmored, privateKeyArmored) {
    const priv = await openpgp.readPrivateKey({ armoredKey: privateKeyArmored });
    const message = await openpgp.readMessage({ armoredMessage: encryptedArmored });
    const { data: decrypted } = await openpgp.decrypt({ message, decryptionKeys: priv });
    return decrypted;
  }
};