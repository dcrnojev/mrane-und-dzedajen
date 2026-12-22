import type { Plugin } from "vite";

/** Writes the deploy number and commit into every page. In the pages rather than the scripts, so a deploy only renames scripts whose code changed. */
export function siteVersion(): Plugin {
  const { GITHUB_RUN_NUMBER: deployNumber, GITHUB_SHA: commit } = process.env;
  const version = deployNumber && commit ? `v${deployNumber} · ${commit.slice(0, 7)}` : "dev";

  return {
    name: "site-version",
    transformIndexHtml: () => [{ tag: "meta", attrs: { name: "version", content: version } }],
  };
}
