import Value from 'typebox/value';
import { ConfigSchema, type AppConfig } from './schema';
import type { ConfigSource } from './sources';

export type { AppConfig } from './schema';
export { envSource, type ConfigSource } from './sources';

type Tree = Record<string, unknown>;

const isPlainObject = (v: unknown): v is Tree =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const merge = (a: Tree, b: Tree): Tree => {
  const out: Tree = { ...a };
  for (const [key, value] of Object.entries(b)) {
    if (value === undefined) continue;
    const prev = out[key];
    out[key] = isPlainObject(prev) && isPlainObject(value) ? merge(prev, value) : value;
  }
  return out;
};

export const loadConfig = async (sources: ConfigSource[]): Promise<AppConfig> => {
  const parts = await Promise.all(sources.map((source) => source()));
  const raw = parts.reduce<Tree>(merge, {});

  const config = Value.Convert(ConfigSchema, Value.Default(ConfigSchema, raw));
  if (!Value.Check(ConfigSchema, config)) {
    const problems = Value.Errors(ConfigSchema, config)
      .map((e) => `  ${e.instancePath || '/'} ${e.message}`)
      .join('\n');
    throw new Error(`Invalid configuration:\n${problems}`);
  }
  return config;
};
