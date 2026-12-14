import { type HeadConfig, sanitizeHeadConfig } from './headEngine';
import { type AccessoryConfig, sanitizeAccessoryConfig } from './accessoriesEngine';
import { type MotionTestMode } from './engine';
import {
  type ExternalHairConfig,
  DEFAULT_EXTERNAL_HAIR_CONFIG,
  sanitizeExternalHairConfig,
} from './gltfHairLoader';
import {
  type ExpressionKey,
  type EyeCustomConfig,
  type FaceStyleId,
  EXPRESSION_PRESETS,
  sanitizeEyeCustomConfig,
  sanitizeFaceStyle,
} from './faceEngine';
import { type StoredGlbHairRecord, cleanGlbDisplayName } from './externalHairStorage';
import permanentCharacterConfigRaw from './permanentCharacterConfig.json';

export interface PermanentCharacterBaseConfig {
  id: string;
  name: string;
  schemaVersion: number;
  head: HeadConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  expression: ExpressionKey;
  skinColor: string;
  outfitStyle: string;
  bodyScale: { x: number; y: number; z: number };
  accessories: AccessoryConfig;
  externalConfig: ExternalHairConfig;
  motionMode: MotionTestMode;
  outlineOn: boolean;
  showReference: boolean;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
    activeView: 'depan' | 'samping_kiri' | 'belakang' | 'samping_kanan' | 'closeup_wajah' | 'closeup_outfit' | null;
  };
}

export interface BundledGlbHairEntry {
  id: string;
  name?: string;
  fileName: string;
  assetUrl: string;
  mimeType?: string;
  thumbnail?: string;
  config?: Partial<ExternalHairConfig>;
}

export interface BundledGlbHairManifest {
  defaultHairId: string | null;
  hairs: BundledGlbHairEntry[];
}

export const BUNDLED_HAIR_MANIFEST_URL = '/assets/hair/manifest.json';
export const STANDARD_MAIN_PRESET_ID =
  permanentCharacterConfigRaw.id || 'builtin-lumi-standar-utama';
export const STANDARD_MAIN_PRESET_NAME =
  permanentCharacterConfigRaw.name || 'Lumi - Standar Utama';
export const STANDARD_PRESET_SCHEMA_VERSION =
  typeof permanentCharacterConfigRaw.schemaVersion === 'number'
    ? permanentCharacterConfigRaw.schemaVersion
    : 5;
export const LEGACY_BUNDLED_HAIR_ID = 'bundled-permanent-hair';

const rawCam = permanentCharacterConfigRaw.camera;
export const BUNDLED_CAMERA_SESSION = {
  pos: (Array.isArray(rawCam?.pos) && rawCam.pos.length === 3
    ? [Number(rawCam.pos[0]), Number(rawCam.pos[1]), Number(rawCam.pos[2])]
    : [0, 1.64, 5.85]) as [number, number, number],
  target: (Array.isArray(rawCam?.target) && rawCam.target.length === 3
    ? [Number(rawCam.target[0]), Number(rawCam.target[1]), Number(rawCam.target[2])]
    : [0, 1.56, 0]) as [number, number, number],
  activeView: (rawCam && 'activeView' in rawCam ? rawCam.activeView : 'depan') as PermanentCharacterBaseConfig['camera']['activeView'],
};

const validExpressions = new Set<string>(EXPRESSION_PRESETS.map((e) => e.key));
const validMotions = new Set<MotionTestMode>(['idle', 'turn_head', 'walk', 'run', 'jump']);

