// Behaviour of the built site in a real browser, at desktop and phone width.
import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { offline3rdParty, watch } from "./helpers";

const PAGES = [
  "index",
  "gallery",
  "headshot",
  "resume",
  "reviews",
  "showreel",
  "404",
];

test.beforeEach(({ page }) => offline3rdParty(page));

for (const name of PAGES) {
  test.describe(`${name}.html`, () => {
    test("loads without errors, icons and fonts in place", async ({ page }) => {
      const problems = watch(page);
      await page.goto(`/${name}.html`);
      await page.waitForLoadState("load");
      await expect(page.locator("#mainNav")).toBeVisible();
      // Font Awesome icon glyph renders with the icon font
      const icon = await page
        .locator(".fa")
        .first()
        .evaluate((el) => ({
          content: getComputedStyle(el, "::before").content,
          font: getComputedStyle(el).fontFamily,
        }));
      expect(icon.content).not.toMatch(/^(none|""|normal)$/);
      expect(icon.font).toMatch(/FontAwesome/i);
      // jQuery and Bootstrap 4's script are gone for good
      expect(await page.evaluate(() => "jQuery" in window)).toBe(false);
      expect(problems).toEqual([]);
    });
  });
}

test("a mistyped address shows the site's own 404 page, styled, with working links", async ({
  page,
}) => {
  const problems = watch(page);
  // two folders deep: relative links only work thanks to <base href="/">
  const response = await page.goto("/no/such-page");
  expect(response?.status()).toBe(404);
  await page.waitForLoadState("load");
  await expect(
    page.getByRole("heading", { name: "This page has left the stage" }),
  ).toBeVisible();
  // the site's stylesheet loaded (it styles the page centred)
  expect(
    await page
      .locator(".not-found")
      .evaluate((el) => getComputedStyle(el).display),
  ).toBe("flex");
  await page
    .getByRole("link", { name: "Showreel", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(/\/showreel$/);
  // the page's own 404 status is expected; nothing else may fail
  expect(
    problems.filter(
      (p) => !p.endsWith("/no/such-page") && !p.includes("status of 404"),
    ),
  ).toEqual([]);
});

for (const path of ["/", "/showreel"])
  test(`${path}: the "At a glance" card shows the casting details and links to the CV`, async ({
    page,
  }) => {
    const casting = parse(readFileSync("src/content/casting.yaml", "utf8")) as {
      details: { label: string; value: string }[];
      skills: { group: string; items: string[] }[];
    };
    await page.goto(path);
    const card = page.getByRole("region", { name: "At a glance" });
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    for (const { label, value } of casting.details) {
      await expect(card.locator("dt", { hasText: label })).toBeVisible();
      await expect(card.locator("dd", { hasText: value })).toBeVisible();
    }
    for (const { group } of casting.skills)
      await expect(card.getByRole("heading", { name: group })).toBeVisible();
    await expect(card.getByRole("link", { name: "Full CV" })).toHaveAttribute(
      "href",
      "resume",
    );
  });

test("phone menu opens and closes", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the menu button only shows on small screens");
  await page.goto("/headshot.html");
  const menu = page.locator("#navbarResponsive");
  await expect(menu).toBeHidden();
  await page.locator(".navbar-toggler").click();
  await expect(menu).toHaveClass(/\bshow\b/);
  await expect(menu.getByRole("link", { name: "Reviews" })).toBeVisible();
  await page.locator(".navbar-toggler").click();
  await expect(menu).not.toHaveClass(/\bshow\b/);
});

// common phone widths, from the smallest still in use (320px) up
const PHONE_WIDTHS = [320, 360, 375, 390, 430];

for (const name of PAGES) {
  test(`${name}.html fits phone screens (no sideways scrolling)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "phone widths only");
    for (const width of PHONE_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${name}.html`);
      await page.waitForLoadState("load");
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, `${name}.html at ${width}px`).toBeLessThanOrEqual(client);
    }
  });
}

test("navbar shrinks after scrolling", async ({ page }) => {
  await page.goto("/headshot.html");
  const nav = page.locator("#mainNav");
  await expect(nav).not.toHaveClass(/navbar-shrink/);
  await page.mouse.wheel(0, 600);
  await expect(nav).toHaveClass(/navbar-shrink/);
});

