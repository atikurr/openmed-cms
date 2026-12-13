import mongoose from "mongoose";
import { z } from "zod";

// No production constructor exists until real assurance and authorization gates exist.
export function disposableGuard(replica: string, owned: () => void) {
  const connection = mongoose.connection;
  const client = connection.getClient();
  function check() {
    if (
      process.env.NODE_ENV !== "test" ||
      process.argv[2] !== "--disposable" ||
      connection.readyState !== 1 ||
      connection.host !== "127.0.0.1" ||
      connection.port !== 37017 ||
      connection.db?.databaseName !== "openmed_isolated" ||
      !replica.startsWith("isolated-") ||
      !z.uuidv4().safeParse(replica.slice(9)).success ||
      client !== connection.getClient() ||
      client.options.replicaSet !== replica ||
      !client.options.directConnection
    ) {
      throw new Error("Disposable target required");
    }
    owned();
  }
  check();
  return check;
}
