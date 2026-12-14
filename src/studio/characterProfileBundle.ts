import {
  type ExternalHairConfig,
  type LoadedExternalHairAsset,
  DEFAULT_EXTERNAL_HAIR_CONFIG,
  loadExternalHairFromBuffer,
  sanitizeExternalHairConfig,
} from './gltfHairLoader';
import { type StoredGlbHairRecord, cleanGlbDisplayName } from './externalHairStorage';
import {
  type StudioSessionSnapshot,
  createDefaultStudioSession,
  sanitizeSessionSnapshot,
} from './sessionStorage';
import {
  type BundledGlbHairManifest,
  LEGACY_BUNDLED_HAIR_ID,
  STANDARD_MAIN_PRESET_ID,
  STANDARD_MAIN_PRESET_NAME,
  STANDARD_PRESET_SCHEMA_VERSION,
} from './permanentCharacter';

export interface SerializedGlbBundleAsset {
  id: string;
  name: string;
  fileName: string;
  mimeType: string;
  thumbnail: string;
  config: ExternalHairConfig;
  bufferBase64: string;
}

export interface CharacterProfileBundleV1 {
  format: 'lumi-character-profile';
  version: 1;
  exportedAt: number;
  profileName: string;
  character: {
    head: StudioSessionSnapshot['head'];
    accessories: StudioSessionSnapshot['accessories'];
    faceStyle: StudioSessionSnapshot['faceStyle'];
    eyeConfig: StudioSessionSnapshot['eyeConfig'];
    gaze: StudioSessionSnapshot['gaze'];
    autoBlink: StudioSessionSnapshot['autoBlink'];
    expression: StudioSessionSnapshot['expression'];
    externalConfig: StudioSessionSnapshot['externalConfig'];
    skinColor: StudioSessionSnapshot['skinColor'];
    outfitStyle: StudioSessionSnapshot['outfitStyle'];
    bodyScale: StudioSessionSnapshot['bodyScale'];
    camera: StudioSessionSnapshot['camera'];
  };
  glbAsset: SerializedGlbBundleAsset | null;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function buildCharacterProfileBundle(
  snapshot: StudioSessionSnapshot,
  glbRecord: StoredGlbHairRecord | null,
  profileName = 'Lumi Permanent Character'
): CharacterProfileBundleV1 {
  const cleanSnap = sanitizeSessionSnapshot(snapshot);
  let glbAsset: SerializedGlbBundleAsset | null = null;

  if (cleanSnap.externalConfig.enabled && glbRecord && glbRecord.buffer.byteLength > 0) {
    glbAsset = {
      id: glbRecord.id,
      name: glbRecord.name,
      fileName: glbRecord.fileName,
      mimeType: glbRecord.mimeType || 'model/gltf-binary',
      thumbnail: glbRecord.thumbnail || '',
      config: sanitizeExternalHairConfig({
        ...cleanSnap.externalConfig,
        enabled: true,
        activeId: glbRecord.id,
        fileName: glbRecord.fileName,
      }),
      bufferBase64: arrayBufferToBase64(glbRecord.buffer),
    };
  }

  return {
    format: 'lumi-character-profile',
    version: 1,
    exportedAt: Date.now(),
    profileName: profileName.trim() || 'Lumi Character Profile',
    character: {
      head: cleanSnap.head,
      accessories: cleanSnap.accessories,
      faceStyle: cleanSnap.faceStyle,
      eyeConfig: cleanSnap.eyeConfig,
      gaze: cleanSnap.gaze,
      autoBlink: cleanSnap.autoBlink,
      expression: cleanSnap.expression,
      externalConfig: cleanSnap.externalConfig,
      skinColor: cleanSnap.skinColor,
      outfitStyle: cleanSnap.outfitStyle,
      bodyScale: cleanSnap.bodyScale,
      camera: cleanSnap.camera,
    },
    glbAsset,
  };
}

export async function parseAndValidateCharacterProfileBundle(rawText: string): Promise<{
  snapshot: StudioSessionSnapshot;
  glbRecord: StoredGlbHairRecord | null;
  loadedAsset: LoadedExternalHairAsset | null;
  profileName: string;
}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File profil karakter bukan format JSON yang valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struktur file profil karakter tidak valid.');
  }

  const bundle = parsed as Partial<CharacterProfileBundleV1>;
  if (bundle.format !== 'lumi-character-profile' || !bundle.character) {
    throw new Error('File bukan paket Character Profile Studio yang valid.');
  }

  const base = createDefaultStudioSession();
  const sanitized = sanitizeSessionSnapshot({
    ...base,
    ...bundle.character,
    version: 3,
    updatedAt: Date.now(),
  });

  let glbRecord: StoredGlbHairRecord | null = null;
  let loadedAsset: LoadedExternalHairAsset | null = null;

  if (bundle.glbAsset && typeof bundle.glbAsset === 'object') {
    const rawGlb = bundle.glbAsset;
    if (typeof rawGlb.bufferBase64 !== 'string' || rawGlb.bufferBase64.length === 0) {
      throw new Error('Data biner GLB di dalam profil karakter kosong.');
    }

    let buffer: ArrayBuffer;
    try {
      buffer = base64ToArrayBuffer(rawGlb.bufferBase64);
    } catch {
      throw new Error('Gagal mendekode aset rambut GLB dari file profil.');
    }
    if (buffer.byteLength === 0) {
      throw new Error('Buffer file GLB tidak valid.');
    }

    const fileName =
      typeof rawGlb.fileName === 'string' && rawGlb.fileName.trim()
        ? rawGlb.fileName.trim()
        : 'imported-profile-hair.glb';

    loadedAsset = await loadExternalHairFromBuffer(buffer.slice(0), fileName);

    const assignedId =
      typeof rawGlb.id === 'string' && rawGlb.id.trim()
        ? rawGlb.id.trim()
        : `glb-profile-${Date.now()}`;

    const mergedExtCfg = sanitizeExternalHairConfig({
      ...DEFAULT_EXTERNAL_HAIR_CONFIG,
      ...sanitized.externalConfig,
      ...rawGlb.config,
      enabled: true,
      activeId: assignedId,
      fileName,
    });

    const now = Date.now();
    glbRecord = {
      id: assignedId,
      name:
        typeof rawGlb.name === 'string' && rawGlb.name.trim()
          ? rawGlb.name.trim()
          : cleanGlbDisplayName(fileName),
      fileName,
      mimeType:
        typeof rawGlb.mimeType === 'string' && rawGlb.mimeType
          ? rawGlb.mimeType
          : 'model/gltf-binary',
      buffer,
      config: mergedExtCfg,
      thumbnail: typeof rawGlb.thumbnail === 'string' ? rawGlb.thumbnail : '',
      createdAt: now,
      updatedAt: now,
    };

    sanitized.externalConfig = mergedExtCfg;
  } else {
    sanitized.externalConfig = {
      ...DEFAULT_EXTERNAL_HAIR_CONFIG,
      enabled: false,
      activeId: null,
      fileName: null,
    };
  }

  return {
    snapshot: sanitized,
    glbRecord,
    loadedAsset,
    profileName:
      typeof bundle.profileName === 'string' && bundle.profileName.trim()
        ? bundle.profileName.trim()
        : 'Profil Karakter Impor',
  };
}

