import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.beforeEach(async ({ page }) => {
  await page.route("http://127.0.0.1:8000/api/**", (route) =>
    route.continue({ url: route.request().url().replace(":8000/", ":8012/") }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
});

test("desktop and mobile sample tour", async ({ page }) => {
  const capture = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "test-results/" + name + ".png" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  };
  await expect(page.locator("img")).toHaveJSProperty("complete", true);
  await capture("signin");
  await page.getByLabel("Next feature").click();
  await expect(page.getByText("Follow every", { exact: false })).toBeVisible();
  await page.getByText("Explore sample workspace").click();
  await expect(page.getByText("Recent papers")).toBeVisible();
  await capture("dashboard");
  await page.locator("article").first().click();
  await page.getByText("Knowledge graph").click();
  await expect(page.locator(".plot svg")).toBeVisible();
  await capture("graph");
  const first = page.locator(".plot circle").first();
  const target = await first.boundingBox();
  if (!target) throw Error("Missing graph node");
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2 + 30, target.y + 24, {
    steps: 3,
  });
  await page.mouse.up();
  await page.getByLabel("Reset layout").click();
  await page.getByRole("link", { name: "Chat" }).click();
  await page.locator(".citation").first().click();
  await expect(page.locator("mark")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByText("Literature reviews").click();
  await expect(page.locator(".prose")).toContainText("snowmelt");
  await page.getByRole("link", { name: "Slides" }).click();
  await expect(page.locator(".preview")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("link", { name: "Slides" })).toBeInViewport();
  await expect(
    page.getByRole("link", { name: "Papers", exact: true }),
  ).toBeInViewport();
  await capture("mobile-project");
  await page.getByLabel("Toggle navigation").click();
  await page.getByText("Back to sign in").click();
  await expect(page.getByText("Welcome back")).toBeVisible();
  await capture("mobile");
});

test("account, upload, cited answer, notes, review, deck and deletion", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("link", { name, exact: true });
  await button("Create account").click();
  await page.getByLabel("Full name").fill("Test Researcher");
  await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
  await page.locator("#password").fill("local-test-password");
  await button("Create account").click();
  await button("New project").click();
  await page.getByLabel("Project name").fill("Alpine research");
  await button("Create project").click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "study.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Orchid study\nAuthors: Test Author\nYear: 2023\nKeywords: Pollination\nOrchids attract bees.",
    ),
  });
  await expect(page.getByText("Indexed", { exact: true })).toBeVisible();
  await tab("Chat").click();
  await page.getByLabel("Ask a question").fill("orchids");
  await button("Send question").click();
  await page.locator(".citation").first().click();
  await expect(page.locator("mark")).toContainText("Orchids attract bees");
  await page.getByLabel("Page note").fill("Revisit");
  await button("Save note").click();
  await expect(page.getByText("Revisit")).toBeVisible();
  await button("Close").click();
  await tab("Literature reviews").click();
  await page.getByLabel("Research topic").fill("Orchids");
  await page.getByRole("checkbox").check();
  await button("Generate review").click();
  await expect(page.locator(".prose")).toContainText("Orchids attract bees");
  const download = page.waitForEvent("download");
  await button("PDF").click();
  expect((await download).suggestedFilename()).toBe("review.pdf");
  await tab("Slides").click();
  await page.getByLabel("Presentation title").fill("Pollination");
  await page.getByRole("checkbox").check();
  await button("Generate presentation").click();
  await page.getByLabel("Slide title").fill("Botany");
  await expect(button("PPTX")).toBeDisabled();
  await button("Save changes").click();
  await expect(button("Saved")).toBeVisible();
  await expect(button("PPTX")).toBeEnabled();
  await page.reload();
  await expect(page.getByLabel("Slide title")).toHaveValue("Botany");
  await page
    .locator("nav")
    .getByText("Projects", { exact: false })
    .first()
    .click();
  await button("Delete Alpine research").click();
  await button("Delete").click();
  await expect(page.getByText("Start your first project")).toBeVisible();
  await button("Sign out").click();
  await expect(page.getByText("Welcome back")).toBeVisible();
});

test("an interrupted API request and stale browser state are recoverable", async ({
  page,
}) => {
  await page.evaluate(() =>
    localStorage.setItem("research_gpt_user", "{invalid"),
  );
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "restored",
  );
  await page.route("**/api/v1/auth/login-json", (route) => route.abort());
  await page.getByLabel("Email address").fill("offline@example.com");
  await page.locator("#password").fill("development");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "reach",
  );
  await page.getByText("Explore sample workspace").click();
  await expect(page.getByText("Recent papers")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search by name or description").fill("urban");
  await page.getByRole("dialog").getByText("Urban resilience").click();
  await expect(
    page.getByRole("heading", { name: "Urban resilience" }),
  ).toBeVisible();
});
