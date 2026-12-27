// @vitest-environment node
//
// Sends through the real adapter, @sendgrid/mail, @sendgrid/client, axios and
// follow-redirects to a server on 127.0.0.1. The sibling adapter test mocks
// @sendgrid/mail, so it cannot see a change in the HTTP client underneath.
// The node environment matters: under jsdom axios would use XMLHttpRequest
// instead of the Node path production runs.
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import sgMail from "@sendgrid/mail";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSendGridAdapter } from "./sendgrid.adapter";
import type { EmailContent } from "./types";

// `client` exists at runtime but is missing from @sendgrid/mail's types.
interface SendGridMailWithClient {
  client: { setDefaultRequest(key: "baseUrl", value: string): void };
}

interface ReceivedRequest {
  method: string | undefined;
  url: string | undefined;
  headers: IncomingHttpHeaders;
  body: string;
}

const fakeApiKey = "SG.not-a-real-key";

const testContent: EmailContent = {
  to: "visitor-recipient@example.org",
  from: "sender@example.org",
  subject: "Subject line",
  text: "Plain text body",
  html: "<p>HTML body</p>",
};

let server: Server;
let serverUrl: string;
let receivedRequests: ReceivedRequest[];
let responseStatus: number;

beforeEach(async () => {
  vi.stubEnv("SENDGRID_API_KEY", fakeApiKey);
  vi.stubEnv("NO_PROXY", "127.0.0.1");
  vi.stubEnv("no_proxy", "127.0.0.1");
  receivedRequests = [];

  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      receivedRequests.push({
        method: request.method,
        url: request.url,
        headers: request.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      });
      response.writeHead(responseStatus, {
        "Content-Type": "application/json",
      });
      response.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  serverUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function createLocalAdapter() {
  const adapter = createSendGridAdapter();
  // Must follow createSendGridAdapter: setApiKey resets the base URL.
  (sgMail as unknown as SendGridMailWithClient).client.setDefaultRequest(
    "baseUrl",
    serverUrl,
  );
  return adapter;
}

describe("createSendGridAdapter over HTTP", () => {
  it("posts the message to /v3/mail/send and returns true on a 202", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    responseStatus = 202;

    const result = await createLocalAdapter().sendEmail(testContent);

    expect(result).toBe(true);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(receivedRequests).toHaveLength(1);
    const [request] = receivedRequests;
    expect(request.method).toBe("POST");
    expect(request.url).toBe("/v3/mail/send");
    expect(request.headers.authorization).toBe(`Bearer ${fakeApiKey}`);
    expect(request.headers["content-type"]).toMatch(/^application\/json/);
    expect(JSON.parse(request.body)).toMatchObject({
      personalizations: [{ to: [{ email: testContent.to }] }],
      from: { email: testContent.from },
      subject: testContent.subject,
      content: [
        { type: "text/plain", value: testContent.text },
        { type: "text/html", value: testContent.html },
      ],
    });
  });

  it("returns false and logs the 401 when the server rejects the key", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    responseStatus = 401;

    const result = await createLocalAdapter().sendEmail(testContent);

    expect(result).toBe(false);
    expect(receivedRequests).toHaveLength(1);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Error sending email via SendGrid:",
      expect.objectContaining({ code: 401 }),
    );
  });
});
