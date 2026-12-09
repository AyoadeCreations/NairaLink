/** Creates a throwaway Solana address for merchants who do not have a wallet yet. */
export async function createWallet(): Promise<{ address: string }> {
  const { Keypair } = await import("@solana/web3.js");
  const keypair = Keypair.generate();
  return { address: keypair.publicKey.toBase58() };
}
