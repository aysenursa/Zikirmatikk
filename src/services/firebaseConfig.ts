import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import { FirebaseConfigInput } from '../types';

export const FIREBASE_CONFIG_STORAGE_KEY = '@pembe_zikirmatik_firebase_config_v1';

const PLACEHOLDER_PATTERNS = [
  /your[_-\s]?api[_-\s]?key/i,
  /your[_-\s]?project/i,
  /placeholder/i,
  /replace[_-\s]?me/i,
  /change[_-\s]?me/i,
  /^xxx+$/i,
  /<[^>]+>/,
];

const firestoreCache = new Map<string, Firestore>();

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

function cleanOptionalString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 && !isPlaceholder(trimmed) ? trimmed : undefined;
}

function normalizeConfig(
  raw: Partial<FirebaseConfigInput> | null | undefined
): FirebaseConfigInput | null {
  if (!raw || typeof raw !== 'object') return null;

  const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '';
  const projectId = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';

  if (apiKey.length < 8 || projectId.length < 2) {
    return null;
  }
  if (isPlaceholder(apiKey) || isPlaceholder(projectId)) {
    return null;
  }

  const normalized: FirebaseConfigInput = {
    apiKey,
    projectId,
  };

  const authDomain = cleanOptionalString(raw.authDomain);
  const storageBucket = cleanOptionalString(raw.storageBucket);
  const messagingSenderId = cleanOptionalString(raw.messagingSenderId);
  const appId = cleanOptionalString(raw.appId);

  if (authDomain) normalized.authDomain = authDomain;
  if (storageBucket) normalized.storageBucket = storageBucket;
  if (messagingSenderId) normalized.messagingSenderId = messagingSenderId;
  if (appId) normalized.appId = appId;

  return normalized;
}

export function isFirebaseConfigValid(
  config: Partial<FirebaseConfigInput> | null | undefined
): config is FirebaseConfigInput {
  return normalizeConfig(config) !== null;
}

export function parseFirebaseConfigInput(raw: string): FirebaseConfigInput | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Try direct JSON parse first
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const normalized = normalizeConfig(parsed as Partial<FirebaseConfigInput>);
      if (normalized) return normalized;
    }
  } catch {
    // Fall through to JS object snippet parser
  }

  // 2. Parse Firebase Console JS snippet (e.g. `const firebaseConfig = { apiKey: "...", ... };`)
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  const candidateBody =
    firstBrace !== -1 && lastBrace > firstBrace
      ? trimmed.slice(firstBrace, lastBrace + 1)
      : trimmed;

  const extracted: Partial<FirebaseConfigInput> = {};
  const fieldRegex =
    /(?:["']?(apiKey|authDomain|projectId|storageBucket|messagingSenderId|appId)["']?)\s*:\s*(?:"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)')/g;

  let match: RegExpExecArray | null;
  while ((match = fieldRegex.exec(candidateBody)) !== null) {
    const key = match[1] as keyof FirebaseConfigInput;
    const value = (match[2] ?? match[3] ?? '').trim();
    if (value) {
      extracted[key] = value;
    }
  }

  return normalizeConfig(extracted);
}

export function getEnvFirebaseConfig(): FirebaseConfigInput | null {
  if (typeof process === 'undefined' || !process.env) {
    return null;
  }

  return normalizeConfig({
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  });
}

export async function loadSavedFirebaseConfig(): Promise<FirebaseConfigInput | null> {
  try {
    const raw = await AsyncStorage.getItem(FIREBASE_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return normalizeConfig(parsed as Partial<FirebaseConfigInput>);
  } catch {
    return null;
  }
}

export async function saveCustomFirebaseConfig(config: FirebaseConfigInput): Promise<void> {
  const normalized = normalizeConfig(config);
  if (!normalized) {
    throw new Error('Geçersiz Firebase yapılandırması.');
  }
  await AsyncStorage.setItem(FIREBASE_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
}

export async function clearCustomFirebaseConfig(): Promise<void> {
  try {
    await AsyncStorage.removeItem(FIREBASE_CONFIG_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export async function getActiveFirebaseConfig(): Promise<FirebaseConfigInput | null> {
  const saved = await loadSavedFirebaseConfig();
  if (saved) return saved;
  return getEnvFirebaseConfig();
}

function getFirebaseAppName(config: FirebaseConfigInput): string {
  const safeProject = config.projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const keyPrefix = config.apiKey.slice(0, 6).replace(/[^a-zA-Z0-9_-]/g, '_');
  const keySuffix = config.apiKey.slice(-6).replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${safeProject}:${keyPrefix}_${keySuffix}_${config.apiKey.length}`;
}

function getOrInitializeApp(config: FirebaseConfigInput): FirebaseApp {
  const appName = getFirebaseAppName(config);
  const existing = getApps().find((app) => app.name === appName);
  if (existing) {
    return existing;
  }
  return initializeApp(
    {
      apiKey: config.apiKey,
      projectId: config.projectId,
      ...(config.authDomain ? { authDomain: config.authDomain } : {}),
      ...(config.storageBucket ? { storageBucket: config.storageBucket } : {}),
      ...(config.messagingSenderId ? { messagingSenderId: config.messagingSenderId } : {}),
      ...(config.appId ? { appId: config.appId } : {}),
    },
    appName
  );
}

export function getFirestoreClient(config: FirebaseConfigInput): Firestore {
  const normalized = normalizeConfig(config);
  if (!normalized) {
    throw new Error('Geçersiz Firebase yapılandırması.');
  }
  const appName = getFirebaseAppName(normalized);
  const cached = firestoreCache.get(appName);
  if (cached) {
    return cached;
  }
  const app = getOrInitializeApp(normalized);
  const db = getFirestore(app);
  firestoreCache.set(appName, db);
  return db;
}

export async function tryAnonymousSignIn(config: FirebaseConfigInput): Promise<boolean> {
  try {
    const normalized = normalizeConfig(config);
    if (!normalized) return false;
    const app = getOrInitializeApp(normalized);
    const auth = getAuth(app);
    if (auth.currentUser) {
      return true;
    }
    await signInAnonymously(auth);
    return true;
  } catch {
    // Non-fatal: many Firestore projects work with open or custom rules without Anonymous Auth
    return false;
  }
}
