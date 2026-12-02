import { expect, test } from "@playwright/test";
import { shot, signUp } from "./helpers";

/**
 * The M05 acceptance paths: a lead form (hosted and embedded) creates an
 * inquiry, a conditional question stays hidden until its answer is chosen,
 * a questionnaire goes out and comes back, and a client books a slot that
 * then disappears from the booking page.
 */

test("lead form, questionnaire and booking", async ({ page, browser, request }) => {
  const id = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await signUp(page, "Noor Haddad", `forms-${id}@example.com`, `e2e-pass-${id}`);

  // --- Lead form with a conditional question ---------------------------------
  await page.goto("/app/forms");
  await expect(page.getByRole("heading", { name: "Forms", level: 1 })).toBeVisible();
  await shot(page, "20-forms-empty");
  await page.getByRole("button", { name: "New inquiry form" }).click();
  await page.waitForURL(/\/app\/forms\/[0-9a-f-]{36}$/);
  const formUrl = page.url();

  const add = page.locator("form", { has: page.getByRole("button", { name: "Add question" }) });
  await add.getByLabel("Question").fill("How did you hear about us?");
  await add.getByLabel("Answer type").selectOption("select");
  await add.getByLabel("Choices").fill("Instagram\nReferral\nWedding fair");
  await add.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByText("How did you hear about us?").first()).toBeVisible();

  await add.getByLabel("Question").fill("Who referred you?");
  await add.getByLabel("Show").selectOption({ label: "Referral" });
  await add.getByLabel("Required").check();
  await add.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByText("Shown when “How did you hear about us?” is Referral")).toBeVisible();
  await shot(page, "21-form-builder");
  const formLink = await page.getByRole("textbox", { name: "Link to the form" }).inputValue();
  const formPath = new URL(formLink).pathname;

  // Only lead forms can be framed by other sites.
  const formResponse = await request.get(formPath);
  expect(formResponse.headers()["x-frame-options"]).toBeUndefined();
  expect(formResponse.headers()["content-security-policy"]).toContain("frame-ancestors *");
  const appResponse = await request.get("/login");
  expect(appResponse.headers()["x-frame-options"]).toBe("DENY");

  // A visitor fills it in, in a browser with no studio session.
  const visitorContext = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const visitor = await visitorContext.newPage();
  await visitor.goto(formPath);
  await shot(visitor, "22-lead-form");
  await visitor.getByLabel("Your name").fill("Leila Brandt");
  await visitor.getByLabel("Email").fill(`leila-${id}@example.com`);
  await visitor.getByLabel("Event date").fill("2027-06-12");
  await visitor.getByLabel("Tell us about your plans").fill("Garden ceremony, about 60 guests.");
  await expect(visitor.getByLabel("Who referred you?")).toHaveCount(0);
  await visitor.getByText("Instagram", { exact: true }).click();
  await expect(visitor.getByLabel("Who referred you?")).toHaveCount(0);
  await visitor.getByText("Referral", { exact: true }).click();
  await expect(visitor.getByLabel("Who referred you?")).toBeVisible();
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("This one is required.")).toBeVisible();
  await visitor.getByLabel("Who referred you?").fill("Mara at the florist");
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("Sent.")).toBeVisible();
  await shot(visitor, "23-lead-form-sent");

  // The same form works inside another site's iframe.
  await visitor.setContent(
    `<h1>A studio website</h1><iframe src="${formLink}?embed=1" style="width:100%;height:900px;border:0"></iframe>`,
  );
  const frame = visitor.frameLocator("iframe");
  await expect(frame.getByRole("heading", { name: "Tell us about your event" })).toBeVisible();
  await shot(visitor, "24-lead-form-embedded");

  // The inquiry is in the studio's pipeline, with the answers as a note.
  await page.goto("/app/projects");
  await page
    .getByRole("link", { name: /Inquiry from Leila Brandt/ })
    .first()
    .click();
  await page.waitForURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  const projectUrl = page.url();
  await expect(page.getByText("Inquiry form sent by Leila Brandt")).toBeVisible();
  await expect(page.getByText(/Mara at the florist/).first()).toBeVisible();
  await expect(
    page.getByText("Sat, Jun 12, 2027").or(page.getByText("June 12, 2027")).first(),
  ).toBeVisible();
  await shot(page, "25-project-from-form");

  // --- Questionnaire ------------------------------------------------------------
  await page.goto("/app/forms");
  await page.getByRole("button", { name: "New questionnaire" }).click();
  await page.waitForURL(/\/app\/forms\/[0-9a-f-]{36}$/);
  await add.getByLabel("Question").fill("Would you like a second photographer?");
  await add.getByLabel("Answer type").selectOption("select");
  await add.getByLabel("Choices").fill("Yes\nNo");
  await add.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByText("Would you like a second photographer?").first()).toBeVisible();
  await add.getByLabel("Question").fill("Which parts of the day should they cover?");
  await add.getByLabel("Answer type").selectOption("checkboxes");
  await add.getByLabel("Choices").fill("Getting ready\nCeremony\nReception");
  await add.getByLabel("Show").selectOption({ label: "Yes" });
  await add.getByRole("button", { name: "Add question" }).click();
  await expect(
    page.getByText("Shown when “Would you like a second photographer?” is Yes"),
  ).toBeVisible();

  await page.goto(projectUrl);
  await page.getByRole("button", { name: "Send questionnaire" }).click();
  await page.waitForURL(/\/app\/questionnaires\/[0-9a-f-]{36}$/);
  const requestUrl = page.url();
  const questionnaireLink = await page
    .getByRole("textbox", { name: "Client's private link" })
    .inputValue();
  await visitor.goto(new URL(questionnaireLink).pathname);
  await shot(visitor, "26-questionnaire");
  await visitor.getByLabel("Who should we ask for on the day?").fill("Tomas, the best man");
  await expect(visitor.getByText("Which parts of the day should they cover?")).toHaveCount(0);
  await visitor.getByText("Yes", { exact: true }).click();
  await visitor.getByText("Ceremony", { exact: true }).click();
  await visitor.getByText("Reception", { exact: true }).click();
  await visitor.getByRole("button", { name: "Send answers" }).click();
  await expect(visitor.getByText("Thank you, your answers are in.")).toBeVisible();

  await page.goto(requestUrl);
  await expect(page.getByText("Ceremony, Reception")).toBeVisible();
  await shot(page, "27-questionnaire-answers");
  await page.goto(projectUrl);
  await expect(page.getByText("Answered", { exact: true })).toBeVisible();

  // --- Booking ------------------------------------------------------------------
  await page.goto("/app/scheduling");
  await page.getByRole("button", { name: "New booking link" }).click();
  await page.waitForURL(/\/app\/scheduling\/[0-9a-f-]{36}$/);
  const linkUrl = page.url();
  for (const day of ["Saturday", "Sunday"]) await page.getByLabel(day, { exact: true }).check();
  await page.getByLabel("Minimum notice (hours)").fill("0");
  await page.getByLabel("Free time after (minutes)").fill("15");
  await page.getByRole("button", { name: "Save booking link" }).click();
  await expect(page.getByRole("button", { name: "Save booking link" })).toBeEnabled();
  await shot(page, "28-booking-link");
  const bookingLink = await page.getByRole("textbox", { name: "Booking page" }).inputValue();
  const bookingPath = new URL(bookingLink).pathname;

  await visitor.goto(bookingPath);
  await expect(visitor.getByRole("heading", { name: "Pick a time" })).toBeVisible();
  await shot(visitor, "29-booking-page");
  const firstSlot = visitor.locator('a[href*="?slot="]').first();
  const slotHref = await firstSlot.getAttribute("href");
  await firstSlot.click();
  await visitor.getByLabel("Your name").fill("Leila Brandt");
  await visitor.getByLabel("Email").fill(`leila-${id}@example.com`);
  await shot(visitor, "30-booking-details");
  await visitor.getByRole("button", { name: "Book this time" }).click();
  await expect(visitor.getByRole("heading", { name: "You're booked" })).toBeVisible();
  await shot(visitor, "31-booked");

  // The time is gone from the page, and booking it again is refused.
  await visitor.goto(bookingPath);
  await expect(visitor.locator(`a[href="${slotHref}"]`)).toHaveCount(0);
  await visitor.goto(slotHref!);
  await expect(visitor.getByRole("button", { name: "Book this time" })).toHaveCount(0);

  await page.goto("/app/scheduling");
  await expect(page.getByText("Leila Brandt").first()).toBeVisible();
  await shot(page, "32-bookings");
  await page.goto(linkUrl);
  await visitorContext.close();
});
