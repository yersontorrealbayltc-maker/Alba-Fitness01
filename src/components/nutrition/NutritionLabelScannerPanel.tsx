import React, { useRef, useState } from 'react';
import { Camera, Check, FileText, Loader2, Plus } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button } from '../ui';
import { compressImageFile } from '../../utils/mediaUtils';
import {
  scanNutritionLabelPhoto,
  type ScannedNutritionLabel,
} from '../../services/nutritionService';
import {
  roundNutritionValue,
  roundOptionalNutritionValue,
  sanitizeMicronutrientProfile,
} from '../../../shared/nutritionShared';
import type { StagedFoodRow } from './FoodBreakdownChevronList';

export interface NutritionLabelScannerPanelProps {
  onAddScannedLabelItem: (row: StagedFoodRow) => void;
}

interface LabelDraftState {
  productName: string;
  servingGrams: string;
  caloriesKcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  fiberG: string;
  sugarsG: string;
  sodiumMg: string;
  ironMg: string;
  calciumMg: string;
  potassiumMg: string;
  vitaminDMcg: string;
  vitaminCMg: string;
}

const EMPTY_DRAFT: LabelDraftState = {
  productName: '',
  servingGrams: '100',
  caloriesKcal: '',
  proteinG: '',
  carbsG: '',
  fatG: '',
  fiberG: '',
  sugarsG: '0',
  sodiumMg: '0',
  ironMg: '',
  calciumMg: '',
  potassiumMg: '',
  vitaminDMcg: '',
  vitaminCMg: '',
};

function labelToDraft(label: ScannedNutritionLabel): LabelDraftState {
  return {
    productName: label.productName,
    servingGrams: String(label.servingGrams || 100),
    caloriesKcal: String(label.caloriesKcal),
    proteinG: String(label.proteinG),
    carbsG: String(label.carbsG),
    fatG: String(label.fatG),
    fiberG: label.fiberG === null ? '' : String(label.fiberG),
    sugarsG: String(label.sugarsG),
    sodiumMg: String(label.sodiumMg),
    ironMg: label.micronutrients.ironMg === null ? '' : String(label.micronutrients.ironMg),
    calciumMg:
      label.micronutrients.calciumMg === null ? '' : String(label.micronutrients.calciumMg),
    potassiumMg:
      label.micronutrients.potassiumMg === null ? '' : String(label.micronutrients.potassiumMg),
    vitaminDMcg:
      label.micronutrients.vitaminDMcg === null ? '' : String(label.micronutrients.vitaminDMcg),
    vitaminCMg:
      label.micronutrients.vitaminCMg === null ? '' : String(label.micronutrients.vitaminCMg),
  };
}

