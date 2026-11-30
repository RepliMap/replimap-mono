import type { Metadata } from "next"
import Link from "next/link"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"

const TITLE = "Terraformer is archived: what to use for AWS now"
const DESCRIPTION =
  "Terraformer's GitHub repository was archived in March 2026. A fair comparison of Terraform import blocks, terraform query and RepliMap for turning an existing AWS account into Terraform."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "https://www.replimap.com/alternatives/terraformer" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "https://www.replimap.com/alternatives/terraformer",
    siteName: "RepliMap",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "RepliMap" }],
    locale: "en_US",
    type: "article",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og-image.png"] },
}

const linkClass =
  "text-emerald-400 underline underline-offset-4 hover:text-emerald-300 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
const H2 = "text-2xl font-semibold text-foreground mb-4 scroll-mt-24"
const P = "text-muted-foreground leading-relaxed"
const UL = "list-disc pl-5 text-muted-foreground space-y-2 leading-relaxed"

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="font-mono text-[0.85em] text-foreground bg-muted/60 border border-border rounded px-1.5 py-0.5 break-words">
      {children}
    </code>
  )
}

const HEAD = ["", "Terraform import blocks + terraform query", "RepliMap"]
const ROWS: [string, string, string][] = [
  ["Finds resources for you", "import blocks: no, you name each resource. terraform query: yes, with list blocks (Terraform 1.14+)", "Yes, scans the account read-only"],
  ["Whole account in one run", "Per resource type; each list block returns 100 results by default", "Yes (import blocks for the whole account need Pro; free for one VPC)"],
  ["References between resources", "Not resolved for you", "Resolved"],
  ["Output cleaned for a quiet plan", "Generated configuration for complex resources needs manual cleanup", "Yes. On one real account, a plan-only run showed 2,523 import / 0 add / 0 destroy / 0 replace"],
  ["Coverage against existing state", "No", "Yes (IaC coverage report)"],
  ["AWS services covered", "Depends on the provider, per resource type", "39 resource types generated, 12 more in the dependency graph only. Not every AWS service"],
  ["Other clouds", "Yes, wherever a provider supports it", "No. AWS only"],
  ["Price", "Free, first-party", "Free plan; Pro adds whole-account import blocks. See pricing"],
  ["Runs locally", "Yes", "Yes. No data sent anywhere"],
]

export default function TerraformerAlternativePage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-background pt-24 pb-16">
        <div className="max-w-4xl mx-auto px-4 space-y-12">
          <header>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4">{TITLE}</h1>
            <p className="text-xl text-muted-foreground leading-relaxed">
              If you used Terraformer to turn an existing AWS account into Terraform, here is what is
              left, and where each option fits. This page is written by RepliMap, so check the other
              tools&apos; own documentation too.
            </p>
          </header>

          <section aria-labelledby="what-happened">
            <h2 id="what-happened" className={H2}>What happened</h2>
            <p className={P}>
              The Terraformer repository (GoogleCloudPlatform/terraformer) was archived in March 2026
              and is now read-only. It supported many providers and many AWS services, and it
              generated Terraform files and state. With the repository archived, it will not receive
              further changes.
            </p>
          </section>

          <section aria-labelledby="options">
            <h2 id="options" className={H2}>The options</h2>
            <h3 className="text-lg font-semibold text-foreground mb-2">Terraform import blocks and terraform query</h3>
            <p className={`${P} mb-3`}>
              Since Terraform 1.5, <Code>import</Code> blocks with{" "}
              <Code>terraform plan -generate-config-out</Code> write configuration for resources you
              name. Terraform 1.14 added <Code>terraform query</Code> with <Code>list</Code> blocks in{" "}
              <Code>.tfquery.hcl</Code> files, which finds unmanaged resources and can generate{" "}
              <Code>resource</Code> and <Code>import</Code> blocks. It is free and first-party. Support
              is per resource type and depends on the provider, each list block returns 100 results by
              default, generated configuration for complex resources needs manual cleanup, and it does
              not resolve references between resources for you.
            </p>
            <h3 className="text-lg font-semibold text-foreground mb-2 mt-6">RepliMap</h3>
            <p className={P}>
              RepliMap is a Python CLI that scans an existing AWS account read-only and generates
              Terraform resource files plus import blocks for 39 resource types (12 more appear in the
              dependency graph only). It resolves references between resources, cleans the output so{" "}
              <Code>terraform plan</Code> is quiet, and reports IaC coverage against your existing
              state. It runs locally and sends none of your AWS data anywhere; see{" "}
              <Link href="/security" className={linkClass}>what RepliMap talks to</Link>. It does not
              cover every AWS service, and it supports AWS only.
            </p>
          </section>

          <section aria-labelledby="compare">
            <h2 id="compare" className={H2}>Comparison</h2>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm text-left">
                <caption className="sr-only">Terraform import blocks and terraform query compared with RepliMap</caption>
                <thead className="bg-muted/50 text-foreground">
                  <tr>
                    {HEAD.map((h, i) => (
                      <th key={i} scope="col" className="px-4 py-3 font-semibold">
                        {h || <span className="sr-only">Capability</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-muted-foreground">
                  {ROWS.map(([label, a, b]) => (
                    <tr key={label} className="align-top">
                      <th scope="row" className="px-4 py-3 font-medium text-foreground min-w-[10rem]">{label}</th>
                      <td className="px-4 py-3 min-w-[12rem]">{a}</td>
                      <td className="px-4 py-3 min-w-[12rem]">{b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="choose">
            <h2 id="choose" className={H2}>When to choose which</h2>
            <ul className={UL}>
              <li>You work across clouds, or on anything other than AWS: use neither RepliMap nor a tool limited to AWS. RepliMap does not support Azure or GCP.</li>
              <li>You have a handful of resources you can name: use Terraform&apos;s import blocks.</li>
              <li>You want first-party tooling only: use <Code>terraform query</Code>.</li>
              <li>You want one pass over a whole AWS account, with references resolved and output cleaned for a quiet plan: try RepliMap. Check that the services you care about are in its resource list first.</li>
            </ul>
          </section>

          <section aria-labelledby="try">
            <h2 id="try" className={H2}>Try it</h2>
            <pre
              aria-label="Install and run RepliMap"
              tabIndex={0}
              className="bg-card border border-border rounded-lg p-4 overflow-x-auto text-sm font-mono text-foreground leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >{`pipx install replimap          # Python 3.11+
replimap -p <profile> -r <region> scan
replimap -p <profile> -r <region> codify --vpc <vpc-id>`}</pre>
            <p className={`${P} mt-4`}>
              The scan is read-only. Import blocks for one VPC are free; the whole account needs Pro.
              See <Link href="/docs/quick-start" className={linkClass}>the quick start</Link> and{" "}
              <Link href="/pricing" className={linkClass}>pricing</Link>.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </>
  )
}
