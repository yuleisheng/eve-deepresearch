import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";

const EXA_API_BASE_URL = "https://api.exa.ai";

const jsonObjectSchema = z.record(z.string(), z.unknown());

const inputSchema = z.object({
  query: z
    .string()
    .min(1)
    .max(50_000)
    .describe("Natural-language research question or instructions."),
  systemPrompt: z
    .string()
    .min(1)
    .max(10_000)
    .optional()
    .describe(
      "Optional source preferences, novelty constraints, or output guidance for Exa.",
    ),
  effort: z
    .enum(["minimal", "low", "medium", "high", "xhigh", "auto"])
    .default("medium")
    .describe("Exa Agent reasoning and cost preference."),
  outputSchema: jsonObjectSchema
    .optional()
    .describe("Optional JSON Schema for validated structured output."),
  inputData: z
    .array(jsonObjectSchema)
    .max(100)
    .optional()
    .describe("Optional rows or records for Exa to enrich or build upon."),
  exclusions: z
    .array(jsonObjectSchema)
    .max(100)
    .optional()
    .describe("Optional records or entities Exa should exclude."),
  previousRunId: z
    .string()
    .regex(/^[A-Za-z0-9_.:-]+$/)
    .max(200)
    .optional()
    .describe("Optional completed Exa Agent run ID to continue from."),
  pollIntervalMs: z
    .number()
    .int()
    .min(1_000)
    .max(15_000)
    .default(4_000)
    .describe("Milliseconds to wait between Exa run polling attempts."),
  timeoutSeconds: z
    .number()
    .int()
    .min(30)
    .max(3_600)
    .default(900)
    .describe("Maximum seconds to wait for the Exa run to finish."),
});

const outputSchema = z.object({
  runId: z.string(),
  status: z.string(),
  stopReason: z.string().nullable().optional(),
  timedOut: z.boolean(),
  createdAt: z.string().optional(),
  completedAt: z.string().nullable().optional(),
  output: z
    .object({
      text: z.string().nullable().optional(),
      structured: z.unknown().nullable().optional(),
      grounding: z.array(z.unknown()).optional(),
    })
    .nullable(),
  usage: jsonObjectSchema.nullable().optional(),
  costDollars: jsonObjectSchema.nullable().optional(),
  message: z.string().optional(),
});

type ExaAgentRun = {
  id?: string;
  status?: string;
  stopReason?: string | null;
  createdAt?: string;
  completedAt?: string | null;
  output?: {
    text?: string | null;
    structured?: unknown;
    grounding?: unknown[];
  } | null;
  usage?: Record<string, unknown>;
  costDollars?: Record<string, unknown>;
};

const terminalStatuses = new Set(["completed", "failed", "cancelled"]);

export default defineTool({
  description:
    "Run Exa Agent deep research for source-grounded web research, list building, enrichment, and structured output with citations.",
  inputSchema,
  outputSchema,
  needsApproval: always(),
  async execute(input) {
    const apiKey = process.env.EXA_API_KEY;

    if (!apiKey) {
      throw new Error(
        "EXA_API_KEY is not configured. Add it to your local .env.local or deployment environment.",
      );
    }

    const createBody: Record<string, unknown> = {
      query: input.query,
      effort: input.effort ?? "medium",
      metadata: {
        source: "eve-deepresearch-template",
      },
    };

    if (input.systemPrompt) {
      createBody.systemPrompt = input.systemPrompt;
    }

    if (input.outputSchema) {
      createBody.outputSchema = input.outputSchema;
    }

    if (input.previousRunId) {
      createBody.previousRunId = input.previousRunId;
    }

    const exaInput: Record<string, unknown> = {};

    if (input.inputData?.length) {
      exaInput.data = input.inputData;
    }

    if (input.exclusions?.length) {
      exaInput.exclusion = input.exclusions;
    }

    if (Object.keys(exaInput).length > 0) {
      createBody.input = exaInput;
    }

    const createdRun = await callExa<ExaAgentRun>("/agent/runs", apiKey, {
      method: "POST",
      body: JSON.stringify(createBody),
    });

    if (!createdRun.id) {
      throw new Error("Exa Agent API did not return a run ID.");
    }

    let run = createdRun;
    const timeoutMs = (input.timeoutSeconds ?? 900) * 1_000;
    const pollIntervalMs = input.pollIntervalMs ?? 4_000;
    const deadline = Date.now() + timeoutMs;

    while (!isTerminalStatus(run.status)) {
      if (Date.now() >= deadline) {
        return formatRun(run, {
          timedOut: true,
          message:
            "Exa Agent run is still in progress. Use previousRunId to continue from this run or check it in Exa later.",
        });
      }

      await sleep(pollIntervalMs);
      run = await callExa<ExaAgentRun>(
        `/agent/runs/${encodeURIComponent(createdRun.id)}`,
        apiKey,
      );
    }

    return formatRun(run, {
      timedOut: false,
      message:
        run.status === "completed"
          ? undefined
          : `Exa Agent run ended with status ${run.status}.`,
    });
  },
  toModelOutput(result) {
    return {
      type: "json",
      value: {
        runId: result.runId,
        status: result.status,
        stopReason: result.stopReason ?? null,
        message: result.message,
        answer: result.output?.text ?? null,
        structured: result.output?.structured ?? null,
        grounding: result.output?.grounding ?? [],
        costDollars: result.costDollars ?? null,
      },
    };
  },
});

async function callExa<T>(
  path: string,
  apiKey: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${EXA_API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      ...init.headers,
    },
  });

  const rawBody = await response.text();
  const parsedBody = parseResponseBody(rawBody);

  if (!response.ok) {
    throw new Error(
      `Exa Agent API request failed (${response.status} ${response.statusText}): ${truncate(
        formatErrorBody(parsedBody),
        1_000,
      )}`,
    );
  }

  return parsedBody as T;
}

function parseResponseBody(rawBody: string): unknown {
  if (!rawBody) {
    return null;
  }

  try {
    return JSON.parse(rawBody) as unknown;
  } catch {
    return rawBody;
  }
}

function formatErrorBody(body: unknown): string {
  if (typeof body === "string") {
    return body;
  }

  try {
    return JSON.stringify(body);
  } catch {
    return "Unable to parse Exa error response.";
  }
}

function isTerminalStatus(status: string | undefined): boolean {
  return status !== undefined && terminalStatuses.has(status);
}

function formatRun(
  run: ExaAgentRun,
  options: { timedOut: boolean; message?: string },
): z.infer<typeof outputSchema> {
  return {
    runId: run.id ?? "",
    status: run.status ?? "unknown",
    stopReason: run.stopReason,
    timedOut: options.timedOut,
    createdAt: run.createdAt,
    completedAt: run.completedAt,
    output: run.output ?? null,
    usage: run.usage ?? null,
    costDollars: run.costDollars ?? null,
    message: options.message,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}...`;
}
