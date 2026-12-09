import {
  Connection,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import { USDC_MINT, SOLANA_RPC_URL } from "./config";
import { cached } from "./cache";

export const connection = new Connection(SOLANA_RPC_URL, {
  commitment: "confirmed",
  confirmTransactionInitialTimeout: 45_000,
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function isValidPublicKey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

export type MintSecurity = {
  mint: string;
  decimals: number;
  supply: string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  tokenProgram: string;
  fetchedAt: number;
};

/**
 * Reads mint + freeze authority straight from the mint account. This is the
 * on-chain truth behind the "can the creator freeze or print?" checks.
 */
export async function getMintSecurity(mint: string): Promise<MintSecurity | null> {
  if (!isValidPublicKey(mint)) return null;
  try {
    const result = await cached(`sol:mint:${mint}`, 10 * 60_000, async () => {
      const mintKey = new PublicKey(mint);
      const account = await withTimeout(connection.getAccountInfo(mintKey), 7000, "getAccountInfo");
      if (!account) throw new Error("Mint account not found");
      const programId = account.owner;
      if (
        !programId.equals(TOKEN_PROGRAM_ID) &&
        !programId.equals(TOKEN_2022_PROGRAM_ID)
      ) {
        throw new Error("Not an SPL token mint");
      }
      const info = await withTimeout(
        getMint(connection, mintKey, "confirmed", programId),
        7000,
        "getMint"
      );
      return {
        mint,
        decimals: info.decimals,
        supply: info.supply.toString(),
        mintAuthority: info.mintAuthority ? info.mintAuthority.toBase58() : null,
        freezeAuthority: info.freezeAuthority ? info.freezeAuthority.toBase58() : null,
        tokenProgram: programId.toBase58(),
        fetchedAt: Date.now(),
      } satisfies MintSecurity;
    });
    return result.value;
  } catch {
    return null;
  }
}

export type RawTokenBalance = {
  mint: string;
  amountRaw: string;
  decimals: number;
  amount: number;
  tokenProgram: string;
};

/** All non-zero SPL balances (classic + Token-2022) plus native SOL. */
export async function getWalletBalances(owner: string): Promise<{
  sol: number;
  tokens: RawTokenBalance[];
}> {
  const ownerKey = new PublicKey(owner);
  const [solLamports, classic, token2022] = await Promise.all([
    withTimeout(connection.getBalance(ownerKey), 8000, "getBalance").catch(() => 0),
    withTimeout(
      connection.getParsedTokenAccountsByOwner(ownerKey, { programId: TOKEN_PROGRAM_ID }),
      10_000,
      "getParsedTokenAccountsByOwner"
    ).catch(() => ({ value: [] as unknown[] })),
    withTimeout(
      connection.getParsedTokenAccountsByOwner(ownerKey, { programId: TOKEN_2022_PROGRAM_ID }),
      10_000,
      "getParsedTokenAccountsByOwner(2022)"
    ).catch(() => ({ value: [] as unknown[] })),
  ]);

  const tokens: RawTokenBalance[] = [];
  for (const [program, response] of [
    [TOKEN_PROGRAM_ID.toBase58(), classic],
    [TOKEN_2022_PROGRAM_ID.toBase58(), token2022],
  ] as const) {
    for (const account of (response as { value: unknown[] }).value || []) {
      const parsed = (account as {
        account?: { data?: { parsed?: { info?: { mint?: string; tokenAmount?: { amount?: string; decimals?: number; uiAmount?: number } } } } };
      }).account?.data?.parsed?.info;
      const mint = parsed?.mint;
      const amountRaw = parsed?.tokenAmount?.amount;
      const decimals = parsed?.tokenAmount?.decimals;
      const amount = parsed?.tokenAmount?.uiAmount;
      if (!mint || !amountRaw || decimals === undefined || !amount || amount <= 0) continue;
      tokens.push({ mint, amountRaw, decimals, amount, tokenProgram: program });
    }
  }

  return { sol: solLamports / 1_000_000_000, tokens };
}

export function getUsdcAta(owner: string): string {
  return getAssociatedTokenAddressSync(
    new PublicKey(USDC_MINT),
    new PublicKey(owner)
  ).toBase58();
}

/** Builds a single classic transaction: create merchant USDC ATA if needed + exact transfer. */
export async function buildUsdcTransfer(input: {
  payer: string;
  merchant: string;
  amountRaw: bigint;
}): Promise<{ transaction: string; blockhash: string; lastValidBlockHeight: number }> {
  const payer = new PublicKey(input.payer);
  const merchant = new PublicKey(input.merchant);
  const usdc = new PublicKey(USDC_MINT);
  const source = getAssociatedTokenAddressSync(usdc, payer);
  const destination = getAssociatedTokenAddressSync(usdc, merchant);

  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(payer, destination, merchant, usdc),
    createTransferInstruction(source, destination, payer, input.amountRaw, [], TOKEN_PROGRAM_ID)
  );
  transaction.feePayer = payer;
  transaction.recentBlockhash = blockhash;

  return {
    transaction: transaction
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64"),
    blockhash,
    lastValidBlockHeight,
  };
}

export type PaymentVerification = {
  ok: boolean;
  receivedUsdcRaw: string;
  reason?: string;
};

/**
 * Confirms the transaction on-chain and measures the merchant's USDC delta.
 * Never trusts a client-supplied amount.
 */
export async function verifyUsdcPayment(input: {
  signature: string;
  merchant: string;
  minUsdcRaw: bigint;
  timeoutMs?: number;
}): Promise<PaymentVerification> {
  const deadline = Date.now() + (input.timeoutMs ?? 35_000);
  let lastError = "Transaction not found yet";

  while (Date.now() < deadline) {
    try {
      const statuses = await connection.getSignatureStatuses([input.signature]);
      const status = statuses.value[0];
      if (status?.err) {
        return { ok: false, receivedUsdcRaw: "0", reason: "The transaction failed on-chain." };
      }
      if (!status) {
        lastError = "Transaction not found yet";
        await sleep(1500);
        continue;
      }
      if (status.confirmationStatus !== "confirmed" && status.confirmationStatus !== "finalized") {
        await sleep(1200);
        continue;
      }

      const tx = await connection.getParsedTransaction(input.signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      if (!tx) {
        await sleep(1200);
        continue;
      }
      if (tx.meta?.err) {
        return { ok: false, receivedUsdcRaw: "0", reason: "The transaction failed on-chain." };
      }

      const before = (tx.meta?.preTokenBalances || []).filter(
        (balance) => balance.mint === USDC_MINT && balance.owner === input.merchant
      );
      const after = (tx.meta?.postTokenBalances || []).filter(
        (balance) => balance.mint === USDC_MINT && balance.owner === input.merchant
      );
      const sum = (balances: typeof before) =>
        balances.reduce(
          (total, balance) => total + BigInt(balance.uiTokenAmount.amount || "0"),
          0n
        );
      const delta = sum(after) - sum(before);
      const received = delta > 0n ? delta : 0n;

      if (received < input.minUsdcRaw) {
        return {
          ok: false,
          receivedUsdcRaw: received.toString(),
          reason: `Merchant received ${received.toString()} USDC base units, expected ${input.minUsdcRaw.toString()}.`,
        };
      }
      return { ok: true, receivedUsdcRaw: received.toString() };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "RPC error";
      await sleep(1500);
    }
  }

  return {
    ok: false,
    receivedUsdcRaw: "0",
    reason: `Could not confirm the transaction in time (${lastError}).`,
  };
}
