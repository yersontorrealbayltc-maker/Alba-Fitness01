import { Type } from '@google/genai';
import {
  classifyGeminiError,
  createGeminiClient,
  GEMINI_AUTO_FALLBACK_ENABLED,
  GEMINI_MODELS,
  isGeminiConfigured,
  parseGeminiJsonPayload,
  sanitizeSecretFreeError,
  withTimeoutAndRetry,
  type GeminiDiagnosticCapabilities,
  type GeminiErrorCategory,
  type GeminiListedModelSummary,
  type StructuredJsonSupportStatus,
} from './typesAndConfig.js';

export async function listAvailableGeminiModels(limit = 80): Promise<{
  configured: boolean;
  ok: boolean;
  errorCategory?: GeminiErrorCategory;
  errorMessage?: string;
  models: GeminiListedModelSummary[];
}> {
  if (!isGeminiConfigured()) {
    return {
      configured: false,
      ok: false,
      errorCategory: 'not_configured',
      errorMessage: 'GEMINI_API_KEY no configurada en el servidor.',
      models: [],
    };
  }
  try {
    const ai = createGeminiClient();
    const pager = await withTimeoutAndRetry(() => ai.models.list(), 0, 12_000);
    const models: GeminiListedModelSummary[] = [];
    for await (const entry of pager) {
      const rawName = String(entry.name || '');
      const id = rawName.replace(/^models\//, '');
      const actionsRaw = (entry as { supportedActions?: unknown }).supportedActions;
      const supportedActions = Array.isArray(actionsRaw)
        ? actionsRaw.filter((a): a is string => typeof a === 'string')
        : [];
      const supportsGenerateContent =
        supportedActions.length === 0 ||
        supportedActions.some((a) => /generateContent/i.test(a));
      models.push({
        id,
        rawName,
        displayName: String(entry.displayName || id),
        supportedActions,
        supportsGenerateContent,
      });
      if (models.length >= limit) break;
    }
    return { configured: true, ok: true, models };
  } catch (err) {
    const classified = classifyGeminiError(err);
    return {
      configured: true,
      ok: false,
      errorCategory: classified.category,
      errorMessage: classified.safeMessage,
      models: [],
    };
  }
}

export async function diagnoseGeminiModelSetup(options?: {
  runLiveProbe?: boolean;
  deps?: {
    isConfigured?: () => boolean;
    listModels?: (limit?: number) => ReturnType<typeof listAvailableGeminiModels>;
    runJsonProbe?: (model: string) => Promise<{ text?: string }>;
  };
}): Promise<{
  configured: boolean;
  configuredModel: string;
  fallbackEnabled: boolean;
  modelSwitched: false;
  capabilities: GeminiDiagnosticCapabilities;
  catalogCheck: {
    ok: boolean;
    errorCategory?: GeminiErrorCategory;
    errorMessage?: string;
    totalModelsListed: number;
    configuredModelListed: boolean;
    configuredModelInfo: GeminiListedModelSummary | null;
    availableGenerateContentIds: string[];
  };
  liveProbe: {
    executed: boolean;
    connected: boolean;
    model: string;
    generateContentTested: boolean;
    generateContentSucceeded: boolean;
    structuredJsonTested: boolean;
    structuredJsonSupported: StructuredJsonSupportStatus;
    latencyMs?: number;
    errorCategory?: GeminiErrorCategory;
    message: string;
  };
}> {
  const configuredModel = GEMINI_MODELS.COACH;
  const configured = options?.deps?.isConfigured ? options.deps.isConfigured() : isGeminiConfigured();

  if (!configured) {
    const capabilities: GeminiDiagnosticCapabilities = {
      modelListed: false,
      generateContentDeclared: false,
      generateContentTested: false,
      generateContentSucceeded: false,
      structuredJsonTested: false,
      structuredJsonSupported: 'not_tested',
    };
    return {
      configured: false,
      configuredModel,
      fallbackEnabled: GEMINI_AUTO_FALLBACK_ENABLED,
      modelSwitched: false,
      capabilities,
      catalogCheck: {
        ok: false,
        errorCategory: 'not_configured',
        errorMessage: 'GEMINI_API_KEY no configurada en el servidor.',
        totalModelsListed: 0,
        configuredModelListed: false,
        configuredModelInfo: null,
        availableGenerateContentIds: [],
      },
      liveProbe: {
        executed: false,
        connected: false,
        model: configuredModel,
        generateContentTested: false,
        generateContentSucceeded: false,
        structuredJsonTested: false,
        structuredJsonSupported: 'not_tested',
        errorCategory: 'not_configured',
        message: 'GEMINI_API_KEY no configurada en el servidor.',
      },
    };
  }

  const listed = options?.deps?.listModels
    ? await options.deps.listModels(100)
    : await listAvailableGeminiModels(100);
  const configuredModelInfo =
    listed.models.find((m) => m.id === configuredModel || m.rawName === `models/${configuredModel}`) ||
    null;
  const modelListed = Boolean(configuredModelInfo);
  const generateContentDeclared = Boolean(configuredModelInfo?.supportsGenerateContent);
  const availableGenerateContentIds = listed.models
    .filter((m) => m.supportsGenerateContent)
    .map((m) => m.id)
    .slice(0, 30);

  const catalogCheck = {
    ok: listed.ok,
    errorCategory: listed.errorCategory,
    errorMessage: listed.errorMessage,
    totalModelsListed: listed.models.length,
    configuredModelListed: modelListed,
    configuredModelInfo,
    availableGenerateContentIds,
  };

  const runLiveProbe = options?.runLiveProbe !== false;
  if (!runLiveProbe) {
    const capabilities: GeminiDiagnosticCapabilities = {
      modelListed,
      generateContentDeclared,
      generateContentTested: false,
      generateContentSucceeded: false,
      structuredJsonTested: false,
      structuredJsonSupported: 'not_tested',
    };
    return {
      configured: true,
      configuredModel,
      fallbackEnabled: GEMINI_AUTO_FALLBACK_ENABLED,
      modelSwitched: false,
      capabilities,
      catalogCheck,
      liveProbe: {
        executed: false,
        connected: false,
        model: configuredModel,
        generateContentTested: false,
        generateContentSucceeded: false,
        structuredJsonTested: false,
        structuredJsonSupported: 'not_tested',
        message: 'Sonda en vivo omitida por parámetro; compatibilidad con JSON estructurado no comprobada.',
      },
    };
  }

  const start = Date.now();
  let res: { text?: string };
  try {
    res = options?.deps?.runJsonProbe
      ? await options.deps.runJsonProbe(configuredModel)
      : await withTimeoutAndRetry(
          () => {
            const ai = createGeminiClient();
            return ai.models.generateContent({
              model: configuredModel,
              contents: 'Responde únicamente JSON válido con {"ok": true}.',
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: { ok: { type: Type.BOOLEAN } },
                  required: ['ok'],
                },
              },
            });
          },
          0,
          12_000
        );
  } catch (err) {
    const classified = classifyGeminiError(err);
    const capabilities: GeminiDiagnosticCapabilities = {
      modelListed,
      generateContentDeclared,
      generateContentTested: true,
      generateContentSucceeded: false,
      structuredJsonTested: false,
      structuredJsonSupported: 'not_tested',
    };
    return {
      configured: true,
      configuredModel,
      fallbackEnabled: GEMINI_AUTO_FALLBACK_ENABLED,
      modelSwitched: false,
      capabilities,
      catalogCheck,
      liveProbe: {
        executed: true,
        connected: false,
        model: configuredModel,
        generateContentTested: true,
        generateContentSucceeded: false,
        structuredJsonTested: false,
        structuredJsonSupported: 'not_tested',
        latencyMs: Date.now() - start,
        errorCategory: classified.category,
        message: classified.safeMessage,
      },
    };
  }

  let parsedOk = false;
  let structuredJsonSupported: StructuredJsonSupportStatus = 'incompatible';
  let probeMessage =
    'El modelo respondió a generateContent pero no devolvió JSON estructurado válido.';
  try {
    const parsed = parseGeminiJsonPayload<{ ok?: boolean }>(res.text, 'model_diagnostic');
    if (parsed.ok === true) {
      parsedOk = true;
      structuredJsonSupported = 'supported';
      probeMessage = 'El modelo respondió correctamente a generateContent con JSON estructurado.';
    } else {
      probeMessage = 'El modelo respondió a generateContent, pero el JSON no validó {"ok": true}.';
    }
  } catch (err) {
    probeMessage = sanitizeSecretFreeError(err);
  }

  const capabilities: GeminiDiagnosticCapabilities = {
    modelListed,
    generateContentDeclared,
    generateContentTested: true,
    generateContentSucceeded: true,
    structuredJsonTested: true,
    structuredJsonSupported,
  };

  return {
    configured: true,
    configuredModel,
    fallbackEnabled: GEMINI_AUTO_FALLBACK_ENABLED,
    modelSwitched: false,
    capabilities,
    catalogCheck,
    liveProbe: {
      executed: true,
      connected: parsedOk,
      model: configuredModel,
      generateContentTested: true,
      generateContentSucceeded: true,
      structuredJsonTested: true,
      structuredJsonSupported,
      latencyMs: Date.now() - start,
      message: probeMessage,
    },
  };
}

