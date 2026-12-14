import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  RotateCw,
  Scissors,
  Smile,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LumiViewport, type LumiViewportHandle, type PresetViewOptions } from './studio/LumiViewport';
import type { MotionTestMode } from './studio/engine';
import {
  type HeadConfig,
  type HeadShapeId,
  HEAD_SHAPE_PRESETS,
  sanitizeHeadConfig,
} from './studio/headEngine';
import {
  type AccessoryConfig,
  DEFAULT_ACCESSORY_CONFIG,
  EMPTY_ACCESSORY_CONFIG,
  sanitizeAccessoryConfig,
} from './studio/accessoriesEngine';
import {
  type ExternalHairConfig,
  type LoadedExternalHairAsset,
  DEFAULT_EXTERNAL_HAIR_CONFIG,
  createAutoFittedExternalConfig,
  loadExternalHairFromBuffer,
  sanitizeExternalHairConfig,
  validateExternalHairFit,
} from './studio/gltfHairLoader';
import {
  type StoredGlbHairRecord,
  cleanGlbDisplayName,
  deleteStoredGlbHair,
  flushStoredGlbHairSync,
  listStoredGlbHairs,
  saveStoredGlbHair,
} from './studio/externalHairStorage';
import { getExternalHairThumbnail } from './studio/thumbnailRenderer';
import {
  BUNDLED_PERMANENT_CHARACTER,
  LEGACY_BUNDLED_HAIR_ID,
  STANDARD_MAIN_PRESET_ID,
  STANDARD_MAIN_PRESET_NAME,
  STANDARD_PRESET_SCHEMA_VERSION,
  loadBundledGlbHairRecords,
} from './studio/permanentCharacter';
import {
  buildCharacterProfileBundle,
  buildPermanentCharacterSourceZip,
  commitPermanentCharacterToSource,
  parseAndValidateCharacterProfileBundle,
  triggerFileDownload,
} from './studio/characterProfileBundle';
import {
  type StudioSessionSnapshot,
  type StudioViewKey,
  DEFAULT_CAMERA_SESSION,
  createDefaultStudioSession,
  flushStudioSessionToIdbSync,
  loadCustomPresetsFromIdb,
  loadLastStudioSession,
  loadStandardMainPresetFromStorage,
  saveCustomPresetsToIdb,
  saveStandardMainPresetToStorage,
  saveStudioSessionToIdb,
  saveStudioSessionToLocalSync,
} from './studio/sessionStorage';
import {
  type ExpressionKey,
  type EyeCustomConfig,
  type FaceStyleId,
  DEFAULT_EYE_CUSTOM_CONFIG,
  DEFAULT_FACE_STYLE,
  EXPRESSION_PRESETS,
  sanitizeEyeCustomConfig,
  sanitizeFaceStyle,
} from './studio/faceEngine';
import {
  HairCustomizerPanel,
  type CharacterPreset,
  type CustomizerTab,
  type ImportedGlbHairItem,
} from './components/HairCustomizerPanel';

const PRESETS_STORAGE_KEY = 'lumi_character_presets_v3';
const LEGACY_PRESETS_STORAGE_KEY = 'lumi_character_presets_v2';

const DEFAULT_STANDARD_PRESET: CharacterPreset = {
  id: STANDARD_MAIN_PRESET_ID,
  name: STANDARD_MAIN_PRESET_NAME,
  locked: true,
  schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
  updatedAt: 0,
  head: { ...BUNDLED_PERMANENT_CHARACTER.head },
  accessories: { ...BUNDLED_PERMANENT_CHARACTER.accessories },
  faceStyle: BUNDLED_PERMANENT_CHARACTER.faceStyle,
  eyeConfig: { ...BUNDLED_PERMANENT_CHARACTER.eyeConfig },
  gaze: { ...BUNDLED_PERMANENT_CHARACTER.gaze },
  autoBlink: BUNDLED_PERMANENT_CHARACTER.autoBlink,
  expression: BUNDLED_PERMANENT_CHARACTER.expression,
  skinColor: BUNDLED_PERMANENT_CHARACTER.skinColor,
  outfitStyle: BUNDLED_PERMANENT_CHARACTER.outfitStyle,
  bodyScale: { ...BUNDLED_PERMANENT_CHARACTER.bodyScale },
  externalConfig: { ...BUNDLED_PERMANENT_CHARACTER.externalConfig },
  glbRecord: null,
  motionMode: BUNDLED_PERMANENT_CHARACTER.motionMode,
  outlineOn: BUNDLED_PERMANENT_CHARACTER.outlineOn,
  showReference: BUNDLED_PERMANENT_CHARACTER.showReference,
  camera: {
    pos: [...DEFAULT_CAMERA_SESSION.pos],
    target: [...DEFAULT_CAMERA_SESSION.target],
    activeView: DEFAULT_CAMERA_SESSION.activeView,
  },
};

function buildPresetFromSnapshot(
  id: string,
  name: string,
  locked: boolean,
  snap: StudioSessionSnapshot,
  glbSource: StoredGlbHairRecord | null
): CharacterPreset {
  const hasGlb = Boolean(snap.externalConfig.enabled && snap.externalConfig.activeId);
  const clonedGlb: StoredGlbHairRecord | null =
    hasGlb && glbSource && glbSource.buffer.byteLength > 0
      ? {
          ...glbSource,
          buffer: glbSource.buffer.slice(0),
          config: sanitizeExternalHairConfig({
            ...snap.externalConfig,
            enabled: true,
            activeId: glbSource.id,
            fileName: glbSource.fileName,
          }),
        }
      : null;

  return {
    id,
    name,
    ...(locked ? { locked: true } : {}),
    schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
    updatedAt: Date.now(),
    head: sanitizeHeadConfig({ ...snap.head }),
    accessories: sanitizeAccessoryConfig({ ...snap.accessories }),
    faceStyle: sanitizeFaceStyle(snap.faceStyle),
    eyeConfig: sanitizeEyeCustomConfig({ ...snap.eyeConfig }),
    gaze: { ...snap.gaze },
    autoBlink: snap.autoBlink,
    expression: snap.expression,
    skinColor: snap.skinColor,
    outfitStyle: snap.outfitStyle,
    bodyScale: { ...snap.bodyScale },
    externalConfig: clonedGlb
      ? sanitizeExternalHairConfig({
          ...snap.externalConfig,
          enabled: true,
          activeId: clonedGlb.id,
          fileName: clonedGlb.fileName,
        })
      : { ...DEFAULT_EXTERNAL_HAIR_CONFIG },
    glbRecord: clonedGlb,
    motionMode: snap.motionMode,
    outlineOn: snap.outlineOn,
    showReference: snap.showReference,
    camera: {
      pos: [...snap.camera.pos],
      target: [...snap.camera.target],
      activeView: snap.camera.activeView,
    },
  };
}

function presetToSessionSnapshot(
  preset: CharacterPreset,
  base: StudioSessionSnapshot
): StudioSessionSnapshot {
  const cloned = clonePresetData(preset);
  return {
    ...base,
    updatedAt: preset.updatedAt ?? base.updatedAt,
    head: cloned.head,
    accessories: cloned.accessories,
    faceStyle: cloned.faceStyle,
    eyeConfig: cloned.eyeConfig,
    gaze: cloned.gaze,
    autoBlink: cloned.autoBlink,
    expression: cloned.expression,
    skinColor: cloned.skinColor,
    outfitStyle: cloned.outfitStyle,
    bodyScale: cloned.bodyScale,
    externalConfig: cloned.externalConfig
      ? sanitizeExternalHairConfig(cloned.externalConfig)
      : { ...DEFAULT_EXTERNAL_HAIR_CONFIG },
    motionMode: cloned.motionMode,
    outlineOn: cloned.outlineOn,
    showReference: cloned.showReference,
    editingImportedId: null,
    activePresetId: preset.id,
    camera: {
      pos: [...cloned.camera.pos],
      target: [...cloned.camera.target],
      activeView: cloned.camera.activeView,
    },
  };
}

function clonePresetData(p: CharacterPreset): {
  head: HeadConfig;
  accessories: AccessoryConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  expression: ExpressionKey;
  skinColor: string;
  outfitStyle: string;
  bodyScale: { x: number; y: number; z: number };
  externalConfig?: ExternalHairConfig;
  glbRecord: StoredGlbHairRecord | null;
  motionMode: MotionTestMode;
  outlineOn: boolean;
  showReference: boolean;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
    activeView: ViewKey | null;
  };
} {
  return {
    head: sanitizeHeadConfig({ ...p.head }),
    accessories: sanitizeAccessoryConfig({ ...p.accessories }),
    faceStyle: sanitizeFaceStyle(p.faceStyle),
    eyeConfig: sanitizeEyeCustomConfig(p.eyeConfig),
    gaze: p.gaze ? { ...p.gaze } : { x: 0, y: 0 },
    autoBlink: typeof p.autoBlink === 'boolean' ? p.autoBlink : true,
    expression: p.expression ?? 'netral',
    skinColor: p.skinColor ?? '#f4cab1',
    outfitStyle: p.outfitStyle ?? 'lumi_pastel_default',
    bodyScale: p.bodyScale ? { ...p.bodyScale } : { x: 1, y: 1, z: 1 },
    ...(p.externalConfig
      ? { externalConfig: sanitizeExternalHairConfig({ ...p.externalConfig }) }
      : {}),
    glbRecord: p.glbRecord
      ? {
          ...p.glbRecord,
          buffer: p.glbRecord.buffer.slice(0),
          config: sanitizeExternalHairConfig({ ...p.glbRecord.config }),
        }
      : null,
    motionMode: p.motionMode ?? 'idle',
    outlineOn: Boolean(p.outlineOn),
    showReference: Boolean(p.showReference),
    camera: p.camera
      ? {
          pos: [...p.camera.pos],
          target: [...p.camera.target],
          activeView: p.camera.activeView,
        }
      : {
          pos: [...DEFAULT_CAMERA_SESSION.pos],
          target: [...DEFAULT_CAMERA_SESSION.target],
          activeView: DEFAULT_CAMERA_SESSION.activeView,
        },
  };
}

