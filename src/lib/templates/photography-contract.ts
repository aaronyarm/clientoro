/**
 * The free photography contract template: one source, rendered three ways.
 *
 * - In the app: merge fields such as {{client.name}} (only fields Clientoro
 *   knows, so a contract made from it can be sent).
 * - As a download (DOCX, PDF): blanks such as [Client name], because merge
 *   fields mean nothing in Word.
 *
 * It is a starting point, not legal advice. The disclaimer goes inside every
 * downloaded file, since a file travels without the page it came from.
 */

export const TEMPLATE_NAME = "Photography contract";
export const TEMPLATE_VERSION = "2026-12-02";

export const DISCLAIMER =
  "This is a free starting point, not legal advice. Laws differ between countries and states. Have a lawyer where you work review and adapt it before you use it. Clientoro makes no promise that it is complete, enforceable or right for your business.";

/** A piece of text with fields. Each field has an in-app merge field or a download blank. */
type Part = string | { field: string; blank: string };

const f = (field: string, blank: string): Part => ({ field: `{{${field}}}`, blank: `[${blank}]` });
const blank = (label: string): Part => ({ field: `[${label}]`, blank: `[${label}]` });

const CLIENT = f("client.name", "Client name");
const STUDIO = f("studio.name", "Studio name");
const EVENT = f("project.title", "Event, for example: wedding of A and B");
const DATE = f("project.event_date", "Event date");
const PACKAGE = f("package.name", "Package or coverage");
const TOTAL = f("proposal.total", "Total fee");
const TODAY = f("today", "Date");

export type Section = { heading: string; paragraphs: Part[][] };

export const SECTIONS: Section[] = [
  {
    heading: "Parties",
    paragraphs: [
      [
        "This agreement is between ",
        STUDIO,
        ' ("the Photographer") and ',
        CLIENT,
        ' ("the Client") for photography of ',
        EVENT,
        " on ",
        DATE,
        ".",
      ],
    ],
  },
  {
    heading: "1. Coverage",
    paragraphs: [
      [
        "The Photographer will provide the coverage described in the accepted proposal: ",
        PACKAGE,
        ". Hours, locations and any second photographer are as listed there. Extra time on the day is charged at ",
        blank("hourly rate"),
        " per hour, if both agree on the day.",
      ],
    ],
  },
  {
    heading: "2. Fee and payments",
    paragraphs: [
      [
        "The total fee is ",
        TOTAL,
        ". A non-refundable retainer of ",
        blank("retainer amount or percentage"),
        " is due when this agreement is signed and reserves the date. The balance is due ",
        blank("for example: 30 days before the event"),
        ", as shown on the invoice.",
      ],
      [
        "If a payment is late by more than ",
        blank("number"),
        " days, the Photographer may treat the agreement as cancelled by the Client.",
      ],
    ],
  },
  {
    heading: "3. Cancellation and changes",
    paragraphs: [
      [
        "If the Client cancels, the retainer is kept and any later payments are refunded, less costs already spent. A change of date depends on the Photographer's availability; payments made move to the new date.",
      ],
      [
        "If the Photographer cannot attend because of illness, emergency or events outside their control, they will try to arrange a suitable replacement. If none is found, the Photographer refunds every payment, and has no further liability.",
      ],
    ],
  },
  {
    heading: "4. Images and delivery",
    paragraphs: [
      [
        "The Photographer will deliver edited images by ",
        blank("method, for example: online gallery"),
        " within ",
        blank("number"),
        " weeks of the event. The Photographer chooses and edits the images in their own style. Unedited files are not delivered.",
      ],
    ],
  },
  {
    heading: "5. Copyright and use",
    paragraphs: [
      [
        "The Photographer owns the copyright in the images. The Client may print and share them for personal use and may let family and friends do the same. Commercial use, or sale of the images, needs the Photographer's written permission.",
      ],
      [
        "The Photographer may use the images in their portfolio, website and social media unless the Client ",
        {
          field: "tells the Photographer in writing before the event that they opt out",
          blank: "ticks here to opt out: [ ]",
        },
        ".",
      ],
    ],
  },
  {
    heading: "6. On the day",
    paragraphs: [
      [
        "The Client will share a schedule and a list of key people and group photos before the event, and make sure the Photographer can work at the venue. The Photographer is not responsible for photos missed because of venue rules, weather, timing changes or guests in the way.",
      ],
      [
        "For coverage longer than ",
        blank("number"),
        " hours, the Client provides a meal and a short break for each photographer.",
      ],
    ],
  },
  {
    heading: "7. Liability",
    paragraphs: [
      [
        "The Photographer carries backup equipment and stores files in more than one place. If images are lost or damaged despite this, the Photographer's liability is limited to a refund of the fees paid.",
      ],
    ],
  },
  {
    heading: "8. Governing law",
    paragraphs: [["This agreement is governed by the law of ", blank("country and state"), "."]],
  },
  {
    heading: "Signatures",
    paragraphs: [["Signed by the Client and the Photographer on ", TODAY, "."]],
  },
];

const render = (parts: Part[], mode: "field" | "blank") =>
  parts.map((p) => (typeof p === "string" ? p : p[mode])).join("");

/** The body used inside Clientoro, with merge fields. */
export function inAppBody(): string {
  return [
    TEMPLATE_NAME,
    "",
    ...SECTIONS.flatMap((s) => [s.heading, ...s.paragraphs.map((p) => render(p, "field")), ""]),
  ]
    .join("\n")
    .trim();
}

/** The downloadable text, with blanks to fill in and the disclaimer first. */
export function downloadSections(): { heading: string; paragraphs: string[] }[] {
  return SECTIONS.map((s) => ({
    heading: s.heading,
    paragraphs: s.paragraphs.map((p) => render(p, "blank")),
  }));
}
