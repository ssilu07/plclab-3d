import type { LadderRung } from './PLCScanEngine';
import type { FactorySceneId } from '../three/FactoryScenes3D';

export interface SharedProjectPayload {
  v: 2;
  sceneId: FactorySceneId;
  title?: string;
  rungs: LadderRung[];
}

function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url: string): string {
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeProjectToHash(sceneId: FactorySceneId, rungs: LadderRung[], title?: string): string {
  const payload: SharedProjectPayload = { v: 2, sceneId, title, rungs };
  return `#p=${utf8ToBase64Url(JSON.stringify(payload))}`;
}

export function decodeProjectFromHash(
  hash: string,
  validScenes: string[]
): SharedProjectPayload | null {
  try {
    if (!hash.startsWith('#p=')) return null;
    const raw = base64UrlToUtf8(hash.slice(3));
    const parsed = JSON.parse(raw) as SharedProjectPayload;
    if (parsed && Array.isArray(parsed.rungs) && validScenes.includes(parsed.sceneId)) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function exportProjectJsonFile(
  sceneId: FactorySceneId,
  rungs: LadderRung[],
  title: string
): void {
  const payload: SharedProjectPayload = { v: 2, sceneId, title, rungs };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'project';
  a.download = `${slug}.plclab.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseProjectJsonText(
  jsonText: string,
  validScenes: string[]
): SharedProjectPayload | null {
  try {
    const parsed = JSON.parse(jsonText) as SharedProjectPayload;
    if (parsed && Array.isArray(parsed.rungs) && validScenes.includes(parsed.sceneId)) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}