function computeCameraHudMetrics(
  pos: [number, number, number],
  target: [number, number, number]
): { azimuthDeg: number; distance: number } {
  const dx = pos[0] - target[0];
  const dy = pos[1] - target[1];
  const dz = pos[2] - target[2];
  const distance = Number(Math.hypot(dx, dy, dz).toFixed(2));
  let az = (Math.atan2(dx, dz) * 180) / Math.PI;
  if (az < 0) az += 360;
  return { azimuthDeg: Math.round(az), distance };
}

function loadLocalCustomPresets(): CharacterPreset[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    window.localStorage.removeItem(LEGACY_PRESETS_STORAGE_KEY);
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    const custom: CharacterPreset[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.id === 'string' && !item.locked) {
            custom.push({
              id: item.id,
              name: String(item.name || 'Preset Karakter'),
              head: sanitizeHeadConfig(item.head),
              accessories: sanitizeAccessoryConfig(item.accessories),
              faceStyle: sanitizeFaceStyle(item.faceStyle),
              eyeConfig: sanitizeEyeCustomConfig(item.eyeConfig),
              ...(item.gaze ? { gaze: item.gaze } : {}),
              ...(typeof item.autoBlink === 'boolean' ? { autoBlink: item.autoBlink } : {}),
              ...(item.expression ? { expression: item.expression } : {}),
              ...(item.skinColor ? { skinColor: item.skinColor } : {}),
              ...(item.outfitStyle ? { outfitStyle: item.outfitStyle } : {}),
              ...(item.bodyScale ? { bodyScale: item.bodyScale } : {}),
              ...(item.externalConfig
                ? { externalConfig: sanitizeExternalHairConfig(item.externalConfig) }
                : {}),
              ...(item.motionMode ? { motionMode: item.motionMode } : {}),
              ...(typeof item.outlineOn === 'boolean' ? { outlineOn: item.outlineOn } : {}),
              ...(typeof item.showReference === 'boolean'
                ? { showReference: item.showReference }
                : {}),
              ...(item.camera ? { camera: item.camera } : {}),
            });
          }
        }
      }
    }
    return custom;
  } catch {
    return [];
  }
}

function loadSavedPresets(): CharacterPreset[] {
  return [DEFAULT_STANDARD_PRESET, ...loadLocalCustomPresets()];
}

function persistCustomPresetsLocal(allPresets: CharacterPreset[]) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const customOnly = allPresets
      .filter((p) => !p.locked)
      .map(({ glbRecord: _omitBinary, ...rest }) => rest);
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // ignore storage quota errors; IndexedDB remains primary persistence
  }
}

type ViewKey = StudioViewKey;

const CAMERA_VIEWS: Array<{
  key: ViewKey;
  label: string;
  azimuth: number;
  options?: PresetViewOptions;
}> = [
  { key: 'depan', label: 'Depan', azimuth: 0 },
  { key: 'samping_kiri', label: 'Samping Kiri', azimuth: Math.PI * 0.5 },
  { key: 'belakang', label: 'Belakang', azimuth: Math.PI },
  { key: 'samping_kanan', label: 'Samping Kanan', azimuth: -Math.PI * 0.5 },
  {
    key: 'closeup_wajah',
    label: 'Wajah & Rambut',
    azimuth: 0.06,
    options: { polarRad: Math.PI * 0.475, distance: 1.95, target: [0, 2.66, 0.05] },
  },
  {
    key: 'closeup_outfit',
    label: 'Detail Outfit',
    azimuth: 0.22,
    options: { polarRad: Math.PI * 0.475, distance: 2.65, target: [0, 1.28, 0.06] },
  },
];

