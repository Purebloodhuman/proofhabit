import * as SQLite from "expo-sqlite";
import { AppState, freshState } from "../domain/types";
import { installationKey } from "./keys";
import { encryptedTransaction } from "./encrypted-transaction";
let database: Promise<SQLite.SQLiteDatabase> | undefined;
async function open() {
  if (!database)
    database = (async () => {
      const db = await SQLite.openDatabaseAsync("proofhabit.db");
      const key = await installationKey();
      const hex = Array.from(key, (b) => b.toString(16).padStart(2, "0")).join(
        "",
      );
      await db.execAsync(`PRAGMA key = '${hex}';`);
      const cipher = await db.getFirstAsync<Record<string, string>>(
        "PRAGMA cipher_version;",
      );
      if (!cipher || !Object.values(cipher).some(Boolean))
        throw new Error(
          "This app requires a development build with SQLCipher enabled. Expo Go cannot open the encrypted database.",
        );
      const version = await db.getFirstAsync<{ user_version: number }>(
        "PRAGMA user_version;",
      );
      if ((version?.user_version ?? 0) > 1)
        throw new Error("This database needs a newer version of ProofHabit.");
      await db.execAsync(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS occurrences (id TEXT PRIMARY KEY, task_id TEXT NOT NULL, start_at INTEGER NOT NULL, payload TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS occurrence_time ON occurrences(start_at);
      CREATE INDEX IF NOT EXISTS occurrence_task ON occurrences(task_id);
      CREATE TABLE IF NOT EXISTS submissions (id TEXT PRIMARY KEY, occurrence_id TEXT NOT NULL, payload TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS submission_occurrence ON submissions(occurrence_id);
      CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, occurrence_id TEXT NOT NULL, fire_at INTEGER NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, payload TEXT NOT NULL);
      PRAGMA user_version=1;`);
      return db;
    })();
  return database;
}
export async function load(): Promise<AppState> {
  const db = await open();
  const meta = await db.getFirstAsync<{ payload: string }>(
    "SELECT payload FROM metadata WHERE key=?",
    "settings",
  );
  const state = freshState();
  for (const table of [
    "tasks",
    "occurrences",
    "submissions",
    "reminders",
  ] as const) {
    const rows = await db.getAllAsync<{ payload: string }>(
      `SELECT payload FROM ${table}`,
    );
    (state[table] as unknown[]) = rows.map((r) => JSON.parse(r.payload));
  }
  if (meta) state.settings = { ...state.settings, ...JSON.parse(meta.payload) };
  const receipts = await db.getFirstAsync<{ payload: string }>(
    "SELECT payload FROM metadata WHERE key=?",
    "actionReceipts",
  );
  if (receipts) state.actionReceipts = JSON.parse(receipts.payload);
  return state;
}
let previous: AppState | undefined;
export async function save(state: AppState): Promise<void> {
  await open();
  // Ensure schema initialization is complete before opening a separate writer.
  await encryptedTransaction(
    () => SQLite.openDatabaseAsync("proofhabit.db", { useNewConnection: true }),
    await installationKey(),
    async (tx) => {
      for (const table of [
        "tasks",
        "occurrences",
        "submissions",
        "reminders",
      ] as const) {
        const before = new Map(
          (previous?.[table] ?? []).map((x) => [x.id, JSON.stringify(x)]),
        );
        const after = new Set(state[table].map((x) => x.id));
        if (!previous) {
          const rows = await tx.getAllAsync<{ id: string }>(
            `SELECT id FROM ${table}`,
          );
          for (const row of rows)
            if (!after.has(row.id))
              await tx.runAsync(`DELETE FROM ${table} WHERE id=?`, row.id);
        } else
          for (const id of before.keys())
            if (!after.has(id))
              await tx.runAsync(`DELETE FROM ${table} WHERE id=?`, id);
        for (const row of state[table]) {
          const payload = JSON.stringify(row);
          if (before.get(row.id) === payload) continue;
          if ("start" in row)
            await tx.runAsync(
              "INSERT OR REPLACE INTO occurrences VALUES (?,?,?,?)",
              row.id,
              row.taskId,
              row.start,
              payload,
            );
          else if ("submittedAt" in row)
            await tx.runAsync(
              "INSERT OR REPLACE INTO submissions VALUES (?,?,?)",
              row.id,
              row.occurrenceId,
              payload,
            );
          else if ("fireAt" in row)
            await tx.runAsync(
              "INSERT OR REPLACE INTO reminders VALUES (?,?,?,?)",
              row.id,
              row.occurrenceId,
              row.fireAt,
              payload,
            );
          else
            await tx.runAsync(
              "INSERT OR REPLACE INTO tasks VALUES (?,?)",
              row.id,
              payload,
            );
        }
      }
      await tx.runAsync(
        "INSERT OR REPLACE INTO metadata VALUES (?,?)",
        "settings",
        JSON.stringify(state.settings),
      );
      await tx.runAsync(
        "INSERT OR REPLACE INTO metadata VALUES (?,?)",
        "actionReceipts",
        JSON.stringify(state.actionReceipts),
      );
    },
  );
  previous = state;
}
export const storageDescription =
  "Encrypted SQLite and encrypted private photos on this phone. No account or cloud backup.";
