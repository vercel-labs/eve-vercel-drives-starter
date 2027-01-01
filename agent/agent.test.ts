import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import agent from "./agent";
import { copyApp, eveInfo } from "./lib/testing/cli";

/** The fields of `eve info --json` this suite asserts on. */
const infoSchema = z.object({
  diagnostics: z.object({ errors: z.number(), warnings: z.number() }),
  status: z.string(),
  toolInputSchemas: z.object({ root: z.record(z.string(), z.unknown()) }),
  tools: z.array(z.string()),
});

describe("compiled agent", () => {
  let app: Awaited<ReturnType<typeof copyApp>>;
  let info: z.infer<typeof infoSchema>;

  beforeAll(async () => {
    app = await copyApp();
    const { code, stderr, stdout } = await eveInfo({
      cwd: app.root,
      env: { SLACK_CONNECTOR: "slack/placeholder" },
      model: agent.model,
    });
    if (code !== 0) {
      throw new Error(`eve info exited with code ${code}:\n${stderr}`);
    }
    info = infoSchema.parse(JSON.parse(stdout));
  }, 60_000);

  afterAll(async () => {
    await app.remove();
  });

  it("compiles without diagnostics", () => {
    expect(info).toMatchObject({
      diagnostics: { errors: 0, warnings: 0 },
      status: "ready",
    });
  });

  it("offers the model only the shell, file reading, delegation, and save_to_drive", () => {
    expect(info.tools.toSorted()).toStrictEqual([
      "agent",
      "bash",
      "read_file",
      "save_to_drive",
    ]);
  });

  it.each(["edit_file", "web_fetch", "web_search", "write_file"])(
    "disables the built-in %s tool",
    (tool) => {
      expect(info.tools).not.toContain(tool);
      expect(info.toolInputSchemas.root).not.toHaveProperty(tool);
    }
  );
});
