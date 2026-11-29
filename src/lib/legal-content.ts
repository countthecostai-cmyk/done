/**
 * Done's customer Terms of Service and Doer Independent Contractor
 * Agreement, as shown on /terms and /doer-agreement and accepted in-app.
 *
 * VERSIONING: these strings are what users agree to. Any change to the
 * text needs a new version here AND in current_terms_version() /
 * current_doer_agreement_version() (supabase/migrations/0017), in the same
 * commit, in all three apps. A new version makes every user accept again
 * before they can post or accept a task.
 *
 * Keep this file identical in done, doer and doneadmin.
 */

export const CUSTOMER_TERMS_VERSION = "2026-11-29";
export const DOER_AGREEMENT_VERSION = "2026-11-29";

/** A paragraph, or a bulleted list. */
export type LegalBlock = string | string[];
export type LegalSection = { heading: string; body: LegalBlock[] };

export const PROHIBITED_TASKS: string[] = [
  "Anything illegal, or anything that helps someone break the law.",
  "Work that legally needs a license, permit or certification, such as electrical, plumbing, HVAC, gas, pest control, roofing or structural work.",
  "Work with gas lines, electrical panels or wiring, ladders above one story, roofs, tree cutting, or heavy or powered machinery that needs training.",
  "Hazardous materials: asbestos, lead paint, mold removal, biohazards, strong chemicals, firearms, ammunition, explosives or fireworks.",
  "Driving or transporting people, or driving the Customer's vehicle.",
  "Caring for children, elderly or disabled adults, or anyone's medical care, personal care or medication.",
  "Buying, carrying or delivering alcohol, tobacco, vapes, cannabis or THC, prescription drugs or weapons.",
  "Anything sexual, adult or \"companionship\" in nature.",
  "Handling large amounts of cash, gift cards, money transfers or anyone's financial accounts.",
  "Security or bodyguard work, debt collection, evictions, repossession, process serving or private investigation.",
  "Following, tracking, recording or contacting a person who has not agreed to it.",
  "Work on property or belongings the Customer does not own or have the right to authorize.",
  "Handling aggressive or dangerous animals.",
  "Doing someone's schoolwork, tests or certifications for them.",
];

const SCOPE_INTRO =
  "When a task is posted, its task type, description, address, quantity and add-ons are its \"Task Scope\". When a Doer accepts the task, Done saves a copy of the Task Scope with the date and time. That saved copy (the \"Agreed Scope\") is the record of what the Customer and the Doer agreed to.";

const OFF_PLATFORM =
  "Anything outside the Agreed Scope is \"Off-Platform Work\". That includes extra work not agreed in the app, side deals, cash or other payments made outside Done, work done at another time or place, and any later job between the same people that is not booked through Done. Done does not arrange, approve, supervise, pay for, insure or guarantee Off-Platform Work. It is solely between the people involved, at their own risk.";

