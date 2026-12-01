import path from 'path';
import fs from 'fs';

/**
 * Resolves the persistent uploads storage directory.
 * On Hostinger, application code is unzipped into the web root (e.g. public_html).
 * To ensure runtime uploaded files (QR codes, payment proofs, etc.) survive future code
 * deployments, persistent uploads are stored OUTSIDE the application deployment directory.
 */
export function getPersistentUploadsDir(): string {
  // 1. Explicit environment variable configuration (Highest Priority)
  if (process.env.PERSISTENT_UPLOADS_DIR && process.env.PERSISTENT_UPLOADS_DIR.trim() !== '') {
    const customDir = path.resolve(process.env.PERSISTENT_UPLOADS_DIR.trim());
    if (!fs.existsSync(customDir)) {
      try { fs.mkdirSync(customDir, { recursive: true }); } catch (e) { /* ignore */ }
    }
    return customDir;
  }

  if (process.env.UPLOADS_DIR && process.env.UPLOADS_DIR.trim() !== '') {
    const customDir = path.resolve(process.env.UPLOADS_DIR.trim());
    if (!fs.existsSync(customDir)) {
      try { fs.mkdirSync(customDir, { recursive: true }); } catch (e) { /* ignore */ }
    }
    return customDir;
  }

  // 2. Production default on Hostinger: parent directory ../persistent_uploads (outside public_html)
  if (process.env.NODE_ENV === 'production') {
    try {
      const hostingerPersistent = path.resolve(process.cwd(), '..', 'persistent_uploads');
      if (!fs.existsSync(hostingerPersistent)) {
        fs.mkdirSync(hostingerPersistent, { recursive: true });
      }
      return hostingerPersistent;
    } catch (e) {
      console.warn('[Storage] Could not create parent persistent_uploads, falling back to local persistent_uploads:', e);
    }
  }

  // 3. Development / fallback default
  const localPersistent = path.resolve(process.cwd(), 'persistent_uploads');
  if (!fs.existsSync(localPersistent)) {
    try { fs.mkdirSync(localPersistent, { recursive: true }); } catch (e) { /* ignore */ }
  }
  return localPersistent;
}

export function getBundledUploadsDir(): string {
  const dir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* ignore */ }
  }
  return dir;
}

export function getQrCodesDir(): string {
  const dir = path.resolve(getPersistentUploadsDir(), 'qr_codes');
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* ignore */ }
  }
  return dir;
}

export function getPaymentProofsDir(): string {
  const dir = path.resolve(getPersistentUploadsDir(), 'payment_proofs');
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* ignore */ }
  }
  return dir;
}

export function getCouponsDir(): string {
  const dir = path.resolve(getPersistentUploadsDir(), 'coupons');
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* ignore */ }
  }
  return dir;
}

/**
 * Helper: Seed/migrate historical uploads from bundled folder into persistent storage if not already present.
 * Ensures zero loss of historical files when transitioning to persistent storage.
 */
export function seedPersistentStorage() {
  const bundled = getBundledUploadsDir();
  const persistent = getPersistentUploadsDir();

  // Subdirectories to seed
  const subdirs = ['qr_codes', 'payment_proofs'];

  for (const sub of subdirs) {
    const srcSub = path.resolve(bundled, sub);
    const destSub = path.resolve(persistent, sub);

    if (fs.existsSync(srcSub)) {
      if (!fs.existsSync(destSub)) {
        try { fs.mkdirSync(destSub, { recursive: true }); } catch (e) { /* ignore */ }
      }
      try {
        const files = fs.readdirSync(srcSub, { withFileTypes: true });
        for (const file of files) {
          if (file.isFile() && file.name !== '.gitkeep') {
            const srcPath = path.join(srcSub, file.name);
            const destPath = path.join(destSub, file.name);
            if (!fs.existsSync(destPath)) {
              try {
                fs.copyFileSync(srcPath, destPath);
              } catch (copyErr) {
                console.warn(`[Storage] Failed to seed ${file.name} to persistent storage:`, copyErr);
              }
            }
          }
        }
      } catch (readErr) {
        console.warn(`[Storage] Error reading ${srcSub}:`, readErr);
      }
    }
  }
}
