export interface EmergencyCheckResult {
  isEmergency: boolean;
  matchedSignal?: string;
  directive?: string;
}

const EMERGENCY_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "chest pain",
    regex:
      /\b(chest\s*(pain|tightness|pressure|heaviness|discomfort)|pain\s+in\s+(my\s+)?chest|heart\s+attack)\b/i,
  },
  {
    label: "breathing difficulty",
    regex:
      /\b(can'?t\s+breathe|cannot\s+breathe|difficulty\s+breathing|shortness\s+of\s+breath|trouble\s+breathing|gasping\s+for\s+air|suffocating)\b/i,
  },
  {
    label: "severe bleeding",
    regex:
      /\b(severe\s+bleeding|heavy\s+bleeding|won'?t\s+stop\s+bleeding|uncontrolled\s+bleeding)\b/i,
  },
  {
    label: "unconsciousness or seizure",
    regex:
      /\b(unconscious|not\s+responding|unresponsive|fainted|passed\s+out|seizure|convulsion|fits)\b/i,
  },
  {
    label: "stroke symptoms",
    regex:
      /\b(stroke|face\s+drooping|slurred\s+speech|sudden\s+weakness|arm\s+numbness|paralysis)\b/i,
  },
  {
    label: "choking or self-harm",
    regex:
      /\b(choking|overdose|suicidal|want\s+to\s+die|kill\s+myself)\b/i,
  },
  // Roman Urdu emergency expressions
  {
    label: "seene mein dard",
    regex:
      /\b(seene\s+m(e|ei|ai)n\s+dard|seenay\s+m(e|ei|ai)n\s+dard|sine\s+m(e|ei|ai)n\s+dard|chhati\s+m(e|ei|ai)n\s+dard|dil\s+ka\s+dora|dil\s+m(e|ei|ai)n\s+dard)\b/i,
  },
  {
    label: "saans ki takleef",
    regex:
      /\b(saans\s+nahi\s+aa\s+raha|saans\s+ruk|saans\s+lene\s+m(e|ei|ai)n\s+(takleef|mushkil|masla)|dam\s+ghut)\b/i,
  },
  {
    label: "behosh / khoon / falij",
    regex:
      /\b(behosh|be-?hosh|bohat\s+khoon|zyada\s+khoon|khoon\s+nahi\s+ruk|falij)\b/i,
  },
];

const EMERGENCY_DIRECTIVE =
  "EMERGENCY ALERT: What you described may be a medical emergency. Please call 1122 immediately or go to the nearest hospital emergency department right now. I cannot book or schedule a routine clinic appointment for urgent symptoms.";

export function detectEmergency(text: string): EmergencyCheckResult {
  const normalized = text.trim();
  if (!normalized) {
    return { isEmergency: false };
  }

  for (const pattern of EMERGENCY_PATTERNS) {
    if (pattern.regex.test(normalized)) {
      return {
        isEmergency: true,
        matchedSignal: pattern.label,
        directive: EMERGENCY_DIRECTIVE,
      };
    }
  }

  return { isEmergency: false };
}
