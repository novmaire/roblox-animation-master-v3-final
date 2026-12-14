import { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Copy,
  Download,
  FolderOpen,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  type HeadConfig,
  type HeadShapeId,
  HEAD_SHAPE_PRESETS,
} from '../studio/headEngine';
import {
  type AccessoryConfig,
  ACCESSORY_OPTIONS,
  EMPTY_ACCESSORY_CONFIG,
} from '../studio/accessoriesEngine';
import {
  type ExternalHairConfig,
  type ExternalMaterialMode,
} from '../studio/gltfHairLoader';
import {
  getAccessoryThumbnail,
  getFaceThumbnail,
  getHeadThumbnail,
} from '../studio/thumbnailRenderer';
import {
  type ExpressionKey,
  type EyeCustomConfig,
  type FaceStyleId,
  BROW_SHAPE_OPTIONS,
  EYE_DESIGN_OPTIONS,
  IRIS_COLOR_SWATCHES,
} from '../studio/faceEngine';
import { type StoredGlbHairRecord } from '../studio/externalHairStorage';
import { type MotionTestMode } from '../studio/engine';
import type { StudioViewKey } from '../studio/sessionStorage';

export interface ImportedGlbHairItem {
  id: string;
  name: string;
  fileName: string;
  thumbnail: string;
  config: ExternalHairConfig;
}

export interface CharacterPreset {
  id: string;
  name: string;
  locked?: boolean;
  schemaVersion?: number;
  updatedAt?: number;
  head: HeadConfig;
  accessories: AccessoryConfig;
  faceStyle?: FaceStyleId;
  eyeConfig?: EyeCustomConfig;
  gaze?: { x: number; y: number };
  autoBlink?: boolean;
  expression?: ExpressionKey;
  skinColor?: string;
  outfitStyle?: string;
  bodyScale?: { x: number; y: number; z: number };
  externalConfig?: ExternalHairConfig;
  glbRecord?: StoredGlbHairRecord | null;
  motionMode?: MotionTestMode;
  outlineOn?: boolean;
  showReference?: boolean;
  camera?: {
    pos: [number, number, number];
    target: [number, number, number];
    activeView: StudioViewKey | null;
  };
}

export type CustomizerTab = 'face' | 'head' | 'hair' | 'accessories' | 'presets';

interface HairCustomizerPanelProps {
  head: HeadConfig;
  accessories: AccessoryConfig;
  faceStyle: FaceStyleId;
  eyeConfig: EyeCustomConfig;
  gaze: { x: number; y: number };
  autoBlink: boolean;
  activeTab: CustomizerTab;
  externalConfig: ExternalHairConfig;
  importedHairs: ImportedGlbHairItem[];
  editingImportedId: string | null;
  importedSavedNotice: boolean;
  externalLoading: boolean;
  externalError: string | null;
  presets: CharacterPreset[];
  activePresetId: string | null;
  appliedNotice: boolean;
  standardPresetNotice: boolean;
  profileTransferNotice: string | null;
  profileTransferError: string | null;
  profileImporting: boolean;
  onChangeTab: (tab: CustomizerTab) => void;
  onChangeFaceStyle: (next: FaceStyleId) => void;
  onChangeEyeConfig: (next: EyeCustomConfig) => void;
  onResetEyeConfig: () => void;
  onChangeGaze: (gx: number, gy: number) => void;
  onTriggerBlink: () => void;
  onToggleAutoBlink: () => void;
  onChangeHead: (next: HeadConfig) => void;
  onSelectHeadPreset: (shape: HeadShapeId) => void;
  onChangeAccessories: (next: AccessoryConfig) => void;
  onChangeExternalConfig: (next: ExternalHairConfig) => void;
  onUploadExternalFile: (file: File) => void;
  onSelectImportedHair: (id: string) => void;
  onUnequipExternalHair: () => void;
  onStartEditImportedHair: (id: string) => void;
  onCloseEditImportedHair: () => void;
  onRenameImportedHair: (id: string, nextName: string) => void;
  onDeleteImportedHair: (id: string) => void;
  onAutoFitExternalHair: () => void;
  onResetExternalTransform: () => void;
  onSaveExternalSettings: () => void;
  onReset: () => void;
  onApply: () => void;
  onCapturePreviewToStandardPreset: () => void;
  onExportPermanentCharacter: () => void;
  onExportCharacterProfile: () => void;
  onImportCharacterProfile: (file: File) => void;
  onSavePreset: (name: string) => void;
  onLoadPreset: (preset: CharacterPreset) => void;
  onDuplicatePreset: (preset: CharacterPreset) => void;
  onDeletePreset: (id: string) => void;
  onClose: () => void;
}

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue?: (v: number) => string;
  onChange: (val: number) => void;
}

function SliderRow({ id, label, value, min, max, step, formatValue, onChange }: SliderRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-zinc-700">
          {label}
        </label>
        <span className="font-mono tabular-nums text-zinc-500">
          {formatValue ? formatValue(value) : value.toFixed(2)}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
      />
    </div>
  );
}

