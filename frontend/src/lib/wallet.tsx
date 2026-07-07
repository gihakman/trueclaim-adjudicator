import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { connectWallet as doConnect, type Wallet } from "./genlayer";

interface WalletState {
  wallet: Wallet | null;
  connecting: boolean;
  error: string;
  connect: () => Promise<Wallet | null>;
  disconnect: () => void;
}

const WalletCtx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");

  const connect = useCallback(async () => {
    setError("");
    setConnecting(true);
    try {
      const w = await doConnect();
      setWallet(w);
      return w;
    } catch (e: any) {
      setError(String(e?.message ?? e));
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setWallet(null);
    setError("");
    // Best-effort: ask the wallet to forget this site so the next connect
    // prompts account selection again (EIP-2255, supported by MetaMask).
    const eth = window.ethereum;
    if (eth?.request) {
      eth
        .request({
          method: "wallet_revokePermissions",
          params: [{ eth_accounts: {} }],
        })
        .catch(() => {});
    }
  }, []);

  // Reflect wallet-side changes: dropping all accounts or switching account
  // clears our session so a stale signer client is never used.
  useEffect(() => {
    const eth = window.ethereum;
    if (!eth?.on) return;
    const onAccountsChanged = (accounts: string[]) => {
      setWallet((current) => {
        if (!accounts || accounts.length === 0) return null;
        if (current && accounts[0].toLowerCase() !== current.address.toLowerCase())
          return null;
        return current;
      });
    };
    eth.on("accountsChanged", onAccountsChanged);
    return () => eth.removeListener?.("accountsChanged", onAccountsChanged);
  }, []);

  return (
    <WalletCtx.Provider value={{ wallet, connecting, error, connect, disconnect }}>
      {children}
    </WalletCtx.Provider>
  );
}

export function useWallet(): WalletState {
  const ctx = useContext(WalletCtx);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}

export function shortAddr(addr: string): string {
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}
