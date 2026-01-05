import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';

const PENDING_KEY = 'pending_parent_avatars';
const DEFAULT_RENDER_BACKEND_URL = "https://childtrack-backend.onrender.com/";
const BACKEND_URL = DEFAULT_RENDER_BACKEND_URL.replace(/\/$/, "");

const readPending = async () => {
  const raw = await AsyncStorage.getItem(PENDING_KEY);
  return raw ? JSON.parse(raw) : [];
};

const writePending = async (list) => {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(list || []));
};

const addPendingAvatar = async ({ parentId, base64, mime = 'image/jpeg' }) => {
  try {
    const list = await readPending();
    list.push({ parentId, base64, mime, created_at: Date.now() });
    await writePending(list);
    console.log('[OfflineSync] queued pending avatar for parent', parentId);
  } catch (e) {
    console.warn('[OfflineSync] Failed to queue pending avatar', e);
  }
};

const flushPendingAvatars = async () => {
  try {
    const list = await readPending();
    if (!list || !list.length) return;
    console.log('[OfflineSync] Flushing', list.length, 'pending avatars');

    const token = await AsyncStorage.getItem('token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Token ${token}`;

    const successes = [];
    for (const item of list) {
      try {
        const endpoint = `${BACKEND_URL}/api/parents/parent/${item.parentId}/`;
        const body = { photo_base64: item.base64 };
        const resp = await fetch(endpoint, { method: 'PATCH', headers, body: JSON.stringify(body) });
        if (resp.ok) {
          successes.push(item);
          console.log('[OfflineSync] Uploaded pending avatar for', item.parentId);
        } else {
          console.warn('[OfflineSync] Server rejected pending avatar for', item.parentId, resp.status);
        }
      } catch (e) {
        console.warn('[OfflineSync] Upload failed for', item.parentId, e);
      }
    }

    if (successes.length) {
      const remaining = list.filter(i => !successes.includes(i));
      await writePending(remaining);
    }
  } catch (e) {
    console.error('[OfflineSync] flush error', e);
  }
};

// Helper: convert local file URI to base64 (uses expo-file-system)
const uriToBase64 = async (uri) => {
  try {
    if (!uri) return null;
    let realUri = uri;
    if (!realUri.startsWith('file://') && !realUri.startsWith('content://')) {
      realUri = `file://${realUri}`;
    }
    const b = await FileSystem.readAsStringAsync(realUri, { encoding: FileSystem.EncodingType.Base64 });
    return b;
  } catch (e) {
    console.warn('[OfflineSync] uriToBase64 failed', e);
    return null;
  }
};

export default {
  addPendingAvatar,
  flushPendingAvatars,
  uriToBase64,
};
