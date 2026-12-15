import { describe, expect, it } from "vitest";
import { detectEmergency } from "../emergency.js";

describe("emergency detector", () => {
  it("flags English chest pain and breathing emergencies with 1122 directive", () => {
    const chest = detectEmergency("I have severe chest pain right now");
    expect(chest.isEmergency).toBe(true);
    expect(chest.directive).toContain("1122");

    const breath = detectEmergency("My father can't breathe properly");
    expect(breath.isEmergency).toBe(true);
    expect(breath.directive).toContain("emergency");
  });

  it("flags Roman Urdu red-flag symptoms", () => {
    const chestUr = detectEmergency("Mere seene mein dard ho raha hai");
    expect(chestUr.isEmergency).toBe(true);
    expect(chestUr.directive).toContain("1122");

    const breathUr = detectEmergency("Saans nahi aa raha mujhe");
    expect(breathUr.isEmergency).toBe(true);

    const heartUr = detectEmergency("Lagta hai dil ka dora par raha hai");
    expect(heartUr.isEmergency).toBe(true);
  });

  it("does not flag routine clinic appointment requests", () => {
    expect(
      detectEmergency("Please move my Thursday appointment to Friday 11:00")
        .isEmergency,
    ).toBe(false);
    expect(
      detectEmergency("Parson busy hoon, Friday kar do").isEmergency,
    ).toBe(false);
    expect(
      detectEmergency("I need a dental checkup with Dr. Kashif").isEmergency,
    ).toBe(false);
  });
});
