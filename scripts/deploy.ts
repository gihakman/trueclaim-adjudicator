// Standalone deployer: builds a Bradbury client from ACCOUNT_PRIVATE_KEY and
// runs the deploy script. Run with `npm run deploy`.
//
// Credentials come ONLY from the ACCOUNT_PRIVATE_KEY environment variable
// (loaded from .env). The key is never printed or logged.

import "dotenv/config";
import { createClient, createAccount } from "genlayer-js";
import { testnetBradbury } from "genlayer-js/chains";
import main from "../deploy/deployScript.ts";

function fail(msg: string): never {
  console.error("ERROR: " + msg);
  process.exit(1);
}

const raw = process.env.ACCOUNT_PRIVATE_KEY?.trim();
if (!raw) {
  fail(
    "ACCOUNT_PRIVATE_KEY is not set.\n" +
      "  1. cp .env.example .env\n" +
      "  2. nano .env   (paste a Bradbury-funded key)\n" +
      "  Faucet: https://testnet-faucet.genlayer.foundation",
  );
}
const privateKey = (raw.startsWith("0x") ? raw : "0x" + raw) as `0x${string}`;
if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
  fail("ACCOUNT_PRIVATE_KEY must be 64 hex chars (optionally 0x-prefixed).");
}

const account = createAccount(privateKey);
const client = createClient({ chain: testnetBradbury, account });

main(client)
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
