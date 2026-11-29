function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  DATABASE_URL: required('DATABASE_URL'),
  SUPABASE_URL: required('SUPABASE_URL').replace(/\/$/, ''),
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS ?? 'https://martinbet.lol,http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};