const MOTION_MODES: Array<{ key: MotionTestMode; label: string }> = [
  { key: 'idle', label: 'Diam' },
  { key: 'turn_head', label: 'Menoleh' },
  { key: 'walk', label: 'Jalan' },
  { key: 'run', label: 'Lari' },
  { key: 'jump', label: 'Lompat' },
];

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export default function App() {
  const viewportRef = useRef<LumiViewportHandle | null>(null);
  const [sessionRestored, setSessionRestored] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const [head, setHead] = useState<HeadConfig>(() => ({ ...BUNDLED_PERMANENT_CHARACTER.head }));
  const [accessories, setAccessories] = useState<AccessoryConfig>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.accessories,
  }));
  const [faceStyle, setFaceStyle] = useState<FaceStyleId>(
    BUNDLED_PERMANENT_CHARACTER.faceStyle ?? DEFAULT_FACE_STYLE
  );
  const [eyeConfig, setEyeConfig] = useState<EyeCustomConfig>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.eyeConfig,
  }));
  const [gaze, setGaze] = useState<{ x: number; y: number }>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.gaze,
  }));
  const [autoBlink, setAutoBlink] = useState(BUNDLED_PERMANENT_CHARACTER.autoBlink);
  const [skinColor, setSkinColor] = useState(BUNDLED_PERMANENT_CHARACTER.skinColor);
  const [outfitStyle, setOutfitStyle] = useState(BUNDLED_PERMANENT_CHARACTER.outfitStyle);
  const [bodyScale, setBodyScale] = useState(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.bodyScale,
  }));

  const [externalConfig, setExternalConfig] = useState<ExternalHairConfig>(() => ({
    ...BUNDLED_PERMANENT_CHARACTER.externalConfig,
  }));
  const [externalAsset, setExternalAsset] = useState<LoadedExternalHairAsset | null>(null);
  const [storedHairs, setStoredHairs] = useState<StoredGlbHairRecord[]>([]);
  const [editingImportedId, setEditingImportedId] = useState<string | null>(null);
  const [importedSavedNotice, setImportedSavedNotice] = useState(false);
  const [externalLoading, setExternalLoading] = useState(false);
  const [externalError, setExternalError] = useState<string | null>(null);
  const assetCacheRef = useRef<Map<string, LoadedExternalHairAsset>>(new Map());
  const bundledRecordsRef = useRef<StoredGlbHairRecord[]>([]);

  const [presets, setPresets] = useState<CharacterPreset[]>(loadSavedPresets);
  const [activePresetId, setActivePresetId] = useState<string | null>(STANDARD_MAIN_PRESET_ID);
  const [hairPanelOpen, setHairPanelOpen] = useState(false);
  const [customizerTab, setCustomizerTab] = useState<CustomizerTab>('face');
  const [appliedNotice, setAppliedNotice] = useState(false);
  const [standardPresetNotice, setStandardPresetNotice] = useState(false);
  const [profileTransferNotice, setProfileTransferNotice] = useState<string | null>(null);
  const [profileTransferError, setProfileTransferError] = useState<string | null>(null);
  const [profileImporting, setProfileImporting] = useState(false);

  const initialCamHud = computeCameraHudMetrics(
    DEFAULT_CAMERA_SESSION.pos,
    DEFAULT_CAMERA_SESSION.target
  );
  const [ready, setReady] = useState(false);
  const [azimuthDeg, setAzimuthDeg] = useState(initialCamHud.azimuthDeg);
  const [distance, setDistance] = useState(initialCamHud.distance);
  const [activeView, setActiveView] = useState<ViewKey | null>(DEFAULT_CAMERA_SESSION.activeView);
  const [cameraPose, setCameraPose] = useState<{
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    pos: [...DEFAULT_CAMERA_SESSION.pos],
    target: [...DEFAULT_CAMERA_SESSION.target],
  });
  const [expression, setExpression] = useState<ExpressionKey>(
    BUNDLED_PERMANENT_CHARACTER.expression
  );
  const [motionMode, setMotionMode] = useState<MotionTestMode>(
    BUNDLED_PERMANENT_CHARACTER.motionMode
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const isMountedRef = useRef(true);
  const canAutoSaveRef = useRef(false);
  const skipFirstEffectSaveRef = useRef(true);
  const idbSaveTimerRef = useRef(0);
  const glbConfigSyncTimerRef = useRef(0);
  const pendingSessionDebounceRef = useRef(false);
  const pendingGlbDebounceRef = useRef(false);
  const pendingIdbTxCountRef = useRef(0);
  const lastTxFailedRef = useRef(false);
  const latestSnapshotRef = useRef<StudioSessionSnapshot>(createDefaultStudioSession());
  const storedHairsRef = useRef<StoredGlbHairRecord[]>([]);
  storedHairsRef.current = storedHairs;

  const refreshSaveStatus = useCallback(() => {
    if (!isMountedRef.current) return;
    if (lastTxFailedRef.current) {
      setSaveStatus('error');
      return;
    }
    if (
      pendingSessionDebounceRef.current ||
      pendingGlbDebounceRef.current ||
      pendingIdbTxCountRef.current > 0
    ) {
      setSaveStatus('saving');
    } else {
      setSaveStatus('saved');
    }
  }, []);

  const trackIdbWrite = useCallback(
    async <T,>(op: () => Promise<T>): Promise<T> => {
      lastTxFailedRef.current = false;
      pendingIdbTxCountRef.current += 1;
      refreshSaveStatus();
      try {
        return await op();
      } catch (err) {
        lastTxFailedRef.current = true;
        throw err;
      } finally {
        pendingIdbTxCountRef.current = Math.max(0, pendingIdbTxCountRef.current - 1);
        refreshSaveStatus();
      }
    },
    [refreshSaveStatus]
  );

  const flushActiveGlbRecordNow = useCallback(
    (cfg: ExternalHairConfig, syncImmediately = false) => {
      if (!cfg.enabled || !cfg.activeId) return;
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingGlbDebounceRef.current = false;
      const rec = storedHairsRef.current.find((r) => r.id === cfg.activeId);
      if (!rec) {
        refreshSaveStatus();
        return;
      }
      const updatedRecord: StoredGlbHairRecord = {
        ...rec,
        config: sanitizeExternalHairConfig({
          ...cfg,
          enabled: true,
          activeId: rec.id,
          fileName: rec.fileName,
        }),
        updatedAt: Date.now(),
      };
      storedHairsRef.current = storedHairsRef.current.map((r) =>
        r.id === rec.id ? updatedRecord : r
      );
      setStoredHairs(storedHairsRef.current);
      void trackIdbWrite(() =>
        syncImmediately ? flushStoredGlbHairSync(updatedRecord) : saveStoredGlbHair(updatedRecord)
      ).catch(() => {});
    },
    [refreshSaveStatus, trackIdbWrite]
  );

  const pushAppearance = useCallback(
    (
      nextHead: HeadConfig,
      nextAcc: AccessoryConfig,
      nextExtCfg: ExternalHairConfig,
      nextExtAsset: LoadedExternalHairAsset | null
    ) => {
      viewportRef.current?.setAppearance(nextHead, nextAcc, {
        asset: nextExtAsset,
        config: nextExtCfg,
      });
    },
    []
  );

  const getOrLoadCachedAsset = useCallback(
    async (record: StoredGlbHairRecord): Promise<LoadedExternalHairAsset> => {
      const existing = assetCacheRef.current.get(record.id);
      if (existing) return existing;
      const loaded = await loadExternalHairFromBuffer(record.buffer.slice(0), record.fileName);
      assetCacheRef.current.set(record.id, loaded);
      return loaded;
    },
    []
  );

  // Dispose all cached Three.js GLB assets on app unmount
  useEffect(() => {
    const cache = assetCacheRef.current;
    return () => {
      cache.forEach((asset) => asset.dispose());
      cache.clear();
    };
  }, []);

  // Restore last session, presets & GLB assets BEFORE mounting LumiViewport
  useEffect(() => {
    let cancelled = false;
    isMountedRef.current = true;

    (async () => {
      const [
        { snapshot, hasPersistedSession },
        initialRecords,
        idbCustomPresets,
        storedStandardPreset,
        bundledResult,
      ] = await Promise.all([
        loadLastStudioSession(),
        listStoredGlbHairs(),
        loadCustomPresetsFromIdb(),
        loadStandardMainPresetFromStorage(),
        loadBundledGlbHairRecords(),
      ]);
      if (cancelled) return;

      // Purge any leftover legacy synthetic bundled hair record if present
      const hadLegacyBundled = initialRecords.some((r) => r.id === LEGACY_BUNDLED_HAIR_ID);
      let records = initialRecords.filter((r) => r.id !== LEGACY_BUNDLED_HAIR_ID);
      if (hadLegacyBundled) {
        void deleteStoredGlbHair(LEGACY_BUNDLED_HAIR_ID).catch(() => {});
      }

      const storedHadLegacy =
        storedStandardPreset?.externalConfig?.activeId === LEGACY_BUNDLED_HAIR_ID ||
        storedStandardPreset?.glbRecord?.id === LEGACY_BUNDLED_HAIR_ID;
      const validStoredStandard =
        storedStandardPreset && !storedHadLegacy ? storedStandardPreset : null;

      const needsSourceStandardUpgrade =
        !validStoredStandard ||
        (validStoredStandard.schemaVersion ?? 1) < STANDARD_PRESET_SCHEMA_VERSION ||
        (Boolean(bundledResult.defaultHairId) && !validStoredStandard.externalConfig?.enabled);

      bundledRecordsRef.current = bundledResult.records;

      // Merge any project-bundled GLB hairs declared in /assets/hair/manifest.json
      if (bundledResult.records.length > 0) {
        const byId = new Map<string, StoredGlbHairRecord>();
        for (const rec of records) byId.set(rec.id, rec);
        for (const bundledRec of bundledResult.records) {
          if (!byId.has(bundledRec.id) || needsSourceStandardUpgrade) {
            byId.set(bundledRec.id, bundledRec);
            void saveStoredGlbHair(bundledRec).catch(() => {});
          }
        }
        records = Array.from(byId.values());
      }

      // Priority:
      // 1. Auto-Saved last session (hasPersistedSession === true)
      // 2. Locked automatic "Lumi - Standar Utama" preset (validStoredStandard)
      // 3. Clean studio defaults (+ bundled manifest defaultHairId if provided)
      const usedStandardFallback = Boolean(!hasPersistedSession && validStoredStandard);
      let baseSnapshot =
        usedStandardFallback && validStoredStandard
          ? presetToSessionSnapshot(validStoredStandard, snapshot)
          : snapshot;

      if (!hasPersistedSession && !usedStandardFallback && bundledResult.defaultHairId) {
        const bundledDefault = records.find((r) => r.id === bundledResult.defaultHairId);
        if (bundledDefault) {
          const sourceExtCfg =
            BUNDLED_PERMANENT_CHARACTER.externalConfig.enabled &&
            BUNDLED_PERMANENT_CHARACTER.externalConfig.activeId === bundledDefault.id
              ? BUNDLED_PERMANENT_CHARACTER.externalConfig
              : bundledDefault.config;
          baseSnapshot = {
            ...baseSnapshot,
            externalConfig: sanitizeExternalHairConfig({
              ...sourceExtCfg,
              enabled: true,
              activeId: bundledDefault.id,
              fileName: bundledDefault.fileName,
            }),
          };
        }
      }

      let restoredAsset: LoadedExternalHairAsset | null = null;
      let restoredExtCfg: ExternalHairConfig = baseSnapshot.externalConfig;
      let restoredAcc: AccessoryConfig = sanitizeAccessoryConfig(baseSnapshot.accessories);
      let activeGlbRecord: StoredGlbHairRecord | null = null;

      if (
        baseSnapshot.externalConfig.enabled &&
        baseSnapshot.externalConfig.activeId &&
        baseSnapshot.externalConfig.activeId !== LEGACY_BUNDLED_HAIR_ID
      ) {
        let target = records.find((r) => r.id === baseSnapshot.externalConfig.activeId);
        if (
          !target &&
          validStoredStandard?.glbRecord &&
          validStoredStandard.glbRecord.id === baseSnapshot.externalConfig.activeId
        ) {
          target = validStoredStandard.glbRecord;
          records = [...records, target];
          void saveStoredGlbHair(target).catch(() => {});
        }
        if (target) {
          try {
            restoredAsset = await getOrLoadCachedAsset(target);
            if (cancelled) return;
            const preferRecordConfig =
              target.updatedAt > baseSnapshot.updatedAt && target.config.activeId === target.id;
            restoredExtCfg = sanitizeExternalHairConfig({
              ...(preferRecordConfig ? target.config : baseSnapshot.externalConfig),
              enabled: true,
              activeId: target.id,
              fileName: target.fileName,
            });
            if (!target.thumbnail) {
              const generatedThumb = getExternalHairThumbnail(
                baseSnapshot.head,
                restoredAsset,
                restoredExtCfg
              );
              if (generatedThumb) {
                const targetId = target.id;
                const thumbUpdated = { ...target, thumbnail: generatedThumb };
                records = records.map((r) => (r.id === targetId ? thumbUpdated : r));
                target = thumbUpdated;
              }
            }
            activeGlbRecord = target;
          } catch {
            restoredAsset = null;
            restoredExtCfg = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
          }
        } else {
          restoredExtCfg = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
        }
      } else if (baseSnapshot.externalConfig.activeId === LEGACY_BUNDLED_HAIR_ID) {
        restoredExtCfg = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
        restoredAcc = { ...DEFAULT_ACCESSORY_CONFIG };
      }

      storedHairsRef.current = records;
      setStoredHairs(records);

      const validEditingId =
        baseSnapshot.editingImportedId &&
        records.some((r) => r.id === baseSnapshot.editingImportedId)
          ? baseSnapshot.editingImportedId
          : null;

      const baseRestored: StudioSessionSnapshot = {
        ...baseSnapshot,
        accessories: restoredAcc,
        externalConfig: restoredExtCfg,
        editingImportedId: validEditingId,
      };

      // Resolve source-code bundled GLB asset if manifest specifies a default hair
      const sourceDefaultGlb = bundledResult.defaultHairId
        ? bundledResult.records.find((r) => r.id === bundledResult.defaultHairId) ??
          records.find((r) => r.id === bundledResult.defaultHairId) ??
          null
        : null;

      let resolvedStandardPreset: CharacterPreset;
      if (!bundledResult.defaultHairId && activeGlbRecord && baseRestored.externalConfig.enabled) {
        // Live Preview currently has an active GLB hair while source assets haven't bundled it yet:
        // keep Preview intact and use it directly as Lumi - Standar Utama + auto-commit to source code.
        resolvedStandardPreset = buildPresetFromSnapshot(
          STANDARD_MAIN_PRESET_ID,
          STANDARD_MAIN_PRESET_NAME,
          true,
          baseRestored,
          activeGlbRecord
        );
        void saveStandardMainPresetToStorage(resolvedStandardPreset).catch(() => {});
        void commitPermanentCharacterToSource(baseRestored, activeGlbRecord).then((res) => {
          if (cancelled || !res.persistedToSource || typeof res.schemaVersion !== 'number') return;
          const syncedPreset: CharacterPreset = {
            ...resolvedStandardPreset,
            schemaVersion: res.schemaVersion,
          };
          void saveStandardMainPresetToStorage(syncedPreset).catch(() => {});
          setPresets((prev) =>
            prev.map((p) => (p.id === STANDARD_MAIN_PRESET_ID ? syncedPreset : p))
          );
        });
      } else if (needsSourceStandardUpgrade) {
        const sourceStdBase = createDefaultStudioSession();
        const sourceStdExt =
          sourceDefaultGlb &&
          sourceStdBase.externalConfig.enabled &&
          sourceStdBase.externalConfig.activeId === sourceDefaultGlb.id
            ? sourceStdBase.externalConfig
            : sourceDefaultGlb
            ? sanitizeExternalHairConfig({
                ...sourceDefaultGlb.config,
                enabled: true,
                activeId: sourceDefaultGlb.id,
                fileName: sourceDefaultGlb.fileName,
              })
            : sourceStdBase.externalConfig;
        const sourceStdSnap: StudioSessionSnapshot = {
          ...sourceStdBase,
          externalConfig: sourceStdExt,
        };
        resolvedStandardPreset = buildPresetFromSnapshot(
          STANDARD_MAIN_PRESET_ID,
          STANDARD_MAIN_PRESET_NAME,
          true,
          sourceStdSnap,
          sourceDefaultGlb
        );
        void saveStandardMainPresetToStorage(resolvedStandardPreset).catch(() => {});
      } else {
        resolvedStandardPreset = validStoredStandard;
      }

      // Sync active preview to authoritative source standard when bundled permanent hair exists and:
      // - no prior user session exists, OR
      // - active preset is Lumi - Standar Utama during a source schema upgrade, OR
      // - persisted browser session was saved under an older schema without custom user hair
      const sessionSourceVer =
        typeof baseSnapshot.sourceSchemaVersion === 'number' ? baseSnapshot.sourceSchemaVersion : 5;
      const sessionNeedsBundledHairUpgrade =
        sessionSourceVer < STANDARD_PRESET_SCHEMA_VERSION &&
        (!baseSnapshot.externalConfig.enabled ||
          baseSnapshot.externalConfig.activeId === LEGACY_BUNDLED_HAIR_ID ||
          baseSnapshot.externalConfig.activeId === bundledResult.defaultHairId);

      const shouldSyncActiveToSourceStandard =
        Boolean(bundledResult.defaultHairId) &&
        (!hasPersistedSession ||
          (needsSourceStandardUpgrade &&
            (baseSnapshot.activePresetId === STANDARD_MAIN_PRESET_ID ||
              sessionNeedsBundledHairUpgrade)) ||
          sessionNeedsBundledHairUpgrade);

      let finalRestored: StudioSessionSnapshot = {
        ...baseRestored,
        sourceSchemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
        activePresetId: baseRestored.activePresetId ?? STANDARD_MAIN_PRESET_ID,
      };

      if (shouldSyncActiveToSourceStandard) {
        const syncedSnap = presetToSessionSnapshot(resolvedStandardPreset, finalRestored);
        let syncedAsset: LoadedExternalHairAsset | null = null;
        let syncedExt = syncedSnap.externalConfig;
        if (syncedExt.enabled && syncedExt.activeId) {
          const targetRec =
            records.find((r) => r.id === syncedExt.activeId) ??
            resolvedStandardPreset.glbRecord ??
            sourceDefaultGlb ??
            null;
          if (targetRec) {
            try {
              syncedAsset = await getOrLoadCachedAsset(targetRec);
            } catch {
              syncedAsset = null;
              syncedExt = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
            }
          } else {
            syncedExt = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
          }
        }
        restoredAsset = syncedAsset;
        finalRestored = {
          ...syncedSnap,
          sourceSchemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
          externalConfig: syncedExt,
          activePresetId: STANDARD_MAIN_PRESET_ID,
        };
      }

      const camHud = computeCameraHudMetrics(finalRestored.camera.pos, finalRestored.camera.target);

      latestSnapshotRef.current = finalRestored;
      if (
        shouldSyncActiveToSourceStandard ||
        (finalRestored.activePresetId !== baseRestored.activePresetId && hasPersistedSession)
      ) {
        saveStudioSessionToLocalSync(finalRestored);
        void saveStudioSessionToIdb(finalRestored).catch(() => {});
      }

      // Merge custom presets across IndexedDB and localStorage
      const mergedCustomMap = new Map<string, CharacterPreset>();
      for (const p of loadLocalCustomPresets()) {
        mergedCustomMap.set(p.id, p);
      }
      for (const p of idbCustomPresets) {
        mergedCustomMap.set(p.id, p);
      }
      const nextPresetList = [
        resolvedStandardPreset,
        ...Array.from(mergedCustomMap.values()),
      ];
      setPresets(nextPresetList);
      persistCustomPresetsLocal(nextPresetList);

      setHead(finalRestored.head);
      setAccessories(finalRestored.accessories);
      setFaceStyle(finalRestored.faceStyle);
      setEyeConfig(finalRestored.eyeConfig);
      setGaze(finalRestored.gaze);
      setAutoBlink(finalRestored.autoBlink);
      setSkinColor(finalRestored.skinColor);
      setOutfitStyle(finalRestored.outfitStyle);
      setBodyScale(finalRestored.bodyScale);
      setExternalConfig(finalRestored.externalConfig);
      setExternalAsset(restoredAsset);
      setEditingImportedId(finalRestored.editingImportedId);
      setActivePresetId(finalRestored.activePresetId);
      setMotionMode(finalRestored.motionMode);
      setDockCollapsed(finalRestored.dockCollapsed);
      setHairPanelOpen(finalRestored.hairPanelOpen);
      setCustomizerTab(finalRestored.customizerTab);
      setActiveView(finalRestored.camera.activeView);
      setCameraPose({
        pos: [...finalRestored.camera.pos],
        target: [...finalRestored.camera.target],
      });
      setAzimuthDeg(camHud.azimuthDeg);
      setDistance(camHud.distance);
      setExpression(finalRestored.expression);

      if (hasPersistedSession || usedStandardFallback) {
        setSaveStatus('saved');
      }

      skipFirstEffectSaveRef.current = true;
      canAutoSaveRef.current = true;
      setSessionRestored(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [getOrLoadCachedAsset]);

  // Unified Auto-Save effect whenever any studio, character, or camera setting changes
  useEffect(() => {
    if (!sessionRestored || !canAutoSaveRef.current) return;

    const snapshot: StudioSessionSnapshot = {
      version: 3,
      sourceSchemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
      updatedAt: Date.now(),
      head,
      accessories,
      faceStyle,
      eyeConfig,
      gaze,
      autoBlink,
      expression,
      externalConfig,
      skinColor,
      outfitStyle,
      bodyScale,
      motionMode,
      outlineOn: false,
      showReference: false,
      dockCollapsed,
      hairPanelOpen,
      customizerTab,
      editingImportedId,
      activePresetId,
      camera: {
        pos: [...cameraPose.pos],
        target: [...cameraPose.target],
        activeView,
      },
    };
    latestSnapshotRef.current = snapshot;

    if (skipFirstEffectSaveRef.current) {
      skipFirstEffectSaveRef.current = false;
      return;
    }

    lastTxFailedRef.current = false;
    pendingSessionDebounceRef.current = true;
    if (externalConfig.enabled && externalConfig.activeId) {
      pendingGlbDebounceRef.current = true;
    }
    refreshSaveStatus();

    // Best-effort synchronous localStorage mirror (IndexedDB is authoritative)
    saveStudioSessionToLocalSync(snapshot);

    window.clearTimeout(idbSaveTimerRef.current);
    idbSaveTimerRef.current = window.setTimeout(() => {
      pendingSessionDebounceRef.current = false;
      void trackIdbWrite(() => saveStudioSessionToIdb(snapshot)).catch(() => {});
    }, 60);

    // Keep per-GLB record config synced automatically into IndexedDB when GLB transform changes
    if (externalConfig.enabled && externalConfig.activeId) {
      const activeId = externalConfig.activeId;
      window.clearTimeout(glbConfigSyncTimerRef.current);
      glbConfigSyncTimerRef.current = window.setTimeout(() => {
        pendingGlbDebounceRef.current = false;
        const rec = storedHairsRef.current.find((r) => r.id === activeId);
        if (!rec) {
          refreshSaveStatus();
          return;
        }
        const updatedRec: StoredGlbHairRecord = {
          ...rec,
          config: sanitizeExternalHairConfig({
            ...externalConfig,
            enabled: true,
            activeId: rec.id,
            fileName: rec.fileName,
          }),
          updatedAt: Date.now(),
        };
        storedHairsRef.current = storedHairsRef.current.map((r) =>
          r.id === rec.id ? updatedRec : r
        );
        void trackIdbWrite(() => saveStoredGlbHair(updatedRec)).catch(() => {});
      }, 180);
    }
  }, [
    sessionRestored,
    head,
    accessories,
    faceStyle,
    eyeConfig,
    gaze,
    autoBlink,
    expression,
    externalConfig,
    skinColor,
    outfitStyle,
    bodyScale,
    motionMode,
    dockCollapsed,
    hairPanelOpen,
    customizerTab,
    editingImportedId,
    activePresetId,
    cameraPose,
    activeView,
    refreshSaveStatus,
    trackIdbWrite,
  ]);

  const commitSessionSnapshotNow = useCallback(
    (patch: Partial<StudioSessionSnapshot>) => {
      if (!canAutoSaveRef.current) return;
      window.clearTimeout(idbSaveTimerRef.current);
      pendingSessionDebounceRef.current = false;
      const liveCam = viewportRef.current?.getCameraPose();
      const base = latestSnapshotRef.current;
      const nextSnap: StudioSessionSnapshot = {
        ...base,
        ...patch,
        updatedAt: Date.now(),
        camera: patch.camera ?? {
          ...base.camera,
          pos: liveCam ? liveCam.pos : base.camera.pos,
          target: liveCam ? liveCam.target : base.camera.target,
        },
      };
      latestSnapshotRef.current = nextSnap;
      saveStudioSessionToLocalSync(nextSnap);
      void trackIdbWrite(() => saveStudioSessionToIdb(nextSnap)).catch(() => {});
    },
    [trackIdbWrite]
  );

  // Flush latest state synchronously on tab/preview switch, pagehide, beforeunload, or React unmount
  useEffect(() => {
    const flushNow = () => {
      if (!canAutoSaveRef.current) return;
      window.clearTimeout(idbSaveTimerRef.current);
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingSessionDebounceRef.current = false;
      pendingGlbDebounceRef.current = false;

      const liveCam = viewportRef.current?.getCameraPose();
      const current = latestSnapshotRef.current;
      const flushed: StudioSessionSnapshot = {
        ...current,
        updatedAt: Date.now(),
        camera: {
          ...current.camera,
          pos: liveCam ? liveCam.pos : current.camera.pos,
          target: liveCam ? liveCam.target : current.camera.target,
        },
      };
      latestSnapshotRef.current = flushed;
      saveStudioSessionToLocalSync(flushed);
      void trackIdbWrite(() => flushStudioSessionToIdbSync(flushed)).catch(() => {});

      if (flushed.externalConfig.enabled && flushed.externalConfig.activeId) {
        flushActiveGlbRecordNow(flushed.externalConfig, true);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };

    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      flushNow();
      isMountedRef.current = false;
      window.clearTimeout(idbSaveTimerRef.current);
      window.clearTimeout(glbConfigSyncTimerRef.current);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushActiveGlbRecordNow, trackIdbWrite]);

  const handleCameraChange = useCallback((az: number, dist: number) => {
    setAzimuthDeg(az);
    setDistance(dist);
  }, []);

  const handleCameraPoseChange = useCallback(
    (
      pos: [number, number, number],
      target: [number, number, number],
      isUserAdjustment?: boolean
    ) => {
      setCameraPose((prev) => {
        if (
          prev.pos[0] === pos[0] &&
          prev.pos[1] === pos[1] &&
          prev.pos[2] === pos[2] &&
          prev.target[0] === target[0] &&
          prev.target[1] === target[1] &&
          prev.target[2] === target[2]
        ) {
          return prev;
        }
        return { pos, target };
      });
      if (isUserAdjustment) {
        setActiveView(null);
      }
    },
    []
  );

  const handleHeadChange = (next: HeadConfig) => {
    setHead(next);
    setActivePresetId(null);
    pushAppearance(next, accessories, externalConfig, externalAsset);
  };

  const handleSelectHeadPreset = (shape: HeadShapeId) => {
    const found = HEAD_SHAPE_PRESETS.find((p) => p.id === shape);
    if (!found) return;
    const nextHead = { ...found.config };
    setHead(nextHead);
    setActivePresetId(null);
    pushAppearance(nextHead, accessories, externalConfig, externalAsset);
  };

  const handleUnequipExternalHair = () => {
    if (externalConfig.enabled && externalConfig.activeId) {
      flushActiveGlbRecordNow(externalConfig, false);
    }
    const nextExt: ExternalHairConfig = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
    setExternalAsset(null);
    setExternalConfig(nextExt);
    setEditingImportedId(null);
    setActivePresetId(null);
    pushAppearance(head, accessories, nextExt, null);
    commitSessionSnapshotNow({
      externalConfig: nextExt,
      editingImportedId: null,
      activePresetId: null,
    });
  };

  const handleAccessoriesChange = (next: AccessoryConfig) => {
    setAccessories(next);
    setActivePresetId(null);
    pushAppearance(head, next, externalConfig, externalAsset);
  };

  const handleExternalConfigChange = (next: ExternalHairConfig) => {
    const sanitized = sanitizeExternalHairConfig(next);
    setExternalConfig(sanitized);
    if (sanitized.activeId) {
      const updatedList = storedHairsRef.current.map((item) =>
        item.id === sanitized.activeId ? { ...item, config: sanitized } : item
      );
      storedHairsRef.current = updatedList;
      setStoredHairs(updatedList);
    }
    pushAppearance(head, accessories, sanitized, externalAsset);
  };

  const handleUploadExternalFile = async (file: File) => {
    if (externalConfig.enabled && externalConfig.activeId) {
      flushActiveGlbRecordNow(externalConfig, false);
    }
    setExternalLoading(true);
    setExternalError(null);
    try {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
        throw new Error('Format file harus .glb atau .gltf.');
      }
      const buffer = await file.arrayBuffer();
      const loaded = await loadExternalHairFromBuffer(buffer.slice(0), file.name);
      const id = `glb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const autoCfg = createAutoFittedExternalConfig(
        {
          enabled: true,
          activeId: id,
          fileName: file.name,
        },
        loaded
      );
      const thumbnail = getExternalHairThumbnail(head, loaded, autoCfg);
      const now = Date.now();
      const record: StoredGlbHairRecord = {
        id,
        name: cleanGlbDisplayName(file.name),
        fileName: file.name,
        mimeType: file.type || 'model/gltf-binary',
        buffer,
        config: autoCfg,
        thumbnail,
        createdAt: now,
        updatedAt: now,
      };

      await trackIdbWrite(() => saveStoredGlbHair(record));
      assetCacheRef.current.set(id, loaded);

      // Automatically disable all previous procedural hair & accessories (zero stacking)
      const clearedAcc: AccessoryConfig = { ...EMPTY_ACCESSORY_CONFIG };
      const nextStored = [...storedHairsRef.current, record];
      storedHairsRef.current = nextStored;
      setAccessories(clearedAcc);
      setStoredHairs(nextStored);
      setExternalAsset(loaded);
      setExternalConfig(autoCfg);
      setEditingImportedId(null);
      setActivePresetId(null);
      pushAppearance(head, clearedAcc, autoCfg, loaded);
      commitSessionSnapshotNow({
        accessories: clearedAcc,
        externalConfig: autoCfg,
        editingImportedId: null,
        activePresetId: null,
      });
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal memuat aset rambut 3D.');
    } finally {
      setExternalLoading(false);
    }
  };

  const handleSelectImportedHair = async (id: string) => {
    if (externalConfig.enabled && externalConfig.activeId && externalConfig.activeId !== id) {
      flushActiveGlbRecordNow(externalConfig, false);
    }
    const record = storedHairsRef.current.find((item) => item.id === id);
    if (!record) return;
    setExternalLoading(true);
    setExternalError(null);
    try {
      const loaded = await getOrLoadCachedAsset(record);
      const clearedAcc: AccessoryConfig = { ...EMPTY_ACCESSORY_CONFIG };
      const nextCfg = sanitizeExternalHairConfig({
        ...record.config,
        enabled: true,
        activeId: record.id,
        fileName: record.fileName,
      });
      setAccessories(clearedAcc);
      setExternalAsset(loaded);
      setExternalConfig(nextCfg);
      setActivePresetId(null);
      pushAppearance(head, clearedAcc, nextCfg, loaded);
      commitSessionSnapshotNow({
        accessories: clearedAcc,
        externalConfig: nextCfg,
        activePresetId: null,
      });
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal memuat rambut tersimpan.');
    } finally {
      setExternalLoading(false);
    }
  };

  const handleStartEditImportedHair = async (id: string) => {
    if (!externalConfig.enabled || externalConfig.activeId !== id) {
      await handleSelectImportedHair(id);
    }
    setEditingImportedId(id);
  };

  const handleAutoFitExternalHair = () => {
    if (!externalAsset || !externalConfig.activeId) return;
    const fitted = createAutoFittedExternalConfig(
      {
        enabled: true,
        activeId: externalConfig.activeId,
        fileName: externalConfig.fileName,
        materialMode: externalConfig.materialMode,
        color: externalConfig.color,
        roughness: externalConfig.roughness,
        metalness: externalConfig.metalness,
      },
      externalAsset
    );
    const prevValidation = validateExternalHairFit(externalAsset, externalConfig, head);
    const nextValidation = validateExternalHairFit(externalAsset, fitted, head);
    if (prevValidation.score > nextValidation.score && prevValidation.score >= 85) {
      setExternalError('Pengaturan rambut saat ini dipertahankan karena sudah lebih pas.');
      return;
    }
    setExternalError(null);
    handleExternalConfigChange(fitted);
  };

  const handleResetExternalTransform = () => {
    if (!externalConfig.activeId) return;
    const resetCfg = createAutoFittedExternalConfig(
      {
        enabled: true,
        activeId: externalConfig.activeId,
        fileName: externalConfig.fileName,
        materialMode: externalConfig.materialMode,
        color: externalConfig.color,
        roughness: externalConfig.roughness,
        metalness: externalConfig.metalness,
      },
      externalAsset
    );
    handleExternalConfigChange(resetCfg);
  };

  const handleSaveExternalSettings = async () => {
    const targetId = editingImportedId ?? externalConfig.activeId;
    if (!targetId) return;
    const existing = storedHairsRef.current.find((r) => r.id === targetId);
    if (!existing) return;

    try {
      const asset = await getOrLoadCachedAsset(existing);
      const nextCfg = sanitizeExternalHairConfig({
        ...externalConfig,
        enabled: true,
        activeId: targetId,
        fileName: existing.fileName,
      });
      const updatedThumb = getExternalHairThumbnail(head, asset, nextCfg);
      const updatedRecord: StoredGlbHairRecord = {
        ...existing,
        config: nextCfg,
        thumbnail: updatedThumb,
        updatedAt: Date.now(),
      };
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingGlbDebounceRef.current = false;
      await trackIdbWrite(() => saveStoredGlbHair(updatedRecord));
      const updatedList = storedHairsRef.current.map((r) =>
        r.id === targetId ? updatedRecord : r
      );
      storedHairsRef.current = updatedList;
      setStoredHairs(updatedList);
      commitSessionSnapshotNow({ externalConfig: nextCfg });
      setImportedSavedNotice(true);
      window.setTimeout(() => setImportedSavedNotice(false), 1600);
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan rambut.');
    }
  };

  const handleRenameImportedHair = async (id: string, nextName: string) => {
    const existing = storedHairsRef.current.find((r) => r.id === id);
    if (!existing) return;
    const updatedRecord: StoredGlbHairRecord = {
      ...existing,
      name: nextName,
      updatedAt: Date.now(),
    };
    try {
      await trackIdbWrite(() => saveStoredGlbHair(updatedRecord));
      const updatedList = storedHairsRef.current.map((r) => (r.id === id ? updatedRecord : r));
      storedHairsRef.current = updatedList;
      setStoredHairs(updatedList);
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal mengganti nama rambut.');
    }
  };

  const handleDeleteImportedHair = async (id: string) => {
    if (externalConfig.activeId === id) {
      window.clearTimeout(glbConfigSyncTimerRef.current);
      pendingGlbDebounceRef.current = false;
    }
    try {
      await trackIdbWrite(() => deleteStoredGlbHair(id));
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Gagal menghapus rambut dari penyimpanan.');
      return;
    }

    const cached = assetCacheRef.current.get(id);
    if (cached) {
      cached.dispose();
      assetCacheRef.current.delete(id);
    }

    const nextStored = storedHairsRef.current.filter((r) => r.id !== id);
    storedHairsRef.current = nextStored;
    setStoredHairs(nextStored);
    const nextEditId = editingImportedId === id ? null : editingImportedId;
    if (editingImportedId === id) {
      setEditingImportedId(null);
    }
    if (externalConfig.activeId === id) {
      const nextCfg: ExternalHairConfig = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
      setExternalAsset(null);
      setExternalConfig(nextCfg);
      pushAppearance(head, accessories, nextCfg, null);
      commitSessionSnapshotNow({
        externalConfig: nextCfg,
        editingImportedId: nextEditId,
      });
    }
  };

  const handleFaceStyleChange = (next: FaceStyleId) => {
    setFaceStyle(next);
    setActivePresetId(null);
    viewportRef.current?.setFaceConfig(next, eyeConfig);
  };

  const handleEyeConfigChange = (next: EyeCustomConfig) => {
    setEyeConfig(next);
    setActivePresetId(null);
    viewportRef.current?.setFaceConfig(faceStyle, next);
  };

  const handleResetEyeConfig = () => {
    const next = { ...DEFAULT_EYE_CUSTOM_CONFIG };
    setEyeConfig(next);
    setGaze({ x: 0, y: 0 });
    setActivePresetId(null);
    viewportRef.current?.setFaceConfig(faceStyle, next);
    viewportRef.current?.setGaze(0, 0);
  };

  const handleGazeChange = (gx: number, gy: number) => {
    setGaze({ x: gx, y: gy });
    viewportRef.current?.setGaze(gx, gy);
  };

  const handleTriggerBlink = () => {
    viewportRef.current?.triggerBlink();
  };

  const handleToggleAutoBlink = () => {
    const next = !autoBlink;
    setAutoBlink(next);
    viewportRef.current?.setAutoBlink(next);
  };

  const applyPresetAppearance = useCallback(
    async (preset: CharacterPreset) => {
      if (externalConfig.enabled && externalConfig.activeId) {
        flushActiveGlbRecordNow(externalConfig, false);
      }
      const cloned = clonePresetData(preset);

      let nextExt: ExternalHairConfig = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
      let nextAsset: LoadedExternalHairAsset | null = null;
      let nextAcc: AccessoryConfig = cloned.accessories;

      if (cloned.externalConfig?.enabled && cloned.externalConfig.activeId) {
        const targetId = cloned.externalConfig.activeId;
        let rec =
          storedHairsRef.current.find((r) => r.id === targetId) ??
          (cloned.glbRecord && cloned.glbRecord.id === targetId ? cloned.glbRecord : null) ??
          bundledRecordsRef.current.find((r) => r.id === targetId) ??
          null;
        if (!rec) {
          const bundled = await loadBundledGlbHairRecords();
          if (bundled.records.length > 0) {
            bundledRecordsRef.current = bundled.records;
            rec = bundled.records.find((r) => r.id === targetId) ?? null;
          }
        }
        if (rec && !storedHairsRef.current.some((r) => r.id === rec!.id)) {
          const nextStored = [...storedHairsRef.current, rec];
          storedHairsRef.current = nextStored;
          setStoredHairs(nextStored);
          void trackIdbWrite(() => saveStoredGlbHair(rec!)).catch(() => {});
        }
        if (rec) {
          try {
            nextAsset = await getOrLoadCachedAsset(rec);
            nextExt = sanitizeExternalHairConfig({
              ...cloned.externalConfig,
              enabled: true,
              activeId: rec.id,
              fileName: rec.fileName,
            });
            if (!rec.thumbnail) {
              const thumb = getExternalHairThumbnail(cloned.head, nextAsset, nextExt);
              if (thumb) {
                const updatedRec: StoredGlbHairRecord = { ...rec, thumbnail: thumb };
                const updatedList = storedHairsRef.current.map((r) =>
                  r.id === updatedRec.id ? updatedRec : r
                );
                storedHairsRef.current = updatedList;
                setStoredHairs(updatedList);
              }
            }
          } catch {
            nextAsset = null;
            nextExt = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
          }
        }
      }

      setHead(cloned.head);
      setAccessories(nextAcc);
      setFaceStyle(cloned.faceStyle);
      setEyeConfig(cloned.eyeConfig);
      setGaze(cloned.gaze);
      setAutoBlink(cloned.autoBlink);
      setExpression(cloned.expression);
      setSkinColor(cloned.skinColor);
      setOutfitStyle(cloned.outfitStyle);
      setBodyScale(cloned.bodyScale);
      setExternalAsset(nextAsset);
      setExternalConfig(nextExt);
      setMotionMode(cloned.motionMode);
      setActiveView(cloned.camera.activeView);
      setCameraPose({
        pos: [...cloned.camera.pos],
        target: [...cloned.camera.target],
      });
      const camHud = computeCameraHudMetrics(cloned.camera.pos, cloned.camera.target);
      setAzimuthDeg(camHud.azimuthDeg);
      setDistance(camHud.distance);
      setEditingImportedId(null);
      setActivePresetId(preset.id);

      pushAppearance(cloned.head, nextAcc, nextExt, nextAsset);
      viewportRef.current?.setFaceConfig(cloned.faceStyle, cloned.eyeConfig);
      viewportRef.current?.setGaze(cloned.gaze.x, cloned.gaze.y);
      viewportRef.current?.setAutoBlink(cloned.autoBlink);
      viewportRef.current?.setExpressionPreset(cloned.expression);
      viewportRef.current?.setMotionMode(cloned.motionMode);
      viewportRef.current?.setCameraPose(cloned.camera.pos, cloned.camera.target);

      commitSessionSnapshotNow({
        head: cloned.head,
        accessories: nextAcc,
        faceStyle: cloned.faceStyle,
        eyeConfig: cloned.eyeConfig,
        gaze: cloned.gaze,
        autoBlink: cloned.autoBlink,
        expression: cloned.expression,
        skinColor: cloned.skinColor,
        outfitStyle: cloned.outfitStyle,
        bodyScale: cloned.bodyScale,
        externalConfig: nextExt,
        motionMode: cloned.motionMode,
        outlineOn: false,
        showReference: false,
        camera: {
          pos: [...cloned.camera.pos],
          target: [...cloned.camera.target],
          activeView: cloned.camera.activeView,
        },
        editingImportedId: null,
        activePresetId: preset.id,
      });
    },
    [
      commitSessionSnapshotNow,
      externalConfig,
      flushActiveGlbRecordNow,
      getOrLoadCachedAsset,
      pushAppearance,
      trackIdbWrite,
    ]
  );

  const handleCapturePreviewToStandardPreset = async () => {
    if (externalConfig.enabled && externalConfig.activeId) {
      flushActiveGlbRecordNow(externalConfig, false);
    }
    const liveCam = viewportRef.current?.getCameraPose();
    const currentSnap: StudioSessionSnapshot = {
      ...latestSnapshotRef.current,
      updatedAt: Date.now(),
      head,
      accessories,
      faceStyle,
      eyeConfig,
      gaze,
      autoBlink,
      expression,
      externalConfig,
      skinColor,
      outfitStyle,
      bodyScale,
      motionMode,
      outlineOn: false,
      showReference: false,
      camera: {
        pos: liveCam ? liveCam.pos : cameraPose.pos,
        target: liveCam ? liveCam.target : cameraPose.target,
        activeView,
      },
    };
    const activeGlb =
      currentSnap.externalConfig.enabled && currentSnap.externalConfig.activeId
        ? storedHairsRef.current.find((r) => r.id === currentSnap.externalConfig.activeId) ??
          bundledRecordsRef.current.find((r) => r.id === currentSnap.externalConfig.activeId) ??
          null
        : null;

    const updatedStandard = buildPresetFromSnapshot(
      STANDARD_MAIN_PRESET_ID,
      STANDARD_MAIN_PRESET_NAME,
      true,
      currentSnap,
      activeGlb
    );

    try {
      const commitRes = await commitPermanentCharacterToSource(currentSnap, activeGlb);
      const finalStandard: CharacterPreset =
        commitRes.persistedToSource && typeof commitRes.schemaVersion === 'number'
          ? { ...updatedStandard, schemaVersion: commitRes.schemaVersion }
          : updatedStandard;

      await trackIdbWrite(() => saveStandardMainPresetToStorage(finalStandard));
      setPresets((prev) => {
        const hasStd = prev.some((p) => p.id === STANDARD_MAIN_PRESET_ID);
        if (hasStd) {
          return prev.map((p) => (p.id === STANDARD_MAIN_PRESET_ID ? finalStandard : p));
        }
        return [finalStandard, ...prev];
      });
      setActivePresetId(STANDARD_MAIN_PRESET_ID);
      commitSessionSnapshotNow({ activePresetId: STANDARD_MAIN_PRESET_ID });
      setStandardPresetNotice(true);
      window.setTimeout(() => setStandardPresetNotice(false), 1800);
      if (commitRes.persistedToSource) {
        setProfileTransferNotice(
          'Lumi - Standar Utama beserta rambut GLB aktif berhasil ditulis permanen ke source code.'
        );
        window.setTimeout(() => setProfileTransferNotice(null), 3200);
      }
    } catch {
      // saveStatus reflects error
    }
  };

  const handleResetAll = () => {
    const stdPreset =
      presets.find((p) => p.id === STANDARD_MAIN_PRESET_ID) ?? DEFAULT_STANDARD_PRESET;
    void applyPresetAppearance(stdPreset);
  };

  const handleExportPermanentCharacter = () => {
    setProfileTransferError(null);
    const liveCam = viewportRef.current?.getCameraPose();
    const currentSnap: StudioSessionSnapshot = {
      ...latestSnapshotRef.current,
      updatedAt: Date.now(),
      head,
      accessories,
      faceStyle,
      eyeConfig,
      gaze,
      autoBlink,
      expression,
      externalConfig,
      skinColor,
      outfitStyle,
      bodyScale,
      motionMode,
      outlineOn: false,
      showReference: false,
      camera: {
        pos: liveCam ? liveCam.pos : cameraPose.pos,
        target: liveCam ? liveCam.target : cameraPose.target,
        activeView,
      },
    };

    const activeRec =
      currentSnap.externalConfig.enabled && currentSnap.externalConfig.activeId
        ? storedHairsRef.current.find((r) => r.id === currentSnap.externalConfig.activeId) ??
          bundledRecordsRef.current.find((r) => r.id === currentSnap.externalConfig.activeId) ??
          null
        : null;

    const zipBlob = buildPermanentCharacterSourceZip(currentSnap, activeRec);
    triggerFileDownload(zipBlob, 'lumi-permanent-character-source.zip');
    setProfileTransferNotice(
      'Paket Permanent Character (.zip) berhasil diekspor untuk dimasukkan ke source code.'
    );
    window.setTimeout(() => setProfileTransferNotice(null), 3200);
  };

  const handleExportCharacterProfile = () => {
    setProfileTransferError(null);
    const liveCam = viewportRef.current?.getCameraPose();
    const currentSnap: StudioSessionSnapshot = {
      ...latestSnapshotRef.current,
      updatedAt: Date.now(),
      head,
      accessories,
      faceStyle,
      eyeConfig,
      gaze,
      autoBlink,
      expression,
      externalConfig,
      skinColor,
      outfitStyle,
      bodyScale,
      motionMode,
      outlineOn: false,
      showReference: false,
      camera: {
        pos: liveCam ? liveCam.pos : cameraPose.pos,
        target: liveCam ? liveCam.target : cameraPose.target,
        activeView,
      },
    };

    const activeRec =
      currentSnap.externalConfig.enabled && currentSnap.externalConfig.activeId
        ? storedHairsRef.current.find((r) => r.id === currentSnap.externalConfig.activeId) ??
          bundledRecordsRef.current.find((r) => r.id === currentSnap.externalConfig.activeId) ??
          null
        : null;

    const bundle = buildCharacterProfileBundle(
      currentSnap,
      activeRec,
      activeRec ? `Lumi - ${activeRec.name}` : 'Lumi Character Profile'
    );
    const jsonBlob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
    triggerFileDownload(jsonBlob, 'lumi-character-profile.json');
    setProfileTransferNotice('Profil karakter & aset GLB berhasil diekspor.');
    window.setTimeout(() => setProfileTransferNotice(null), 2600);
  };

  const handleImportCharacterProfile = async (file: File) => {
    setProfileImporting(true);
    setProfileTransferError(null);
    setProfileTransferNotice(null);
    try {
      const text = await file.text();
      const imported = await parseAndValidateCharacterProfileBundle(text);

      let nextAsset: LoadedExternalHairAsset | null = imported.loadedAsset;
      let nextExtCfg = imported.snapshot.externalConfig;
      let nextAcc = imported.snapshot.accessories;

      if (imported.glbRecord && nextAsset) {
        const thumb =
          imported.glbRecord.thumbnail ||
          getExternalHairThumbnail(imported.snapshot.head, nextAsset, nextExtCfg);
        const fullRec: StoredGlbHairRecord = {
          ...imported.glbRecord,
          thumbnail: thumb,
        };

        assetCacheRef.current.set(fullRec.id, nextAsset);
        await trackIdbWrite(() => saveStoredGlbHair(fullRec));

        const exists = storedHairsRef.current.some((r) => r.id === fullRec.id);
        const nextList = exists
          ? storedHairsRef.current.map((r) => (r.id === fullRec.id ? fullRec : r))
          : [...storedHairsRef.current, fullRec];
        storedHairsRef.current = nextList;
        setStoredHairs(nextList);
        nextAcc = { ...EMPTY_ACCESSORY_CONFIG };
      } else {
        nextAsset = null;
        nextExtCfg = { ...DEFAULT_EXTERNAL_HAIR_CONFIG };
      }

      setHead(imported.snapshot.head);
      setAccessories(nextAcc);
      setFaceStyle(imported.snapshot.faceStyle);
      setEyeConfig(imported.snapshot.eyeConfig);
      setGaze(imported.snapshot.gaze);
      setAutoBlink(imported.snapshot.autoBlink);
      setExpression(imported.snapshot.expression);
      setSkinColor(imported.snapshot.skinColor);
      setOutfitStyle(imported.snapshot.outfitStyle);
      setBodyScale(imported.snapshot.bodyScale);
      setExternalConfig(nextExtCfg);
      setExternalAsset(nextAsset);
      setEditingImportedId(null);
      setActivePresetId(null);

      pushAppearance(imported.snapshot.head, nextAcc, nextExtCfg, nextAsset);
      viewportRef.current?.setFaceConfig(imported.snapshot.faceStyle, imported.snapshot.eyeConfig);
      viewportRef.current?.setGaze(imported.snapshot.gaze.x, imported.snapshot.gaze.y);
      viewportRef.current?.setAutoBlink(imported.snapshot.autoBlink);
      viewportRef.current?.setExpressionPreset(imported.snapshot.expression);

      commitSessionSnapshotNow({
        head: imported.snapshot.head,
        accessories: nextAcc,
        faceStyle: imported.snapshot.faceStyle,
        eyeConfig: imported.snapshot.eyeConfig,
        gaze: imported.snapshot.gaze,
        autoBlink: imported.snapshot.autoBlink,
        expression: imported.snapshot.expression,
        skinColor: imported.snapshot.skinColor,
        outfitStyle: imported.snapshot.outfitStyle,
        bodyScale: imported.snapshot.bodyScale,
        externalConfig: nextExtCfg,
        editingImportedId: null,
        activePresetId: null,
      });

      setProfileTransferNotice(`Profil "${imported.profileName}" berhasil diimpor.`);
      window.setTimeout(() => setProfileTransferNotice(null), 2800);
    } catch (err) {
      setProfileTransferError(
        err instanceof Error ? err.message : 'Gagal mengimpor file profil karakter.'
      );
    } finally {
      setProfileImporting(false);
    }
  };

  const handleApplyAll = async () => {
    window.clearTimeout(idbSaveTimerRef.current);
    window.clearTimeout(glbConfigSyncTimerRef.current);
    pendingSessionDebounceRef.current = false;
    pendingGlbDebounceRef.current = false;

    const liveCam = viewportRef.current?.getCameraPose();
    const current = latestSnapshotRef.current;
    const snapshot: StudioSessionSnapshot = {
      ...current,
      updatedAt: Date.now(),
      camera: {
        ...current.camera,
        pos: liveCam ? liveCam.pos : current.camera.pos,
        target: liveCam ? liveCam.target : current.camera.target,
      },
    };
    latestSnapshotRef.current = snapshot;
    saveStudioSessionToLocalSync(snapshot);
    try {
      await trackIdbWrite(async () => {
        await saveStudioSessionToIdb(snapshot);
        if (snapshot.externalConfig.enabled && snapshot.externalConfig.activeId) {
          const rec = storedHairsRef.current.find(
            (r) => r.id === snapshot.externalConfig.activeId
          );
          if (rec) {
            const updatedRec: StoredGlbHairRecord = {
              ...rec,
              config: sanitizeExternalHairConfig({
                ...snapshot.externalConfig,
                enabled: true,
                activeId: rec.id,
                fileName: rec.fileName,
              }),
              updatedAt: Date.now(),
            };
            storedHairsRef.current = storedHairsRef.current.map((r) =>
              r.id === rec.id ? updatedRec : r
            );
            setStoredHairs(storedHairsRef.current);
            await saveStoredGlbHair(updatedRec);
          }
        }
      });
      setAppliedNotice(true);
      window.setTimeout(() => setAppliedNotice(false), 1600);
    } catch {
      // saveStatus is already set to 'error' by trackIdbWrite
    }
  };

  const handleSavePreset = (name: string) => {
    const liveCam = viewportRef.current?.getCameraPose();
    const activeRec =
      externalConfig.enabled && externalConfig.activeId
        ? storedHairsRef.current.find((r) => r.id === externalConfig.activeId) ??
          bundledRecordsRef.current.find((r) => r.id === externalConfig.activeId) ??
          null
        : null;
    const snap: StudioSessionSnapshot = {
      ...latestSnapshotRef.current,
      updatedAt: Date.now(),
      head,
      accessories,
      faceStyle,
      eyeConfig,
      gaze,
      autoBlink,
      expression,
      externalConfig,
      skinColor,
      outfitStyle,
      bodyScale,
      motionMode,
      outlineOn: false,
      showReference: false,
      camera: {
        pos: liveCam ? liveCam.pos : cameraPose.pos,
        target: liveCam ? liveCam.target : cameraPose.target,
        activeView,
      },
    };
    const newPreset = buildPresetFromSnapshot(
      `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      false,
      snap,
      activeRec
    );
    const next = [...presets, newPreset];
    setPresets(next);
    setActivePresetId(newPreset.id);
    persistCustomPresetsLocal(next);
    void trackIdbWrite(() => saveCustomPresetsToIdb(next)).catch(() => {});
  };

  const handleLoadPreset = async (preset: CharacterPreset) => {
    await applyPresetAppearance(preset);
  };

  const handleDuplicatePreset = (preset: CharacterPreset) => {
    const cloned = clonePresetData(preset);
    const dup: CharacterPreset = {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `${preset.name} (Salinan)`,
      schemaVersion: STANDARD_PRESET_SCHEMA_VERSION,
      updatedAt: Date.now(),
      head: cloned.head,
      accessories: cloned.accessories,
      faceStyle: cloned.faceStyle,
      eyeConfig: cloned.eyeConfig,
      gaze: cloned.gaze,
      autoBlink: cloned.autoBlink,
      expression: cloned.expression,
      skinColor: cloned.skinColor,
      outfitStyle: cloned.outfitStyle,
      bodyScale: cloned.bodyScale,
      motionMode: cloned.motionMode,
      outlineOn: cloned.outlineOn,
      showReference: cloned.showReference,
      camera: cloned.camera,
      ...(cloned.externalConfig ? { externalConfig: cloned.externalConfig } : {}),
      ...(cloned.glbRecord ? { glbRecord: cloned.glbRecord } : {}),
    };
    const next = [...presets, dup];
    setPresets(next);
    persistCustomPresetsLocal(next);
    void trackIdbWrite(() => saveCustomPresetsToIdb(next)).catch(() => {});
  };

  const handleDeletePreset = (id: string) => {
    const target = presets.find((p) => p.id === id);
    if (!target || target.locked) return;
    const next = presets.filter((p) => p.id !== id || p.locked);
    setPresets(next);
    if (activePresetId === id) setActivePresetId(null);
    persistCustomPresetsLocal(next);
    void trackIdbWrite(() => saveCustomPresetsToIdb(next)).catch(() => {});
  };

  const handleSelectView = (view: (typeof CAMERA_VIEWS)[number]) => {
    setActiveView(view.key);
    viewportRef.current?.setPresetView(view.azimuth, view.options);
  };

  const handleResetCamera = () => {
    setActiveView('depan');
    viewportRef.current?.resetCamera();
  };

  const handleExpressionChange = (key: ExpressionKey) => {
    setExpression(key);
    viewportRef.current?.setExpressionPreset(key);
  };

  const handleMotionModeChange = (mode: MotionTestMode) => {
    setMotionMode(mode);
    viewportRef.current?.setMotionMode(mode);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        setActiveView('depan');
        viewportRef.current?.resetCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#e7e9ee] text-zinc-900 overflow-hidden">
      {/* Top Bar: 3-zone contract */}
      <header className="h-14 border-b border-zinc-900/10 bg-[#f0f1f5] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 z-20">
        <span className="text-sm sm:text-base font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
          Roblox Animation Studio
        </span>

        <nav
          aria-label="Camera Presets"
          className="hidden lg:flex items-center gap-4 text-xs font-medium text-zinc-600 overflow-x-auto"
        >
          {CAMERA_VIEWS.map((view) => {
            const active = activeView === view.key;
            return (
              <button
                key={view.key}
                type="button"
                onClick={() => handleSelectView(view)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-zinc-950 border-zinc-900 font-semibold'
                    : 'border-transparent hover:text-zinc-950'
                }`}
              >
                {view.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {saveStatus !== 'idle' && (
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                saveStatus === 'error'
                  ? 'text-rose-600'
                  : saveStatus === 'saving'
                  ? 'text-zinc-500'
                  : 'text-emerald-700'
              }`}
            >
              {saveStatus === 'saving' && <Loader2 className="w-3 h-3 animate-spin" />}
              {saveStatus === 'saved' && <Check className="w-3 h-3" />}
              {saveStatus === 'error' && <AlertCircle className="w-3 h-3" />}
              <span>
                {saveStatus === 'saving'
                  ? 'Menyimpan…'
                  : saveStatus === 'error'
                  ? 'Gagal menyimpan'
                  : 'Tersimpan otomatis'}
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={handleResetCamera}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Camera
          </button>
        </div>
      </header>

      {/* Main 3D Studio Stage + Head & Hair Customizer Sidebar */}
      <main className="relative flex-1 min-h-0 flex">
        <div className="relative flex-1 min-w-0 h-full overflow-hidden">
          {sessionRestored ? (
            <LumiViewport
              ref={viewportRef}
              initialHead={head}
              initialAccessories={accessories}
              initialFaceStyle={faceStyle}
              initialFaceConfig={eyeConfig}
              initialExpression={expression}
              initialGaze={gaze}
              initialAutoBlink={autoBlink}
              initialMotionMode={motionMode}
              initialOutline={false}
              initialExternal={{ asset: externalAsset, config: externalConfig }}
              initialCamera={cameraPose}
              onReady={() => setReady(true)}
              onCameraChange={handleCameraChange}
              onCameraPoseChange={handleCameraPoseChange}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#e7e9ee]">
              <p className="text-sm font-medium text-zinc-600">Memulihkan sesi terakhir...</p>
            </div>
          )}

          {/* Minimal quiet spec readout (top-left, unboxed text) */}
          <div className="pointer-events-none absolute top-4 left-4 sm:left-6 flex items-center gap-2 text-xs text-zinc-500">
            <span className="font-semibold text-zinc-800">Lumi</span>
            <span aria-hidden="true">·</span>
            <span>R15 Character Rig</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{azimuthDeg}°</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{distance.toFixed(1)}m</span>
          </div>

          {sessionRestored && !ready && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#e7e9ee]">
              <p className="text-sm font-medium text-zinc-600">Memuat studio 3D...</p>
            </div>
          )}

          {/* Collapsible Bottom Control Dock (solid surface, zero backdrop-blur over WebGL) */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-1.5rem)] z-30 transition-transform duration-200 ease-out ${
              dockCollapsed ? 'translate-y-[calc(100%-12px)] bottom-3' : 'bottom-4'
            }`}
          >
            <div className="flex flex-col items-center max-w-full">
              <button
                type="button"
                onClick={() => setDockCollapsed((v) => !v)}
                className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-white border border-zinc-900/12 text-xs font-medium text-zinc-600 hover:text-zinc-900 shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {dockCollapsed ? 'Tampilkan Kontrol' : 'Sembunyikan Kontrol'}
              </button>

              <div className="max-w-full rounded-xl bg-white border border-zinc-900/12 shadow-lg px-3.5 py-2.5 flex flex-col gap-2">
                {/* Row 1: Wajah, Kepala, Rambut, Preset, Orbit/Zoom, Camera Presets (< lg), Motion Test */}
                <div className="flex items-center justify-between gap-2.5 overflow-x-auto">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'face') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('face');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'face'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <Smile className="w-3.5 h-3.5" />
                      Wajah
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'head') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('head');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'head'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      Kepala
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'hair') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('hair');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'hair'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      Rambut
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (hairPanelOpen && customizerTab === 'presets') {
                          setHairPanelOpen(false);
                        } else {
                          setCustomizerTab('presets');
                          setHairPanelOpen(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        hairPanelOpen && customizerTab === 'presets'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      Preset
                    </button>
                  </div>

                  <span className="h-4 w-px bg-zinc-200 shrink-0" aria-hidden="true" />

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView(null);
                        viewportRef.current?.orbitBy(-Math.PI / 4);
                      }}
                      title="Putar Kiri 45°"
                      aria-label="Putar Kiri"
                      className="p-1.5 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView(null);
                        viewportRef.current?.orbitBy(Math.PI / 4);
                      }}
                      title="Putar Kanan 45°"
                      aria-label="Putar Kanan"
                      className="p-1.5 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => viewportRef.current?.zoomBy(0.8)}
                      title="Zoom In"
                      aria-label="Zoom In"
                      className="p-1.5 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => viewportRef.current?.zoomBy(1.25)}
                      title="Zoom Out"
                      aria-label="Zoom Out"
                      className="p-1.5 rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Camera view presets on smaller screens (< lg) */}
                  <div className="flex lg:hidden items-center gap-1 bg-zinc-100 p-1 rounded-lg shrink-0">
                    {CAMERA_VIEWS.map((view) => {
                      const active = activeView === view.key;
                      return (
                        <button
                          key={view.key}
                          type="button"
                          onClick={() => handleSelectView(view)}
                          className={`px-2 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-zinc-950 shadow-sm'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {view.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Secondary motion & rig compatibility test */}
                  <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg shrink-0">
                    {MOTION_MODES.map((m) => {
                      const active = motionMode === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => handleMotionModeChange(m.key)}
                          className={`px-2 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-zinc-950 shadow-sm'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>

                </div>

                {/* Row 2: 17 Facial Expressions + Blink trigger */}
                <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg overflow-x-auto">
                  {EXPRESSION_PRESETS.map((exp) => {
                    const active = expression === exp.key;
                    return (
                      <button
                        key={exp.key}
                        type="button"
                        onClick={() => handleExpressionChange(exp.key)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-zinc-950 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {exp.label}
                      </button>
                    );
                  })}
                  <span className="h-4 w-px bg-zinc-300 mx-0.5 shrink-0" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={handleTriggerBlink}
                    className="px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 text-zinc-700 hover:bg-white hover:text-zinc-950 transition-colors cursor-pointer"
                  >
                    Kedip
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {hairPanelOpen && (
          <HairCustomizerPanel
            head={head}
            accessories={accessories}
            faceStyle={faceStyle}
            eyeConfig={eyeConfig}
            gaze={gaze}
            autoBlink={autoBlink}
            activeTab={customizerTab}
            externalConfig={externalConfig}
            importedHairs={storedHairs.map((r): ImportedGlbHairItem => ({
              id: r.id,
              name: r.name,
              fileName: r.fileName,
              thumbnail: r.thumbnail,
              config: r.config,
            }))}
            editingImportedId={editingImportedId}
            importedSavedNotice={importedSavedNotice}
            externalLoading={externalLoading}
            externalError={externalError}
            presets={presets}
            activePresetId={activePresetId}
            appliedNotice={appliedNotice}
            standardPresetNotice={standardPresetNotice}
            profileTransferNotice={profileTransferNotice}
            profileTransferError={profileTransferError}
            profileImporting={profileImporting}
            onChangeTab={setCustomizerTab}
            onChangeFaceStyle={handleFaceStyleChange}
            onChangeEyeConfig={handleEyeConfigChange}
            onResetEyeConfig={handleResetEyeConfig}
            onChangeGaze={handleGazeChange}
            onTriggerBlink={handleTriggerBlink}
            onToggleAutoBlink={handleToggleAutoBlink}
            onChangeHead={handleHeadChange}
            onSelectHeadPreset={handleSelectHeadPreset}
            onChangeAccessories={handleAccessoriesChange}
            onChangeExternalConfig={handleExternalConfigChange}
            onUploadExternalFile={handleUploadExternalFile}
            onSelectImportedHair={handleSelectImportedHair}
            onUnequipExternalHair={handleUnequipExternalHair}
            onStartEditImportedHair={handleStartEditImportedHair}
            onCloseEditImportedHair={() => setEditingImportedId(null)}
            onRenameImportedHair={handleRenameImportedHair}
            onDeleteImportedHair={handleDeleteImportedHair}
            onAutoFitExternalHair={handleAutoFitExternalHair}
            onResetExternalTransform={handleResetExternalTransform}
            onSaveExternalSettings={handleSaveExternalSettings}
            onReset={handleResetAll}
            onApply={handleApplyAll}
            onCapturePreviewToStandardPreset={() => void handleCapturePreviewToStandardPreset()}
            onExportPermanentCharacter={handleExportPermanentCharacter}
            onExportCharacterProfile={handleExportCharacterProfile}
            onImportCharacterProfile={handleImportCharacterProfile}
            onSavePreset={handleSavePreset}
            onLoadPreset={handleLoadPreset}
            onDuplicatePreset={handleDuplicatePreset}
            onDeletePreset={handleDeletePreset}
            onClose={() => setHairPanelOpen(false)}
          />
        )}
      </main>
    </div>
  );
}
