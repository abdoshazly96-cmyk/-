
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Translation, QuizQuestion, TextAnalysisResponse } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const fetchWithRetry = async <T>(fn: () => Promise<T>, retries = 3, delay = 3000): Promise<T> => {
  try {
    return await fn();
  } catch (e: any) {
    const isQuotaError = e.message?.includes('429') || e.status === 429;
    if (retries > 0 && isQuotaError) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return fetchWithRetry(fn, retries - 1, delay * 1.5);
    }
    throw e;
  }
};

export const generateAudio = async (text: string, voiceName: string = 'Kore'): Promise<string> => {
  return fetchWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: `Read this Arabic text clearly: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName },
          },
        },
      },
    });
    const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioData) throw new Error("لم يتم استلام بيانات صوتية");
    return audioData;
  }, 2, 4000);
};

export const analyzeText = async (text: string): Promise<TextAnalysisResponse> => {
  return fetchWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Analyze this Arabic text for an Indonesian learner: "${text}". Extract key difficult words and provide a short summary in Indonesian.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            difficultWords: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  arabic: { type: Type.STRING },
                  transliteration: { type: Type.STRING },
                  indonesian: { type: Type.STRING },
                  wordType: { type: Type.STRING },
                  definition: { type: Type.STRING },
                  examples: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: { ar: { type: Type.STRING }, id: { type: Type.STRING } }
                    }
                  },
                  synonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
                  antonyms: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["arabic", "indonesian", "definition", "examples"]
              }
            }
          },
          required: ["summary", "difficultWords"]
        }
      }
    });
    return JSON.parse(response.text.trim());
  });
};

export const lookupSingleWord = async (word: string): Promise<Translation> => {
  return fetchWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Analyze the Arabic word: "${word}" for Indonesian students. Provide details in JSON.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            arabic: { type: Type.STRING },
            transliteration: { type: Type.STRING },
            indonesian: { type: Type.STRING },
            wordType: { type: Type.STRING },
            definition: { type: Type.STRING },
            examples: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: { ar: { type: Type.STRING }, id: { type: Type.STRING } }
              }
            },
            synonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
            antonyms: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["arabic", "indonesian", "definition", "examples"]
        }
      }
    });
    return JSON.parse(response.text.trim());
  });
};

export const generateTextQuiz = async (text: string): Promise<QuizQuestion[]> => {
  return fetchWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Generate 5 multiple-choice questions in Indonesian for: "${text}".`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING }
            },
            required: ["question", "options", "correctAnswer", "explanation"]
          }
        }
      }
    });
    return JSON.parse(response.text.trim());
  });
};
