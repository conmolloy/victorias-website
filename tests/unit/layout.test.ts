// Renders the shared components with Astro's Container API and checks the
// per-page options do what the pages rely on.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import Navbar from "../../src/components/Navbar.astro";
import BaseLayout from "../../src/layouts/BaseLayout.astro";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const render = (props: Record<string, unknown>) =>
  container.renderToString(BaseLayout, {
    props: {
      title: "Test",
      description: "A test page.",
      path: "/",
      preloads: [],
      ...props,
    },
    slots: { default: "<main>page content</main>" },
  });

describe("BaseLayout", () => {
  it("renders the title and page content, without jQuery or Bootstrap's bundle", async () => {
    const html = await render({ title: "Gallery" });
    expect(html).toContain("<title>Gallery</title>");
    expect(html).toContain("<main>page content</main>");
    // the navbar and smooth scrolling are bundled TypeScript (<script> in
    // Navbar.astro / BaseLayout.astro), not script files in public/
    expect(html).not.toMatch(/jquery|bootstrap\.min\.js|grayscale\.js/);
  });

  it("versions every local stylesheet, in cascade order", async () => {
    const html = await render({ outfit: true });
    const sheets = [
      ...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g),
    ].map((m) => m[1]);
    expect(sheets.map((s) => s.replace(/\?v=[0-9a-f]{8}$/, ""))).toEqual([
      "assets/css/fonts.css",
      "assets/bootstrap/css/bootstrap.min.css",
      "assets/css/font-outfit.css",
      "assets/css/font-roboto.css",
      "assets/fonts/font-awesome.min.css",
      "assets/css/Projects-Clean.css",
    ]);
    for (const s of sheets) expect(s).toMatch(/\?v=[0-9a-f]{8}$/);
  });

  it("only loads Outfit when asked", async () => {
    const html = await render({});
    expect(html).not.toContain("font-outfit.css");
  });

  it("preloads the given fonts, in order", async () => {
    const html = await render({
      preloads: ["source-sans-3-latin.woff2", "roboto-400-latin.woff2"],
    });
    const preloads = [
      ...html.matchAll(/<link rel="preload" href="([^"]+)" as="font"/g),
    ].map((m) => m[1]);
    expect(preloads).toEqual([
      "assets/fonts/source-sans-3-latin.woff2",
      "assets/fonts/roboto-400-latin.woff2",
    ]);
  });

  it("gives every page lang=en and the icons", async () => {
    const html = await render({});
    expect(html).toContain('<html lang="en">');
    expect(html).toMatch(/<link rel="icon" [^>]*href="favicon\.ico\?v=/);
    expect(html).toMatch(/<link rel="icon" [^>]*href="favicon\.svg\?v=/);
    expect(html).toMatch(
      /<link rel="apple-touch-icon" href="apple-touch-icon\.png\?v=/,
    );
    expect(html).toMatch(/<body>/);
  });

  it("sets body id and classes when asked", async () => {
    const html = await render({
      bodyId: "page-top",
      bodyClass: "reviews-page",
    });
    expect(html).toContain('<body id="page-top" class="reviews-page">');
  });

  it("adds the description, canonical link and link-preview tags", async () => {
    const html = await render({
      title: "Gallery – Victoria Adler",
      description: "Stage photos.",
      path: "/gallery",
    });
    expect(html).toContain('<meta name="description" content="Stage photos.">');
    expect(html).toContain(
      '<link rel="canonical" href="https://victoriaadler.co.uk/gallery">',
    );
    expect(html).toContain('<meta property="og:type" content="website">');
    expect(html).toContain(
      '<meta property="og:image" content="https://victoriaadler.co.uk/assets/img/share/victoria-adler.jpg">',
    );
    expect(html).not.toContain("profile:first_name");

    const home = await render({ path: "/", ogType: "profile" });
    expect(home).toContain('<meta property="og:type" content="profile">');
    expect(home).toContain(
      '<meta property="profile:first_name" content="Victoria">',
    );
  });

  it("counts visits with GoatCounter, and has no Google Tag Manager", async () => {
    const html = await render({});
    expect(html).toContain(
      '<script async data-goatcounter="https://victoriaadler.goatcounter.com/count" src="https://gc.zgo.at/count.js"></script>',
    );
    expect(html).not.toMatch(/googletagmanager|GTM-|gtag\(/);
  });
});

describe("Navbar", () => {
  it("links to every page and uses the given brand link", async () => {
    const html = await container.renderToString(Navbar, {
      props: { brandHref: "#" },
    });
    expect(html).toContain('class="navbar-brand js-scroll-trigger" href="#"');
    // Bootstrap 5's collapse plugin opens the phone menu
    expect(html).toContain(
      'data-bs-toggle="collapse" class="navbar-toggler" data-bs-target="#navbarResponsive"',
    );
    const links = [
      ...html.matchAll(/<a class="nav-link[^"]*" href="([^"]+)"/g),
    ].map((m) => m[1]);
    expect(links).toEqual([
      "/",
      "resume",
      "showreel",
      "headshot",
      "gallery",
      "reviews",
      "/#contact",
      "https://www.spotlight.com/0456-8977-3433",
      "https://www.imdb.com/name/nm8555965/?ref_=nmbio_bio_nm",
      "https://www.instagram.com/vickanadler",
    ]);
  });
});
