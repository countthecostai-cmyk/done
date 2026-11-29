import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/LegalDocument";
import { DOER_AGREEMENT, DOER_AGREEMENT_VERSION } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: "Doer Agreement — Done",
  description: "The independent contractor agreement for Doers on Done.",
};

export default function DoerAgreementPage() {
  return (
    <LegalDocument
      title="Doer Independent Contractor Agreement"
      version={DOER_AGREEMENT_VERSION}
      intro={
        <p className="text-neutral-600">
          Doers also agree to Done&apos;s{" "}
          <Link href="/terms" className="underline">
            Terms of Service
          </Link>
          .
        </p>
      }
      sections={DOER_AGREEMENT}
    />
  );
}
