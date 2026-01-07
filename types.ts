
export interface WordAnalysis extends Translation {
  audioBase64?: string;
}

export interface Translation {
  arabic: string;
  transliteration: string;
  indonesian: string;
  wordType: string;
  definition: string;
  examples: {
    ar: string;
    id: string;
  }[];
  synonyms: string[];
  antonyms: string[];
}

export interface SavedWord extends Translation {
  id: string;
  savedAt: number;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export enum AppTab {
  Reader = 'reader',
  Vocabulary = 'vocabulary',
  Quiz = 'quiz',
  Flashcards = 'flashcards'
}

export interface TextAnalysisResponse {
  difficultWords: Translation[];
  summary: string;
}
