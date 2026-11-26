import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const MEMORY_FILE = path.join(DATA_DIR, 'starbot_memory.json');

export interface StoredMemoryEntry {
  id: string;
  questionPattern: string;
  sampleQuestion: string;
  storedAnswer: string;
  topic: string;
  keywords: string[];
  gradeLevel: 'nursery' | 'primary';
  askCount: number;
  source: 'learned' | 'teacher';
  lastAskedAt: number;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'do', 'does', 'did',
  'what', 'why', 'how', 'when', 'where', 'who', 'which', 'can', 'could',
  'would', 'should', 'you', 'me', 'my', 'your', 'we', 'us', 'our', 'to',
  'of', 'in', 'on', 'at', 'for', 'with', 'about', 'please', 'tell', 'explain',
  'starbot', 'hey', 'hi', 'hello', 'and', 'or', 'it', 'that', 'this',
]);

export function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 10);
}

const DEFAULT_SEED: StoredMemoryEntry[] = [
  {
    id: 'seed-school',
    questionPattern: 'Angeda Stars Nursery and Primary School',
    sampleQuestion: 'What is our school name?',
    storedAnswer:
      'You are at Angeda Stars Nursery and Primary School, where young learners shine bright through curiosity, kindness, and discovery!',
    topic: 'School Spirit',
    keywords: ['angeda', 'stars', 'school', 'nursery', 'primary'],
    gradeLevel: 'primary',
    askCount: 1,
    source: 'teacher',
    lastAskedAt: Date.now(),
  },
];

let inMemoryCache: StoredMemoryEntry[] | null = null;

function ensureStore(): StoredMemoryEntry[] {
  if (inMemoryCache) {
    return inMemoryCache;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(MEMORY_FILE)) {
      inMemoryCache = [...DEFAULT_SEED];
      try {
        fs.writeFileSync(MEMORY_FILE, JSON.stringify(inMemoryCache, null, 2), 'utf-8');
      } catch {
        // Read-only filesystem fallback uses inMemoryCache cleanly
      }
      return inMemoryCache;
    }
    const raw = fs.readFileSync(MEMORY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    inMemoryCache = Array.isArray(parsed) ? parsed : [...DEFAULT_SEED];
    return inMemoryCache;
  } catch {
    inMemoryCache = [...DEFAULT_SEED];
    return inMemoryCache;
  }
}

function saveStore(items: StoredMemoryEntry[]) {
  const sliced = items.slice(0, 120);
  inMemoryCache = sliced;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(MEMORY_FILE, JSON.stringify(sliced, null, 2), 'utf-8');
  } catch {
    // Keep operating cleanly from inMemoryCache on read-only environments
  }
}

export function listMemories(): StoredMemoryEntry[] {
  return [...ensureStore()].sort((a, b) => b.lastAskedAt - a.lastAskedAt);
}

export function findMatchingMemories(query: string, limit = 4): Array<StoredMemoryEntry & { score: number }> {
  const queryKeywords = extractKeywords(query);
  const queryLower = query.toLowerCase().trim();
  const items = ensureStore();

  const scored = items
    .map((item) => {
      let score = 0;
      for (const kw of queryKeywords) {
        if (item.keywords.includes(kw)) score += 2;
        if (item.questionPattern.toLowerCase().includes(kw)) score += 1;
        if (item.topic.toLowerCase().includes(kw)) score += 0.5;
      }
      if (
        item.sampleQuestion.toLowerCase() === queryLower ||
        item.questionPattern.toLowerCase() === queryLower
      ) {
        score += 10;
      }
      // Slight boost for teacher-taught facts or frequently asked patterns
      if (item.source === 'teacher') score += 0.4;
      if (item.askCount > 1) score += Math.min(1.5, item.askCount * 0.25);
      return { ...item, score };
    })
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit);
}

export function learnFromInteraction(params: {
  question: string;
  answer: string;
  topic: string;
  gradeLevel: 'nursery' | 'primary';
  source?: 'learned' | 'teacher';
}): StoredMemoryEntry {
  const items = ensureStore();
  const keywords = extractKeywords(params.question);
  const now = Date.now();

  // Check if an existing pattern closely matches (>= 60% keyword overlap)
  let bestMatchIdx = -1;
  let bestOverlap = 0;
  for (let i = 0; i < items.length; i++) {
    const existing = items[i];
    if (keywords.length === 0) break;
    const overlap = keywords.filter((k) => existing.keywords.includes(k)).length;
    const ratio = overlap / Math.max(keywords.length, existing.keywords.length, 1);
    if (ratio >= 0.6 && ratio > bestOverlap) {
      bestOverlap = ratio;
      bestMatchIdx = i;
    }
  }

  if (bestMatchIdx >= 0 && params.source !== 'teacher') {
    const existing = items[bestMatchIdx];
    const updated: StoredMemoryEntry = {
      ...existing,
      sampleQuestion: params.question.trim(),
      storedAnswer: params.answer.trim(),
      topic: params.topic || existing.topic,
      keywords: Array.from(new Set([...existing.keywords, ...keywords])).slice(0, 12),
      askCount: existing.askCount + 1,
      lastAskedAt: now,
    };
    items[bestMatchIdx] = updated;
    saveStore(items);
    return updated;
  }

  const patternLabel =
    keywords.length > 0
      ? keywords.slice(0, 4).map((w) => w[0].toUpperCase() + w.slice(1)).join(' · ')
      : params.topic || 'Classroom Fact';

  const entry: StoredMemoryEntry = {
    id: `mem-${now}-${Math.random().toString(36).slice(2, 6)}`,
    questionPattern: patternLabel,
    sampleQuestion: params.question.trim(),
    storedAnswer: params.answer.trim(),
    topic: params.topic || 'Discovery',
    keywords,
    gradeLevel: params.gradeLevel,
    askCount: 1,
    source: params.source ?? 'learned',
    lastAskedAt: now,
  };

  items.unshift(entry);
  saveStore(items);
  return entry;
}

export function deleteMemory(id: string): boolean {
  const items = ensureStore();
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return false;
  saveStore(next);
  return true;
}

export function getRecentPatternSummary(limit = 5): string {
  const items = listMemories().slice(0, limit);
  if (items.length === 0) return '';
  return items
    .map(
      (m) =>
        `- [${m.topic}, asked ${m.askCount}x] Q: "${m.sampleQuestion}" -> Stored Answer: "${m.storedAnswer}"`,
    )
    .join('\n');
}
