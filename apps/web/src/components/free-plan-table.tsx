// Kept consistent with the Feature Matrix in the CLI technical reference and src/lib/pricing.ts.
const ROWS: { feature: string; plan: "Free" | "Pro" | "Team" }[] = [
  { feature: "Unlimited scans and resources", plan: "Free" },
  { feature: "Dependency graph (replimap graph, watermarked export)", plan: "Free" },
  { feature: "Terraform resource files for the whole account", plan: "Free" },
  { feature: "Import blocks for one VPC (codify --vpc)", plan: "Free" },
  { feature: "Audit score and terminal summary", plan: "Free" },
  { feature: "Drift detection, including --fail-on-drift (experimental)", plan: "Free" },
  { feature: "Import blocks for the whole account", plan: "Pro" },
  { feature: "Audit report files (HTML, SOC 2 evidence) and audit --fix", plan: "Pro" },
  { feature: "Dependency Explorer (replimap deps)", plan: "Pro" },
  { feature: "Full unmanaged-resource list and coverage.json", plan: "Pro" },
  { feature: "CI gating on audit (--fail-on-high, --fail-on-score)", plan: "Team" },
  { feature: "Trust Center report", plan: "Team" },
]

export function FreePlanTable() {
  return (
    <section aria-labelledby="free-plan" className="pb-20 bg-background">
      <div className="max-w-3xl mx-auto px-4">
        <h2 id="free-plan" className="text-2xl font-semibold text-foreground mb-4">
          What the free plan includes, and where it stops
        </h2>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm text-left">
            <caption className="sr-only">Features by the plan that first includes them</caption>
            <thead className="bg-muted/50 text-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Feature</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Included from</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-muted-foreground">
              {ROWS.map((r) => (
                <tr key={r.feature}>
                  <td className="px-4 py-3">{r.feature}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{r.plan}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
