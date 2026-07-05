export function NotConfigured() {
  return (
    <section>
      <div className="eyebrow">Not connected</div>
      <h1>No contract configured</h1>
      <p className="lede">
        The ClaimAdjudicator contract address is not set. Deploy the contract to
        Bradbury, then set it in the web app configuration.
      </p>
      <div className="code" style={{ marginTop: 20 }}>
        {`# from the project root, with a funded key in .env
npm run deploy

# then copy the printed address into the web app
cd frontend
cp .env.example .env.local
# set VITE_CONTRACT_ADDRESS=0x... in .env.local
npm run dev`}
      </div>
    </section>
  );
}
