// Old CV addresses that Google and other sites still link to: each one gives
// the current CV (src/content/cv.yaml) instead of a 404. GitHub Pages can't
// redirect, so the build writes a copy of the PDF at each old address.
import { getEntry } from "astro:content";
import type { APIRoute } from "astro";
import { readFileSync } from "node:fs";
import { cvFile } from "../../../lib/media";

/** file names in /assets/cv/ that no longer exist (without ".pdf") */
const OLD_CVS = ["VICTORIA ADLER CV 2023", "Victoria Adler Resume 2023"];

export const getStaticPaths = () => OLD_CVS.map((old) => ({ params: { old } }));

export const GET: APIRoute = async () => {
  const { file } = (await getEntry("cv", "cv"))!.data;
  cvFile(file); // stops the build if the CV is missing or isn't a PDF
  return new Response(readFileSync(`public/${file}`), {
    headers: { "Content-Type": "application/pdf" },
  });
};
