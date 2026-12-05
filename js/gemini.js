/* Talks to Google's Gemini API: photo in, structured nutrition JSON out.
   Direct port of the iOS GeminiService — same prompt, same response schema. */

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

const PROMPT = `You are a nutrition analyst. Examine the photo and identify every distinct food or drink
item visible, including sauces, oils, dressings and beverages.

For each item provide:
- name: a short common name
- portion: a realistic portion estimate for what is shown, with units
  (for example "1 cup (150 g)", "2 slices", "1 tbsp")
- calories and macros FOR THAT PORTION: calories (kcal), protein_g, carbs_g, fat_g,
  fiber_g, sugar_g, sodium_mg — all numbers
- confidence: your certainty from 0 to 1

Rules:
- Estimate portions from visual cues such as plate size, utensils and packaging.
- Include cooking oils, butter and sauces even when they are hard to see.
- If the image contains no food, return {"items": []}.
- Be realistic: do not inflate or deflate calories.
- Respond ONLY with the JSON object.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          portion: { type: 'STRING' },
          calories: { type: 'NUMBER' },
          protein_g: { type: 'NUMBER' },
          carbs_g: { type: 'NUMBER' },
          fat_g: { type: 'NUMBER' },
          fiber_g: { type: 'NUMBER' },
          sugar_g: { type: 'NUMBER' },
          sodium_mg: { type: 'NUMBER' },
          confidence: { type: 'NUMBER' }
        },
        required: [
          'name', 'portion', 'calories', 'protein_g', 'carbs_g',
          'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg', 'confidence'
        ]
      }
    }
  },
  required: ['items']
};

export class GeminiError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GeminiError';
  }
}

/** Sends a JPEG meal photo (data URL) to Gemini and returns detected foods. */
export async function analyzeMeal(imageDataURL, apiKey, model) {
  if (!apiKey) {
    throw new GeminiError('Add your free Gemini API key in Settings to analyze meals.');
  }

  const base64 = imageDataURL.split(',')[1];
  const body = {
    contents: [{
      parts: [
        { text: PROMPT },
        { inline_data: { mime_type: 'image/jpeg', data: base64 } }
      ]
    }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA
    }
  };

  let res;
  try {
    res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new GeminiError('Network error — check your connection and try again.');
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const msg = data?.error?.message || 'Unknown error.';
    throw new GeminiError(`Gemini error ${res.status}: ${msg}`);
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text)
    .find(Boolean);

  if (!text) {
    const block = data?.promptFeedback?.blockReason;
    throw new GeminiError(block ? `Request blocked (${block}).` : 'The model returned no text.');
  }

  return parseItems(text);
}

function parseItems(text) {
  let analysis;
  try {
    analysis = JSON.parse(stripFence(text));
  } catch {
    throw new GeminiError("Couldn't read the AI's answer. Please try again.");
  }

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

  const items = (Array.isArray(analysis?.items) ? analysis.items : [])
    .map((dto) => ({
      id: `fi-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: String(dto.name || '').trim(),
      portion: String(dto.portion || ''),
      facts: {
        calories: num(dto.calories),
        protein: num(dto.protein_g),
        carbs: num(dto.carbs_g),
        fat: num(dto.fat_g),
        fiber: num(dto.fiber_g),
        sugar: num(dto.sugar_g),
        sodium: num(dto.sodium_mg)
      },
      confidence: Math.min(1, Math.max(0, num(dto.confidence) || 0.8))
    }))
    .filter((i) => i.name);

  if (!items.length) {
    throw new GeminiError('No food could be detected in that photo. Try a clearer shot of the whole meal.');
  }
  return items;
}

function stripFence(text) {
  let t = text.trim();
  if (t.startsWith('```')) {
    const nl = t.indexOf('\n');
    if (nl >= 0) t = t.slice(nl + 1);
    const end = t.indexOf('```');
    if (end >= 0) t = t.slice(0, end);
    t = t.trim();
  }
  return t;
}
