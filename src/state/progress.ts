import factions from '../data/factions.json' with { type: 'json' };

const SAVE_KEY = 'sanguo-yitianxia-save-v1';
const factionIds = new Set(factions.map((faction) => faction.id));

export interface Progress {
  version: number;
  factionId: string | null;
  achievements: string[];
  soundEnabled: boolean;
  musicEnabled: boolean;
  tutorialSeen: boolean;
}

export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const initialProgress = (): Progress => ({
  version: 2,
  factionId: null,
  achievements: [],
  soundEnabled: true,
  musicEnabled: false,
  tutorialSeen: false
});

export function createProgressStore(storage: StoragePort) {
  function load(): Progress {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return initialProgress();
    try {
      const value: unknown = JSON.parse(raw);
      if (!value || typeof value !== 'object') return initialProgress();
      const saved = value as Partial<Progress>;
      return {
        version: 2,
        factionId: typeof saved.factionId === 'string' && factionIds.has(saved.factionId) ? saved.factionId : null,
        achievements: Array.isArray(saved.achievements) ? saved.achievements.filter((id): id is string => id === 'first-allegiance') : [],
        soundEnabled: typeof saved.soundEnabled === 'boolean' ? saved.soundEnabled : true,
        musicEnabled: typeof saved.musicEnabled === 'boolean' ? saved.musicEnabled : false,
        tutorialSeen: typeof saved.tutorialSeen === 'boolean' ? saved.tutorialSeen : false
      };
    } catch {
      return initialProgress();
    }
  }

  function save(progress: Progress): void {
    storage.setItem(SAVE_KEY, JSON.stringify(progress));
  }

  return {
    load,
    chooseFaction(id: string): Progress {
      if (!factionIds.has(id)) throw new Error(`Unknown faction: ${id}`);
      const current = load();
      const next = {
        ...current,
        factionId: id,
        achievements: [...new Set([...current.achievements, 'first-allegiance'])]
      };
      save(next);
      return next;
    },
    setSoundEnabled(enabled: boolean): Progress {
      const next = { ...load(), soundEnabled: enabled };
      save(next);
      return next;
    },
    setMusicEnabled(enabled: boolean): Progress {
      const next = { ...load(), musicEnabled: enabled };
      save(next);
      return next;
    },
    completeTutorial(): Progress {
      const next = { ...load(), tutorialSeen: true };
      save(next);
      return next;
    },
    replayTutorial(): Progress {
      const next = { ...load(), tutorialSeen: false };
      save(next);
      return next;
    },
    reset(): void { storage.removeItem(SAVE_KEY); }
  };
}
