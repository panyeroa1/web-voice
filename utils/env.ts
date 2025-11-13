const readEnvVar = (key: keyof ImportMetaEnv, fallback = ''): string => {
  const value = import.meta.env?.[key];
  return (value ?? fallback ?? '').trim();
};

export const env = {
  geminiApiKey: readEnvVar('VITE_GEMINI_API_KEY'),
  blandApiKey: readEnvVar('VITE_BLAND_API_KEY'),
  blandEncryptedKey: readEnvVar('VITE_BLAND_ENCRYPTED_KEY'),
  blandApiBaseUrl: readEnvVar('VITE_BLAND_API_BASE_URL', 'https://api.bland.ai'),
  supabaseUrl: readEnvVar('VITE_SUPABASE_URL'),
  supabaseAnonKey: readEnvVar('VITE_SUPABASE_ANON_KEY'),
} as const;

export const requireEnvVar = (value: string, label: string) => {
  if (!value) {
    throw new Error(`Missing ${label}. Please set it in your environment configuration.`);
  }
  return value;
};
