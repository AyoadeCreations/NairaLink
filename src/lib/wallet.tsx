import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Transaction, VersionedTransaction } from "@solana/web3.js";
import { getWallets } from "@wallet-standard/app";

type InjectedPublicKey = { toString(): string } | string;

type InjectedProvider = {
  publicKey?: InjectedPublicKey | null;
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  connect?: (options?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey?: InjectedPublicKey }>;
  disconnect?: () => Promise<void>;
  signAndSendTransaction?: (
    transaction: Transaction | VersionedTransaction
  ) => Promise<{ signature?: string | Uint8Array } | string>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  off?: (event: string, handler: (...args: unknown[]) => void) => void;
};

export class WalletError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "WalletError";
    this.code = code;
  }
}

type WalletContextValue = {
  installed: boolean;
  name: string;
  /** The wallet's own logo (a data URI it registers), or null if it has none. */
  icon: string | null;
  address: string | null;
  connecting: boolean;
  connect: () => Promise<string | null>;
  disconnect: () => Promise<void>;
  signAndSend: (transactionBase64: string) => Promise<string>;
};

const WalletContext = createContext<WalletContextValue | null>(null);

function detectProvider(): InjectedProvider | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    phantom?: { solana?: InjectedProvider };
    solflare?: InjectedProvider;
    backpack?: InjectedProvider;
    solana?: InjectedProvider;
  };
  const candidate =
    win.phantom?.solana ?? win.solflare ?? win.backpack ?? win.solana ?? null;
  return candidate && typeof candidate.connect === "function" ? candidate : null;
}

function providerName(provider: InjectedProvider | null): string {
  if (!provider) return "Solana wallet";
  if (provider.isPhantom) return "Phantom";
  if (provider.isSolflare) return "Solflare";
  if (provider.isBackpack) return "Backpack";
  return "Solana wallet";
}

const asAddress = (publicKey: InjectedPublicKey | null | undefined): string | null => {
  if (!publicKey) return null;
  return typeof publicKey === "string" ? publicKey : publicKey.toString();
};

const decodeBase64 = (value: string): Uint8Array => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/* Wallets register their own name and logo through the Wallet Standard.
   We only read the logo here; connecting and signing stay on the injected provider. */
function useWalletIcon(name: string): string | null {
  const [icon, setIcon] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const registry = getWallets();
    const find = () => {
      const match = registry.get().find((wallet) => wallet.name === name);
      setIcon(match?.icon ?? null);
    };
    find();
    return registry.on("register", find);
  }, [name]);
  return icon;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [provider, setProvider] = useState<InjectedProvider | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    const detected = detectProvider();
    setProvider(detected);
    if (!detected) return;
    const existing = asAddress(detected.publicKey);
    if (existing) setAddress(existing);

    const onAccountChanged = (...args: unknown[]) => {
      setAddress(asAddress(args[0] as InjectedPublicKey | null));
    };
    const onDisconnect = () => setAddress(null);
    detected.on?.("accountChanged", onAccountChanged);
    detected.on?.("disconnect", onDisconnect);
    return () => {
      detected.off?.("accountChanged", onAccountChanged);
      detected.off?.("disconnect", onDisconnect);
    };
  }, []);

  const connect = useCallback(async () => {
    const detected = provider ?? detectProvider();
    if (!detected?.connect) {
      throw new WalletError(
        "WALLET_NOT_FOUND",
        "No Solana wallet was found in this browser. Install Phantom or open this page inside your wallet app."
      );
    }
    setConnecting(true);
    try {
      const result = await detected.connect();
      const next = asAddress(result?.publicKey) ?? asAddress(detected.publicKey);
      setAddress(next);
      setProvider(detected);
      return next;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const code = (error as { code?: unknown } | null)?.code;
      if (/reject|denied|cancel/i.test(message) || code === 4001) {
        throw new WalletError("WALLET_REJECTED", "You cancelled the wallet request.");
      }
      console.error("Wallet connect failed", error);
      const detail = [message, code !== undefined ? `code ${String(code)}` : ""]
        .filter(Boolean)
        .join(", ");
      throw new WalletError(
        "WALLET_CONNECT_FAILED",
        detail
          ? `${providerName(detected)} could not connect: ${detail}`
          : `${providerName(detected)} could not connect.`
      );
    } finally {
      setConnecting(false);
    }
  }, [provider]);

  const disconnect = useCallback(async () => {
    try {
      await provider?.disconnect?.();
    } finally {
      setAddress(null);
    }
  }, [provider]);

  const signAndSend = useCallback(
    async (transactionBase64: string): Promise<string> => {
      if (!provider?.signAndSendTransaction) {
        throw new WalletError("WALLET_NOT_FOUND", "Connect a Solana wallet to sign this payment.");
      }
      const bytes = decodeBase64(transactionBase64);
      let transaction: Transaction | VersionedTransaction;
      try {
        transaction = VersionedTransaction.deserialize(bytes);
      } catch {
        transaction = Transaction.from(bytes);
      }
      try {
        const result = await provider.signAndSendTransaction(transaction);
        const signature =
          typeof result === "string"
            ? result
            : result?.signature instanceof Uint8Array
              ? Array.from(result.signature)
                  .map((byte) => byte.toString(16).padStart(2, "0"))
                  .join("")
              : result?.signature;
        if (!signature) throw new Error("The wallet did not return a signature.");
        return signature;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (/reject|denied|cancel/i.test(message)) {
          throw new WalletError("WALLET_REJECTED", "You cancelled the wallet request.");
        }
        throw new WalletError(
          "WALLET_SIGN_FAILED",
          message || "The wallet could not sign the transaction."
        );
      }
    },
    [provider]
  );

  const walletName = providerName(provider);
  const icon = useWalletIcon(walletName);

  const value = useMemo<WalletContextValue>(
    () => ({
      installed: Boolean(provider),
      name: walletName,
      icon,
      address,
      connecting,
      connect,
      disconnect,
      signAndSend,
    }),
    [address, connect, connecting, disconnect, icon, provider, signAndSend, walletName]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}

export function phantomBrowseUrl(url: string): string {
  return `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(
    window.location.origin
  )}`;
}
