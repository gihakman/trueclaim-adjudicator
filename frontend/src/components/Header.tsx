import { Logo } from "./Logo";
import { GithubIcon } from "./GithubIcon";
import { REPO_URL } from "../lib/genlayer";

export type Route = "docs" | "registry" | "brands" | "submit" | "claim";

interface Props {
  route: Route;
  go: (hash: string) => void;
}

const NAV: { key: Route; label: string; hash: string }[] = [
  { key: "docs", label: "Documentation", hash: "#/docs" },
  { key: "registry", label: "Registry", hash: "#/registry" },
  { key: "brands", label: "Brands", hash: "#/brands" },
  { key: "submit", label: "Submit a claim", hash: "#/submit" },
];

export function Header({ route, go }: Props) {
  return (
    <header className="site-header">
      <div className="shell row">
        <div className="brand" onClick={() => go("#/docs")}>
          <Logo size={28} />
          <span className="name">
            True<b>Claim</b>
          </span>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <a
              key={n.key}
              href={n.hash}
              className={route === n.key ? "active" : ""}
              onClick={(e) => {
                e.preventDefault();
                go(n.hash);
              }}
            >
              {n.label}
            </a>
          ))}
          <a
            className="icon-link"
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Source on GitHub"
            title="Source on GitHub"
          >
            <GithubIcon size={18} />
          </a>
        </nav>
      </div>
    </header>
  );
}
