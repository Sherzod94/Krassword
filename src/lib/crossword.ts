import { QuestionAnswer, PlacedWord, CrosswordGrid, GridCell, Direction } from '../types';

export function generateCrossword(items: QuestionAnswer[]): CrosswordGrid | null {
  if (items.length === 0) return null;

  let bestGrid: CrosswordGrid | null = null;
  let maxPlaced = -1;

  // Try multiple times with different starting words and random orderings
  // to find the most complete crossword
  const attempts = Math.min(items.length * 5, 100);

  for (let attempt = 0; attempt < attempts; attempt++) {
    const currentItems = [...items];
    
    // On first attempt, use longest word first. On others, shuffle.
    if (attempt > 0) {
      for (let i = currentItems.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [currentItems[i], currentItems[j]] = [currentItems[j], currentItems[i]];
      }
    } else {
      currentItems.sort((a, b) => b.answer.length - a.answer.length);
    }

    const result = attemptGeneration(currentItems);
    
    if (result.placedWords.length > maxPlaced) {
      maxPlaced = result.placedWords.length;
      bestGrid = finalizeGrid(result.placedWords);
      
      // If we placed all words, we can stop early
      if (maxPlaced === items.length) break;
    }
  }

  return bestGrid;
}

function attemptGeneration(items: QuestionAnswer[]): { placedWords: PlacedWord[] } {
  const placedWords: PlacedWord[] = [];
  const grid: { [key: string]: string } = {};

  // Place the first word at 0,0
  const first = items[0];
  const firstPlaced: PlacedWord = {
    ...first,
    x: 0,
    y: 0,
    direction: 'horizontal',
    number: 1,
  };
  placedWords.push(firstPlaced);
  for (let i = 0; i < first.answer.length; i++) {
    grid[`${i},0`] = first.answer[i];
  }

  let unplaced = items.slice(1);
  let changed = true;

  // Keep trying to place unplaced words as long as we're making progress
  while (unplaced.length > 0 && changed) {
    changed = false;
    for (let i = 0; i < unplaced.length; i++) {
      const item = unplaced[i];
      const bestPlacement = findBestPlacement(item, placedWords, grid);

      if (bestPlacement) {
        const newPlaced: PlacedWord = {
          ...item,
          ...bestPlacement,
          number: 0,
        };
        placedWords.push(newPlaced);
        
        // Update grid
        for (let j = 0; j < item.answer.length; j++) {
          const x = bestPlacement.direction === 'horizontal' ? bestPlacement.x + j : bestPlacement.x;
          const y = bestPlacement.direction === 'vertical' ? bestPlacement.y + j : bestPlacement.y;
          grid[`${x},${y}`] = item.answer[j];
        }
        
        unplaced.splice(i, 1);
        i--;
        changed = true;
      }
    }
  }

  // If we still have unplaced words and they simply don't intersect, 
  // we could try to place them in a free area to satisfy the "all words" requirement
  // but for a "real" crossword they should be connected.
  // Let's try to place remaining words in a non-intersecting way if they can't be intersected
  if (unplaced.length > 0) {
    for (const item of unplaced) {
      const placement = findFreePlacement(item, grid);
      if (placement) {
        placedWords.push({ ...item, ...placement, number: 0 });
        for (let j = 0; j < item.answer.length; j++) {
          const x = placement.direction === 'horizontal' ? placement.x + j : placement.x;
          const y = placement.direction === 'vertical' ? placement.y + j : placement.y;
          grid[`${x},${y}`] = item.answer[j];
        }
      }
    }
  }

  return { placedWords };
}

function findFreePlacement(item: QuestionAnswer, grid: { [key: string]: string }): { x: number; y: number; direction: Direction } | null {
  // Try to find a spot that doesn't collide with anything
  // We'll look around the existing bounds
  let minX = 0, minY = 0, maxX = 0, maxY = 0;
  Object.keys(grid).forEach(key => {
    const [x, y] = key.split(',').map(Number);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });

  // Try horizontal and vertical placements in a grid around the existing one
  const directions: Direction[] = ['horizontal', 'vertical'];
  for (const dir of directions) {
    // Try to place it 2 cells away from the current bounds to ensure no accidental adjacency
    for (let y = minY - 5; y <= maxY + 5; y++) {
      for (let x = minX - 5; x <= maxX + 5; x++) {
        if (canPlace(item.answer, x, y, dir, grid)) {
          return { x, y, direction: dir };
        }
      }
    }
  }
  return null;
}

function finalizeGrid(placedWords: PlacedWord[]): CrosswordGrid | null {
  if (placedWords.length === 0) return null;

  // Normalize coordinates
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  placedWords.forEach(w => {
    minX = Math.min(minX, w.x);
    minY = Math.min(minY, w.y);
    const endX = w.direction === 'horizontal' ? w.x + w.answer.length - 1 : w.x;
    const endY = w.direction === 'vertical' ? w.y + w.answer.length - 1 : w.y;
    maxX = Math.max(maxX, endX);
    maxY = Math.max(maxY, endY);
  });

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;

  const finalPlacedWords = placedWords.map(w => ({
    ...w,
    x: w.x - minX,
    y: w.y - minY,
  })).sort((a, b) => {
    if (a.y !== b.y) return a.y - b.y;
    return a.x - b.x;
  });

  let currentNumber = 1;
  const numberMap: { [key: string]: number } = {};
  finalPlacedWords.forEach(w => {
    const key = `${w.x},${w.y}`;
    if (!numberMap[key]) {
      numberMap[key] = currentNumber++;
    }
    w.number = numberMap[key];
  });

  const cells: (GridCell | null)[][] = Array.from({ length: height }, () => Array(width).fill(null));

  finalPlacedWords.forEach(w => {
    for (let i = 0; i < w.answer.length; i++) {
      const x = w.direction === 'horizontal' ? w.x + i : w.x;
      const y = w.direction === 'vertical' ? w.y + i : w.y;
      
      if (!cells[y][x]) {
        cells[y][x] = { char: w.answer[i], answer: '' };
      }
      
      if (i === 0) {
        if (!cells[y][x]!.isStartOf) cells[y][x]!.isStartOf = {};
        if (w.direction === 'horizontal') cells[y][x]!.isStartOf!.horizontal = w.number;
        else cells[y][x]!.isStartOf!.vertical = w.number;
        cells[y][x]!.number = w.number;
      }
    }
  });

  return {
    cells,
    width,
    height,
    placedWords: finalPlacedWords,
  };
}

