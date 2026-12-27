// Values are always encrypted before they get here. Keys contain only hashes.
export type GmailStore = {
  put(key: string, value: string, ttlSeconds: number): Promise<void>;
  get(key: string): Promise<string | null>;
  take(key: string): Promise<string | null>; // get and delete in one step, for single-use values
  delete(key: string): Promise<void>;
};