export const CUSTOMER_TERMS: LegalSection[] = [
  {
    heading: "1. What Done is",
    body: [
      "Done is an online marketplace. It connects people who need a task done (\"Customers\") with independent people who do tasks (\"Doers\"). By creating an account or using Done you agree to these Terms.",
      "Done does not perform tasks. Doers are independent contractors, not employees, agents or partners of Done. Done does not direct, supervise or control how a Doer does a task. The agreement to do a task is between the Customer and the Doer; Done provides the platform and handles payment.",
    ],
  },
  {
    heading: "2. Your account",
    body: [
      [
        "You must be at least 18 and able to enter a binding contract.",
        "Give accurate information and keep it up to date.",
        "Keep your login private. You are responsible for what happens in your account.",
        "When these Terms change, you will be asked to accept the new version before you post another task.",
      ],
    ],
  },
  {
    heading: "3. The Agreed Scope",
    body: [
      SCOPE_INTRO,
      "A Doer agrees to do the Agreed Scope and nothing more. Describe the task fully and honestly, including anything hazardous. Do not ask a Doer to do anything outside the Agreed Scope. A Doer may refuse any request that is not in it.",
      "To change a task, either side sends a change request in the app. The change only takes effect when the other side accepts it in the app. Done then saves the new version as the Agreed Scope. A change that needs more money must be posted as a new task.",
      OFF_PLATFORM,
      "If a Doer does, or asks to do, anything outside the Agreed Scope, use the Report button on the task.",
    ],
  },
  {
    heading: "4. Prohibited tasks",
    body: [
      "You may not post, request or pay for any of these, on Done or as Off-Platform Work with a Doer you met on Done:",
      PROHIBITED_TASKS,
      "Done may remove a prohibited task, cancel it, refuse payment for it and suspend the account that posted it.",
    ],
  },
  {
    heading: "5. Prices, payment and cancellations",
    body: [
      [
        "You see the task price before you post. You pay through Done (processed by Stripe) when you Confirm & Pay after the Doer marks the task complete.",
        "A service fee is added to the task price (currently 8%, $2 minimum). Done Plus members pay no service fee.",
        "Tips go 100% to the Doer.",
        "Done Plus costs $9.99 a month and renews monthly until you cancel. You can cancel at any time; it stays active until the end of the paid month.",
        "A task no Doer accepts within 24 hours expires. Nothing is charged before Confirm & Pay.",
        "If something is wrong with a completed task, report it before you pay. Done reviews it and may release, refund or partly refund the payment it holds. Done's decision covers only the money Done holds.",
        "Never pay a Doer outside Done. Payments made outside Done are Off-Platform Work and are not protected or refundable through Done.",
      ],
      "Keep jobs on Done. For 12 months after you first meet a Doer through Done, you may not hire, book or pay that Doer, or anyone working with them, for any work outside Done, and you may not ask them to work off Done. This does not apply to someone you already knew or had worked with before you met on Done.",
      [
        "If you break this rule, Done may suspend or close your account.",
        "You also agree to pay Done a fee equal to the service fees Done would have earned on that work, and at least $250 for each Doer involved.",
        "Work arranged this way is Off-Platform Work: Done's protection, support and refunds do not cover it.",
      ],
    ],
  },
  {
    heading: "6. Safety and insurance",
    body: [
      [
        "Give the Doer safe access, tell them about hazards, and secure pets, valuables and anything you don't want touched.",
        "Done may check a Doer's identity or background. A check is not a promise about anyone's future conduct.",
        "In an emergency, call 911 first. Then use the Report button on the task.",
        "Done does not insure your property, your belongings or you. Keep your own homeowner's, renter's or other insurance.",
      ],
    ],
  },
  {
    heading: "7. Disclaimers and limits on Done's liability",
    body: [
      "Done is provided \"as is\" and \"as available\". To the fullest extent the law allows, Done makes no warranties about Doers, Customers, tasks or the quality, safety or legality of any work.",
      "Done is not responsible for what Doers or Customers do or fail to do, including injury, property damage, theft, poor work, or anything done outside the Agreed Scope or as Off-Platform Work.",
      "To the fullest extent the law allows, Done is not liable for indirect, incidental, special, consequential or punitive damages, or for lost profits or data. Done's total liability for any claim is limited to the greater of the amount you paid Done for the task the claim is about, or $100.",
      "Some places do not allow some of these limits. Where that is the case, they apply as far as the law allows.",
    ],
  },
  {
    heading: "8. Release and indemnity",
    body: [
      "If you have a dispute with a Doer or another user, you release Done from claims arising out of that dispute, including claims about Off-Platform Work, to the fullest extent the law allows.",
      "You will defend, indemnify and hold harmless Done and its owners, officers and contractors from claims, losses and costs (including reasonable attorney's fees) arising from your tasks, your use of Done, your breach of these Terms, your violation of any law or anyone's rights, and any Off-Platform Work you arrange or request.",
    ],
  },
  {
    heading: "9. Disputes, arbitration and Texas law",
    body: [
      "Please contact Done through the Support page first. Most problems can be solved there. If a dispute isn't resolved within 30 days, it goes to binding individual arbitration under the American Arbitration Association's consumer rules, not to court. Either side may instead bring an individual claim in small claims court.",
      "You and Done each give up the right to a jury trial and to take part in a class action, class arbitration or representative action.",
      "You may opt out of arbitration within 30 days of first accepting these Terms by sending a message through the Support page that says you opt out of arbitration.",
      "These Terms are governed by the laws of the State of Texas and the Federal Arbitration Act.",
    ],
  },
  {
    heading: "10. Other terms",
    body: [
      [
        "Done may update these Terms. You will be asked to accept a new version in the app before you post another task.",
        "Done may suspend or close an account that breaks these Terms or puts anyone at risk.",
        "If any part of these Terms can't be enforced, the rest still applies.",
        "Done not enforcing a part of these Terms is not a waiver of it.",
        "Questions: use the Support page in the Done app.",
      ],
    ],
  },
];

