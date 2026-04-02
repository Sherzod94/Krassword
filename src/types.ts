export type Direction = 'horizontal' | 'vertical';

export interface QuestionAnswer {
  id: string;
  question: string;
  answer: string;
}

export interface PlacedWord {
  id: string;
  question: string;
  answer: string;
  x: number;
  y: number;
  direction: Direction;
  number: number;
}

export interface GridCell {
  char: string;
  number?: number;
  isStartOf?: {
    horizontal?: number;
    vertical?: number;
  };
  answer: string;
}

export interface CrosswordGrid {
  cells: (GridCell | null)[][];
  width: number;
  height: number;
  placedWords: PlacedWord[];
}

export type Language = 'latin' | 'cyrillic';

export interface Crossword {
  id: string;
  title: string;
  grid: CrosswordGrid;
  language: Language;
  created_at?: string;
}
