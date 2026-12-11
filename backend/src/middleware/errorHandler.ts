import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AxiosError } from "axios";
import mongoose from "mongoose";
import { ProductUnavailableError } from "../services/pricingService";

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if ((err as { code?: string }).code === "CATALOGUE_UNAVAILABLE") {
    res.status(503).json({ error: err.message, code: "CATALOGUE_UNAVAILABLE" });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation failed",
      details: err.issues.map(({ path, code, message }) => ({ path, code, message })),
    });
    return;
  }
  if ((err as { type?: string }).type === "entity.parse.failed") {
    res.status(400).json({ error: "Malformed JSON request body" });
    return;
  }
  if (err instanceof ProductUnavailableError) {
    res.status(422).json({ error: "Product selection is not valid for the current catalogue" });
    return;
  }
  if ((err as { code?: number }).code === 11000) {
    res.status(409).json({ error: "A record with that value already exists" });
    return;
  }
  if (err instanceof mongoose.Error.ValidationError) {
    console.error(`MongoDB document validation failed at: ${Object.keys(err.errors).join(", ") || "unknown path"}.`);
    res.status(400).json({ error: "Invalid data" });
    return;
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: "Invalid data" });
    return;
  }
  if (err instanceof mongoose.Error || (err.name && err.name.startsWith("Mongo"))) {
    res.status(503).json({ error: "Database operation failed" });
    return;
  }
  if (err instanceof AxiosError) {
    console.error(`AI service request failed (${err.code ?? "upstream error"}).`);
    if (err.response && err.response.status >= 400 && err.response.status < 500) {
      res.status(422).json({ error: "AI service rejected the request" });
      return;
    }
    res.status(502).json({ error: "AI service is unavailable" });
    return;
  }
  console.error("Internal API error.");
  res.status(500).json({ error: "Internal server error" });
}