export async function verifyGeminiConnection(): Promise<{
  configured: boolean;
  connected: boolean;
  model: string;
  modelSwitched: false;
  fallbackEnabled: false;
  errorCategory?: GeminiErrorCategory;
  latencyMs?: number;
  message: string;
}> {
  if (!isGeminiConfigured()) {
    return {
      configured: false,
      connected: false,
      model: GEMINI_MODELS.HEALTH_PROBE,
      modelSwitched: false,
      fallbackEnabled: GEMINI_AUTO_FALLBACK_ENABLED,
      errorCategory: 'not_configured',
      message: 'GEMINI_API_KEY no configurada en el servidor.',
    };
  }

  const start = Date.now();
  try {
    const ai = createGeminiClient();
    const response = await withTimeoutAndRetry(
      () =>
        ai.models.generateContent({
          model: GEMINI_MODELS.HEALTH_PROBE,
          contents: 'Responde únicamente con la palabra OK.',
        }),
      0,
      10_000
    );
    const text = (response.text || '').trim();
    return {
      configured: true,
      connected: Boolean(text),
      model: GEMINI_MODELS.HEALTH_PROBE,
      modelSwitched: false,
      fallbackEnabled: GEMINI_AUTO_FALLBACK_ENABLED,
      latencyMs: Date.now() - start,
      message: text
        ? 'Conexión real verificada con Gemini.'
        : 'Gemini respondió sin texto.',
    };
  } catch (err) {
    const classified = classifyGeminiError(err);
    return {
      configured: true,
      connected: false,
      model: GEMINI_MODELS.HEALTH_PROBE,
      modelSwitched: false,
      fallbackEnabled: GEMINI_AUTO_FALLBACK_ENABLED,
      errorCategory: classified.category,
      latencyMs: Date.now() - start,
      message: classified.safeMessage,
    };
  }
}