export function triggerFileDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipArchiveEntry {
  path: string;
  data: Uint8Array;
}

export function createZipBytes(entries: ZipArchiveEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path.replace(/^\/+/, ''));
    const data = entry.data;
    const checksum = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // compression method: 0 (STORE)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true); // compressed size
    lv.setUint32(22, data.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // method: STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra length
    cv.setUint16(32, 0, true); // comment length
    cv.setUint16(34, 0, true); // disk number
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // local header offset
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

export function generatePermanentCharacterConfigJson(
  snapshot: StudioSessionSnapshot,
  glbRecord: StoredGlbHairRecord | null
): string {
  const clean = sanitizeSessionSnapshot(snapshot);
  const hasGlb = Boolean(clean.externalConfig.enabled && glbRecord && glbRecord.buffer.byteLength > 0);
  const resolvedHairId =
    hasGlb && glbRecord
      ? glbRecord.id && glbRecord.id !== LEGACY_BUNDLED_HAIR_ID
        ? glbRecord.id
        : 'glb-lumi-permanent-hair'
      : null;
  const resolvedFileName =
    hasGlb && glbRecord ? glbRecord.fileName || 'permanent-hair.glb' : null;

  const payload = {
    id: STANDARD_MAIN_PRESET_ID,
    name: STANDARD_MAIN_PRESET_NAME,
    schemaVersion: STANDARD_PRESET_SCHEMA_VERSION + 1,
    head: clean.head,
    faceStyle: clean.faceStyle,
    eyeConfig: clean.eyeConfig,
    gaze: clean.gaze,
    autoBlink: clean.autoBlink,
    expression: clean.expression,
    skinColor: clean.skinColor,
    outfitStyle: clean.outfitStyle,
    bodyScale: clean.bodyScale,
    accessories: clean.accessories,
    externalConfig: hasGlb
      ? sanitizeExternalHairConfig({
          ...clean.externalConfig,
          enabled: true,
          activeId: resolvedHairId,
          fileName: resolvedFileName,
        })
      : { ...DEFAULT_EXTERNAL_HAIR_CONFIG },
    motionMode: clean.motionMode,
    outlineOn: clean.outlineOn,
    showReference: clean.showReference,
    camera: clean.camera,
  };
  return JSON.stringify(payload, null, 2);
}

export function generateBundledHairManifestJson(
  snapshot: StudioSessionSnapshot,
  glbRecord: StoredGlbHairRecord | null
): string {
  const clean = sanitizeSessionSnapshot(snapshot);
  const hasGlb = Boolean(clean.externalConfig.enabled && glbRecord && glbRecord.buffer.byteLength > 0);
  const resolvedHairId =
    hasGlb && glbRecord
      ? glbRecord.id && glbRecord.id !== LEGACY_BUNDLED_HAIR_ID
        ? glbRecord.id
        : 'glb-lumi-permanent-hair'
      : null;
  const resolvedFileName =
    hasGlb && glbRecord ? glbRecord.fileName || 'permanent-hair.glb' : 'permanent-hair.glb';

  const manifest: BundledGlbHairManifest =
    hasGlb && glbRecord && resolvedHairId
      ? {
          defaultHairId: resolvedHairId,
          hairs: [
            {
              id: resolvedHairId,
              name: glbRecord.name,
              fileName: resolvedFileName,
              assetUrl: '/assets/hair/permanent-hair.glb',
              mimeType: glbRecord.mimeType || 'model/gltf-binary',
              thumbnail: glbRecord.thumbnail || '',
              config: sanitizeExternalHairConfig({
                ...clean.externalConfig,
                enabled: true,
                activeId: resolvedHairId,
                fileName: resolvedFileName,
              }),
            },
          ],
        }
      : {
          defaultHairId: null,
          hairs: [],
        };

  return JSON.stringify(manifest, null, 2);
}

export function buildPermanentCharacterSourceZip(
  snapshot: StudioSessionSnapshot,
  glbRecord: StoredGlbHairRecord | null
): Blob {
  const encoder = new TextEncoder();
  const clean = sanitizeSessionSnapshot(snapshot);
  const hasGlb = Boolean(clean.externalConfig.enabled && glbRecord && glbRecord.buffer.byteLength > 0);

  const configJson = generatePermanentCharacterConfigJson(clean, glbRecord);
  const manifestJson = generateBundledHairManifestJson(clean, glbRecord);
  const readmeText = [
    'LUMI - STANDAR UTAMA (PERMANENT CHARACTER SOURCE PACKAGE)',
    '==========================================================',
    '',
    'Ekstrak seluruh isi arsip ZIP ini ke folder root proyek agar konfigurasi',
    'dan aset permanen tersimpan langsung di source code (ikut terbawa di ZIP & GitHub):',
    '',
    '1. src/studio/permanentCharacterConfig.json',
    '   Konfigurasi permanen preset terkunci "Lumi - Standar Utama".',
    '2. public/assets/hair/manifest.json',
    '   Daftar rambut GLB permanen bawaan aplikasi.',
    hasGlb
      ? '3. public/assets/hair/permanent-hair.glb\n   File model 3D rambut GLB permanen.'
      : '3. (Tidak ada file GLB aktif - mode tanpa rambut).',
    '',
    'Setelah diekstrak ke proyek, jalankan build atau buka kembali aplikasi.',
  ].join('\n');

  const entries: ZipArchiveEntry[] = [
    {
      path: 'src/studio/permanentCharacterConfig.json',
      data: encoder.encode(configJson + '\n'),
    },
    {
      path: 'public/assets/hair/manifest.json',
      data: encoder.encode(manifestJson + '\n'),
    },
    {
      path: 'README-PERMANENT-CHARACTER.txt',
      data: encoder.encode(readmeText + '\n'),
    },
  ];

  if (hasGlb && glbRecord) {
    entries.push({
      path: 'public/assets/hair/permanent-hair.glb',
      data: new Uint8Array(glbRecord.buffer),
    });
  }

  const zipBytes = createZipBytes(entries);
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  return new Blob([copy.buffer], { type: 'application/zip' });
}

export interface CommitPermanentSourceResult {
  ok: boolean;
  persistedToSource: boolean;
  schemaVersion?: number;
  error?: string;
}

export async function commitPermanentCharacterToSource(
  snapshot: StudioSessionSnapshot,
  glbRecord: StoredGlbHairRecord | null
): Promise<CommitPermanentSourceResult> {
  const clean = sanitizeSessionSnapshot(snapshot);
  const hasGlb = Boolean(
    clean.externalConfig.enabled && glbRecord && glbRecord.buffer.byteLength > 0
  );
  const configJson = generatePermanentCharacterConfigJson(clean, glbRecord);
  const manifestJson = generateBundledHairManifestJson(clean, glbRecord);
  const glbBase64 =
    hasGlb && glbRecord ? arrayBufferToBase64(glbRecord.buffer) : null;

  try {
    const res = await fetch('/api/permanent-character/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        configJson,
        manifestJson,
        glbBase64,
        hasGlb,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        persistedToSource: false,
        error: errText || `HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as Partial<CommitPermanentSourceResult>;
    return {
      ok: Boolean(data.ok),
      persistedToSource: Boolean(data.persistedToSource),
      ...(typeof data.schemaVersion === 'number' ? { schemaVersion: data.schemaVersion } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      persistedToSource: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server.',
    };
  }
}

