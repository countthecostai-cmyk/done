import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/LegalDocument";
import { CUSTOMER_TERMS, CUSTOMER_TERMS_VERSION } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: "Terms of Service — Done",
  description: "The terms for using Done, the task marketplace.",
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Service"
      version={CUSTOMER_TERMS_VERSION}
      intro={
        <p className="text-neutral-600">
          Doers also agree to the{" "}
          <Link href="/doer-agreement" className="underline">
            Doer Independent Contractor Agreement
          </Link>
          .
        </p>
      }
      sections={CUSTOMER_TERMS}
    />
  );
}
