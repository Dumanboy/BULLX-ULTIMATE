import { createFileRoute } from "@tanstack/react-router";
import {
  isPublicSignalClaimable,
  normalizePublicClaimRequest,
  PUBLIC_CLAIM_TTL_MS,
  toPublicSignal,
} from "@/lib/public-claim-core";

const noStore = { "cache-control": "no-store", "content-type": "application/json; charset=utf-8" };

export const Route = createFileRoute("/api/public-routes/hunt/claim")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
          return Response.json({ error: "JSON_REQUIRED" }, { status: 415, headers: noStore });
        }

        const contentLength = Number(request.headers.get("content-length") || 0);
        if (contentLength > 2048) {
          return Response.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413, headers: noStore });
        }

        let body;
        try {
          const raw = await request.text();
          if (raw.length > 2048) {
            return Response.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413, headers: noStore });
          }
          body = JSON.parse(raw);
        } catch {
          return Response.json({ error: "INVALID_JSON" }, { status: 400, headers: noStore });
        }

        const input = normalizePublicClaimRequest(body);
        if (!input) {
          return Response.json({ error: "INVALID_SIGNAL_ID" }, { status: 400, headers: noStore });
        }

        const base44 = context.getBase44();
        const signal = await base44.asServiceRole.entities.HuntSignal.get(input.signalId).catch((error) => {
          if (error?.status === 404) return null;
          throw error;
        });
        const now = Date.now();
        if (!isPublicSignalClaimable(signal, now)) {
          return Response.json({ error: "SIGNAL_NOT_CLAIMABLE" }, { status: 404, headers: noStore });
        }

        const signalExpiry = Date.parse(signal.expires_at);
        const claimExpiresAtMs = Math.min(signalExpiry, now + PUBLIC_CLAIM_TTL_MS);
        if (claimExpiresAtMs <= now) {
          return Response.json({ error: "SIGNAL_EXPIRED" }, { status: 409, headers: noStore });
        }

        // A service-only, durable actor reservation serializes concurrent public claim attempts.
        // The claim is a 60-second exclusive discovery lease, never an execution authorization.
        const gate = base44.asServiceRole.actors.ExecutionGate("public-claims");
        const reservation = await gate.claim({
          namespace: "public-signal",
          key: input.signalId,
          expiresAt: claimExpiresAtMs,
        });

        if (!reservation?.claimed) {
          return Response.json(
            { error: "SIGNAL_ALREADY_CLAIMED", claimExpiresAt: new Date(claimExpiresAtMs).toISOString() },
            { status: 409, headers: noStore },
          );
        }

        return Response.json(
          {
            claimed: true,
            claimExpiresAt: new Date(claimExpiresAtMs).toISOString(),
            mode: "discovery-only",
            signal: toPublicSignal(signal),
            note: "Claiming reserves this signal for 60 seconds only. It does not provide an executable quote, wallet authorization, signed transaction, or permission to trade.",
          },
          { status: 200, headers: noStore },
        );
      },
    },
  },
});