export const NutritionLabelScannerPanel: React.FC<NutritionLabelScannerPanelProps> = ({
  onAddScannedLabelItem,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [scanning, setScanning] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<LabelDraftState>(EMPTY_DRAFT);
  const [infoMsg, setInfoMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanning(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1024,
        maxHeight: 1024,
        quality: 0.78,
        outputFormat: 'image/jpeg',
      });
      const dataUrl = typeof compressed === 'string' ? compressed : '';
      const base64 = dataUrl.replace(/^data:[^;]+;base64,/i, '');
      const scanned = await scanNutritionLabelPhoto(base64, 'image/jpeg');
      setDraft(labelToDraft(scanned));
      setEditorOpen(true);
      setInfoMsg(
        scanned.notes ||
          'Etiqueta leída. Revisa y edita cualquier valor manualmente antes de agregarlo.'
      );
    } catch (err) {
      setEditorOpen(true);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo leer la etiqueta automáticamente. Puedes completar los campos manualmente.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmLabelItem = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const grams = Math.max(1, Math.min(5000, Math.round(Number(draft.servingGrams) || 100)));
    const caloriesKcal = roundNutritionValue(Number(draft.caloriesKcal) || 0, 0);
    const proteinG = roundNutritionValue(Number(draft.proteinG) || 0, 1);
    const carbsG = roundNutritionValue(Number(draft.carbsG) || 0, 1);
    const fatG = roundNutritionValue(Number(draft.fatG) || 0, 1);
    const fiberG = draft.fiberG.trim() === '' ? null : roundOptionalNutritionValue(draft.fiberG, 1);
    const sugarsG = roundNutritionValue(Number(draft.sugarsG) || 0, 1);
    const sodiumMg = roundNutritionValue(Number(draft.sodiumMg) || 0, 0);

    if (caloriesKcal === 0 && proteinG === 0 && carbsG === 0 && fatG === 0) {
      setErrorMsg('Ingresa al menos calorías o macronutrientes de la etiqueta.');
      return;
    }

    const micronutrients = sanitizeMicronutrientProfile({
      ironMg: draft.ironMg.trim() === '' ? null : Number(draft.ironMg),
      calciumMg: draft.calciumMg.trim() === '' ? null : Number(draft.calciumMg),
      potassiumMg: draft.potassiumMg.trim() === '' ? null : Number(draft.potassiumMg),
      vitaminDMcg: draft.vitaminDMcg.trim() === '' ? null : Number(draft.vitaminDMcg),
      vitaminCMg: draft.vitaminCMg.trim() === '' ? null : Number(draft.vitaminCMg),
    });

    const row: StagedFoodRow = {
      id: `label_${Date.now().toString(36)}`,
      name: draft.productName.trim() || 'Producto por etiqueta nutricional',
      grams,
      source: 'user_adjusted',
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      sodiumMg,
      sugarsG,
      ...(micronutrients ? { micronutrients } : {}),
      selectionReason: 'Leído/editado desde etiqueta nutricional',
    };

    onAddScannedLabelItem(row);
    setDraft(EMPTY_DRAFT);
    setEditorOpen(false);
    setInfoMsg('Producto de etiqueta agregado a tu comida.');
  };

  return (
    <div
      data-testid="nutrition-label-scanner-panel"
      className="pt-4 border-t border-[var(--alba-hairline)] space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <p className={`text-xs font-bold inline-flex items-center gap-1.5 ${ALBA_CLASSES.textPrimary}`}>
            <FileText className="w-4 h-4 text-[#F04E23] shrink-0" />
            <span>Escaneo de etiqueta nutricional</span>
          </p>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Fotografía la tabla nutricional de cualquier envase o edítala manualmente (incluye micronutrientes si aparecen).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            data-testid="label-photo-file-input"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <Button
            variant="primary"
            disabled={scanning}
            leftIcon={
              scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />
            }
            data-testid="scan-label-photo-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            {scanning ? 'Leyendo etiqueta...' : 'Escanear etiqueta'}
          </Button>
          <Button
            variant="secondary"
            leftIcon={<Plus className="w-4 h-4" />}
            data-testid="manual-label-editor-btn"
            onClick={() => setEditorOpen((v) => !v)}
          >
            {editorOpen ? 'Ocultar editor' : 'Editar manual'}
          </Button>
        </div>
      </div>

      {infoMsg && (
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{infoMsg}</p>
      )}
      {errorMsg && (
        <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{errorMsg}</p>
      )}

      {editorOpen && (
        <form
          onSubmit={handleConfirmLabelItem}
          data-testid="nutrition-label-editor-form"
          className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="sm:col-span-2 block space-y-1 text-xs">
              <span className={`font-semibold ${ALBA_CLASSES.textMuted}`}>Nombre del producto</span>
              <input
                type="text"
                value={draft.productName}
                onChange={(e) => setDraft((d) => ({ ...d, productName: e.target.value }))}
                placeholder="Ej. Yogur griego sin azúcar"
                data-testid="label-input-name"
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs sm:text-sm text-[var(--alba-ink)]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className={`font-semibold ${ALBA_CLASSES.textMuted}`}>Porción (g)</span>
              <input
                type="number"
                min={1}
                max={5000}
                value={draft.servingGrams}
                onChange={(e) => setDraft((d) => ({ ...d, servingGrams: e.target.value }))}
                data-testid="label-input-grams"
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs sm:text-sm font-mono-num text-[var(--alba-ink)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-num">
            {(
              [
                ['caloriesKcal', 'Calorías (kcal)', 'label-input-kcal'],
                ['proteinG', 'Proteína (g)', 'label-input-protein'],
                ['carbsG', 'Carbos (g)', 'label-input-carbs'],
                ['fatG', 'Grasas (g)', 'label-input-fat'],
                ['fiberG', 'Fibra (g, opc.)', 'label-input-fiber'],
                ['sugarsG', 'Azúcares (g)', 'label-input-sugars'],
                ['sodiumMg', 'Sodio (mg)', 'label-input-sodium'],
              ] as const
            ).map(([field, labelText, testId]) => (
              <label key={field} className="block space-y-1">
                <span className={ALBA_CLASSES.textMuted}>{labelText}</span>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={draft[field]}
                  onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                  data-testid={testId}
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs text-[var(--alba-ink)]"
                />
              </label>
            ))}
          </div>

          <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-2">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
              Micronutrientes de la etiqueta (opcional — déjalo vacío si no figura)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono-num">
              {(
                [
                  ['ironMg', 'Hierro (mg)', 'label-input-iron'],
                  ['calciumMg', 'Calcio (mg)', 'label-input-calcium'],
                  ['potassiumMg', 'Potasio (mg)', 'label-input-potassium'],
                  ['vitaminDMcg', 'Vit. D (µg)', 'label-input-vitd'],
                  ['vitaminCMg', 'Vit. C (mg)', 'label-input-vitc'],
                ] as const
              ).map(([field, labelText, testId]) => (
                <label key={field} className="block space-y-1">
                  <span className={ALBA_CLASSES.textMuted}>{labelText}</span>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    placeholder="n/d"
                    value={draft[field]}
                    onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                    data-testid={testId}
                    className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs text-[var(--alba-ink)]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              leftIcon={<Check className="w-4 h-4" />}
              data-testid="label-add-to-meal-btn"
            >
              Agregar al plato
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};
