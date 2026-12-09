// issue-toolkit: model-facing tools that enforce the issue-craft discipline.
// Each issue must pass a three-way verifiability gate (positive / false_positive /
// not_measurable) before submission, and the submission follows a structured,
// reproducible template.
import { defineTool } from "@deepseek-ai/dsh-tools";

export const inject = ["tools"];

export function apply(ctx) {
  const disposers = [];

  disposers.push(
    ctx.tools.register(
      defineTool({
        name: "issue_verify",
        description:
          "Three-way verifiability gate for a found problem before filing an issue. " +
          "baseline_passed + repro_triggered => positive (real bug, submit). " +
          "baseline_passed + repro NOT triggered => false_positive (do not submit). " +
          "baseline failed => not_measurable (fix environment first, do not submit). " +
          "Use this to filter false positives from static-scan findings.",
        parameters: {
          finding: {
            type: "string",
            required: true,
            description: "One-line description of the suspicious finding.",
          },
          baseline_passed: {
            type: "boolean",
            required: true,
            description:
              "Whether the positive control passed: with a normal input, the feature works as expected.",
          },
          repro_triggered: {
            type: "boolean",
            required: true,
            description:
              "Whether the negative control triggered: a minimal abnormal/malicious input stably reproduced the problem (twice or more).",
          },
        },
        output: {
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              finding: { type: "string" },
              verdict: { type: "string" },
              action: { type: "string" },
            },
          },
          render: (_args, value) => [
            {
              type: "text",
              text: `${value.verdict}\n${value.action}`,
            },
          ],
        },
        execute: async (args) => {
          const { finding, baseline_passed, repro_triggered } = args;
          let verdict;
          let action;
          if (!baseline_passed) {
            verdict = "not_measurable";
            action =
              "Do not submit: positive control failed, so the finding cannot be attributed to the code. Fix environment/prerequisites and retest first.";
          } else if (!repro_triggered) {
            verdict = "false_positive";
            action =
              "Do not submit: positive control passed but the negative control did not reproduce, so this is a false positive.";
          } else {
            verdict = "positive";
            action =
              "Submit: positive control passed and the negative control stably reproduced — this is a real bug.";
          }
          return { finding, verdict, action };
        },
      })
    )
  );

  disposers.push(
    ctx.tools.register(
      defineTool({
        name: "issue_submit",
        description:
          "Render a standard, reproducible issue body (title + environment + positive-control + repro steps + SSCCE minimal reproduction + expected vs actual + evidence/severity). " +
          "Use this to format a submission for Gitee/GitHub or a feedback system.",
        parameters: {
          title: {
            type: "string",
            required: true,
            description:
              "Title: symptom + trigger condition + target, one line that locates the problem.",
          },
          environment: {
            type: "string",
            description: "Environment: version / OS / browser / data environment.",
          },
          baseline: {
            type: "string",
            description:
              "Positive control: normal input, expected result, and observed result.",
          },
          repro_steps: {
            type: "string",
            description:
              "Repro steps (negative control): numbered, one action per step, minimized.",
          },
          ssce: {
            type: "string",
            description:
              "SSCCE minimal reproduction: self-contained code/command that directly triggers the bug.",
          },
          expected: { type: "string", description: "Expected result." },
          actual: {
            type: "string",
            description: "Actual result, including the original error text.",
          },
          evidence: {
            type: "string",
            description:
              "Evidence: log excerpts with timestamp/error code, screenshots, repro probability (always/occasional).",
          },
          severity: {
            type: "string",
            description:
              "Severity: for security findings, give a CVSS score; >= 4 means medium/high.",
          },
        },
        output: {
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              title: { type: "string" },
              markdown: { type: "string" },
            },
          },
          render: (_args, value) => [{ type: "text", text: value.markdown }],
        },
        execute: async (args) => {
          const body = [
            "## 环境",
            args.environment || "_未提供_",
            "",
            "## 正控（baseline，证明非环境问题）",
            args.baseline || "_未提供_",
            "",
            "## 复现步骤（负控 repro，最小化）",
            args.repro_steps || "_未提供_",
            "",
            "## 最小复现（SSCCE）",
            "```",
            args.ssce || "_未提供_",
            "```",
            "",
            "## 期望结果 vs 实际结果",
            `- 期望：${args.expected || "_未提供_"}`,
            `- 实际：${args.actual || "_未提供_"}`,
            "",
            "## 证据 / 影响 / 严重度",
            `- 证据：${args.evidence || "_未提供_"}`,
            `- 严重度：${args.severity || "_未评估_"}`,
          ].join("\n");
          return { title: args.title, markdown: body };
        },
      })
    )
  );

  return () => {
    for (const dispose of disposers) dispose();
  };
}
