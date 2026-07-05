// TrueClaim deploy script for GenLayer Bradbury.
//
// Default export `main(client)` is compatible with `genlayer deploy` (the CLI
// supplies a configured client). For env-key based deployment use
// `npm run deploy`, which wraps this via scripts/deploy.ts.

import { readFileSync, writeFileSync, mkdirSync } from "fs";
import path from "path";
import { TransactionStatus } from "genlayer-js/types";
import type {
  GenLayerClient,
  TransactionHash,
  DecodedDeployData,
} from "genlayer-js/types";

export const CONTRACT_PATH = path.resolve(
  process.cwd(),
  "contracts/claim_adjudicator.py",
);
export const IPFS_GATEWAY = process.env.IPFS_GATEWAY || "https://ipfs.io/ipfs/";

export default async function main(
  client: GenLayerClient<any>,
): Promise<string> {
  console.log("TrueClaim — deploying ClaimAdjudicator to Bradbury");
  console.log("  contract:", CONTRACT_PATH);
  console.log("  ipfs_gateway:", IPFS_GATEWAY);

  await client.initializeConsensusSmartContract();

  const code = new Uint8Array(readFileSync(CONTRACT_PATH));
  const deployTx = (await client.deployContract({
    code,
    args: [IPFS_GATEWAY],
  })) as TransactionHash;
  console.log("  deploy tx:", deployTx);

  const receipt = await client.waitForTransactionReceipt({
    hash: deployTx,
    status: TransactionStatus.ACCEPTED,
    retries: 300,
  });

  const address =
    (receipt.txDataDecoded as DecodedDeployData | undefined)?.contractAddress ??
    (receipt as any)?.data?.contract_address;

  if (!address) {
    throw new Error(
      "Deployment did not return a contract address. Receipt: " +
        JSON.stringify(receipt, null, 2),
    );
  }

  console.log("\n✓ ClaimAdjudicator deployed");
  console.log("  address:", address);
  console.log(
    "  explorer: https://explorer-bradbury.genlayer.com/contracts/" + address,
  );

  const record = {
    address,
    network: "testnet-bradbury",
    chainId: 4221,
    ipfsGateway: IPFS_GATEWAY,
    deployTx,
    deployedAt: new Date().toISOString(),
  };
  const outDir = path.resolve(process.cwd(), "deploy");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    path.join(outDir, "deployed.json"),
    JSON.stringify(record, null, 2),
  );
  console.log("  wrote deploy/deployed.json");
  console.log(
    "\nNext: put this address in frontend/.env as VITE_CONTRACT_ADDRESS",
  );

  return address as string;
}
