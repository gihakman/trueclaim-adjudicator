import { useEffect, useState } from "react";
import { Header, type Route } from "./components/Header";
import { Docs } from "./pages/Docs";
import { Registry } from "./pages/Registry";
import { Brands } from "./pages/Brands";
import { ClaimDetail } from "./pages/ClaimDetail";
import { Submit } from "./pages/Submit";
import { EXPLORER, REPO_URL } from "./lib/genlayer";
import { GithubIcon } from "./components/GithubIcon";

interface Parsed {
  route: Route;
  claimId: number;
}

function parseHash(): Parsed {
  const h = window.location.hash.replace(/^#\/?/, "");
  const [head, id] = h.split("/");
  if (head === "registry") return { route: "registry", claimId: -1 };
  if (head === "brands") return { route: "brands", claimId: -1 };
  if (head === "submit") return { route: "submit", claimId: -1 };
  if (head === "claim") return { route: "claim", claimId: Number(id) || 0 };
  return { route: "docs", claimId: -1 };
}

export default function App() {
  const [parsed, setParsed] = useState<Parsed>(parseHash());

  useEffect(() => {
    const onHash = () => {
      setParsed(parseHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = (hash: string) => {
    window.location.hash = hash;
  };

  return (
    <>
      <Header route={parsed.route} go={go} />
      <main className="shell">
        {parsed.route === "docs" && <Docs go={go} />}
        {parsed.route === "registry" && <Registry go={go} />}
        {parsed.route === "brands" && <Brands go={go} />}
        {parsed.route === "submit" && <Submit go={go} />}
        {parsed.route === "claim" && <ClaimDetail claimId={parsed.claimId} />}
      </main>
      <footer className="footer">
        <div className="shell row">
          <span>
            TrueClaim · decentralized adjudication of sustainability claims on
            GenLayer
          </span>
          <span className="footer-links">
            <a href={EXPLORER} target="_blank" rel="noreferrer">
              Bradbury explorer
            </a>
            <a
              className="icon-link"
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Source on GitHub"
              title="Source on GitHub"
            >
              <GithubIcon size={16} />
            </a>
          </span>
        </div>
      </footer>
    </>
  );
}
