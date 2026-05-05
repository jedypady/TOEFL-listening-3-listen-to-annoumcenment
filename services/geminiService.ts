
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { AnnouncementContent } from '../types';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const contentGenerationModel = 'gemini-2.5-flash';
const ttsModel = 'gemini-2.5-flash-preview-tts';

export async function generateAnnouncementAndQuestions(): Promise<AnnouncementContent> {
  const prompt = `
    Generate a short academic-related announcement, between 40 and 85 words. 
    Also, create two multiple-choice questions about the announcement. 
    Each question should have four options, with one being the correct answer. 
    The announcement could be about schedules, directions, rules, or student achievements.
    Ensure the options are distinct and the correct answer is one of the provided options.
  `;
  
  const response = await ai.models.generateContent({
    model: contentGenerationModel,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          announcementText: {
            type: Type.STRING,
            description: "The full text of the academic announcement.",
          },
          questions: {
            type: Type.ARRAY,
            description: "An array of two multiple-choice questions.",
            items: {
              type: Type.OBJECT,
              properties: {
                questionText: {
                  type: Type.STRING,
                  description: "The text of the question.",
                },
                options: {
                  type: Type.ARRAY,
                  description: "An array of four string options for the question.",
                  items: { type: Type.STRING },
                },
                correctAnswer: {
                  type: Type.STRING,
                  description: "The correct answer, which must be one of the strings in the 'options' array.",
                },
              },
              required: ["questionText", "options", "correctAnswer"],
            },
          },
        },
        required: ["announcementText", "questions"],
      },
    },
  });

  const jsonString = response.text.trim();
  const parsedResponse = JSON.parse(jsonString);

  // Basic validation to ensure we have the correct structure
  if (!parsedResponse.announcementText || !Array.isArray(parsedResponse.questions) || parsedResponse.questions.length !== 2) {
    throw new Error("Invalid response structure from API.");
  }

  return parsedResponse as AnnouncementContent;
}


export async function generateSpeech(text: string): Promise<string> {
  const response = await ai.models.generateContent({
    model: ttsModel,
    contents: [{ parts: [{ text: text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  if (!base64Audio) {
    throw new Error("Failed to generate audio from the API.");
  }
  
  return base64Audio;
}
   