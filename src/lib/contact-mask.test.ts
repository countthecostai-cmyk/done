import { describe, expect, it } from "vitest";
import { maskContactInfo, hasContactInfo } from "./contact-mask";

// Same cases the 0017 migration was checked against in Postgres; both
// implementations must agree.
const CASES: Array<[string, string]> = [
  ["call me at (361) 555-0142 tomorrow", "call me at [hidden] tomorrow"],
  ["text 3615550142", "text [hidden]"],
  ["+1 361.555.0142", "[hidden]"],
  ["my email is john.doe@gmail.com thanks", "my email is [hidden] thanks"],
  ["john dot doe at gmail dot com", "[hidden]"],
  ["just venmo me @john-d instead", "just [hidden] me [hidden] instead"],
  ["Cash App $JohnD works", "[hidden] [hidden] works"],
  ["pay me on cash app", "pay me on [hidden]"],
  ["paypal.me/johnd please", "[hidden] please"],
  ["zelle is fine", "[hidden] is fine"],
  ["call 555-1234", "call [hidden]"],
  ["Next time text me 361 555 0142, $5 off on cash app $bobby", "Next time text me [hidden], $5 off on [hidden] [hidden]"],
];

const UNCHANGED = [
  "It costs $50 and takes 2 hours, I am at 1234 Main St 78401",
  "see you at 3pm, gate code is 4521",
  "I'll be there between 10:30 and 11:45 on 11/29/2026",
  "Unit 12, building 7",
  "On my way, 10 minutes out",
];

describe("maskContactInfo", () => {
  it.each(CASES)("masks %s", (input, expected) => {
    expect(maskContactInfo(input)).toBe(expected);
    expect(hasContactInfo(input)).toBe(true);
  });

  it.each(UNCHANGED)("leaves ordinary job talk alone: %s", (input) => {
    expect(maskContactInfo(input)).toBe(input);
    expect(hasContactInfo(input)).toBe(false);
  });
});