function findBestPlacement(
  item: QuestionAnswer,
  placedWords: PlacedWord[],
  grid: { [key: string]: string }
): { x: number; y: number; direction: Direction } | null {
  let bestPlacement: { x: number; y: number; direction: Direction; score: number } | null = null;

  for (const placed of placedWords) {
    for (let i = 0; i < placed.answer.length; i++) {
      for (let j = 0; j < item.answer.length; j++) {
        if (placed.answer[i] === item.answer[j]) {
          // Potential intersection
          const intersectX = placed.direction === 'horizontal' ? placed.x + i : placed.x;
          const intersectY = placed.direction === 'vertical' ? placed.y + i : placed.y;

          const directions: Direction[] = placed.direction === 'horizontal' ? ['vertical'] : ['horizontal'];

          for (const dir of directions) {
            const startX = dir === 'horizontal' ? intersectX - j : intersectX;
            const startY = dir === 'vertical' ? intersectY - j : intersectY;

            if (canPlace(item.answer, startX, startY, dir, grid)) {
              const score = calculateScore(item.answer, startX, startY, dir, grid);
              if (!bestPlacement || score > bestPlacement.score) {
                bestPlacement = { x: startX, y: startY, direction: dir, score };
              }
            }
          }
        }
      }
    }
  }

  return bestPlacement;
}

function canPlace(
  word: string,
  x: number,
  y: number,
  direction: Direction,
  grid: { [key: string]: string }
): boolean {
  for (let i = 0; i < word.length; i++) {
    const curX = direction === 'horizontal' ? x + i : x;
    const curY = direction === 'vertical' ? y + i : y;

    // Check if cell is occupied by a different letter
    if (grid[`${curX},${curY}`] && grid[`${curX},${curY}`] !== word[i]) {
      return false;
    }

    // Check neighbors to avoid adjacent words (except at intersections)
    const neighbors = direction === 'horizontal' 
      ? [[0, 1], [0, -1]] // Top and bottom for horizontal word
      : [[1, 0], [-1, 0]]; // Left and right for vertical word

    for (const [dx, dy] of neighbors) {
      const nx = curX + dx;
      const ny = curY + dy;
      // If neighbor is occupied, it must be part of a word that intersects here
      if (grid[`${nx},${ny}`] && !grid[`${curX},${curY}`]) {
        return false;
      }
    }
    
    // Check ends
    if (i === 0) {
        const prevX = direction === 'horizontal' ? x - 1 : x;
        const prevY = direction === 'vertical' ? y - 1 : y;
        if (grid[`${prevX},${prevY}`]) return false;
    }
    if (i === word.length - 1) {
        const nextX = direction === 'horizontal' ? x + i + 1 : x;
        const nextY = direction === 'vertical' ? y + i + 1 : y;
        if (grid[`${nextX},${nextY}`]) return false;
    }
  }

  return true;
}

function calculateScore(
  word: string,
  x: number,
  y: number,
  direction: Direction,
  grid: { [key: string]: string }
): number {
  let score = 0;
  for (let i = 0; i < word.length; i++) {
    const curX = direction === 'horizontal' ? x + i : x;
    const curY = direction === 'vertical' ? y + i : y;
    if (grid[`${curX},${curY}`]) {
      score += 10; // Intersection
    }
  }
  return score;
}

export function convertToCyrillic(text: string): string {
  const map: { [key: string]: string } = {
    'A': 'А', 'B': 'Б', 'D': 'Д', 'E': 'Е', 'F': 'Ф', 'G': 'Г', 'H': 'Ҳ', 'I': 'И', 'J': 'Ж', 'K': 'К', 'L': 'Л', 'M': 'М', 'N': 'Н', 'O': 'О', 'P': 'П', 'Q': 'Қ', 'R': 'Р', 'S': 'С', 'T': 'Т', 'U': 'У', 'V': 'В', 'X': 'Х', 'Y': 'Й', 'Z': 'З', "O'": 'Ў', "G'": 'Ғ', 'SH': 'Ш', 'CH': 'Ч', 'NG': 'НГ'
  };
  
  let result = text.toUpperCase();
  // Handle multi-char combinations first
  const multi = ["O'", "G'", "SH", "CH", "NG"];
  multi.forEach(m => {
      const regex = new RegExp(m, 'g');
      result = result.replace(regex, map[m]);
  });
  
  // Handle single chars
  for (const [key, val] of Object.entries(map)) {
      if (key.length === 1) {
          const regex = new RegExp(key, 'g');
          result = result.replace(regex, val);
      }
  }
  
  return result;
}
