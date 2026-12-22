/**
 * First-pass check for prohibited tasks (see PROHIBITED_TASKS in
 * legal-content.ts). It catches obvious cases at posting time so they never
 * reach a Doer; it is not a guarantee. The Customer still confirms the list,
 * Doers can report, and admins review reports.
 *
 * Patterns use word boundaries and favour precision over recall: a false
 * block stops a legitimate customer, so each pattern names a clearly
 * prohibited activity, not a word that merely appears near one.
 */
export interface ProhibitedRule {
  reason: string;
  patterns: RegExp[];
}

export const PROHIBITED_RULES: ProhibitedRule[] = [
  {
    reason: "licensed trade work (electrical, plumbing, gas, HVAC, roofing or pest control)",
    patterns: [
      /\b(re)?wir(e|ing) (a |the |my )?(house|outlet|panel|breaker|circuit|light fixture)s?\b/i,
      /\b(electrical|breaker|fuse) (panel|box)\b/i,
      /\bgas (line|leak|pipe|hookup|stove hookup)s?\b/i,
      /\b(hvac|furnace|ac unit|air condition(er|ing)) (repair|install(ation)?|service)\b/i,
      /\b(fix|repair|replace|install) (a |the |my )?(water heater|sewer line|main line)s?\b/i,
      /\b(roof(ing)? (repair|replace(ment)?|work)|re-?roof)\b/i,
      /\b(exterminat(e|or|ion)|pest control|fumigat(e|ion)|termite treatment)\b/i,
    ],
  },
  {
    reason: "hazardous materials",
    patterns: [/\basbestos\b/i, /\blead paint\b/i, /\bmold (removal|remediation)\b/i, /\bbiohazard\b/i, /\b(crime|death) scene\b/i],
  },
  {
    reason: "weapons, explosives or fireworks",
    patterns: [/\b(gun|guns|firearm|firearms|rifle|pistol|handgun|ammo|ammunition|explosives?|fireworks?)\b/i],
  },
  {
    reason: "driving people or driving someone's vehicle",
    patterns: [
      /\b(drive|driving|give|giving) (me|us|my (kid|kids|son|daughter|mom|dad|mother|father|grandma|grandpa)) (a ride|to)\b/i,
      /\b(ride to|chauffeur|designated driver)\b/i,
      /\bdrive my (car|truck|vehicle)\b/i,
    ],
  },
  {
    reason: "childcare, elder care, personal or medical care",
    patterns: [
      /\b(babysit(ting|ter)?|nanny|childcare|child care|watch (my|the) (kid|kids|child|children|baby|toddler))\b/i,
      /\b(elder ?care|caregiv(er|ing)|bathe (my|him|her)|give (him|her|my \w+) (his|her|their)? ?(meds|medication|insulin))\b/i,
    ],
  },
  {
    reason: "alcohol, tobacco, cannabis, prescription drugs or other restricted goods",
    patterns: [
      /\b(buy|pick up|deliver|bring|get)\b[^.]{0,40}\b(alcohol|liquor|beer|wine|vodka|whiskey|tequila|cigarettes|tobacco|vape|vapes|weed|cannabis|thc|marijuana|edibles|kratom|prescription|pills|oxy|xanax|adderall)\b/i,
    ],
  },
  {
    reason: "adult or sexual services",
    patterns: [/\b(escort|sexual|massage with happy ending|adult (services?|entertainment)|cuddl(e|ing) (buddy|partner)|girlfriend experience|companionship)\b/i],
  },
  {
    reason: "cash, gift cards or money transfers",
    patterns: [
      /\b(gift ?cards?|wire (money|transfer)|money order|western union|moneygram|bitcoin atm|crypto atm)\b/i,
      /\b(deposit|withdraw|pick up|deliver|carry)\b[^.]{0,30}\bcash\b/i,
    ],
  },
  {
    reason: "security, collections, evictions, repossession or investigation work",
    patterns: [
      /\b(bodyguard|security guard|bouncer|debt collect(ion|or)|collect (a |the )?debt|repo(ssess|ssession)?|process serv(e|er|ing)|serve (papers|legal papers)|evict|eviction|private investigat(or|ion)|stake ?out)\b/i,
    ],
  },
  {
    reason: "following, tracking or recording someone",
    patterns: [
      /\b(follow|tail|track|spy on|watch|photograph|record|film)\b[^.]{0,20}\b(my (ex|wife|husband|girlfriend|boyfriend|partner|neighbor|neighbour)|someone|this (guy|girl|person|man|woman))\b/i,
    ],
  },
  {
    reason: "doing someone's schoolwork or tests",
    patterns: [/\b(take|do|write) (my|an?|the) (exam|test|quiz|essay|homework|online class|final)\b/i],
  },
  {
    reason: "dangerous tree, height or machinery work",
    patterns: [/\b(cut down|fell|remove) (a |the |my |this )?(big |large |dead )?tree\b/i, /\bchainsaw\b/i, /\b(second|2nd|third|3rd)[- ]stor(y|ey) (window|gutter|roof)s?\b/i],
  },
];

/** Returns the first prohibited reason that matches, or null when nothing obvious is found. */
export function findProhibitedReason(...texts: (string | null | undefined)[]): string | null {
  const text = texts.filter(Boolean).join("\n");
  if (!text.trim()) return null;
  for (const rule of PROHIBITED_RULES) {
    if (rule.patterns.some((p) => p.test(text))) return rule.reason;
  }
  return null;
}
