export interface EncryptedConnection {
  execAsync(sql: string): Promise<void>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}

/** SQLCipher keys belong to connections, not to database files or JS wrappers. */
export async function encryptedTransaction<T extends EncryptedConnection>(
  openConnection: () => Promise<T>,
  key: Uint8Array,
  task: (connection: T) => Promise<void>,
): Promise<void> {
  if (key.length !== 32) throw new Error("Invalid local encryption key.");
  const hex = Array.from(key, (b) => b.toString(16).padStart(2, "0")).join("");
  const connection = await openConnection();
  try {
    // Expo's exclusive-transaction helper begins an unkeyed new connection.
    // Create our own isolated connection and key it BEFORE beginning a transaction.
    await connection.execAsync(`PRAGMA key = '${hex}';`);
    await connection.withTransactionAsync(() => task(connection));
  } finally {
    await connection.closeAsync();
  }
}
