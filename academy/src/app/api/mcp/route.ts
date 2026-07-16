import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MCP_TOOLS, toolByName } from "@/lib/mcp-tools";

// MCP server (Streamable HTTP transport, stateless). A Agentic agent — or any
// MCP client — connects by POSTing JSON-RPC to this route:
//
//   URL:    <APP_ORIGIN>/api/mcp
//   Auth:   Authorization: Bearer <MCP_API_TOKEN or GOVERNANCE_API_TOKEN>
//   Ident:  optional X-Agent-Name header, recorded on freshness updates
//
// Implements initialize / tools/list / tools/call, which is the full surface
// tool-calling clients use. Stateless: every request is self-contained, no
// SSE stream or session id required.

const PROTOCOL_VERSION = "2025-03-26";

type JsonRpcId = string | number | null;

function rpcResult(id: JsonRpcId, result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id, result });
}

function rpcError(id: JsonRpcId, code: number, message: string, status = 200) {
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });
}

function authorized(req: NextRequest): boolean {
  const token = process.env.MCP_API_TOKEN || process.env.GOVERNANCE_API_TOKEN;
  if (!token) return false; // no token configured → endpoint disabled
  return req.headers.get("authorization") === `Bearer ${token}`;
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return rpcError(null, -32700, "parse error: expected a JSON-RPC 2.0 request", 400);
  }
  const { id = null, method, params = {} } = body as {
    id?: JsonRpcId;
    method: string;
    params?: Record<string, unknown>;
  };

  // Notifications (no id) get an empty 202 per the streamable-http spec.
  if (method.startsWith("notifications/")) {
    return new NextResponse(null, { status: 202 });
  }

  switch (method) {
    case "initialize":
      return rpcResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "agentic-academy", version: "1.0.0" },
        instructions:
          "Agentic Academy LMS. Read tools (list_*, get_*) are safe to call freely. " +
          "Write tools modify live training data; delete_* tools are irreversible.",
      });

    case "ping":
      return rpcResult(id, {});

    case "tools/list":
      return rpcResult(id, {
        tools: MCP_TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: z.toJSONSchema(t.schema),
        })),
      });

    case "tools/call": {
      const name = String((params as { name?: string }).name ?? "");
      const tool = toolByName.get(name);
      if (!tool) return rpcError(id, -32602, `unknown tool: ${name}`);

      const args = ((params as { arguments?: Record<string, unknown> }).arguments ?? {});
      const parsed = tool.schema.safeParse(args);
      if (!parsed.success) {
        return rpcResult(id, {
          isError: true,
          content: [{ type: "text", text: `invalid arguments: ${parsed.error.message}` }],
        });
      }

      const identity = `agent:${req.headers.get("x-agent-name")?.trim() || "mcp"}`;
      try {
        const result = await tool.handler(parsed.data, identity);
        return rpcResult(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        });
      } catch (e) {
        return rpcResult(id, {
          isError: true,
          content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }],
        });
      }
    }

    default:
      return rpcError(id, -32601, `method not found: ${method}`);
  }
}

// Streamable HTTP clients may probe GET for an SSE stream; we're stateless.
export async function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
