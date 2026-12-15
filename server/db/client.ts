import "dotenv/config";
import pg from "pg";

const { Pool } = pg;

let poolInstance: pg.Pool | null = null;

function shouldUseSsl(connectionString: string): boolean {
  if (process.env.DATABASE_SSL === "false") {
    return false;
  }
  return (
    connectionString.includes("neon.tech") ||
    connectionString.includes("sslmode=require")
  );
}

export function getPool(): pg.Pool {
  if (poolInstance) {
    return poolInstance;
  }
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not configured");
  }

  poolInstance = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 12000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 5000,
    ssl: shouldUseSsl(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
  });

  poolInstance.on("error", (err) => {
    console.error("PostgreSQL pool error:", err.message);
  });

  return poolInstance;
}

function isTransientDbError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  const code = (err as { code?: string }).code;
  return (
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "57P01" ||
    msg.includes("connection terminated") ||
    msg.includes("connection timeout") ||
    msg.includes("client has encountered a connection error")
  );
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  try {
    return await getPool().query<T>(text, params);
  } catch (err) {
    if (isTransientDbError(err)) {
      return await getPool().query<T>(text, params);
    }
    throw err;
  }
}

export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors if connection already closed
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