export const BUNDLED_PERMANENT_CHARACTER: PermanentCharacterBaseConfig = {
  id: STANDARD_MAIN_PRESET_ID,
  name: STANDARD_MAIN_PRESET_NAME,
  schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
  head: sanitizeHeadConfig(permanentCharacterConfigRaw.head as Partial<HeadConfig>),
  faceStyle: sanitizeFaceStyle(permanentCharacterConfigRaw.faceStyle),
  eyeConfig: sanitizeEyeCustomConfig(permanentCharacterConfigRaw.eyeConfig as Partial<EyeCustomConfig>),
  gaze: {
    x: typeof permanentCharacterConfigRaw.gaze?.x === 'number' ? permanentCharacterConfigRaw.gaze.x : 0,
    y: typeof permanentCharacterConfigRaw.gaze?.y === 'number' ? permanentCharacterConfigRaw.gaze.y : 0,
  },
  autoBlink:
    typeof permanentCharacterConfigRaw.autoBlink === 'boolean'
      ? permanentCharacterConfigRaw.autoBlink
      : true,
  expression: validExpressions.has(permanentCharacterConfigRaw.expression)
    ? (permanentCharacterConfigRaw.expression as ExpressionKey)
    : 'netral',
  skinColor:
    typeof permanentCharacterConfigRaw.skinColor === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(permanentCharacterConfigRaw.skinColor)
      ? permanentCharacterConfigRaw.skinColor
      : '#f4cab1',
  outfitStyle: permanentCharacterConfigRaw.outfitStyle || 'lumi_pastel_default',
  bodyScale: {
    x: typeof permanentCharacterConfigRaw.bodyScale?.x === 'number' ? permanentCharacterConfigRaw.bodyScale.x : 1,
    y: typeof permanentCharacterConfigRaw.bodyScale?.y === 'number' ? permanentCharacterConfigRaw.bodyScale.y : 1,
    z: typeof permanentCharacterConfigRaw.bodyScale?.z === 'number' ? permanentCharacterConfigRaw.bodyScale.z : 1,
  },
  accessories: sanitizeAccessoryConfig(
    permanentCharacterConfigRaw.accessories as Partial<AccessoryConfig>
  ),
  externalConfig: sanitizeExternalHairConfig(
    permanentCharacterConfigRaw.externalConfig as Partial<ExternalHairConfig>
  ),
  motionMode: validMotions.has(permanentCharacterConfigRaw.motionMode as MotionTestMode)
    ? (permanentCharacterConfigRaw.motionMode as MotionTestMode)
    : 'idle',
  outlineOn: Boolean(permanentCharacterConfigRaw.outlineOn),
  showReference: Boolean(permanentCharacterConfigRaw.showReference),
  camera: {
    pos: [...BUNDLED_CAMERA_SESSION.pos],
    target: [...BUNDLED_CAMERA_SESSION.target],
    activeView: BUNDLED_CAMERA_SESSION.activeView,
  },
};

export async function loadBundledGlbHairManifest(): Promise<BundledGlbHairManifest> {
  try {
    const res = await fetch(BUNDLED_HAIR_MANIFEST_URL, { cache: 'no-cache' });
    if (!res.ok) return { defaultHairId: null, hairs: [] };
    const raw = (await res.json()) as Partial<BundledGlbHairManifest> | null;
    if (!raw || typeof raw !== 'object') return { defaultHairId: null, hairs: [] };
    const hairs = Array.isArray(raw.hairs)
      ? raw.hairs.filter(
          (item): item is BundledGlbHairEntry =>
            Boolean(
              item &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                item.id.length > 0 &&
                typeof item.assetUrl === 'string' &&
                item.assetUrl.length > 0
            )
        )
      : [];
    const defaultHairId =
      typeof raw.defaultHairId === 'string' && hairs.some((h) => h.id === raw.defaultHairId)
        ? raw.defaultHairId
        : null;
    return { defaultHairId, hairs };
  } catch {
    return { defaultHairId: null, hairs: [] };
  }
}

export async function loadBundledGlbHairRecords(): Promise<{
  defaultHairId: string | null;
  records: StoredGlbHairRecord[];
}> {
  const manifest = await loadBundledGlbHairManifest();
  if (manifest.hairs.length === 0) {
    return { defaultHairId: null, records: [] };
  }

  const settled = await Promise.all(
    manifest.hairs.map(async (entry, idx): Promise<StoredGlbHairRecord | null> => {
      try {
        const res = await fetch(entry.assetUrl, { cache: 'no-cache' });
        if (!res.ok) return null;
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength === 0) return null;
        const fileName = entry.fileName || `${entry.id}.glb`;
        return {
          id: entry.id,
          name: entry.name?.trim() || cleanGlbDisplayName(fileName),
          fileName,
          mimeType: entry.mimeType || 'model/gltf-binary',
          buffer,
          config: sanitizeExternalHairConfig({
            ...DEFAULT_EXTERNAL_HAIR_CONFIG,
            ...entry.config,
            enabled: true,
            activeId: entry.id,
            fileName,
          }),
          thumbnail: typeof entry.thumbnail === 'string' ? entry.thumbnail : '',
          createdAt: idx + 1,
          updatedAt: idx + 1,
          isBundled: true,
        };
      } catch {
        return null;
      }
    })
  );

  const records = settled.filter((r): r is StoredGlbHairRecord => r !== null);
  const validDefaultId =
    manifest.defaultHairId && records.some((r) => r.id === manifest.defaultHairId)
      ? manifest.defaultHairId
      : null;

  return { defaultHairId: validDefaultId, records };
}