export function HairCustomizerPanel({
  head,
  accessories,
  faceStyle,
  eyeConfig,
  gaze,
  autoBlink,
  activeTab,
  externalConfig,
  importedHairs,
  editingImportedId,
  importedSavedNotice,
  externalLoading,
  externalError,
  presets,
  activePresetId,
  appliedNotice,
  standardPresetNotice,
  profileTransferNotice,
  profileTransferError,
  profileImporting,
  onChangeTab,
  onChangeFaceStyle,
  onChangeEyeConfig,
  onResetEyeConfig,
  onChangeGaze,
  onTriggerBlink,
  onToggleAutoBlink,
  onChangeHead,
  onSelectHeadPreset,
  onChangeAccessories,
  onChangeExternalConfig,
  onUploadExternalFile,
  onSelectImportedHair,
  onUnequipExternalHair,
  onStartEditImportedHair,
  onCloseEditImportedHair,
  onRenameImportedHair,
  onDeleteImportedHair,
  onAutoFitExternalHair,
  onResetExternalTransform,
  onSaveExternalSettings,
  onReset,
  onApply,
  onCapturePreviewToStandardPreset,
  onExportPermanentCharacter,
  onExportCharacterProfile,
  onImportCharacterProfile,
  onSavePreset,
  onLoadPreset,
  onDuplicatePreset,
  onDeletePreset,
  onClose,
}: HairCustomizerPanelProps) {
  const [presetName, setPresetName] = useState('');
  const [quickEyePresetName, setQuickEyePresetName] = useState('');
  const [quickSavedNotice, setQuickSavedNotice] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Cached real 3D thumbnails rendered incrementally for the active tab
  const [faceThumbs, setFaceThumbs] = useState<Record<string, string>>({});
  const [headThumbs, setHeadThumbs] = useState<Record<string, string>>({});
  const [accThumbs, setAccThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (activeTab !== 'face') return;
    let cancelled = false;
    let idx = 0;
    let raf = 0;
    const step = () => {
      if (cancelled || idx >= EYE_DESIGN_OPTIONS.length) return;
      const batch: Record<string, string> = {};
      for (let b = 0; b < 2 && idx < EYE_DESIGN_OPTIONS.length; b++, idx++) {
        const opt = EYE_DESIGN_OPTIONS[idx];
        batch[`${head.shape}:${opt.id}:${eyeConfig.irisColor}`] = getFaceThumbnail(head, opt.id, eyeConfig);
      }
      setFaceThumbs((prev) => ({ ...prev, ...batch }));
      if (idx < EYE_DESIGN_OPTIONS.length) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [activeTab, head.shape, eyeConfig.irisColor]);

  useEffect(() => {
    if (activeTab !== 'head') return;
    let cancelled = false;
    let idx = 0;
    let raf = 0;
    const step = () => {
      if (cancelled || idx >= HEAD_SHAPE_PRESETS.length) return;
      const batch: Record<string, string> = {};
      for (let b = 0; b < 2 && idx < HEAD_SHAPE_PRESETS.length; b++, idx++) {
        const p = HEAD_SHAPE_PRESETS[idx];
        batch[p.id] = getHeadThumbnail(p.config);
      }
      setHeadThumbs((prev) => ({ ...prev, ...batch }));
      if (idx < HEAD_SHAPE_PRESETS.length) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'accessories') return;
    let cancelled = false;
    const keys: Array<keyof AccessoryConfig | 'none'> = ['none', ...ACCESSORY_OPTIONS.map((a) => a.key)];
    let idx = 0;
    let raf = 0;
    const step = () => {
      if (cancelled || idx >= keys.length) return;
      const batch: Record<string, string> = {};
      for (let b = 0; b < 2 && idx < keys.length; b++, idx++) {
        const k = keys[idx];
        const cacheKey = `${head.shape}:${k}`;
        batch[cacheKey] = getAccessoryThumbnail(head, k);
      }
      setAccThumbs((prev) => ({ ...prev, ...batch }));
      if (idx < keys.length) {
        raf = window.requestAnimationFrame(step);
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [activeTab, head]);

  const noAccessories =
    !accessories.clips &&
    !accessories.bows &&
    !accessories.flowers &&
    !accessories.headband &&
    !accessories.bonnet &&
    !accessories.hat &&
    !accessories.headphones;

  const toggleAccessory = (key: keyof AccessoryConfig) => {
    onChangeAccessories({
      ...accessories,
      [key]: !accessories[key],
    });
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
  };

  const editingItem = editingImportedId
    ? importedHairs.find((item) => item.id === editingImportedId) ?? null
    : null;

  const handleAxisScaleChange = (axis: 'scaleX' | 'scaleY' | 'scaleZ', nextVal: number) => {
    const clampAxis = (v: number) => Math.max(0.25, Math.min(2.5, Number(v.toFixed(2))));
    const clampedNext = clampAxis(nextVal);
    if (!externalConfig.lockAspectRatio) {
      onChangeExternalConfig({ ...externalConfig, [axis]: clampedNext });
      return;
    }
    const prevAxis = Math.max(0.01, externalConfig[axis]);
    const ratio = clampedNext / prevAxis;
    onChangeExternalConfig({
      ...externalConfig,
      scaleX: axis === 'scaleX' ? clampedNext : clampAxis(externalConfig.scaleX * ratio),
      scaleY: axis === 'scaleY' ? clampedNext : clampAxis(externalConfig.scaleY * ratio),
      scaleZ: axis === 'scaleZ' ? clampedNext : clampAxis(externalConfig.scaleZ * ratio),
    });
  };

  return (
    <aside
      aria-label="Studio Kustomisasi Kepala dan Rambut"
      className={`absolute sm:static sm:inset-auto sm:w-[410px] shrink-0 bg-white border-l border-zinc-900/12 shadow-xl z-40 flex flex-col ${
        editingItem && activeTab === 'hair' ? 'top-[42%] inset-x-0 bottom-0' : 'inset-0'
      }`}
    >
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-zinc-900/10 flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-sm font-bold text-zinc-900">Studio Kustomisasi</h2>
          <p className="text-xs text-zinc-500">Wajah, bentuk kepala, rambut, aksesori &amp; preset</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup studio kustomisasi"
          className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Tabs (single-line mobile-friendly scrollable bar) */}
      <div className="px-3 py-2 border-b border-zinc-900/10 bg-zinc-50 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'face', label: 'Wajah' },
              { id: 'head', label: 'Kepala' },
              { id: 'hair', label: 'Rambut' },
              { id: 'presets', label: 'Preset' },
              { id: 'accessories', label: 'Aksesori' },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* ==================== TAB 0: WAJAH -> KATEGORI MATA ==================== */}
        {activeTab === 'face' && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Kategori: Mata</h3>
                <span className="text-xs text-zinc-500 tabular-nums">5 desain</span>
              </div>
              <p className="text-xs text-zinc-500">
                Setiap desain mata mempertahankan bentuk, bulu mata, dan kelopaknya di seluruh 17 ekspresi &amp; kedipan.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {EYE_DESIGN_OPTIONS.map((opt) => {
                  const active = faceStyle === opt.id;
                  const thumb = faceThumbs[`${head.shape}:${opt.id}:${eyeConfig.irisColor}`];
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeFaceStyle(opt.id)}
                      className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                          : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                      }`}
                    >
                      <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={opt.label}
                            className="w-full h-full object-cover block"
                          />
                        ) : (
                          <span className="text-[11px] text-zinc-400">Render 3D...</span>
                        )}
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="text-[11px] font-semibold text-zinc-900 truncate">
                          {opt.label}
                        </div>
                        <div className="text-[10px] text-zinc-500 truncate">
                          {opt.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            {/* Iris Color */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Warna Iris</h3>
                <span className="text-xs font-mono uppercase tabular-nums text-zinc-500">
                  {eyeConfig.irisColor === 'default'
                    ? EYE_DESIGN_OPTIONS.find((d) => d.id === faceStyle)?.defaultIrisHex ?? '#281e22'
                    : eyeConfig.irisColor}
                </span>
              </div>
              <div className="flex items-center flex-wrap gap-2">
                {IRIS_COLOR_SWATCHES.map((sw) => {
                  const active = eyeConfig.irisColor.toLowerCase() === sw.value.toLowerCase();
                  return (
                    <button
                      key={sw.value}
                      type="button"
                      title={sw.label}
                      aria-label={`Warna iris ${sw.label}`}
                      onClick={() => onChangeEyeConfig({ ...eyeConfig, irisColor: sw.value })}
                      className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/25 scale-105'
                          : 'border-zinc-900/15 hover:scale-105'
                      }`}
                      style={{ background: sw.swatch }}
                    />
                  );
                })}
                <label
                  title="Pilih warna iris kustom"
                  className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg border border-zinc-900/15 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-700 cursor-pointer"
                >
                  <input
                    type="color"
                    value={
                      eyeConfig.irisColor === 'default'
                        ? EYE_DESIGN_OPTIONS.find((d) => d.id === faceStyle)?.defaultIrisHex ?? '#281e22'
                        : eyeConfig.irisColor
                    }
                    onChange={(e) => onChangeEyeConfig({ ...eyeConfig, irisColor: e.target.value })}
                    className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                  <span>Kustom</span>
                </label>
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            {/* Geometry & Position Real-Time Sliders */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Bentuk &amp; Posisi Mata</h3>
                <button
                  type="button"
                  onClick={onResetEyeConfig}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Reset Mata
                </button>
              </div>

              <SliderRow
                id="eye-size"
                label="Ukuran Mata"
                value={eyeConfig.size}
                min={0.78}
                max={1.26}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(size) => onChangeEyeConfig({ ...eyeConfig, size })}
              />
              <SliderRow
                id="eye-width"
                label="Lebar Mata"
                value={eyeConfig.width}
                min={0.78}
                max={1.26}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(width) => onChangeEyeConfig({ ...eyeConfig, width })}
              />
              <SliderRow
                id="eye-height"
                label="Tinggi Mata"
                value={eyeConfig.height}
                min={0.75}
                max={1.28}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(height) => onChangeEyeConfig({ ...eyeConfig, height })}
              />
              <SliderRow
                id="eye-spacing"
                label="Jarak Antarmata"
                value={eyeConfig.spacing}
                min={0.82}
                max={1.22}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(spacing) => onChangeEyeConfig({ ...eyeConfig, spacing })}
              />
              <SliderRow
                id="eye-offx"
                label="Posisi Horizontal Mata"
                value={eyeConfig.offsetX}
                min={-16}
                max={16}
                step={1}
                formatValue={(v) => (v >= 0 ? `+${v}` : `${v}`)}
                onChange={(offsetX) => onChangeEyeConfig({ ...eyeConfig, offsetX })}
              />
              <SliderRow
                id="eye-offy"
                label="Posisi Vertikal Mata"
                value={eyeConfig.offsetY}
                min={-18}
                max={18}
                step={1}
                formatValue={(v) => (v >= 0 ? `+${v}` : `${v}`)}
                onChange={(offsetY) => onChangeEyeConfig({ ...eyeConfig, offsetY })}
              />
              <SliderRow
                id="eye-tilt"
                label="Kemiringan Mata"
                value={eyeConfig.tiltDeg}
                min={-16}
                max={16}
                step={1}
                formatValue={(v) => `${v > 0 ? '+' : ''}${v}°`}
                onChange={(tiltDeg) => onChangeEyeConfig({ ...eyeConfig, tiltDeg })}
              />
            </section>

            <hr className="border-zinc-900/8" />

            {/* Iris, Lashes, Highlights, Brow & Blush */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-900">Detail Iris, Bulu Mata, Alis &amp; Blush</h3>
              <SliderRow
                id="eye-iris-size"
                label="Ukuran Iris"
                value={eyeConfig.irisSize}
                min={0.76}
                max={1.24}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(irisSize) => onChangeEyeConfig({ ...eyeConfig, irisSize })}
              />
              <SliderRow
                id="eye-pupil-size"
                label="Ukuran Pupil"
                value={eyeConfig.pupilSize}
                min={0.65}
                max={1.35}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(pupilSize) => onChangeEyeConfig({ ...eyeConfig, pupilSize })}
              />
              <SliderRow
                id="eye-lash-len"
                label="Panjang Bulu Mata"
                value={eyeConfig.lashLength}
                min={0.65}
                max={1.45}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(lashLength) => onChangeEyeConfig({ ...eyeConfig, lashLength })}
              />
              <SliderRow
                id="eye-lash-thk"
                label="Ketebalan Bulu Mata"
                value={eyeConfig.lashThickness}
                min={0.65}
                max={1.45}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(lashThickness) => onChangeEyeConfig({ ...eyeConfig, lashThickness })}
              />
              <SliderRow
                id="eye-hi"
                label="Intensitas Highlight"
                value={eyeConfig.highlightIntensity}
                min={0}
                max={1.4}
                step={0.05}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(highlightIntensity) => onChangeEyeConfig({ ...eyeConfig, highlightIntensity })}
              />

              <div className="space-y-1.5 pt-1">
                <span className="text-xs font-medium text-zinc-700 block">Bentuk Alis</span>
                <div className="flex items-center flex-wrap gap-1.5">
                  {BROW_SHAPE_OPTIONS.map((b) => {
                    const active = eyeConfig.browShape === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onChangeEyeConfig({ ...eyeConfig, browShape: b.id })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SliderRow
                id="eye-brow-thk"
                label="Ketebalan Alis"
                value={eyeConfig.browThickness}
                min={0.65}
                max={1.45}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(browThickness) => onChangeEyeConfig({ ...eyeConfig, browThickness })}
              />
              <SliderRow
                id="eye-blush"
                label="Intensitas Blush"
                value={eyeConfig.blushIntensity}
                min={0}
                max={1.4}
                step={0.05}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(blushIntensity) => onChangeEyeConfig({ ...eyeConfig, blushIntensity })}
              />
            </section>

            <hr className="border-zinc-900/8" />

            {/* Gaze Direction & Blink Test */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Arah Pandangan &amp; Kedipan</h3>
                <button
                  type="button"
                  onClick={() => onChangeGaze(0, 0)}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Pusatkan
                </button>
              </div>

              <div className="flex items-center flex-wrap gap-1.5">
                {[
                  { label: 'Kiri', gx: -0.75, gy: 0 },
                  { label: 'Tengah', gx: 0, gy: 0 },
                  { label: 'Kanan', gx: 0.75, gy: 0 },
                  { label: 'Atas', gx: 0, gy: -0.65 },
                  { label: 'Bawah', gx: 0, gy: 0.65 },
                ].map((pos) => (
                  <button
                    key={pos.label}
                    type="button"
                    onClick={() => onChangeGaze(pos.gx, pos.gy)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      Math.abs(gaze.x - pos.gx) < 0.08 && Math.abs(gaze.y - pos.gy) < 0.08
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-50'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>

              <SliderRow
                id="eye-gaze-x"
                label="Pandangan Kiri / Kanan"
                value={gaze.x}
                min={-1}
                max={1}
                step={0.05}
                onChange={(gx) => onChangeGaze(gx, gaze.y)}
              />
              <SliderRow
                id="eye-gaze-y"
                label="Pandangan Atas / Bawah"
                value={gaze.y}
                min={-1}
                max={1}
                step={0.05}
                onChange={(gy) => onChangeGaze(gaze.x, gy)}
              />

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onTriggerBlink}
                  className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                >
                  Uji Kedipan Mata
                </button>
                <button
                  type="button"
                  onClick={onToggleAutoBlink}
                  className={`py-1.5 px-3 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer ${
                    autoBlink
                      ? 'bg-zinc-100 text-zinc-900 border-zinc-400'
                      : 'bg-white text-zinc-600 border-zinc-900/15'
                  }`}
                >
                  {autoBlink ? 'Auto Kedip: Aktif' : 'Auto Kedip: Nonaktif'}
                </button>
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            {/* Quick Save Preset right inside Mata category */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-zinc-900">Simpan Preset Mata &amp; Karakter</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = quickEyePresetName.trim();
                  if (!trimmed) return;
                  onSavePreset(trimmed);
                  setQuickEyePresetName('');
                  setQuickSavedNotice(true);
                  window.setTimeout(() => setQuickSavedNotice(false), 1600);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={quickEyePresetName}
                  onChange={(e) => setQuickEyePresetName(e.target.value)}
                  placeholder="Nama preset baru..."
                  maxLength={36}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-900/15 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                />
                <button
                  type="submit"
                  disabled={!quickEyePresetName.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {quickSavedNotice ? 'Tersimpan' : 'Simpan Preset'}
                </button>
              </form>
            </section>
          </>
        )}
        {/* ==================== TAB 1: HEAD ENGINE ==================== */}
        {activeTab === 'head' && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-900">Bentuk Kepala (Tanpa Rambut)</h3>
                <span className="text-xs text-zinc-500 tabular-nums">6 model</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {HEAD_SHAPE_PRESETS.map((preset) => {
                  const active = head.shape === preset.id;
                  const thumb = headThumbs[preset.id];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectHeadPreset(preset.id)}
                      className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                          : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                      }`}
                    >
                      <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={preset.label}
                            className="w-full h-full object-cover block"
                          />
                        ) : (
                          <span className="text-[11px] text-zinc-400">Render 3D...</span>
                        )}
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="text-[11px] font-semibold text-zinc-900 truncate">
                          {preset.label}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-zinc-900/8" />

            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-900">Proporsi &amp; Lengkungan Kepala</h3>
              <SliderRow
                id="head-width"
                label="Lebar Kepala"
                value={head.width}
                min={0.68}
                max={0.96}
                step={0.01}
                onChange={(width) => onChangeHead({ ...head, width })}
              />
              <SliderRow
                id="head-height"
                label="Tinggi Kepala"
                value={head.height}
                min={0.60}
                max={0.84}
                step={0.01}
                onChange={(height) => onChangeHead({ ...head, height })}
              />
              <SliderRow
                id="head-depth"
                label="Kedalaman Kepala"
                value={head.depth}
                min={0.64}
                max={0.86}
                step={0.01}
                onChange={(depth) => onChangeHead({ ...head, depth })}
              />
              <SliderRow
                id="head-topcurve"
                label="Kelengkungan Bagian Atas"
                value={head.topCurve}
                min={0}
                max={1}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(topCurve) => onChangeHead({ ...head, topCurve })}
              />
              <SliderRow
                id="head-corner"
                label="Kebulatan Sudut Kepala"
                value={head.cornerRadius}
                min={0.03}
                max={0.18}
                step={0.005}
                formatValue={(v) => v.toFixed(3)}
                onChange={(cornerRadius) => onChangeHead({ ...head, cornerRadius })}
              />
            </section>
          </>
        )}

        {/* ==================== TAB 2: GLB HAIR GALLERY & IMPORTER ==================== */}
        {activeTab === 'hair' && (
          <>
            {/* Female GLB Collection Only */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-900">Rambut Perempuan</h3>
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {importedHairs.length} gaya · Khusus koleksi GLB
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{externalLoading ? 'Memuat...' : 'Tambah Rambut'}</span>
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    disabled={externalLoading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadExternalFile(file);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {externalConfig.enabled && externalConfig.activeId && (
                <button
                  type="button"
                  onClick={onUnequipExternalHair}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Lepas Rambut (Tampilkan Tanpa Rambut)</span>
                </button>
              )}

              {externalError && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {externalError}
                </div>
              )}

              {importedHairs.length === 0 && (
                <div className="p-4 rounded-xl border border-dashed border-zinc-900/20 bg-zinc-50 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-zinc-800">
                    Belum ada rambut GLB diimpor
                  </p>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Karakter ditampilkan tanpa rambut. Klik <span className="font-semibold text-zinc-700">Tambah Rambut</span> untuk mengimpor file <span className="font-mono">.glb</span> atau <span className="font-mono">.gltf</span>.
                  </p>
                </div>
              )}

              {importedHairs.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {importedHairs.map((item) => {
                    const isActive = externalConfig.enabled && externalConfig.activeId === item.id;
                    const isEditing = editingImportedId === item.id;
                    const isRenaming = renamingId === item.id;
                    const isConfirmingDelete = confirmDeleteId === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`flex flex-col overflow-hidden rounded-xl border transition-all ${
                          isActive
                            ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                            : 'border-zinc-900/12 bg-white hover:border-zinc-900/30'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectImportedHair(item.id)}
                          className="relative aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center cursor-pointer"
                        >
                          {item.thumbnail ? (
                            <img
                              src={item.thumbnail}
                              alt={item.name}
                              className="w-full h-full object-cover block"
                            />
                          ) : (
                            <span className="text-[11px] text-zinc-400">Preview 3D</span>
                          )}
                          {isActive && (
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-zinc-900 text-white text-[10px] font-semibold">
                              Aktif
                            </span>
                          )}
                        </button>

                        <div className="p-2 space-y-1.5">
                          {isRenaming ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const trimmed = renameDraft.trim();
                                if (trimmed) onRenameImportedHair(item.id, trimmed);
                                setRenamingId(null);
                              }}
                              className="flex items-center gap-1"
                            >
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                maxLength={36}
                                autoFocus
                                className="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] bg-white border border-zinc-900/25 rounded focus:outline-none focus:border-zinc-900"
                              />
                              <button
                                type="submit"
                                title="Simpan nama"
                                className="p-1 rounded bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="Batal"
                                onClick={() => setRenamingId(null)}
                                className="p-1 rounded bg-zinc-100 text-zinc-600 hover:bg-zinc-200 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectImportedHair(item.id)}
                              className="w-full text-left cursor-pointer"
                            >
                              <div className="text-[11px] font-semibold text-zinc-900 truncate">
                                {item.name}
                              </div>
                            </button>
                          )}

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteImportedHair(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="flex-1 py-1 px-1.5 rounded text-[10px] font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                              >
                                Ya, Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="py-1 px-2 rounded text-[10px] font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing
                                    ? onCloseEditImportedHair()
                                    : onStartEditImportedHair(item.id)
                                }
                                className={`flex-1 inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                                  isEditing
                                    ? 'bg-zinc-900 text-white border-zinc-900'
                                    : 'bg-zinc-50 text-zinc-800 border-zinc-900/15 hover:bg-zinc-100'
                                }`}
                              >
                                <SlidersHorizontal className="w-2.5 h-2.5" />
                                <span>{isEditing ? 'Tutup' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                title="Ganti Nama"
                                aria-label={`Ganti nama ${item.name}`}
                                onClick={() => {
                                  setRenamingId(item.id);
                                  setRenameDraft(item.name);
                                  setConfirmDeleteId(null);
                                }}
                                className="p-1 rounded border border-zinc-900/15 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="Hapus"
                                aria-label={`Hapus ${item.name}`}
                                onClick={() => {
                                  setConfirmDeleteId(item.id);
                                  setRenamingId(null);
                                }}
                                className="p-1 rounded border border-zinc-900/15 bg-white text-zinc-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live GLB Edit Panel (keeps 3D preview visible side-by-side) */}
              {editingItem && (
                <div className="p-3.5 rounded-xl border border-zinc-900/20 bg-zinc-50 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-zinc-900 truncate">
                        Edit: {editingItem.name}
                      </h4>
                      <p className="text-[11px] text-zinc-500 truncate">{editingItem.fileName}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={onAutoFitExternalHair}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Auto Fit</span>
                      </button>
                      <button
                        type="button"
                        onClick={onCloseEditImportedHair}
                        aria-label="Tutup panel edit rambut"
                        className="p-1 rounded-lg text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <SliderRow
                    id="ext-scale"
                    label="Skala Keseluruhan"
                    value={externalConfig.scale}
                    min={0.2}
                    max={3.0}
                    step={0.01}
                    formatValue={(v) => `${v.toFixed(2)}x`}
                    onChange={(scale) => onChangeExternalConfig({ ...externalConfig, scale })}
                  />

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-800">Skala X / Y / Z</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeExternalConfig({
                            ...externalConfig,
                            lockAspectRatio: !externalConfig.lockAspectRatio,
                          })
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          externalConfig.lockAspectRatio
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-zinc-900/15 hover:bg-zinc-100'
                        }`}
                      >
                        {externalConfig.lockAspectRatio ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                        <span>Lock Aspect Ratio</span>
                      </button>
                    </div>
                    <SliderRow
                      id="ext-sx"
                      label="Skala X (Lebar)"
                      value={externalConfig.scaleX}
                      min={0.25}
                      max={2.5}
                      step={0.01}
                      formatValue={(v) => `${v.toFixed(2)}x`}
                      onChange={(val) => handleAxisScaleChange('scaleX', val)}
                    />
                    <SliderRow
                      id="ext-sy"
                      label="Skala Y (Tinggi)"
                      value={externalConfig.scaleY}
                      min={0.25}
                      max={2.5}
                      step={0.01}
                      formatValue={(v) => `${v.toFixed(2)}x`}
                      onChange={(val) => handleAxisScaleChange('scaleY', val)}
                    />
                    <SliderRow
                      id="ext-sz"
                      label="Skala Z (Kedalaman)"
                      value={externalConfig.scaleZ}
                      min={0.25}
                      max={2.5}
                      step={0.01}
                      formatValue={(v) => `${v.toFixed(2)}x`}
                      onChange={(val) => handleAxisScaleChange('scaleZ', val)}
                    />
                  </div>

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <span className="text-xs font-semibold text-zinc-800 block">Posisi X / Y / Z</span>
                    <SliderRow
                      id="ext-px"
                      label="Posisi X"
                      value={externalConfig.posX}
                      min={-0.6}
                      max={0.6}
                      step={0.005}
                      formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                      onChange={(posX) => onChangeExternalConfig({ ...externalConfig, posX })}
                    />
                    <SliderRow
                      id="ext-py"
                      label="Posisi Y"
                      value={externalConfig.posY}
                      min={-0.6}
                      max={0.6}
                      step={0.005}
                      formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                      onChange={(posY) => onChangeExternalConfig({ ...externalConfig, posY })}
                    />
                    <SliderRow
                      id="ext-pz"
                      label="Posisi Z"
                      value={externalConfig.posZ}
                      min={-0.6}
                      max={0.6}
                      step={0.005}
                      formatValue={(v) => (v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3))}
                      onChange={(posZ) => onChangeExternalConfig({ ...externalConfig, posZ })}
                    />
                  </div>

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <span className="text-xs font-semibold text-zinc-800 block">Rotasi X / Y / Z</span>
                    <SliderRow
                      id="ext-rx"
                      label="Rotasi X"
                      value={externalConfig.rotXDeg}
                      min={-180}
                      max={180}
                      step={1}
                      formatValue={(v) => `${Math.round(v)}°`}
                      onChange={(rotXDeg) => onChangeExternalConfig({ ...externalConfig, rotXDeg })}
                    />
                    <SliderRow
                      id="ext-ry"
                      label="Rotasi Y"
                      value={externalConfig.rotYDeg}
                      min={-180}
                      max={180}
                      step={1}
                      formatValue={(v) => `${Math.round(v)}°`}
                      onChange={(rotYDeg) => onChangeExternalConfig({ ...externalConfig, rotYDeg })}
                    />
                    <SliderRow
                      id="ext-rz"
                      label="Rotasi Z"
                      value={externalConfig.rotZDeg}
                      min={-180}
                      max={180}
                      step={1}
                      formatValue={(v) => `${Math.round(v)}°`}
                      onChange={(rotZDeg) => onChangeExternalConfig({ ...externalConfig, rotZDeg })}
                    />
                  </div>

                  <div className="space-y-2.5 pt-1 border-t border-zinc-900/10">
                    <span className="text-xs font-semibold text-zinc-800 block">Material &amp; Warna</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'original', label: 'Original' },
                          { id: 'tint', label: 'Tint Warna' },
                          { id: 'override', label: 'Warna Solid' },
                        ] as Array<{ id: ExternalMaterialMode; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            onChangeExternalConfig({ ...externalConfig, materialMode: m.id })
                          }
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border cursor-pointer ${
                            externalConfig.materialMode === m.id
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-white text-zinc-700 border-zinc-900/15'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {externalConfig.materialMode !== 'original' && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-zinc-700">Warna Material</span>
                          <input
                            type="color"
                            value={externalConfig.color}
                            onChange={(e) =>
                              onChangeExternalConfig({ ...externalConfig, color: e.target.value })
                            }
                            className="w-8 h-6 p-0 border border-zinc-300 rounded cursor-pointer"
                          />
                        </div>
                        <SliderRow
                          id="ext-rough"
                          label="Roughness"
                          value={externalConfig.roughness}
                          min={0.1}
                          max={1.0}
                          step={0.02}
                          onChange={(roughness) =>
                            onChangeExternalConfig({ ...externalConfig, roughness })
                          }
                        />
                        <SliderRow
                          id="ext-metal"
                          label="Metalness"
                          value={externalConfig.metalness}
                          min={0}
                          max={1.0}
                          step={0.02}
                          onChange={(metalness) =>
                            onChangeExternalConfig({ ...externalConfig, metalness })
                          }
                        />
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-zinc-900/10">
                    <button
                      type="button"
                      onClick={onResetExternalTransform}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-zinc-900/15 text-zinc-700 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Transform</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSaveExternalSettings}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                    >
                      {importedSavedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Tersimpan</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          <span>Simpan Pengaturan</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {/* ==================== TAB 3: HEAD ACCESSORIES GALLERY ==================== */}
        {activeTab === 'accessories' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-900">Aksesori Kepala (Terpisah)</h3>
              <span className="text-xs text-zinc-500">Klik untuk aktif/nonaktif</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {/* Tanpa Aksesori card */}
              <button
                type="button"
                onClick={() => onChangeAccessories({ ...EMPTY_ACCESSORY_CONFIG })}
                className={`flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                  noAccessories
                    ? 'border-zinc-900 ring-2 ring-zinc-900/15 bg-zinc-50'
                    : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                }`}
              >
                <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                  {accThumbs[`${head.shape}:none`] ? (
                    <img
                      src={accThumbs[`${head.shape}:none`]}
                      alt="Tanpa Aksesori"
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <span className="text-[11px] text-zinc-400">Render 3D...</span>
                  )}
                </div>
                <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-zinc-900 truncate">
                    Tanpa Aksesori
                  </span>
                </div>
              </button>

              {ACCESSORY_OPTIONS.map((item) => {
                const active = accessories[item.key];
                const thumb = accThumbs[`${head.shape}:${item.key}`];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleAccessory(item.key)}
                    className={`flex flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/40'
                        : 'border-zinc-900/12 bg-white hover:border-zinc-900/35'
                    }`}
                  >
                    <div className="aspect-square w-full bg-[#f1f3f8] overflow-hidden flex items-center justify-center">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.label}
                          className="w-full h-full object-cover block"
                        />
                      ) : (
                        <span className="text-[11px] text-zinc-400">Render 3D...</span>
                      )}
                    </div>
                    <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-zinc-900 truncate">
                        {item.label}
                      </span>
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                          active ? 'bg-rose-600 text-white' : 'bg-zinc-200'
                        }`}
                      >
                        {active && <Check className="w-2.5 h-2.5" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ==================== TAB: CHARACTER PRESETS SYSTEM ==================== */}
        {activeTab === 'presets' && (
          <section className="space-y-4">
            {/* Export Permanent Character (Source Code + Assets) & Profile Transfer */}
            <div className="p-3 rounded-xl border border-zinc-900/18 bg-white space-y-2.5">
              <div>
                <h3 className="text-xs font-bold text-zinc-900">Export Permanent Character &amp; Profil</h3>
                <p className="text-[11px] text-zinc-500">
                  Ekspor paket source code (.zip) untuk ZIP/GitHub, atau pindahkan profil karakter (.json) antar akun.
                </p>
              </div>

              {profileTransferError && (
                <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
                  {profileTransferError}
                </div>
              )}
              {profileTransferNotice && (
                <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                  {profileTransferNotice}
                </div>
              )}

              <button
                type="button"
                onClick={onExportPermanentCharacter}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Permanent Character (.zip)</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onExportCharacterProfile}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold bg-white border border-zinc-900/20 text-zinc-900 hover:bg-zinc-100 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Profil</span>
                </button>
                <label className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold bg-white border border-zinc-900/20 text-zinc-900 hover:bg-zinc-100 whitespace-nowrap cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{profileImporting ? 'Mengimpor...' : 'Import Profil'}</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    disabled={profileImporting}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onImportCharacterProfile(file);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <hr className="border-zinc-900/8" />

            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-zinc-900">Simpan Preset Karakter</h3>
              <p className="text-xs text-zinc-500">
                Setiap preset menyimpan bentuk kepala, rambut, warna, dan aksesori secara independen.
              </p>
            </div>

            <form onSubmit={handleSaveSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Nama preset karakter..."
                maxLength={36}
                className="flex-1 min-w-0 px-2.5 py-2 text-xs bg-zinc-50 border border-zinc-900/15 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
              />
              <button
                type="submit"
                disabled={!presetName.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Preset
              </button>
            </form>

            <div className="space-y-2">
              {presets.map((p) => {
                const isActive = activePresetId === p.id;
                const hasGlb = Boolean(p.externalConfig?.enabled && p.externalConfig?.activeId);
                return (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-xl border space-y-2 ${
                      isActive
                        ? 'border-zinc-900 bg-zinc-50'
                        : 'border-zinc-900/12 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-4 h-4 rounded shrink-0 border border-zinc-900/15"
                          style={{
                            backgroundColor: hasGlb
                              ? p.externalConfig?.color || '#d4d4d8'
                              : '#e4e4e7',
                          }}
                        />
                        <span className="text-xs font-semibold text-zinc-900 truncate">
                          {p.name}
                        </span>
                        {p.locked && (
                          <span
                            title="Preset terkunci"
                            className="inline-flex items-center gap-0.5 text-[10px] font-medium text-zinc-500 shrink-0"
                          >
                            <Lock
                              className="w-3 h-3 text-zinc-400"
                              aria-label="Preset terkunci"
                            />
                            <span>Terkunci</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-zinc-500 whitespace-nowrap shrink-0">
                        {hasGlb ? 'GLB + ' : ''}
                        {p.head.shape.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <p className="text-[10px] text-zinc-500 leading-snug">
                      {hasGlb
                        ? `Rambut GLB (${p.externalConfig?.fileName ?? 'eksternal'})`
                        : 'Tanpa Rambut'}
                      {' · '}Mata {(p.faceStyle ?? 'sweet_anime').replace(/_/g, ' ')}
                      {' · '}Ekspresi {p.expression ?? 'netral'}
                      {p.motionMode && p.motionMode !== 'idle' ? ` · Gerak ${p.motionMode}` : ''}
                      {p.camera?.activeView ? ` · Kamera ${p.camera.activeView.replace(/_/g, ' ')}` : ''}
                    </p>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLoadPreset(p)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                      >
                        <FolderOpen className="w-3 h-3" />
                        Muat Preset
                      </button>
                      {p.locked ? (
                        <button
                          type="button"
                          onClick={onCapturePreviewToStandardPreset}
                          title="Jadikan karakter yang tampil di Preview saat ini sebagai Preset Lumi - Standar Utama"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-800 hover:bg-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <BookmarkCheck className="w-3 h-3" />
                          {standardPresetNotice ? 'Tersimpan' : 'Set dari Preview'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onDuplicatePreset(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Duplikat
                        </button>
                      )}
                      {!p.locked && (
                        <button
                          type="button"
                          onClick={() => onDeletePreset(p.id)}
                          aria-label={`Hapus preset ${p.name}`}
                          className="p-1.5 rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-600 transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Persistent Footer Actions */}
      <div className="px-4 py-3 border-t border-zinc-900/10 bg-zinc-50 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onReset}
            title="Reset ke Preset Lumi - Standar Utama"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-700 bg-white border border-zinc-900/15 hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={onApply}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {appliedNotice ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Diterapkan
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                Terapkan
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