export const DOER_AGREEMENT: LegalSection[] = [
  {
    heading: "1. You are an independent contractor",
    body: [
      "This Agreement is between you (a \"Doer\") and Done. By creating a Doer account or accepting a task you agree to it, and to Done's Terms of Service.",
      [
        "You are an independent contractor, not an employee, agent or partner of Done.",
        "You choose whether to work, when, which tasks to accept and how to do them. There are no minimum hours and you may work for anyone else.",
        "You supply your own tools, transport, supplies and phone.",
        "You get no wages, benefits, workers' compensation or unemployment insurance from Done.",
        "You pay your own taxes. Done or Stripe may send you tax forms where the law requires.",
        "You may not say you work for Done or act on Done's behalf.",
      ],
    ],
  },
  {
    heading: "2. Eligibility and checks",
    body: [
      [
        "You must be at least 18 and legally allowed to work in the United States.",
        "Give accurate information and keep it up to date.",
        "Done may verify your identity and, with your separate written consent, run a background check. Done may approve, decline or suspend any Doer account.",
        "You must keep a Stripe payout account in good standing to be paid.",
      ],
    ],
  },
  {
    heading: "3. Do the Agreed Scope and nothing more",
    body: [
      SCOPE_INTRO,
      "When you accept a task, you agree to do the Agreed Scope and nothing more. Read the Agreed Scope before you accept.",
      "If the Customer asks for anything else, send or accept a change request in the app first. The change only counts once both of you accept it in the app. If it needs more money, the Customer must post a new task. You may always say no.",
      OFF_PLATFORM,
      "Off-Platform Work is entirely your own responsibility and risk. Done does not pay for it, insure it or protect you from claims about it.",
      "Do not take cash, side payments or side jobs from a Customer you met through Done. Book any further work through Done.",
      "If a Customer asks you to do something outside the Agreed Scope, something on the prohibited list, or anything unsafe, you may decline or leave, and you should use the Report button.",
    ],
  },
  {
    heading: "4. Prohibited tasks",
    body: [
      "Never accept or do any of these, on Done or as Off-Platform Work:",
      PROHIBITED_TASKS,
    ],
  },
  {
    heading: "5. How you work",
    body: [
      [
        "Follow all laws, and act honestly, safely and professionally.",
        "No harassment, discrimination, threats or violence.",
        "No alcohol or drugs before or during a task.",
        "Don't bring anyone with you unless the Agreed Scope allows it.",
        "Only enter the parts of a property the task needs. Respect the Customer's belongings and privacy.",
        "Only take photos needed for proof of completion, and make that proof accurate.",
        "In an emergency, call 911 first. Then use the Report button on the task.",
      ],
    ],
  },
  {
    heading: "6. Pay",
    body: [
      [
        "You see your payout before you accept. Your payout is the task price minus Done's 20% platform fee. The Customer's service fee is separate and does not reduce your payout.",
        "Tips go 100% to you.",
        "You are paid through Stripe Connect after the Customer confirms the task, or after Done resolves a reported problem.",
        "Done may hold or adjust a payout while a problem, chargeback or suspected fraud is reviewed.",
        "Stripe's Connected Account Agreement also applies to your payouts.",
      ],
      "Keep jobs on Done. For 12 months after you first meet a Customer through Done, you may not offer, accept, arrange or get paid for any work for that Customer outside Done, and you may not share contact details or payment details to do so. This does not apply to someone you already knew or had worked for before you met on Done.",
      [
        "If you break this rule, Done may suspend or permanently remove your account.",
        "You also agree to pay Done the platform fee it would have earned on that work (20% of what you were paid), and at least $250 for each Customer involved. Where the law allows, Done may deduct this from payouts it owes you.",
        "Work arranged this way is Off-Platform Work: Done's protection, payment guarantee, ratings and support do not cover it.",
      ],
    ],
  },
  {
    heading: "7. Insurance and risk",
    body: [
      "Done does not provide health, injury, auto, disability or liability insurance for you. You are responsible for your own coverage, including auto insurance that covers how you use your vehicle. Done strongly recommends general liability insurance.",
      "You understand that tasks can involve physical work and risk. You accept those risks when you choose to accept a task.",
    ],
  },
  {
    heading: "8. Indemnity, release and limits on Done's liability",
    body: [
      "You will defend, indemnify and hold harmless Done and its owners, officers and contractors from claims, losses and costs (including reasonable attorney's fees) arising from the tasks you do, your conduct, any Off-Platform Work, injury or damage you cause, your breach of this Agreement, your violation of any law, and any claim about your taxes or your status as an independent contractor.",
      "If you have a dispute with a Customer, you release Done from claims arising out of that dispute, to the fullest extent the law allows.",
      "Done is provided \"as is\". To the fullest extent the law allows, Done is not liable for indirect, incidental, special, consequential or punitive damages, and Done's total liability for any claim is limited to the greater of the payouts Done owes you for the task the claim is about, or $100.",
    ],
  },
  {
    heading: "9. Disputes, arbitration and Texas law",
    body: [
      "Contact Done through the Support page first. If a dispute isn't resolved within 30 days, it goes to binding individual arbitration under the American Arbitration Association's rules, not to court. Either side may instead bring an individual claim in small claims court.",
      "You and Done each give up the right to a jury trial and to take part in a class action, class arbitration or collective or representative action.",
      "You may opt out of arbitration within 30 days of first accepting this Agreement by sending a message through the Support page that says you opt out of arbitration.",
      "This Agreement is governed by the laws of the State of Texas and the Federal Arbitration Act.",
    ],
  },
  {
    heading: "10. Ending this Agreement and changes",
    body: [
      [
        "You may stop using Done at any time. Finish or cancel tasks you have accepted first.",
        "Done may suspend or close your Doer account for a breach of this Agreement, a safety concern or fraud.",
        "Done may update this Agreement. You will be asked to accept a new version in the app before you accept another task.",
        "Sections 3, 6, 7, 8 and 9 continue after this Agreement ends.",
        "If any part can't be enforced, the rest still applies.",
      ],
    ],
  },
];

/** Plain-text rendering, used for the Claude Docs drafts and tests. */
export function legalToMarkdown(sections: LegalSection[]): string {
  return sections
    .map((s) =>
      [
        `## ${s.heading}`,
        ...s.body.map((b) => (Array.isArray(b) ? b.map((i) => `- ${i}`).join("\n") : b)),
      ].join("\n\n")
    )
    .join("\n\n");
}
