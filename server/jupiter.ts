import { JUPITER_BASE, JUPITER_KEY } from "./config";
import { fetchJson } from "./cache";

const headers: Record<string, string> = JUPITER_KEY ? { "x-api-key": JUPITER_KEY } : {};

export type JupiterQuote = {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: "ExactIn" | "ExactOut";
  slippageBps: number;
  priceImpactPct: string;
  routePlan: Array<{ swapInfo?: { label?: string } }>;
  contextSlot?: number;
  swapUsdValue?: string;
  error?: string;
};

export async function getJupiterQuote(input: {
  inputMint: string;
  outputMint: string;
  amountRaw: bigint;
  swapMode: "ExactIn" | "ExactOut";
  slippageBps: number;
}): Promise<JupiterQuote> {
  const params = new URLSearchParams({
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amount: input.amountRaw.toString(),
    slippageBps: String(input.slippageBps),
    swapMode: input.swapMode,
    restrictIntermediateTokens: "true",
  });
  const quote = await fetchJson<JupiterQuote>(
    `${JUPITER_BASE}/swap/v1/quote?${params.toString()}`,
    { headers },
    { timeoutMs: 9000, attempts: 2 }
  );
  if (quote.error) throw new Error(quote.error);
  if (!quote.inAmount || !quote.outAmount) throw new Error("Jupiter returned an empty quote");
  return quote;
}

export async function buildJupiterSwap(input: {
  quote: JupiterQuote;
  userPublicKey: string;
  destinationTokenAccount: string;
}): Promise<{ transaction: string; lastValidBlockHeight: number }> {
  const json = await fetchJson<{
    swapTransaction?: string;
    lastValidBlockHeight?: number;
    error?: string;
  }>(
    `${JUPITER_BASE}/swap/v1/swap`,
    {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({
        quoteResponse: input.quote,
        userPublicKey: input.userPublicKey,
        wrapAndUnwrapSol: true,
        destinationTokenAccount: input.destinationTokenAccount,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: "auto",
      }),
    },
    { timeoutMs: 12_000, attempts: 2 }
  );
  if (json.error) throw new Error(json.error);
  if (!json.swapTransaction) throw new Error("Jupiter did not return a transaction");
  return {
    transaction: json.swapTransaction,
    lastValidBlockHeight: json.lastValidBlockHeight ?? 0,
  };
}

export function routeLabel(quote: JupiterQuote): string {
  const labels = (quote.routePlan || [])
    .map((step) => step.swapInfo?.label)
    .filter(Boolean);
  return [...new Set(labels)].join(" + ") || "Solana DEX";
}
