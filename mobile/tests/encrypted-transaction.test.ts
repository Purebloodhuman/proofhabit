import { test } from "node:test";
import assert from "node:assert/strict";
import { encryptedTransaction } from "../src/data/encrypted-transaction";

function connection() {
  const events: string[] = [];
  let keyed = false;
  return {
    events,
    async execAsync(sql: string) {
      assert.match(sql, /^PRAGMA key = '[a-f0-9]{64}';$/);
      keyed = true;
      events.push("key");
    },
    async withTransactionAsync(task: () => Promise<void>) {
      // A second SQLCipher connection cannot read an encrypted file without its key.
      assert.equal(
        keyed,
        true,
        "file is not a database: transaction connection was not keyed",
      );
      events.push("begin");
      try {
        await task();
        events.push("commit");
      } catch (error) {
        events.push("rollback");
        throw error;
      }
    },
    async read() {
      assert.equal(keyed, true);
      events.push("read");
    },
    async closeAsync() {
      events.push("close");
    },
  };
}

test("isolated encrypted writer is keyed before transaction and reads", async () => {
  const writer = connection();
  await encryptedTransaction(
    async () => writer,
    new Uint8Array(32).fill(7),
    async (db) => db.read(),
  );
  assert.deepEqual(writer.events, ["key", "begin", "read", "commit", "close"]);
});

test("failed encrypted write rolls back and closes without resetting data", async () => {
  const writer = connection();
  await assert.rejects(
    encryptedTransaction(
      async () => writer,
      new Uint8Array(32).fill(7),
      async () => {
        throw new Error("disk full");
      },
    ),
    /disk full/,
  );
  assert.deepEqual(writer.events, ["key", "begin", "rollback", "close"]);
});
