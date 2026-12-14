import { GoogleGenAI, Type } from '@google/genai';
import type { TelemetrySnapshot, TroubleshootingResponse } from '../packages/shared-types/index';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export async function generateAiDiagnosticExplanation(
  query: string,
  telemetry?: TelemetrySnapshot | null,
): Promise<TroubleshootingResponse> {
  const ai = getAiClient();

  const systemInstruction = `You are PhoneGuard AI Diagnostic's repair and triage specialist.
Rules:
1. Clearly distinguish between measured telemetry, user-reported symptoms, and inferred possible causes.
2. NEVER claim to diagnose internal motherboard, PMIC, or SoC hardware defects directly from browser APIs.
3. For liquid/water damage, overheating, or swollen battery symptoms, prioritize immediate physical safety warnings first.
4. Keep advice concise, practical, non-alarmist, and accurate for Android, iOS, and web contexts.
5. Return valid JSON matching the requested schema.`;

  const promptContent = JSON.stringify({
    userSymptomQuery: query,
    measuredTelemetry: telemetry ?? null,
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this smartphone symptom report and optional telemetry:\n${promptContent}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          classification: {
            type: Type.STRING,
            description: 'One of: Hardware, Software, Hardware or Software, Connectivity, Safety Priority',
          },
          severity: {
            type: Type.STRING,
            description: 'One of: Informational, Low risk, Moderate risk, High risk, Critical',
          },
          safetyAlert: {
            type: Type.STRING,
            description: 'Safety warning if liquid, overheating, or swollen battery is suspected, else empty string',
          },
          measuredObservations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          reportedSymptoms: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          inferredCauses: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          safeSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedNextAction: { type: Type.STRING },
          whenToSeekRepair: { type: Type.STRING },
          followUpQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  const parsed = JSON.parse(text) as Partial<TroubleshootingResponse>;

  const validClassifications = [
    'Hardware',
    'Software',
    'Hardware or Software',
    'Connectivity',
    'Safety Priority',
  ] as const;
  const validSeverities = ['Informational', 'Low risk', 'Moderate risk', 'High risk', 'Critical'] as const;

  const classification = validClassifications.includes(parsed.classification as (typeof validClassifications)[number])
    ? (parsed.classification as TroubleshootingResponse['classification'])
    : 'Hardware or Software';
  const severity = validSeverities.includes(parsed.severity as (typeof validSeverities)[number])
    ? (parsed.severity as TroubleshootingResponse['severity'])
    : 'Informational';

  return {
    id: `ai-${Date.now()}`,
    query,
    classification,
    severity,
    safetyAlert: parsed.safetyAlert?.trim() ? parsed.safetyAlert.trim() : undefined,
    measuredObservations: Array.isArray(parsed.measuredObservations) ? parsed.measuredObservations : [],
    reportedSymptoms: Array.isArray(parsed.reportedSymptoms) ? parsed.reportedSymptoms : [query],
    inferredCauses: Array.isArray(parsed.inferredCauses) ? parsed.inferredCauses : [],
    safeSteps: Array.isArray(parsed.safeSteps) ? parsed.safeSteps : [],
    recommendedNextAction: parsed.recommendedNextAction || 'Review measurements and test affected sensors.',
    whenToSeekRepair: parsed.whenToSeekRepair || 'Consult a certified repair technician if symptoms persist.',
    followUpQuestions: Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions : [],
    source: 'gemini-ai',
  };
}
