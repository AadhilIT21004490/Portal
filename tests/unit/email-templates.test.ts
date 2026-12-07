import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATES, escapeHtml, fill, renderEmail } from "@/server/email/templates";

const footer = {
  email: "admin@aclacademysl.com",
  whatsapp: "+94 76 313 6718",
  website: "aclacademysl.com",
};

describe("email templates (FR-14.1, FR-17.2)", () => {
  it("fills placeholders and leaves unknown ones visible", () => {
    expect(fill("Hi {{name}}, {{ unknown }}", { name: "Nimal" })).toBe("Hi Nimal, {{ unknown }}");
  });

  it("escapes values in HTML but not in plain text", () => {
    const out = renderEmail(
      { subject: "Hi {{name}}", body: "Hello {{name}}" },
      { name: "<script>x</script>" },
      footer,
    );
    expect(out.html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(out.html).not.toContain("<script>");
    expect(out.text).toContain("Hello <script>x</script>");
  });

  it("strips newlines from subjects to stop header injection", () => {
    expect(
      renderEmail({ subject: "A {{x}}", body: "b" }, { x: "1\r\nBcc: evil@x.com" }, footer).subject,
    ).toBe("A 1 Bcc: evil@x.com");
  });

  it("adds a button only for http(s) action links", () => {
    const tpl = { ...EMAIL_TEMPLATES.password_reset };
    expect(
      renderEmail(tpl, { name: "A", action_url: "https://x.test/r?t=1" }, footer).html,
    ).toContain('href="https://x.test/r?t=1"');
    expect(
      renderEmail(tpl, { name: "A", action_url: "javascript:alert(1)" }, footer).html,
    ).not.toContain("javascript:");
  });

  it("splits paragraphs on blank lines", () => {
    const { html } = renderEmail({ subject: "s", body: "One\n\nTwo" }, {}, footer);
    expect(html.match(/<p style="margin:0 0 16px/g)).toHaveLength(2);
  });

  it("every default template only uses its declared placeholders", () => {
    for (const [key, t] of Object.entries(EMAIL_TEMPLATES)) {
      const used = [...`${t.subject} ${t.body}`.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map(
        (m) => m[1],
      );
      for (const v of used) expect(t.vars, `${key} uses {{${v}}}`).toContain(v);
    }
  });

  it("escapes all HTML special characters", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});
