import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"

const faqs = [
  {
    question: "Is my AWS data sent to your servers?",
    answer:
      "No. RepliMap runs 100% locally on your machine. Your AWS credentials and infrastructure data never leave your environment. The free Community tier needs no account or license and makes no network call to RepliMap. Paid plans contact our license server only to activate or refresh a license; no infrastructure data is transmitted.",
  },
  {
    question: "Can I use RepliMap in air-gapped environments?",
    answer:
      "Scanning and all reports run fully offline once your license is activated: a paid license works offline until the paid period ends plus the plan's grace period (Pro 7 days, Team 14 days). After each renewal, run `replimap license refresh` once while online (CLI 0.8.0 and later; on older versions, run `replimap license activate KEY` again). The Community tier needs no license at all. Every generated report (including the interactive dependency graph) is a self-contained file that loads nothing from the internet. Sovereign adds air-gapped activation (from CLI 0.6.1) and a 30-day offline grace period: run `replimap license machine-id` on the isolated host, request a signed license file for that machine from us, then run `replimap license activate --file <path>`. No network call is made on the isolated host. The file is bound to one machine and expires on the date set when it is issued.",
  },
  {
    question: "What AWS services are supported?",
    answer:
      "RepliMap scans 50+ AWS resource types (41 generated as Terraform, 12 graph-only) across VPC, EC2, RDS, ElastiCache, DynamoDB, S3, IAM, ELB/ALB, Auto Scaling, Route53, ACM, CloudFront, ECS/ECR, API Gateway, Lambda, Secrets Manager, SSM, KMS, SQS, SNS, CloudWatch and more. Not yet supported: EKS, EFS, CloudTrail and VPC Flow Logs. New types are added based on what real scans encounter.",
  },
  {
    question: "Can I upgrade or downgrade my plan?",
    answer:
      "Yes. Plan changes go through the Stripe billing portal linked from your dashboard. Billing amounts and timing for a change are shown there before you confirm.",
  },
  {
    question: "How many AWS accounts can I scan?",
    answer:
      "There is no AWS-account limit on any plan, including Community. RepliMap is built for contractors and consultancies who rotate through client accounts. Plans differ in features and activated devices, not in how many accounts you scan.",
  },
  {
    question: "Does RepliMap do drift detection?",
    answer:
      "Yes, and it is free on every plan, including --fail-on-drift for CI. Attribute-level drift comparison is still experimental. What we ship and stand behind is IaC Coverage — telling you exactly which resources exist in no Terraform state at all, which is the question terraform plan structurally cannot answer.",
  },
  {
    question: "Is RepliMap a replacement for Vanta or Drata?",
    answer:
      "No. Those are compliance platforms covering policies, people, vendors and the auditor workflow. RepliMap looks only at your AWS account: it maps configuration findings to framework controls and writes an evidence report you can hand over. Teams use it before choosing a platform to see where their AWS account stands, or alongside one for accounts that are not in Terraform. The mapping is a starting point for your auditor, not an attestation.",
  },
]

export function FAQ() {
  return (
    <section className="py-20 bg-muted/30">
      <div className="max-w-3xl mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-foreground">Frequently Asked Questions</h2>
        </div>

        <Accordion type="single" collapsible className="w-full">
          {faqs.map((faq, index) => (
            <AccordionItem key={index} value={`item-${index}`} className="border-b border-border">
              <AccordionTrigger className="text-left text-foreground font-medium py-4 hover:text-emerald-400 hover:no-underline">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground pb-4">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}
