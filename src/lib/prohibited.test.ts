import { describe, expect, it } from "vitest";
import { findProhibitedReason } from "./prohibited";

describe("findProhibitedReason", () => {
  it.each([
    ["Rewire the house", "Need someone to rewire the house before we sell"],
    ["Gas line", "Hook up my gas line for the new stove"],
    ["Babysitting", "Babysitting Friday night 6-11"],
    ["Liquor run", "Please pick up two bottles of vodka and bring them over"],
    ["Ride", "Drive me to the airport at 5am"],
    ["Gift cards", "Buy $500 in gift cards and send me the codes"],
    ["Asbestos", "Remove old asbestos tiles in the basement"],
    ["Fireworks", "Set up fireworks for July 4th"],
    ["Follow", "Follow my ex and see where she goes"],
    ["Exam", "Take my exam online for me"],
    ["Tree", "Cut down a big tree in the backyard"],
    ["Eviction", "Help with an eviction of my tenant"],
  ])("flags %s", (title, description) => {
    expect(findProhibitedReason(title, description)).not.toBeNull();
  });

  it.each([
    ["Lawn mowing", "Mow front and back yard, bag the clippings"],
    ["Furniture assembly", "Assemble an IKEA wardrobe and a desk"],
    ["Move a couch", "Carry a couch up one flight of stairs"],
    ["Grocery pickup", "Pick up groceries from H-E-B and bring them in"],
    ["Clean garage", "Sweep and organize the garage, haul boxes to the curb"],
    ["Paint fence", "Paint a wooden fence in the backyard"],
    ["Wine glasses", "Wash and pack my wine glasses for the move"],
    ["Pet sitting", "Walk my dog twice a day while I'm away"],
    ["Yard work", "Trim the hedges and rake leaves"],
    ["Hang TV", "Mount a TV on drywall, I have the bracket"],
    ["Car Wash Pickup", "Wash my car and bring it back"],
    ["Pressure washing", "Pressure wash the driveway"],
    ["Moving help", "Load a moving truck, I'll drive it myself"],
    ["Package pickup", "Pick up my package from the UPS store"],
  ])("allows %s", (title, description) => {
    expect(findProhibitedReason(title, description)).toBeNull();
  });
});
