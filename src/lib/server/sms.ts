/**
 * The SMS conversation. Every command is complete on its own — there is no
 * session to expire — so a reply sent an hour later, or after the phone died,
 * still means the same thing.
 *
 *   BEDS (or anything unrecognised)   the menu
 *   M | W | F                         free beds for men / women / families
 *   M1 SAM                            hold a bed at shelter 1 under "Sam"
 *   S                                 where is my bed, and by when
 *   X                                 give the bed back
 *
 * Words carriers intercept before we ever see them are avoided on purpose:
 * STOP, CANCEL, END, QUIT and UNSUBSCRIBE opt the number out, and HELP / INFO
 * get the carrier's canned reply. So releasing a hold is X, not CANCEL.
 *
 * Replies are plain ASCII and kept near one 160-character segment.
 */
import type { BedKind } from "@/lib/safestay";
import {
  activeHold,
  cleanName,
  clock,
  holdBed,
  listBeds,
  releaseHold,
  street,
  type ActiveHold,
} from "@/lib/server/beds";

export type Command =
  | { type: "menu"; unknown: boolean }
  | { type: "list"; kind: BedKind }
  | { type: "hold"; kind: BedKind; code: number; name: string }
  | { type: "status" }
  | { type: "release" };

const LETTER: Record<BedKind, string> = { male: "M", female: "W", family: "F" };

const KIND_WORDS: Record<string, BedKind> = {
  M: "male", MEN: "male", MAN: "male", MALE: "male", MENS: "male",
  W: "female", WOMEN: "female", WOMAN: "female", FEMALE: "female", WOMENS: "female",
  F: "family", FAMILY: "family", FAM: "family", FAMILIES: "family",
};

const PLURAL: Record<BedKind, string> = {
  male: "Men's beds",
  female: "Women's beds",
  family: "Family rooms",
};
const SINGULAR: Record<BedKind, string> = {
  male: "men's bed",
  female: "women's bed",
  family: "family room",
};

export function parse(body: string): Command {
  const text = body.replace(/\s+/g, " ").trim();
  const upper = text.toUpperCase().replace(/['.!?]/g, "");

  if (upper === "" || /^(BEDS?|MENU|HI|HELLO|HEY|SHELTER|START)$/.test(upper)) {
    return { type: "menu", unknown: false };
  }
  if (/^(S|STATUS|MY BED|MINE)$/.test(upper)) return { type: "status" };
  if (/^(X|RELEASE|GIVE UP|DROP)$/.test(upper)) return { type: "release" };

  // "M", "MEN", and also "BEDS MEN" for people who type the whole thought.
  const kind = KIND_WORDS[upper.replace(/^BEDS? /, "")];
  if (kind) return { type: "list", kind };

  // "M1 SAM", "m 1 sam", "W4" (name missing — asked for in the reply).
  const hold = /^([MWF]) ?(\d{1,3})(?: (.+))?$/i.exec(text);
  if (hold) {
    return {
      type: "hold",
      kind: KIND_WORDS[hold[1].toUpperCase()],
      code: Number(hold[2]),
      name: cleanName(hold[3] ?? ""),
    };
  }
  return { type: "menu", unknown: true };
}

const MENU =
  "SafeStay Bloomington: free shelter beds tonight.\n" +
  "Text M for men\nW for women\nF for family\n" +
  "S = my held bed. X = give it up.";

function ticket(h: ActiveHold): string {
  const tel = h.shelter_phone ? ` Tel ${h.shelter_phone}.` : "";
  return (
    `${h.short_name}, ${street(h.shelter_address)}. ` +
    `Be there by ${clock(h.expires_at)} and say your name: ${h.guest_name}.${tel} ` +
    "Can't come? Text X"
  );
}

/** Turns one incoming text into one outgoing text. `device` identifies the texter. */
export async function replyTo(body: string, device: string): Promise<string> {
  const cmd = parse(body);

  switch (cmd.type) {
    case "menu":
      return cmd.unknown ? `Sorry, didn't get that.\n${MENU}` : MENU;

    case "list": {
      const beds = await listBeds(cmd.kind);
      const open = beds.filter((b) => b.available > 0);
      const full = beds.filter((b) => b.available <= 0).map((b) => b.short_name);
      const L = LETTER[cmd.kind];
      if (open.length === 0) {
        return (
          `No ${PLURAL[cmd.kind].toLowerCase()} free right now. ` +
          `Beds open up - text ${L} again soon, or call 211.`
        );
      }
      return [
        `${PLURAL[cmd.kind]} free now:`,
        ...open.map((b) => `${L}${b.sms_code} ${b.short_name} ${b.available}`),
        ...(full.length ? [`Full: ${full.join(", ")}`] : []),
        `Hold one 30 min: text code + first name, like ${L}${open[0].sms_code} SAM`,
      ].join("\n");
    }

    case "hold": {
      const tag = `${LETTER[cmd.kind]}${cmd.code}`;
      if (!cmd.name) return `Add your first name so staff can find your bed: ${tag} SAM`;

      const beds = await listBeds(cmd.kind);
      const target = beds.find((b) => b.sms_code === cmd.code);
      if (!target) {
        return `No shelter ${tag}. Text ${LETTER[cmd.kind]} to see the list.`;
      }

      const res = await holdBed(target.id, cmd.kind, device, cmd.name);
      if (res.ok) return `Held 30 min: ${SINGULAR[cmd.kind]} at ${ticket(res.hold)}`;

      switch (res.reason) {
        case "have_hold": {
          const mine = await activeHold(device);
          return mine
            ? `You already have a bed held at ${ticket(mine)}`
            : "You already have a bed held. Text S to see it.";
        }
        case "taken":
          return `${target.short_name} just filled up. Text ${LETTER[cmd.kind]} to see what's free now.`;
        case "not_offered":
          return `No shelter ${tag}. Text ${LETTER[cmd.kind]} to see the list.`;
        case "bad_name":
          return `Add your first name so staff can find your bed: ${tag} SAM`;
        default:
          return TROUBLE;
      }
    }

    case "status": {
      const mine = await activeHold(device);
      return mine
        ? `Your ${SINGULAR[mine.kind]} is held at ${ticket(mine)}`
        : "You have no bed held right now. Text M, W or F to see free beds.";
    }

    case "release": {
      const gone = await releaseHold(device);
      return gone
        ? `OK, your bed at ${gone.short_name} is released for someone else. Text BEDS anytime.`
        : "You have no bed held right now. Text M, W or F to see free beds.";
    }
  }
}

/** Sent when something breaks: still tells the person where a bed can be found. */
export const TROUBLE =
  "SafeStay is having trouble right now. For a shelter bed tonight, call 211.";