test("nav links reach every page", async ({ page, isMobile }) => {
  for (const [label, title] of [
    ["CV", "CV – Victoria Adler"],
    ["Showreel", "Showreel – Victoria Adler"],
    ["Portfolio", "Headshots – Victoria Adler"],
    ["Gallery", "Gallery – Victoria Adler"],
    ["Reviews", "Reviews – Victoria Adler"],
    ["Home", "Victoria Adler – Actor"],
  ]) {
    await page.goto("/reviews.html");
    if (isMobile) await page.locator(".navbar-toggler").click();
    await page
      .locator("#navbarResponsive")
      .getByRole("link", { name: label, exact: true })
      .click();
    await expect(page).toHaveTitle(title);
  }
});

test("gallery buttons scroll smoothly to their section", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "checked at desktop width");
  await page.goto("/gallery.html");
  await page.locator('a.galbtn[href="#video-section"]').click();
  // BaseLayout's script animates the scroll, leaving 48px for the navbar
  await expect
    .poll(() =>
      page.evaluate(() =>
        Math.round(
          document.querySelector("#video-section")!.getBoundingClientRect().top,
        ),
      ),
    )
    .toBeLessThanOrEqual(50);
  expect(page.url()).not.toContain("#video-section"); // handled by JS, not a jump
});

test("gallery video previews load the player on click, same size", async ({
  page,
}) => {
  await page.goto("/gallery.html");
  const previews = page.locator("a.video-facade");
  await expect(previews).toHaveCount(7);
  const first = previews.first();
  const embed = await first.getAttribute("data-embed");
  await first.scrollIntoViewIfNeeded();
  const before = await first.boundingBox();
  await first.click();
  const player = page.locator(`iframe[src="${embed}"]`);
  await expect(player).toBeVisible();
  const after = await player.boundingBox();
  expect(Math.round(after!.width)).toBe(Math.round(before!.width));
  expect(Math.round(after!.height)).toBe(Math.round(before!.height));
  await expect(previews).toHaveCount(6);
});

test("CV page renders the PDF", async ({ page }) => {
  await page.goto("/resume.html");
  const canvas = page.locator("#pdf-canvas");
  await expect
    .poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.width), {
      timeout: 15000,
    })
    .toBeGreaterThan(0);
  // something was drawn (not a blank canvas)
  const ink = await canvas.evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < data.length; i += 40) if (data[i] < 200) dark++;
    return dark;
  });
  expect(ink).toBeGreaterThan(100);
  // the file in src/content/cv.yaml, versioned with its content hash so a
  // new CV beats the browser cache
  const file = (
    parse(readFileSync("src/content/cv.yaml", "utf8")) as { file: string }
  ).file.replace(/^\//, "");
  const hash = createHash("md5")
    .update(readFileSync(`public/${file}`))
    .digest("hex")
    .slice(0, 8);
  await expect(
    page.getByRole("link", { name: "Download CV (PDF)" }),
  ).toHaveAttribute("href", `${file}?v=${hash}`);
});

test("visits are counted by GoatCounter, without cookies or Google tags", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/reviews.html");
  await page.waitForLoadState("load");
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(500);
  expect(requests).toContain("https://gc.zgo.at/count.js");
  expect(requests.filter((u) => /google|doubleclick/.test(u))).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test("home: name, tagline and the three casting buttons over the video", async ({
  page,
}) => {
  await page.goto("/index.html", { waitUntil: "domcontentloaded" });
  const hero = page.locator(".hero");
  await expect(hero.locator("h1")).toHaveText("Victoria Adler");
  await expect(
    hero.getByRole("link", { name: "Watch showreel" }),
  ).toHaveAttribute("href", "showreel");
  await expect(hero.getByRole("link", { name: "Headshots" })).toHaveAttribute(
    "href",
    "headshot",
  );
  // the same cache-safe CV address as the CV page's download link
  const cv = await hero
    .getByRole("link", { name: "Download CV" })
    .getAttribute("href");
  await page.goto("/resume.html", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#download-link")).toHaveAttribute("href", cv!);
  await page.goto("/index.html", { waitUntil: "domcontentloaded" });
  // nothing cut off: the buttons are inside the video box, on the first screen
  const box = (await page.locator(".video-container").boundingBox())!;
  const buttons = (await hero.locator(".hero-actions").boundingBox())!;
  expect(buttons.y).toBeGreaterThan(box.y);
  expect(buttons.y + buttons.height).toBeLessThanOrEqual(box.y + box.height);
  expect(buttons.y + buttons.height).toBeLessThanOrEqual(
    page.viewportSize()!.height,
  );
  // one main heading on the page
  await expect(page.locator("h1")).toHaveCount(1);
});

test("showreel: no chapter buttons while none are listed", async ({ page }) => {
  await page.goto("/showreel.html");
  await expect(page.locator("video.showreel")).toBeVisible();
  await expect(page.locator(".chapters")).toHaveCount(0);
});
