import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

function sanitizeEnvValue(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^["']+|["']+$/g, '').trim();
}

function isServiceRoleCredential(key: string): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
      const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
      if (parsed?.role === 'service_role') return true;
    } catch {
      // Ignore malformed JWT payloads
    }
  }
  return false;
}

function pickValidSupabaseUrl(candidates: Array<unknown>): string {
  for (const candidate of candidates) {
    const trimmed = sanitizeEnvValue(candidate).replace(/\/+$/, '');
    if (
      !trimmed ||
      trimmed.startsWith('sb_publishable_') ||
      trimmed.startsWith('sb_secret_') ||
      trimmed.startsWith('eyJ') ||
      trimmed.includes('your_supabase_') ||
      trimmed.includes('your-project-') ||
      trimmed.includes('[PASTE') ||
      /[\s\r\n]/.test(trimmed)
    ) {
      continue;
    }
    try {
      const parsed = new URL(trimmed);
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'https:' && !isLocal) continue;
      if (parsed.hostname === 'supabase.com' || parsed.hostname.endsWith('.supabase.com')) continue;
      return parsed.origin;
    } catch {
      continue;
    }
  }
  return '';
}

function pickValidPublicSupabaseKey(candidates: Array<unknown>): string {
  for (const candidate of candidates) {
    const trimmed = sanitizeEnvValue(candidate);
    if (
      trimmed.length <= 20 ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      isServiceRoleCredential(trimmed) ||
      trimmed.includes('[PASTE') ||
      trimmed.includes('YOUR_PUBLISHABLE_KEY') ||
      trimmed.includes('your_supabase_') ||
      trimmed.includes('your-supabase-') ||
      /[\s\r\n]/.test(trimmed) ||
      /[^\x21-\x7E]/.test(trimmed)
    ) {
      continue;
    }
    return trimmed;
  }
  return '';
}

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, process.cwd(), '');
  const getEnv = (name: string) => process.env[name] || loadedEnv[name];

  const resolvedSupabaseUrl = pickValidSupabaseUrl([
    getEnv('VITE_SUPABASE_URL'),
    getEnv('NEXT_PUBLIC_SUPABASE_URL'),
    getEnv('SUPABASE_URL'),
  ]);

  const resolvedSupabaseAnonKey = pickValidPublicSupabaseKey([
    getEnv('VITE_SUPABASE_ANON_KEY'),
    getEnv('VITE_SUPABASE_PUBLISHABLE_KEY'),
    getEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    getEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
    getEnv('SUPABASE_ANON_KEY'),
    getEnv('SUPABASE_PUBLISHABLE_KEY'),
  ]);

  return {
    plugins: [react(), tailwindcss()],
    define: {
      __CREATORX_SUPABASE_URL__: JSON.stringify(resolvedSupabaseUrl),
      __CREATORX_SUPABASE_ANON_KEY__: JSON.stringify(resolvedSupabaseAnonKey),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    optimizeDeps: {
      entries: ['index.html'],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: false,
      ws: false,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: null,
    },
  };
});
